// Capped (limit) entries on normal days. Michael's answers of 2026-12-03 (about 11:05 AM CT), word for word in the C2 log:
// "1. Cushion 0.2 percent above the signal, at least 1 cent; "capped on N%" can set it from 0.05 to 1 percent. 2. Time limit 5 seconds,
// then cancel. 3. Partly filled at the time limit: keep working until Friday's option C test answers what Alpaca does. 4. Stop and
// take-profit priced from the signal price, as today. 5. Only on days with a bracket set. 6. The switch: today only, off each morning, any
// time that day, and stored for the next session if sent after the close, like pair on."
// This file: the arithmetic and the ceiling, the client, the gate, the strategy, the 5 second wait and its log, the commands, the lines
// that show the switch, and the run log. The worker-level flows (the cancel, a crossing fill, a partial, the close-outs) are in
// capped-worker-2026-12-03.test.ts; the off-by-default pin is capped-off-pin-2026-12-03.test.ts. Every test ends on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPPED_DEFAULT_PCT, CAPPED_HARD_CEILING_PCT, CAPPED_PHASE, CAPPED_WAIT_MS, cappedNextReply, cappedReply, cappedAt, cappedCushion, cappedExitsFit, cappedLimitPrice, cappedRefusal, cappedStatusLine, cappedSuffix, parseCapped, storedCapped } from "../src/capped.ts";
import { AlpacaError, AlpacaTrading, CAPPED_LIMIT_CEILING_FRACTION } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import { OrderGate } from "../src/gate.ts";
import { armedLine, ensureDay, formatMorningLine, NextSessionFinder, parseCommand } from "../src/morning.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { LOAD_AFTERNOON_PHASE, LOAD_PHASE } from "../src/load-mode.ts";
import { BusyPlaceholder, type Signal } from "../src/strategy.ts";
import { EntryExpiry } from "../src/entry-expiry.ts";
import { CommandProcessor } from "../src/commands.ts";
import { makeLogAndStore, shouldStoreEvent } from "../src/run-log.ts";
import { FAKE_ENV } from "./fakes.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";

const D = "2026-11-02";
const BRACKET = "stop 1.00 take 2.00";
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

// ---------------------------------------------------------------- the switch's words ----------------------------------------------------------------

test("answer 1: `capped on` is 0.2%; `capped on N%` from 0.05% to 1% (0.05 and 1 accepted, 0.04 and 1.01 refused); `capped off`; anything else refused", () => {
  assert.deepEqual(parseCapped(["on"]), { on: true, pct: 0.2 });
  assert.equal(CAPPED_DEFAULT_PCT, 0.2);
  assert.deepEqual(parseCapped(["off"]), { on: false });
  assert.deepEqual(parseCapped(["on", "0.05%"]), { on: true, pct: 0.05 });
  assert.deepEqual(parseCapped(["on", "1%"]), { on: true, pct: 1 });
  assert.deepEqual(parseCapped(["on", "0.3%"]), { on: true, pct: 0.3 });
  assert.deepEqual(parseCapped(["on", "0.04%"]), { error: "the cushion must be from 0.05% to 1% (got 0.04%)" });
  assert.deepEqual(parseCapped(["on", "1.01%"]), { error: "the cushion must be from 0.05% to 1% (got 1.01%)" });
  for (const bad of [[], ["on", "0.3"], ["on", "0.333%"], ["on", "1%", "now"], ["off", "now"], ["on", "-1%"], ["on", "1e0%"], ["maybe"], ["on", "%"]]) assert.ok("error" in parseCapped(bad), JSON.stringify(bad));
  assert.deepEqual(parseCommand("capped on"), { kind: "capped", on: true, pct: 0.2 });
  assert.deepEqual(parseCommand("Capped on 0.5%"), { kind: "capped", on: true, pct: 0.5 });
  assert.deepEqual(parseCommand("capped off"), { kind: "capped", on: false });
  assert.equal(parseCommand("capped on 2%").kind, "cappedInvalid");
});

// ---------------------------------------------------------------- the arithmetic and the ceiling ----------------------------------------------------------------

test("answer 1: the cushion is the larger of 1 cent and the signal times N percent, rounded UP to the cent; the limit is the signal plus the cushion, down to the cent", () => {
  // [signal, pct, cushion, limit]
  const cases: Array<[number, number, number, number]> = [
    [50, 0.2, 0.1, 50.1], // exact: no round-up from float noise (50 x 0.2 is 10.000000000000002 cents)
    [20, 0.2, 0.04, 20.04], // 20.04 x 100 is 2003.9999999999998: still 20.04
    [99.9, 0.2, 0.2, 100.1], // 19.98 cents up to 20
    [66.5312, 0.2, 0.14, 66.67], // 13.306 cents up to 14; 66.6712 down to the cent
    [3, 0.2, 0.01, 3.01], // 0.6 cents: the 1 cent minimum
    [3, 0.05, 0.01, 3.01],
    [170.3, 0.05, 0.09, 170.39], // 8.515 cents up to 9
    [17.63, 1, 0.17, 17.8], // 17.63 cents: up to 18 would be over 1%, so 17 (the hard ceiling)
    [10.01, 1, 0.1, 10.11], // 10.01 cents: up to 11 would be over 1%, so 10
    [10, 1, 0.1, 10.1], // exactly 1%
    [1, 0.05, 0.01, 1.01], // 1 cent is exactly 1% of 1 dollar
  ];
  for (const [s, p, c, l] of cases) {
    assert.ok(near(cappedCushion(s, p)!, c), `${s} ${p}: cushion ${cappedCushion(s, p)}`);
    assert.ok(near(cappedLimitPrice(s, p)!, l), `${s} ${p}: limit ${cappedLimitPrice(s, p)}`);
    const lim = cappedLimitPrice(s, p)!;
    assert.ok(lim > s && lim - s <= s * 0.01 + 1e-9, `${s} ${p}: within the 1% ceiling`);
    assert.ok(near(Math.round(lim * 100) / 100, lim), "whole cents");
  }
  // Under 1 dollar even 1 cent is over 1%: no capped price (the gate then refuses; it is never sent as a market buy).
  assert.equal(cappedLimitPrice(0.8, 0.2), null);
  assert.equal(cappedLimitPrice(0.99, 1), null);
  assert.equal(cappedLimitPrice(0, 0.2), null);
  assert.equal(cappedLimitPrice(Number.NaN, 0.2), null);
});

test("the hard 1% ceiling holds whatever is stored or sent: a stored 1.5 reads as off, a cushion over 1% gives no price, the gate and the client refuse a limit over 1%", () => {
  assert.equal(CAPPED_HARD_CEILING_PCT, 1);
  assert.equal(CAPPED_LIMIT_CEILING_FRACTION, CAPPED_HARD_CEILING_PCT / 100, "the client's copy of the ceiling agrees");
  const day = (v: string) => ({ phases: { [CAPPED_PHASE]: v } }) as unknown as DayRecord;
  assert.equal(storedCapped(day("on 0.20")), 0.2);
  assert.equal(storedCapped(day("on 1.00")), 1);
  assert.equal(storedCapped(day("on 1.50")), null);
  assert.equal(storedCapped(day("on 0.04")), null);
  assert.equal(storedCapped(day("off")), null);
  assert.equal(storedCapped(day("on")), null);
  assert.equal(cappedCushion(50, 1.5), null);
  assert.equal(cappedLimitPrice(50, 1.01), null);
  const sig = { price: 50, stopPrice: 49.5, takeProfitPrice: 51 };
  assert.match(cappedRefusal({ ...sig, limitPrice: 50.75, capped: { pct: 1.5 } }, 0.2)!, /cushion 1.5% is outside/);
  assert.match(cappedRefusal({ ...sig, limitPrice: 50.6, capped: { pct: 1 } }, 1)!, /not the signal price plus the cushion/);
  assert.equal(cappedRefusal({ ...sig, limitPrice: 50.5, capped: { pct: 1 } }, 1), null);
});

test("Alpaca's rule: the take-profit at least 1 cent above the limit and the stop at least 1 cent below it, on the prices as sent", () => {
  assert.equal(cappedExitsFit(50.1, 49.5, 51), true);
  assert.equal(cappedExitsFit(50.5, 49.5, 50.5), false, "take-profit equal to the limit");
  assert.equal(cappedExitsFit(50.5, 49.5, 50.501), true, "the take-profit is sent rounded up: 50.51");
  assert.equal(cappedExitsFit(50.1, 50.1, 51), false, "stop equal to the limit");
  assert.equal(cappedExitsFit(50.1, 50.099, 51), true, "the stop is sent rounded down: 50.09");
  // A bracket of stop 1% take 1% with `capped on 1%`: the strategy's take-profit (50.50 at 50) equals the limit (50.50): refused.
  assert.match(cappedRefusal({ price: 50, stopPrice: 49.5, takeProfitPrice: 50.5, limitPrice: 50.5, capped: { pct: 1 } }, 1)!, /^capped entry not sent: Alpaca needs the take-profit \(50\.50\) at least 1 cent above the limit price \(50\.50\) and the stop \(49\.50\) at least 1 cent below it$/);
});

test("answer 5 and the switch: capped entries apply only with the switch on, a bracket set, a normal day, outside an afternoon load window", () => {
  const base = { isTradingDay: true, openAt: new Date(`${D}T14:30:00Z`), closeAt: new Date(`${D}T21:00:00Z`) };
  const at = new Date(`${D}T18:10:00Z`);
  const d = (phases: Record<string, string>) => ({ ...base, phases }) as unknown as DayRecord;
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20", bracket: BRACKET }), at), 0.2);
  assert.equal(cappedAt(d({ bracket: BRACKET }), at), null, "off by default");
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "off", bracket: BRACKET }), at), null);
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20" }), at), null, "no bracket");
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20", bracket: "default" }), at), null, "`bracket default` after `capped on`");
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20", bracket: BRACKET, [LOAD_PHASE]: "on" }), at), null, "a load day");
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20", bracket: BRACKET, [LOAD_PHASE]: "ended" }), at), null, "a load day after `load off`");
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20", bracket: BRACKET, [LOAD_AFTERNOON_PHASE]: `${D}T18:00:00.000Z` }), at), null, "in the afternoon load window");
  assert.equal(cappedAt(d({ [CAPPED_PHASE]: "on 0.20", bracket: BRACKET, [LOAD_AFTERNOON_PHASE]: `${D}T18:00:00.000Z` }), new Date(`${D}T18:40:00Z`)), 0.2, "after the window: a normal afternoon again, as the bracket");
  assert.equal(cappedAt(null, at), null);
});

// ---------------------------------------------------------------- the client ----------------------------------------------------------------

function client() {
  const bodies: any[] = [];
  const impl = (async (_url: URL | string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ id: "o1", client_order_id: "x", symbol: "AAA", side: "buy", qty: "9", filled_qty: "0", status: "accepted", type: "limit", legs: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { bodies, c: new AlpacaTrading(loadSettings({ ...FAKE_ENV }), { fetchImpl: impl, retryDelayMs: 0 }) };
}

test("the client: a capped entry is the same limit bracket body, its limit price as computed; a capped limit over 1% or without a limit is refused before sending", async () => {
  const { bodies, c } = client();
  await c.submitEntry({ symbol: "AAA", qty: 9, stopPrice: 98.9, takeProfitPrice: 101.9, referencePrice: 99.9, clientOrderId: "cyrus-20261102-AAA-1", limitPrice: 100.1, capped: true });
  assert.deepEqual(bodies[0], { symbol: "AAA", qty: "9", side: "buy", type: "limit", limit_price: "100.10", time_in_force: "day", order_class: "bracket", stop_loss: { stop_price: "98.90" }, client_order_id: "cyrus-20261102-AAA-1", take_profit: { limit_price: "101.90" } });
  await c.submitEntry({ symbol: "AAA", qty: 5, stopPrice: 19.8, takeProfitPrice: 20.4, referencePrice: 20, clientOrderId: "cyrus-20261102-AAA-2", limitPrice: cappedLimitPrice(20, 0.2)!, capped: true });
  assert.equal(bodies[1].limit_price, "20.04", "the floor in the client keeps a cent-exact limit");
  const refused = async (e: any, re: RegExp) => assert.rejects(c.submitEntry(e), (err: any) => err instanceof AlpacaError && err.status === 0 && re.test(err.message));
  const e = { symbol: "AAA", qty: 9, stopPrice: 98.9, takeProfitPrice: 101.9, referencePrice: 99.9, clientOrderId: "cyrus-20261102-AAA-3", capped: true };
  await refused({ ...e, limitPrice: 100.91 }, /at most 1% above/);
  await refused({ ...e, limitPrice: 99.9 }, /above the reference price/);
  await refused(e, /needs a limit price/);
  await refused({ ...e, limitPrice: 101.9 }, /at most 1% above/);
  // Without `capped`, the load entry's 1 cent rule is unchanged.
  await refused({ ...e, capped: undefined, limitPrice: 100.1 }, /at most 1 cent above/);
  assert.equal(bodies.length, 2);
});

// ---------------------------------------------------------------- the gate ----------------------------------------------------------------

const NOW = new Date(`${D}T15:30:00Z`); // 10:30 New York
async function gateWorld(phases: Record<string, string>, over: { maxPositionUsd?: number } = {}) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const governor = new Governor(() => NOW.getTime());
  const view = new BrokerView(broker, () => NOW.getTime());
  await ensureDay({ store, broker, now: () => NOW } as any, D);
  const dd = (await store.getDay(D))!;
  await store.updateDay(D, { status: "approved", limits: { ...dd.limits, maxPositionUsd: over.maxPositionUsd ?? 1000 }, decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z", ...phases } });
  const sent: any[] = [];
  const events: Array<{ event: string; data: any }> = [];
  broker.calls.length = 0; // the setup's own reads are not the gate's
  const gate = new OrderGate({ broker, store, view, governor, now: () => NOW, say: async () => true, note: () => undefined, log: (event, data) => void events.push({ event, data }), onLimitEntrySent: (e) => void sent.push(e) });
  return { store, broker, governor, gate, sent, events };
}
// The strategy's own signal at a price with the day's bracket (1% / 2%) and the switch's cushion.
function cappedSignal(price: number, pct: number | null, takePct = 2): Signal {
  const day = { stopPct: 1, takePct };
  const s = new BusyPlaceholder(["AAA"], { normalExits: () => day, cappedEntry: (_t, p) => (pct === null ? null : { pct, limitPrice: cappedLimitPrice(p, pct) }) });
  const t0 = NOW.getTime() - 20_000;
  let sig: Signal | null = null;
  for (let i = 0; i < 12; i++) s.onTrade({ symbol: "AAA", price: price - 0.5, size: 1, time: new Date(t0 + i * 1000).toISOString() });
  sig = s.onTrade({ symbol: "AAA", price, size: 1, time: new Date(NOW.getTime() - 1000).toISOString() });
  return sig!;
}

test("answer 4 and sizing: the gate sends a limit bracket at the signal plus the cushion, exits from the signal price, sized at the limit price (9 shares at 100.10, not 10 at 99.90)", async () => {
  const w = await gateWorld({ bracket: BRACKET, [CAPPED_PHASE]: "on 0.20" });
  const plainSig = cappedSignal(99.9, null);
  const sig = cappedSignal(99.9, 0.2);
  assert.deepEqual([sig.stopPrice, sig.takeProfitPrice], [plainSig.stopPrice, plainSig.takeProfitPrice], "answer 4: the exits are the same as without the switch");
  assert.deepEqual([sig.stopPrice, sig.takeProfitPrice, sig.limitPrice, sig.capped], [98.9, 101.9, 100.1, { pct: 0.2 }]);
  const r = await w.gate.enter(sig);
  assert.equal(r.status, "sent", JSON.stringify(r));
  await w.gate.settled();
  const e = w.broker.calls.find((c) => c.fn === "submitEntry")!.args[0] as any;
  assert.deepEqual(e, { symbol: "AAA", qty: 9, stopPrice: 98.9, takeProfitPrice: 101.9, referencePrice: 99.9, clientOrderId: "cyrus-20261102-AAA-1", limitPrice: 100.1, capped: true });
  const row = (await w.store.listOrders(D))[0]!;
  assert.equal(row.referencePrice, 99.9, "the record keeps the signal price (the uncapped trail's check reads it)");
  assert.deepEqual(w.sent, [{ clientOrderId: "cyrus-20261102-AAA-1", alpacaOrderId: e && w.sent[0].alpacaOrderId, symbol: "AAA", qty: 9, capped: { limitPrice: 100.1, signalPrice: 99.9, pct: 0.2 } }]);
  // The same signal without the switch: a market bracket of 10 shares at the signal price.
  const m = await gateWorld({ bracket: BRACKET });
  assert.equal((await m.gate.enter(plainSig)).status, "sent");
  const me = m.broker.calls.find((c) => c.fn === "submitEntry")!.args[0] as any;
  assert.equal(me.qty, 10);
  assert.equal(me.limitPrice, undefined);
  assert.equal(m.sent.length, 0, "no wait for a market entry");
});

test("the gate refuses a capped signal it cannot trust, with a stored reason, before any request, the governor's slot or a record; it never sends it as a market buy", async () => {
  const cases: Array<{ name: string; phases: Record<string, string>; sig: () => Signal; re: RegExp }> = [
    { name: "switched off since the signal", phases: { bracket: BRACKET }, sig: () => cappedSignal(99.9, 0.2), re: /capped entries do not apply now/ },
    { name: "no bracket", phases: { [CAPPED_PHASE]: "on 0.20" }, sig: () => cappedSignal(99.9, 0.2), re: /capped entries do not apply now/ },
    { name: "a load day", phases: { bracket: BRACKET, [CAPPED_PHASE]: "on 0.20", [LOAD_PHASE]: "ended" }, sig: () => cappedSignal(99.9, 0.2), re: /capped entries do not apply now/ },
    { name: "a limit that is not the signal plus the cushion", phases: { bracket: BRACKET, [CAPPED_PHASE]: "on 0.20" }, sig: () => ({ ...cappedSignal(99.9, 0.2), limitPrice: 100.5 }), re: /not the signal price plus the cushion/ },
    { name: "no limit price (under 1 dollar)", phases: { bracket: BRACKET, [CAPPED_PHASE]: "on 0.20" }, sig: () => cappedSignal(0.8, 0.2), re: /even a 1 cent cushion is more than the 1% ceiling/ },
    { name: "a cushion over the ceiling", phases: { bracket: BRACKET, [CAPPED_PHASE]: "on 0.20" }, sig: () => ({ ...cappedSignal(99.9, 0.2), capped: { pct: 2 }, limitPrice: 101.9 }), re: /outside 0.05% to 1%/ },
    { name: "a bracket of stop 1% take 1% with `capped on 1%`", phases: { bracket: "stop 1.00 take 1.00", [CAPPED_PHASE]: "on 1.00" }, sig: () => cappedSignal(50, 1, 1), re: /Alpaca needs the take-profit \(50\.50\) at least 1 cent above the limit price \(50\.50\)/ },
    { name: "a capped signal marked as a load signal", phases: { bracket: BRACKET, [CAPPED_PHASE]: "on 0.20" }, sig: () => ({ ...cappedSignal(99.9, 0.2), load: true }), re: /never made in a load window/ },
  ];
  for (const c of cases) {
    const w = await gateWorld(c.phases);
    const r = await w.gate.enter(c.sig());
    assert.equal(r.status, "refused", c.name);
    assert.match((r as any).reason, c.re, c.name);
    assert.deepEqual(w.broker.calls.map((x) => x.fn), [], `${c.name}: no request at all`);
    assert.equal(w.governor.tradesInLastMinute(), 0, `${c.name}: no slot taken`);
    assert.equal((await w.store.listOrders(D)).length, 0, `${c.name}: no record`);
    const stored = await w.store.listRefusals(D);
    assert.equal(stored.length, 1, `${c.name}: the reason is stored`);
    assert.match(stored[0]!.reason, c.re);
  }
});

test("a market signal made just before `capped on` (no `capped` on it) still goes out as before; a load window's signal is untouched by the switch", async () => {
  const w = await gateWorld({ bracket: BRACKET, [CAPPED_PHASE]: "on 0.20" });
  assert.equal((await w.gate.enter(cappedSignal(99.9, null))).status, "sent");
  const e = w.broker.calls.find((c) => c.fn === "submitEntry")!.args[0] as any;
  assert.equal(e.limitPrice, undefined);
  assert.equal(e.capped, undefined);
  assert.equal(e.qty, 10);
});

test("answer 4 with the uncapped trail: the far take-profit (20%) is priced from the signal price as before, and the limit sits under it", () => {
  const s = new BusyPlaceholder(["AAA"], { normalExits: () => ({ stopPct: 1, takePct: 2 }), uncappedTake: () => 20, cappedEntry: (_t, p) => ({ pct: 0.2, limitPrice: cappedLimitPrice(p, 0.2) }) });
  const plain = new BusyPlaceholder(["AAA"], { normalExits: () => ({ stopPct: 1, takePct: 2 }), uncappedTake: () => 20 });
  const t0 = Date.parse(`${D}T15:00:00Z`);
  let a: Signal | null = null;
  let b: Signal | null = null;
  for (let i = 0; i < 13; i++) {
    const tr = { symbol: "AAA", price: i === 12 ? 50.4 : 50, size: 1, time: new Date(t0 + i * 1000).toISOString() };
    a = s.onTrade(tr);
    b = plain.onTrade(tr);
  }
  assert.deepEqual([a!.stopPrice, a!.takeProfitPrice], [b!.stopPrice, b!.takeProfitPrice]);
  assert.equal(a!.takeProfitPrice, 60.48);
  assert.equal(a!.limitPrice, 50.51);
  assert.equal(b!.limitPrice, undefined);
  assert.equal(b!.capped, undefined);
});

// ---------------------------------------------------------------- the 5 second wait (entry-expiry.ts) ----------------------------------------------------------------

function expiryWorld(o: { filled?: boolean; state?: { filledQty: number; final: boolean } | null; fail?: boolean; read?: (id: string) => Promise<{ filledQty: number; qty: number; status: string } | null> } = {}) {
  let t = 1_000_000;
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const cancels: string[] = [];
  const events: Array<{ event: string; data: any }> = [];
  const ex = new EntryExpiry({
    cancelOrder: async (id) => {
      cancels.push(id);
      if (o.fail) throw new Error("timeout (test)");
    },
    wasFilled: () => o.filled === true,
    fillState: () => o.state ?? null,
    ...(o.read ? { readOrder: o.read } : {}),
    setTimer: (fn, ms) => void timers.push({ fn, ms }),
    nowMs: () => t,
    log: (event, data) => void events.push({ event, data }),
  });
  const capped = { limitPrice: 100.1, signalPrice: 99.9, pct: 0.2 };
  return { ex, timers, cancels, events, capped, tick: (ms: number) => (t += ms), fire: async () => { for (const x of timers.splice(0)) x.fn(); await ex.settled(); } };
}

test("answer 2: a capped entry of several shares with no fill after 5 s is cancelled once (no retry); its outcome row says expired, with the limit and the cushion", async () => {
  const w = expiryWorld();
  w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
  assert.deepEqual(w.timers.map((x) => x.ms), [5_000]);
  w.tick(5_000);
  await w.fire();
  assert.deepEqual(w.cancels, ["a1"]);
  assert.ok(w.ex.cancelSentAt("c1") !== undefined);
  const row = w.events.find((e) => e.event === "capped_entry")!;
  // Group 2 of 2026-12-07 (logging only): `limitMinusSignal` added beside `cushion` (the same value).
  assert.deepEqual(row.data, { symbol: "AAA", clientOrderId: "c1", outcome: "expired", qty: 9, signalPrice: 99.9, limitPrice: 100.1, cushion: 0.2, limitMinusSignal: 0.2, cushionPct: 0.2, msToFill: null });
  // A failed cancel is not retried: one try, the row says so, and the entry is left to the order sync and the close-out.
  const f = expiryWorld({ fail: true });
  f.ex.schedule({ clientOrderId: "c2", alpacaOrderId: "a2", symbol: "AAA", qty: 9, capped: f.capped }, CAPPED_WAIT_MS);
  await f.fire();
  assert.deepEqual(f.cancels, ["a2"]);
  assert.equal(f.timers.length, 0, "no second timer: no retry");
  assert.equal(f.events.find((e) => e.event === "capped_entry")!.data.outcome, "cancel_failed");
});

test("answer 3: a capped entry partly filled at its time limit is NOT cancelled; `capped_partial_at_limit` with the filled and total quantity", async () => {
  const w = expiryWorld({ filled: true, state: { filledQty: 4, final: false } });
  w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 10, capped: w.capped }, CAPPED_WAIT_MS);
  w.tick(300);
  w.ex.noteEntryFill("c1", 4);
  w.tick(4_700);
  await w.fire();
  assert.deepEqual(w.cancels, [], "not cancelled");
  assert.equal(w.ex.cancelSentAt("c1"), undefined);
  assert.deepEqual(w.events.find((e) => e.event === "capped_partial_at_limit")!.data, { symbol: "AAA", clientOrderId: "c1", filledQty: 4, qty: 10, limitPrice: 100.1, signalPrice: 99.9 });
  assert.equal(w.events.find((e) => e.event === "capped_entry")!.data.outcome, "partial_at_limit");
});

test("the outcome rows: filled at once (within 1 s of acceptance), filled within the limit, and crossed (a fill after the cancel was sent)", async () => {
  const a = expiryWorld({ filled: true, state: { filledQty: 9, final: true } });
  a.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: a.capped }, CAPPED_WAIT_MS);
  a.tick(400);
  a.ex.noteEntryFill("c1", 9);
  await a.fire();
  assert.deepEqual(a.cancels, []);
  assert.deepEqual([a.events.at(-1)!.data.outcome, a.events.at(-1)!.data.msToFill], ["filled_at_once", 400]);
  const b = expiryWorld({ filled: true, state: { filledQty: 9, final: true } });
  b.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: b.capped }, CAPPED_WAIT_MS);
  b.tick(2_500);
  b.ex.noteEntryFill("c1", 9);
  await b.fire();
  assert.deepEqual([b.events.at(-1)!.data.outcome, b.events.at(-1)!.data.msToFill], ["filled_within_limit", 2_500]);
  const c = expiryWorld();
  c.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: c.capped }, CAPPED_WAIT_MS);
  c.tick(5_000);
  await c.fire();
  c.tick(150);
  c.ex.noteEntryFill("c1", 9);
  assert.deepEqual(c.events.filter((e) => e.event === "capped_entry").map((e) => e.data.outcome), ["expired", "crossed"]);
  assert.equal(c.events.at(-1)!.data.msFromCancel, 150);
  assert.equal(c.events.at(-1)!.data.filledQty, 9);
});

test("load entries keep their rule: only 1 share is scheduled, and no capped row is ever written for them", async () => {
  const w = expiryWorld();
  w.ex.schedule({ clientOrderId: "l1", alpacaOrderId: "a1", symbol: "AAA", qty: 2 }, 5_000);
  assert.equal(w.timers.length, 0);
  w.ex.schedule({ clientOrderId: "l2", alpacaOrderId: "a2", symbol: "AAA", qty: 1 }, 5_000);
  await w.fire();
  assert.deepEqual(w.cancels, ["a2"]);
  assert.ok(!w.events.some((e) => e.event.startsWith("capped")));
  assert.deepEqual(w.ex.counts, { scheduled: 1, cancelled: 1, filledFirst: 0, failed: 0 }, "the stored counts keep their shape");
  w.ex.noteEntryFill("l2", 1);
  assert.ok(!w.events.some((e) => e.event.startsWith("capped")));
});

// ---------------------------------------------------------------- the commands ----------------------------------------------------------------

const full = (date: string, close = "16:00") => ({ date, open: "09:30", close });
async function cmdWorld(nowIso: string, calendar: Array<{ date: string; open: string; close: string }>, records: string[]) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = calendar;
  const bot = new FakeBot();
  let now = new Date(nowIso);
  const events: Array<{ event: string; data: any }> = [];
  const written: DayRecord[] = [];
  for (const r of records) await ensureDay({ store, broker }, r);
  const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: (event, data) => void events.push({ event, data }), dayWritten: (d) => void written.push(d) });
  await proc.poll();
  const send = async (text: string) => {
    bot.say(text, now);
    await proc.poll();
    return bot.last();
  };
  return { store, broker, bot, events, written, send, setNow: (iso: string) => (now = new Date(iso)) };
}
const cappedOf = async (store: MemoryStore, date: string) => (await store.getDay(date))?.phases[CAPPED_PHASE];

test("answer 6, in session: `capped on` is stored for today only, the strategy's copy is updated at once, one `capped_switch` row; `capped on 0.5%` changes it; `capped off` clears it", async () => {
  const w = await cmdWorld(`${D}T15:00:00Z`, [full(D), full("2026-11-03")], [D, "2026-11-03"]); // 9:00 AM CT
  await setPhase(w.store, D, "bracket", BRACKET);
  // (Michael's messaging fix of 2026-12-17: the reply is the day's summary; the full words, still made by cappedReply, are in `help capped`.)
  const before = (await w.store.getDay(D))!;
  const at = new Date(`${D}T15:00:00Z`);
  const replyToday = await w.send("capped on");
  assert.ok(replyToday.length < 2000, `the reply fits one Discord message: ${replyToday.length}`);
  assert.match(replyToday, /^\*\*Monday 2026-11-02: set \(pending\)\*\*\n/);
  assert.ok(replyToday.includes("\n- Capped entries: on, cushion 0.2%, 5 s\n"), replyToday);
  assert.equal(cappedReply({ on: true, pct: 0.2 }, before, D, null, at), "Capped entries on for today, Monday 2026-11-02, cushion 0.2%: from now on each new entry is a limit buy priced 0.2% above its signal price (the cushion rounded up to the cent, at least 1 cent; the limit price rounded down to the cent, never more than 1% above the signal price), cancelled if nothing has filled 5 seconds after Alpaca accepts it. One partly filled by then, or filling in part as that cancel lands, has its rest cancelled and its bought shares kept with a fresh stop at the entry's stop price (an exit pair with `pair on`) once Alpaca shows both exits cancelled, else sold. With the stop flag on or not read, one partly filled keeps working and a part fill across the cancel is sold; a whole fill across it is always sold. The stop and take-profit stay priced from the signal price. For today only: off again at the start of the next trading day, or with `capped off`. `capped on 0.3%` sets another cushion, from 0.05% to 1%.");
  assert.equal(await cappedOf(w.store, D), "on 0.20");
  assert.equal(await cappedOf(w.store, "2026-11-03"), undefined, "the next day is not touched");
  assert.equal(w.written.at(-1)!.phases[CAPPED_PHASE], "on 0.20", "the worker's copy of the day is updated at once");
  assert.deepEqual(w.events.at(-1), { event: "capped_switch", data: { date: D, on: true, pct: 0.2, was: null } });
  assert.ok((await w.send("capped on 0.5%")).includes("\n- Capped entries: on, cushion 0.5%, 5 s\n"));
  assert.match(cappedReply({ on: true, pct: 0.5 }, before, D, 0.2, at), /^Capped entries on for today, Monday 2026-11-02 \(the cushion was 0\.2%\), cushion 0\.5%: /);
  assert.equal(await cappedOf(w.store, D), "on 0.50");
  assert.ok((await w.send("capped on 0.5%")).includes("\n- Capped entries: on, cushion 0.5%, 5 s\n"));
  assert.match(cappedReply({ on: true, pct: 0.5 }, before, D, 0.5, at), /\(they were already on\)/);
  assert.ok((await w.send("capped off")).includes("\n- Capped entries: off\n"));
  assert.equal(cappedReply({ on: false }, before, D, 0.5, at), "Capped entries off for today, Monday 2026-11-02: new entries are market buys again. A capped entry already working keeps its 5 second limit.");
  assert.equal(await cappedOf(w.store, D), "off");
  assert.deepEqual(w.events.at(-1), { event: "capped_switch", data: { date: D, on: false, was: 0.5 } });
  assert.ok((await w.send("capped off")).includes("\n- Capped entries: off\n"));
  assert.match(cappedReply({ on: false }, before, D, null, at), /; they were not on: /);
  assert.equal(await w.send("capped on 0.04%"), "**Refused** `capped on 0.04%`: Not changed: the cushion must be from 0.05% to 1% (got 0.04%).");
  assert.equal(await w.send("capped on 1.01%"), "**Refused** `capped on 1.01%`: Not changed: the cushion must be from 0.05% to 1% (got 1.01%).");
  assert.equal(await cappedOf(w.store, D), "off");
  for (const t of w.bot.posts.map((p) => p.text)) assert.doesNotMatch(t, /[–—]/, t);
});

test("answer 5 and the load rules: `capped on` is refused on a day with no bracket, on a load day and in an afternoon load window; nothing stored, one `capped_not_stored` row", async () => {
  const w = await cmdWorld(`${D}T15:00:00Z`, [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  assert.match(await w.send("capped on"), /^\*\*Refused\*\* `capped on`: Capped entries not switched on: no `bracket stop X% take Y%` is set for today, and capped entries need it \(with the default take-profit of 0\.25% there is little room above the limit price\)/);
  assert.equal(await cappedOf(w.store, D), undefined);
  assert.deepEqual(w.events.at(-1)!.event, "capped_not_stored");
  assert.equal(w.events.at(-1)!.data.reason, "refused");
  await setPhase(w.store, D, "bracket", BRACKET);
  await setPhase(w.store, D, LOAD_PHASE, "on");
  assert.equal(await w.send("capped on 0.3%"), "**Refused** `capped on 0.3%`: Capped entries not switched on: it is a load day, and capped entries are for normal days only.");
  assert.equal(await cappedOf(w.store, D), undefined);
  await setPhase(w.store, D, LOAD_PHASE, "off");
  await setPhase(w.store, D, LOAD_AFTERNOON_PHASE, `${D}T18:00:00.000Z`);
  w.setNow(`${D}T18:10:00Z`);
  assert.match(await w.send("capped on"), /^\*\*Refused\*\* `capped on`: Capped entries not switched on: the afternoon load window is on/);
  assert.equal(await cappedOf(w.store, D), undefined);
  w.setNow(`${D}T18:40:00Z`); // after the window
  assert.ok((await w.send("capped on")).includes("\n- Capped entries: on, cushion 0.2%, 5 s\n"));
  assert.equal(await cappedOf(w.store, D), "on 0.20");
});

test("answer 6, after the close: stored for the next trading day exactly as `pair on` (reply names the day; `nextTradingDay` and `sentOn`); none of it touches the closed day", async () => {
  const w = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full("2026-11-03")], [D, "2026-11-03"]); // 4:00 PM CT Monday
  await setPhase(w.store, "2026-11-03", "bracket", BRACKET);
  const replyNext = await w.send("capped on");
  assert.ok(replyNext.length < 2000, `the reply fits one Discord message: ${replyNext.length}`);
  // (Michael's messaging fix of 2026-12-17: the reply is Tuesday's summary; the full words, still made by cappedNextReply, are in `help capped`.)
  assert.match(replyNext, /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n/);
  assert.ok(replyNext.includes("\n- Capped entries: on, cushion 0.2%, 5 s\n"), replyNext);
  const tueOpen = new Date("2026-11-03T14:30:00Z");
  const why = "Monday 2026-11-02's session has closed";
  assert.equal(cappedNextReply({ on: true, pct: 0.2 }, "2026-11-03", tueOpen, why, null, 2), "Capped entries on (cushion 0.2%) stored for Tuesday 2026-11-03, the next trading day (its session opens at 8:30 AM CT), because Monday 2026-11-02's session has closed. That day, each new entry is a limit buy priced 0.2% above its signal price (the cushion rounded up to the cent, at least 1 cent; the limit price rounded down to the cent, never more than 1% above the signal price), cancelled if nothing has filled 5 seconds after Alpaca accepts it. One partly filled by then, or filling in part as that cancel lands, has its rest cancelled and its bought shares kept with a fresh stop at the entry's stop price (an exit pair with `pair on`) once Alpaca shows both exits cancelled, else sold. With the stop flag on or not read, one partly filled keeps working and a part fill across the cancel is sold; a whole fill across it is always sold. The stop and take-profit stay priced from the signal price. For that day only: off again at the start of the trading day after it, or with `capped off`. `capped on 0.3%` sets another cushion, from 0.05% to 1%.");
  assert.equal(await cappedOf(w.store, "2026-11-03"), "on 0.20");
  assert.equal(await cappedOf(w.store, D), undefined);
  assert.deepEqual(w.events.at(-1), { event: "capped_switch", data: { date: "2026-11-03", on: true, pct: 0.2, was: null, sentOn: D, nextTradingDay: true } });
  assert.ok((await w.send("capped on 0.3%")).includes("\n- Capped entries: on, cushion 0.3%, 5 s\n"));
  assert.match(cappedNextReply({ on: true, pct: 0.3 }, "2026-11-03", tueOpen, why, 0.2, 2), /; the cushion stored for that day was 0\.2%\. That day,/);
  assert.ok((await w.send("capped off")).includes("\n- Capped entries: off\n"));
  assert.equal(cappedNextReply({ on: false }, "2026-11-03", tueOpen, why, 0.3), "Capped entries off stored for Tuesday 2026-11-03, the next trading day (its session opens at 8:30 AM CT), because Monday 2026-11-02's session has closed; the `capped on` stored for that day is cleared. That day, entries are market buys.");
  assert.equal(await cappedOf(w.store, "2026-11-03"), "off");
  // The next day a load day, or with no bracket: refused, nothing stored.
  await setPhase(w.store, "2026-11-03", LOAD_PHASE, "on");
  assert.equal(await w.send("capped on"), "**Refused** `capped on`: Nothing was stored: `capped on` is for Tuesday 2026-11-03, the next trading day (Monday 2026-11-02's session has closed), and it is a load day, and capped entries are for normal days only.");
  assert.equal(await cappedOf(w.store, "2026-11-03"), "off");
  await setPhase(w.store, "2026-11-03", LOAD_PHASE, "off");
  await setPhase(w.store, "2026-11-03", "bracket", "default");
  assert.match(await w.send("capped on"), /^\*\*Refused\*\* `capped on`: Nothing was stored: `capped on` is for Tuesday 2026-11-03, the next trading day \(Monday 2026-11-02's session has closed\), and no `bracket stop X% take Y%` is set for that day/);
  assert.deepEqual({ event: w.events.at(-1)!.event, reason: w.events.at(-1)!.data.reason, date: w.events.at(-1)!.data.date, sentOn: w.events.at(-1)!.data.sentOn }, { event: "capped_not_stored", reason: "refused", date: "2026-11-03", sentOn: D });
  for (const t of w.bot.posts.map((p) => p.text)) assert.doesNotMatch(t, /[–—]|today/i, t);
});

test("after the close with the next day's record not made yet, the calendar failing, or the record saying no session: nothing stored, the reason said and logged", async () => {
  const w = await cmdWorld("2026-11-02T21:05:00Z", [full(D), full("2026-11-03")], [D]); // 3:05 PM CT, before the evening post
  assert.equal(await w.send("capped on"), "**Refused** `capped on`: Nothing was stored: Monday 2026-11-02's session has closed, so `capped on` is for the next trading day, Tuesday 2026-11-03, and there is no limits request for that day yet. I post it after the market closes; send `capped on` again after that post.");
  assert.deepEqual(w.events.at(-1), { event: "capped_not_stored", data: { sentOn: D, on: true, pct: 0.2, reason: "no_record", date: "2026-11-03" } });
  const c = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full("2026-11-03")], [D, "2026-11-03"]); // a fresh finder (it keeps what it read)
  c.broker.failOn.add("getCalendar");
  assert.match(await c.send("capped on 0.5%"), /^\*\*Refused\*\* `capped on 0\.5%`: Nothing was stored: Monday 2026-11-02's session has closed, so `capped on 0\.5%` is for the next trading day, and I cannot read that day from Alpaca's calendar\./);
  assert.equal(c.events.at(-1)!.data.reason, "calendar");
  assert.equal(await cappedOf(c.store, "2026-11-03"), undefined);
  const n = await cmdWorld("2026-11-02T22:00:00Z", [full(D)], [D, "2026-11-03"]); // 11-03 recorded as not a trading day
  n.broker.calendar = [full(D), full("2026-11-03")];
  assert.match(await n.send("capped off"), /^\*\*Refused\*\* `capped off`: Nothing was stored: Monday 2026-11-02's session has closed, so `capped off` is for the next trading day, Tuesday 2026-11-03, and my record of that day says it is not a trading day\./);
  assert.equal(n.events.at(-1)!.data.reason, "not_trading_day");
});

test("a weekend `capped on` goes to Monday; a several-line evening message with the bracket first stores both for the next day", async () => {
  const w = await cmdWorld("2026-11-07T16:00:00Z", [full("2026-11-06"), full("2026-11-09")], ["2026-11-06", "2026-11-07", "2026-11-09"]); // Saturday
  await setPhase(w.store, "2026-11-09", "bracket", BRACKET);
  const sat = await w.send("capped on");
  assert.match(sat, /^\*\*Monday 2026-11-09: set \(pending\)\*\*\n/);
  assert.ok(sat.includes("\n- Capped entries: on, cushion 0.2%, 5 s\n"), sat);
  assert.match(cappedNextReply({ on: true, pct: 0.2 }, "2026-11-09", new Date("2026-11-09T14:30:00Z"), "Saturday 2026-11-07 (the date now in New York) is not a trading day", null, 2), /^Capped entries on \(cushion 0\.2%\) stored for Monday 2026-11-09, the next trading day \(its session opens at 8:30 AM CT\), because Saturday 2026-11-07 \(the date now in New York\) is not a trading day\./);
  assert.equal(await cappedOf(w.store, "2026-11-09"), "on 0.20");
  const e = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  await setPhase(e.store, "2026-11-03", "request", "2026-11-02T21:10:00.000Z");
  const reply = await e.send("approve\nbracket stop 1% take 2%\ncapped on 0.3%");
  const tue = (await e.store.getDay("2026-11-03"))!;
  assert.equal(tue.status, "approved");
  assert.equal(storedCapped(tue), 0.3);
  // (Round 2 of item d of 2026-12-07: the longer `capped on` reply puts this several-line reply over the 1,800 characters the command
  // processor keeps in one post, so it comes in two posts; the line is looked for in every post of the reply.)
  assert.ok(e.bot.posts.filter((p) => p.channel === "commands").every((p) => p.text.length < 2000), "each post fits one Discord message");
  const all = e.bot.posts.filter((p) => p.channel === "commands").map((p) => p.text).join("\n");
  // (Michael's messaging fix of 2026-12-17: one reply, Tuesday's summary, its capped line naming the cushion.)
  assert.match(all, /^\*\*Tuesday 2026-11-03: set \(approved\)\*\*\n/);
  assert.ok(all.includes("\n- Capped entries: on, cushion 0.3%, 5 s\n"), reply);
});

// ---------------------------------------------------------------- where the switch is shown ----------------------------------------------------------------

test("shown in status, the morning line and the Armed line, the way trail is; nothing when it is off", async () => {
  const w = await cmdWorld(`${D}T15:00:00Z`, [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  await w.store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true } });
  await setPhase(w.store, D, "bracket", BRACKET);
  const off = await w.send("status");
  // The wording of 2026-12-06 (group 2's round 3 note 8, and round 1 note 1 of 2026-12-06): never set, the plain line as before; after
  // `capped off` (the stored switch "off"), "off" is said of new entries, with what happens to a capped entry already sent.
  assert.ok(off.includes("\nCapped entries today: off\n") || off.endsWith("\nCapped entries today: off"), off);
  assert.ok(!off.includes("off for new entries"), off);
  // (Michael's answer of 2026-12-14, before 8:47 AM CT: the status line trimmed; the `capped on` reply keeps the full words.)
  const offLine = "\nCapped entries today: off for new entries (any already sent follow the capped rules)";
  await w.send("capped on");
  const on = await w.send("status");
  assert.ok(on.includes("\nCapped entries today: on, cushion 0.2%, 5 second limit, not in a load window"), on);
  assert.ok(!on.includes("off for new entries"), on);
  await w.send("capped off");
  const offAgain = await w.send("status");
  assert.ok(offAgain.includes(offLine), offAgain);
  assert.ok(offAgain.length < 2000, `the status reply fits one Discord message: ${offAgain.length}`);
  await w.send("capped on");
  const day = (await w.store.getDay(D))!;
  assert.match(formatMorningLine(day), /\n- Bracket: stop 1%, take-profit 2%\n[\s\S]*\n- Capped entries: [^\n]*0\.2%[^\n]*\n[\s\S]*\n- Armed at/);
  assert.match(armedLine(day, 1, 20000), /\n- Bracket: stop 1%, take-profit 2%\n- Capped entries: cushion 0\.2%$/);
  // Off, a load day, or no bracket: no suffix; status says why it is not used.
  const plain = { ...day, phases: { ...day.phases, [CAPPED_PHASE]: "off" } } as DayRecord;
  assert.equal(cappedSuffix(plain), "");
  assert.ok(formatMorningLine(plain).includes("\n- Capped entries: off\n"));
  assert.ok(!/capped/i.test(armedLine(plain, 1, 20000)));
  assert.equal(cappedStatusLine(plain), offLine.slice(1), "stored off: the line for new entries");
  const noCapped: Record<string, string> = { ...day.phases };
  delete noCapped[CAPPED_PHASE];
  assert.equal(cappedStatusLine({ ...day, phases: noCapped } as DayRecord), "Capped entries today: off", "never set: the plain line");
  const load = { ...day, phases: { ...day.phases, [LOAD_PHASE]: "on" } } as DayRecord;
  assert.equal(cappedSuffix(load), "");
  assert.match(cappedStatusLine(load), /but NOT used: a load day/);
  const nob = { ...day, phases: { ...day.phases, bracket: "default" } } as DayRecord;
  assert.equal(cappedSuffix(nob), "");
  assert.match(cappedStatusLine(nob), /but NOT used: no bracket is set for today/);
  // The next session's line names a switch stored for it, as for exit pairs.
  w.setNow("2026-11-02T22:00:00Z");
  await setPhase(w.store, "2026-11-03", "bracket", BRACKET);
  await w.send("capped on 0.5%");
  const evening = await w.send("status");
  assert.match(evening, /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending, capped entries on \(cushion 0\.5%\)\n/, evening);
});

test("the run log stores the four new rows (through the real makeLogAndStore), so the reviews can read them from the events table", async () => {
  for (const event of ["capped_switch", "capped_not_stored", "capped_entry", "capped_partial_at_limit"]) assert.equal(shouldStoreEvent("info", event), true, event);
  const store = new MemoryStore();
  const log = makeLogAndStore(() => undefined, store, (s) => s);
  log("info", "capped_entry", { symbol: "AAA", outcome: "expired" });
  log("info", "capped_partial_at_limit", { symbol: "AAA", filledQty: 4, qty: 10 });
  await new Promise((r) => setImmediate(r));
  const rows = (store as any).events as Array<{ event: string }>;
  assert.deepEqual(rows.map((r) => r.event), ["capped_entry", "capped_partial_at_limit"]);
});
