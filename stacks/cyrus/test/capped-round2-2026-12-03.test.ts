// Capped entries, round 2 of the reviews (2026-12-03, evening). Michael's decisions, word for word in the C2 log:
//   about 5:20 PM: "2. bracket default after capped on: keep it turning capped entries off for the day, and its reply says so in words
//   ("capped entries are off for today; they need a bracket"). 3. capped on with a cushion at or above the day's take-profit distance:
//   refuse it, with the reason and the largest cushion that would work. Do not accept a setting that refuses every entry."
//   about 5:45 PM, his chosen options: 1. "Yes, build it" (read the one order once before the 5 s cancel; shares filled or no answer: no
//   cancel); 2. "Yes, add the check" (the gate refuses a cushion that is not the day's); 3. "Really off, both" (`bracket default` and
//   `load on` after `capped on` set the switch to off); 4. "Bracket set, capped off" (a bracket too small for the cushion is accepted and
//   capped entries are switched off).
// And the review findings: G2-1 (a fill seen before the entry was scheduled), G2-3 and the wording notes, the load summary's counts, the stop
// reply's clause (group 1 note), and the reply branches (a lapsed day, before the open, 11:00 PM CT). Every test ends on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPPED_PHASE, CAPPED_TAKE_MARGIN_PCT, CAPPED_WAIT_MS, cappedLimitPrice, cappedReply, cappedSwitchedOffWords, cappedTakeRoom } from "../src/capped.ts";
import { AlpacaError, AlpacaTrading } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import { OrderGate } from "../src/gate.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { MemoryStore, setPhase } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { LOAD_PHASE } from "../src/load-mode.ts";
import { BusyPlaceholder, type Signal } from "../src/strategy.ts";
import { EntryExpiry } from "../src/entry-expiry.ts";
import { CommandProcessor } from "../src/commands.ts";
import { READ_ONCE } from "../src/worker.ts";
import { inRequestScope } from "../src/request-scope.ts";
import { FAKE_ENV } from "./fakes.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";

const D = "2026-11-02";
const T = "2026-11-03";

// ---------------------------------------------------------------- the room under the take-profit (item 3) ----------------------------------------------------------------

test("item 3: the margin is one step of the grid (0.05 points); a cushion at or above the take-profit minus it is too large, and the largest that passes is named", () => {
  assert.equal(CAPPED_TAKE_MARGIN_PCT, 0.05);
  assert.deepEqual(cappedTakeRoom(1, 1), { largest: 0.9 });
  assert.deepEqual(cappedTakeRoom(0.95, 1), { largest: 0.9 });
  assert.equal(cappedTakeRoom(0.9, 1), null);
  assert.equal(cappedTakeRoom(0.93, 1), null);
  assert.deepEqual(cappedTakeRoom(1, 1.05), { largest: 0.95 });
  assert.equal(cappedTakeRoom(1, 1.1), null);
  assert.equal(cappedTakeRoom(1, 2), null);
  assert.equal(cappedTakeRoom(0.2, 1), null);
  // A take-profit too small for even the smallest cushion (not reachable with today's bracket range, from 1%): none named.
  assert.deepEqual(cappedTakeRoom(0.05, 0.1), { largest: null });
});

// ---------------------------------------------------------------- the commands ----------------------------------------------------------------

const full = (date: string, close = "16:00") => ({ date, open: "09:30", close });
async function cmdWorld(nowIso: string, records: string[] = [D, T]) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [full(D), full(T)];
  const bot = new FakeBot();
  let now = new Date(nowIso);
  const events: Array<{ event: string; data: any }> = [];
  for (const r of records) await ensureDay({ store, broker }, r);
  if (records.includes(T)) await setPhase(store, T, "request", "2026-11-02T21:10:00.000Z"); // the evening post, before the commands
  const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: (event, data) => void events.push({ event, data }), dayWritten: () => undefined });
  await proc.poll();
  const send = async (text: string) => {
    bot.say(text, now);
    await proc.poll();
    return bot.last().split("\n\n**")[0]!; // the reply, without the limits list some commands add after it
  };
  return { store, broker, bot, events, send, setNow: (iso: string) => (now = new Date(iso)) };
}
const cappedOf = async (store: MemoryStore, date: string) => (await store.getDay(date))?.phases[CAPPED_PHASE];
const EVENING = "2026-11-02T22:00:00Z"; // Monday 4:00 PM CT: commands go to Tuesday 2026-11-03
const SESSION = `${D}T15:00:00Z`; // Monday 9:00 AM CT, in the session

test("item 3, `capped on` after the bracket: a 1% cushion with a 1% take-profit is refused for that day, naming 0.9%; `capped on 0.9%` is accepted", async () => {
  const w = await cmdWorld(EVENING);
  await setPhase(w.store, T, "bracket", "stop 1.00 take 1.00");
  assert.equal(await w.send("capped on 1%"), "**Refused** `capped on 1%`: Nothing was stored: `capped on 1%` is for Tuesday 2026-11-03, the next trading day (Monday 2026-11-02's session has closed), and a 1% cushion leaves no room under the 1% take-profit set for that day (Alpaca needs the take-profit above the limit price). The largest cushion that works is 0.94% (below the take-profit less 0.05 points, at most two decimals), or 0.9% in steps of 0.05%: send `capped on 0.9%`. Cheap stocks may still be refused because of rounding to the cent.");
  assert.equal(await cappedOf(w.store, T), undefined);
  assert.deepEqual([w.events.at(-1)!.event, w.events.at(-1)!.data.reason], ["capped_not_stored", "refused"]);
  assert.match(await w.send("capped on 0.95%"), /a 0\.95% cushion leaves too little room under the 1% take-profit/);
  // (Michael's messaging fix of 2026-12-17: an accepted `capped on` replies with that day's summary.)
  const ok9 = await w.send("capped on 0.9%");
  assert.match(ok9, /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n/);
  assert.ok(ok9.includes("\n- Capped entries: on, cushion 0.9%, 5 s\n"), ok9);
  assert.equal(await cappedOf(w.store, T), "on 0.90");
  // The wording of 2026-12-06 (group 2's round 3 note 6): the largest cushion the words name, 0.94%, is accepted too.
  const ok94 = await w.send("capped on 0.94%");
  assert.match(ok94, /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n/);
  assert.ok(ok94.includes("\n- Capped entries: on, cushion 0.94%, 5 s\n"), ok94);
  assert.equal(await cappedOf(w.store, T), "on 0.94");
});

test("item 3 in the session: the refusal says \"today\"", async () => {
  const w = await cmdWorld(SESSION);
  await setPhase(w.store, D, "bracket", "stop 1.00 take 1.00");
  assert.equal(await w.send("capped on 1%"), "**Refused** `capped on 1%`: Capped entries not switched on: a 1% cushion leaves no room under the 1% take-profit set for today (Alpaca needs the take-profit above the limit price). The largest cushion that works is 0.94% (below the take-profit less 0.05 points, at most two decimals), or 0.9% in steps of 0.05%: send `capped on 0.9%`. Cheap stocks may still be refused because of rounding to the cent.");
  assert.equal(await cappedOf(w.store, D), undefined);
});

test("choice 4, the bracket after `capped on`: a take-profit too small for the cushion is accepted and capped entries are switched off for that day, the reply naming the largest cushion; one `capped_switch` row", async () => {
  const w = await cmdWorld(EVENING);
  await setPhase(w.store, T, "bracket", "stop 1.00 take 2.00");
  await w.send("capped on 1%");
  assert.equal(await cappedOf(w.store, T), "on 1.00");
  // (Michael's messaging fix of 2026-12-17: the summary, then the switch-off kept whole as a marked warning.)
  const small = await w.send("bracket stop 1% take 1%");
  assert.match(small, /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n/);
  assert.ok(small.includes("\n- Bracket: stop 1%, take-profit 1%\n") && small.includes("\n- Capped entries: off\n"), small);
  assert.ok(small.endsWith("\n**Warning** `bracket stop 1% take 1%`: Capped entries are off for Tuesday 2026-11-03: a 1% cushion leaves no room under the 1% take-profit set for that day (Alpaca needs the take-profit above the limit price). The largest cushion that works is 0.94% (below the take-profit less 0.05 points, at most two decimals), or 0.9% in steps of 0.05%: send `capped on 0.9%`. Cheap stocks may still be refused because of rounding to the cent."), small);
  assert.equal((await w.store.getDay(T))!.phases.bracket, "stop 1.00 take 1.00", "the bracket is set");
  assert.equal(await cappedOf(w.store, T), "off");
  assert.deepEqual(w.events.filter((e) => e.event === "capped_switch").at(-1)!.data, { date: T, on: false, was: 1, by: "bracket", sentOn: D, nextTradingDay: true });
  // A later, wider bracket does not bring capped entries back: only `capped on` does.
  const wide = await w.send("bracket stop 1% take 2%");
  assert.ok(wide.includes("\n- Bracket: stop 1%, take-profit 2%\n") && wide.includes("\n- Capped entries: off\n") && !wide.includes("**Warning**"), wide);
  assert.equal(await cappedOf(w.store, T), "off");
  // A bracket that leaves room keeps the switch as it is.
  await w.send("capped on 0.5%");
  const room = await w.send("bracket stop 1% take 1%");
  assert.ok(room.includes("\n- Bracket: stop 1%, take-profit 1%\n") && room.includes("\n- Capped entries: on, cushion 0.5%, 5 s\n") && !room.includes("**Warning**"), room);
  assert.equal(await cappedOf(w.store, T), "on 0.50");
});

test("choice 4 in one evening message: the bracket, `capped on 1%`, then a smaller bracket: the last line switches capped entries off", async () => {
  const w = await cmdWorld(EVENING);
  await w.send("bracket stop 1% take 2%\ncapped on 1%\nbracket stop 1% take 1%");
  const reply = w.bot.posts.map((p) => p.text).join("\n"); // every post of the several-line reply
  assert.equal(await cappedOf(w.store, T), "off");
  assert.ok(reply.includes("Capped entries are off for Tuesday 2026-11-03: a 1% cushion leaves no room"), reply);
});

test("choice 3: `bracket default` after `capped on` sets the switch to off for that day, says so, one `capped_switch` row; a later `bracket stop` does not bring capped entries back", async () => {
  const w = await cmdWorld(EVENING);
  await setPhase(w.store, T, "bracket", "stop 1.00 take 2.00");
  await w.send("capped on");
  // (Michael's messaging fix of 2026-12-17: the summary, then the switch-off as a marked warning.)
  const def = await w.send("bracket default");
  assert.ok(def.startsWith("**Tuesday 2026-11-03: set (pending)**\n") && def.includes("\n- Bracket: default (stop 0.4%, take-profit 0.25%)\n") && def.includes("\n- Capped entries: off\n"), def);
  assert.ok(def.endsWith("\n**Warning** `bracket default`: Capped entries are off for Tuesday 2026-11-03: they need a bracket."), def);
  assert.equal(await cappedOf(w.store, T), "off");
  assert.deepEqual(w.events.filter((e) => e.event === "capped_switch").at(-1)!.data, { date: T, on: false, was: 0.2, by: "bracket default", sentOn: D, nextTradingDay: true });
  const back = await w.send("bracket stop 1% take 2%");
  assert.ok(back.includes("\n- Bracket: stop 1%, take-profit 2%\n") && back.includes("\n- Capped entries: off\n") && !back.includes("**Warning**"), back);
  assert.equal(await cappedOf(w.store, T), "off", "capped entries come back only by `capped on`");
  // Without capped entries on, the reply is as before (no capped sentence, no row).
  const n = w.events.filter((e) => e.event === "capped_switch").length;
  const def2 = await w.send("bracket default");
  assert.ok(def2.includes("\n- Bracket: default (stop 0.4%, take-profit 0.25%)\n") && !def2.includes("**Warning**") && !def2.includes("Capped entries are off"), def2);
  assert.equal(w.events.filter((e) => e.event === "capped_switch").length, n);
});

test("choice 3: `load on` after `capped on` sets the switch to off for that day and says so; `load off` then does not bring it back", async () => {
  const w = await cmdWorld(EVENING);
  await setPhase(w.store, T, "bracket", "stop 1.00 take 2.00");
  await w.send("capped on 0.5%");
  const reply = await w.send("load on");
  assert.ok(reply.endsWith("\n**Warning** `load on`: Capped entries are off for Tuesday 2026-11-03: they are not used on a load day."), reply);
  assert.equal(await cappedOf(w.store, T), "off");
  assert.deepEqual(w.events.filter((e) => e.event === "capped_switch").at(-1)!.data, { date: T, on: false, was: 0.5, by: "load on", sentOn: D, nextTradingDay: true });
  const off = await w.send("load off");
  // (Michael's messaging fix of 2026-12-17: the reply is the day's summary, whose capped line now says "off"; no capped warning or note.)
  assert.ok(off.includes("\n- Capped entries: off\n") && !/(Warning|Note)\*\*[^\n]*capped/i.test(off), off);
  assert.equal(await cappedOf(w.store, T), "off");
});

test("choices 3 and 4, the words in the day's session use Michael's: \"capped entries are off for today; they need a bracket\"", () => {
  assert.equal(cappedSwitchedOffWords("Monday 2026-11-02", true, { kind: "bracket_default" }), "Capped entries are off for today; they need a bracket.");
  assert.equal(cappedSwitchedOffWords("Monday 2026-11-02", true, { kind: "load_on" }), "Capped entries are off for today; they are not used on a load day.");
  assert.equal(cappedSwitchedOffWords("Friday 2026-12-04", false, { kind: "bracket_default" }), "Capped entries are off for Friday 2026-12-04: they need a bracket.");
  assert.match(cappedSwitchedOffWords("Monday 2026-11-02", true, { kind: "small_take", pct: 1, takePct: 1, largest: 0.9 }), /^Capped entries are off for today; a 1% cushion leaves no room under the 1% take-profit set for today/);
});

test("the stop reply on a day capped entries are on adds that a partly filled one keeps working without an active stop; on other days it is as before", async () => {
  const w = await cmdWorld(SESSION);
  const before = await w.send("stop");
  assert.equal(before, "Stopped. No new entries. Cancelled 0 unfilled entries. Open positions keep their protective stops and will be closed at the end of the day (or type `flatten`).");
  await w.send("resume");
  await setPhase(w.store, D, "bracket", "stop 1.00 take 2.00");
  await w.send("capped on");
  assert.equal(await w.send("stop"), "Stopped. No new entries. Cancelled 0 unfilled entries. Open positions keep their protective stops (a capped entry already partly filled keeps working until it fills completely or the close-out, and its shares have no active stop until it fills completely) and will be closed at the end of the day (or type `flatten`).");
});

test("the reply branches: a lapsed day, before the open, and 11:00 PM CT (the Eastern date is already the next day)", async () => {
  const l = await cmdWorld(SESSION);
  await setPhase(l.store, D, "bracket", "stop 1.00 take 2.00");
  await l.store.updateDay(D, { status: "lapsed" });
  // (Michael's messaging fix of 2026-12-17: the lapsed day's summary, then the same words as a marked warning.)
  const lapsed = await l.send("capped on");
  assert.ok(lapsed.startsWith("**Monday 2026-11-02: set (lapsed)**\n"), lapsed);
  assert.ok(lapsed.endsWith("\n**Warning** `capped on`: Capped entries on stored for Monday 2026-11-02, but that day opened with limits undecided, so there is no trading and this changes nothing."), lapsed);
  const b = await cmdWorld(`${D}T13:00:00Z`); // 7:00 AM CT
  await setPhase(b.store, D, "bracket", "stop 1.00 take 2.00");
  const bDay = (await b.store.getDay(D))!;
  const bRe = await b.send("capped on");
  assert.ok(bRe.startsWith("**Monday 2026-11-02: set (pending)**\n") && bRe.includes("\n- Capped entries: on, cushion 0.2%, 5 s\n"), bRe);
  assert.match(cappedReply({ on: true, pct: 0.2 }, bDay, D, null, new Date(`${D}T13:00:00Z`)), /^Capped entries on for Monday 2026-11-02 \(its session opens at 8:30 AM CT\), cushion 0\.2%: from now on each new entry .* For that day only: off again at the start of the next trading day, or with `capped off`\. `capped on 0\.3%` sets another cushion, from 0\.05% to 1%\.$/);
  assert.equal(await cappedOf(b.store, D), "on 0.20");
  const n = await cmdWorld("2026-11-03T05:00:00Z"); // Monday 11:00 PM CT = Tuesday 12:00 AM in New York
  await setPhase(n.store, T, "bracket", "stop 1.00 take 2.00");
  const nDay = (await n.store.getDay(T))!;
  const r = await n.send("capped on");
  assert.ok(r.startsWith("**Tuesday 2026-11-03: set (pending)**\n") && r.includes("\n- Capped entries: on, cushion 0.2%, 5 s\n"), r);
  assert.ok(!/today/.test(r), r);
  const words = cappedReply({ on: true, pct: 0.2 }, nDay, T, null, new Date("2026-11-03T05:00:00Z"));
  assert.match(words, /^Capped entries on for Tuesday 2026-11-03 \(its session opens at 8:30 AM CT\), cushion 0\.2%/);
  assert.ok(!/today/.test(words), words);
  assert.equal(await cappedOf(n.store, T), "on 0.20");
  assert.equal(await cappedOf(n.store, D), undefined);
});

test("wording: `capped off` when it was not on drops \"again\"; status's next session names capped entries only when they will be used", async () => {
  const w = await cmdWorld(SESSION);
  const offDay = (await w.store.getDay(D))!;
  assert.ok((await w.send("capped off")).includes("\n- Capped entries: off\n"));
  assert.equal(cappedReply({ on: false }, offDay, D, null, new Date(SESSION)), "Capped entries off for today, Monday 2026-11-02; they were not on: new entries are market buys. A capped entry already working keeps its 5 second limit.");
  w.setNow(EVENING);
  await setPhase(w.store, T, "bracket", "stop 1.00 take 2.00");
  await w.send("capped on 0.5%");
  assert.match(await w.send("status"), /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending, capped entries on \(cushion 0\.5%\)\n/);
  await setPhase(w.store, T, LOAD_PHASE, "on"); // stored by hand: the command would also switch capped entries off
  assert.match(await w.send("status"), /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending\n/);
  await setPhase(w.store, T, LOAD_PHASE, "off");
  await setPhase(w.store, T, "bracket", "default");
  assert.match(await w.send("status"), /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending\n/);
});

// ---------------------------------------------------------------- the gate: the day's cushion (choice 2) ----------------------------------------------------------------

const NOW = new Date(`${D}T15:30:00Z`);
async function gateWorld(phases: Record<string, string>) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const governor = new Governor(() => NOW.getTime());
  const view = new BrokerView(broker, () => NOW.getTime());
  await ensureDay({ store, broker, now: () => NOW } as any, D);
  const dd = (await store.getDay(D))!;
  await store.updateDay(D, { status: "approved", limits: { ...dd.limits, maxPositionUsd: 1000 }, decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z", ...phases } });
  broker.calls.length = 0;
  const gate = new OrderGate({ broker, store, view, governor, now: () => NOW, say: async () => true, note: () => undefined, onLimitEntrySent: () => undefined });
  return { store, broker, governor, gate };
}
function signal(price: number, pct: number): Signal {
  const s = new BusyPlaceholder(["AAA"], { normalExits: () => ({ stopPct: 1, takePct: 2 }), cappedEntry: (_t, p) => ({ pct, limitPrice: cappedLimitPrice(p, pct) }) });
  const t0 = NOW.getTime() - 20_000;
  for (let i = 0; i < 12; i++) s.onTrade({ symbol: "AAA", price: price - 0.5, size: 1, time: new Date(t0 + i * 1000).toISOString() });
  return s.onTrade({ symbol: "AAA", price, size: 1, time: new Date(NOW.getTime() - 1000).toISOString() })!;
}

test("choice 2: a capped signal whose cushion is not the day's stored one is refused with a stored reason, before any request, slot or record", async () => {
  const w = await gateWorld({ bracket: "stop 1.00 take 2.00", [CAPPED_PHASE]: "on 0.20" });
  const r = await w.gate.enter(signal(99.9, 0.3));
  assert.equal(r.status, "refused");
  assert.equal((r as any).reason, "capped entry not sent: its cushion (0.3%) is not the one set for today (0.2%)");
  assert.deepEqual(w.broker.calls.map((c) => c.fn), []);
  assert.equal(w.governor.tradesInLastMinute(), 0);
  assert.equal((await w.store.listOrders(D)).length, 0);
  assert.equal((await w.store.listRefusals(D))[0]!.reason, "capped entry not sent: its cushion (0.3%) is not the one set for today (0.2%)");
  const ok = await gateWorld({ bracket: "stop 1.00 take 2.00", [CAPPED_PHASE]: "on 0.30" });
  assert.equal((await ok.gate.enter(signal(99.9, 0.3))).status, "sent");
});

// ---------------------------------------------------------------- the 5 second wait (choice 1, G2-1, the load summary) ----------------------------------------------------------------

function expiry(o: { filled?: boolean; state?: { filledQty: number; final: boolean } | null; read?: (id: string) => Promise<{ filledQty: number; qty: number; status: string } | null>; fail?: boolean } = {}) {
  let t = 1_000_000;
  const timers: Array<() => void> = [];
  const cancels: string[] = [];
  const reads: string[] = [];
  const events: Array<{ event: string; data: any }> = [];
  const ex = new EntryExpiry({
    cancelOrder: async (id) => {
      cancels.push(id);
      if (o.fail) throw new Error("timeout (test)");
    },
    wasFilled: () => o.filled === true,
    fillState: () => o.state ?? null,
    ...(o.read ? { readOrder: async (id: string) => (reads.push(id), o.read!(id)) } : {}),
    setTimer: (fn) => void timers.push(fn),
    nowMs: () => t,
    log: (event, data) => void events.push({ event, data }),
  });
  const capped = { limitPrice: 100.1, signalPrice: 99.9, pct: 0.2 };
  return { ex, cancels, reads, events, capped, tick: (ms: number) => (t += ms), now: () => t, fire: async () => { for (const f of timers.splice(0)) f(); await ex.settled(); } };
}
const outcomes = (w: { events: Array<{ event: string; data: any }> }) => w.events.filter((e) => e.event === "capped_entry").map((e) => e.data.outcome);

test("choice 1: just before the cancel the order is read once; shares filled that the live updates never brought: not cancelled, `capped_partial_at_limit` (seen by the read)", async () => {
  const w = expiry({ read: async () => ({ filledQty: 4, qty: 9, status: "partially_filled" }) });
  w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
  w.tick(5_000);
  await w.fire();
  assert.deepEqual(w.reads, ["a1"], "read once");
  assert.deepEqual(w.cancels, [], "not cancelled");
  assert.deepEqual(w.events.find((e) => e.event === "capped_partial_at_limit")!.data, { symbol: "AAA", clientOrderId: "c1", filledQty: 4, qty: 9, limitPrice: 100.1, signalPrice: 99.9, seenBy: "read" });
  assert.deepEqual(outcomes(w), ["partial_at_limit"]);
  // All filled by the read: not cancelled, filled within the limit.
  const f = expiry({ read: async () => ({ filledQty: 9, qty: 9, status: "filled" }) });
  f.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: f.capped }, CAPPED_WAIT_MS);
  await f.fire();
  assert.deepEqual(f.cancels, []);
  assert.deepEqual(outcomes(f), ["filled_within_limit"]);
  assert.equal(f.events.at(-1)!.data.seenBy, "read");
});

test("choice 1: the read fails, or Alpaca does not know the order: not cancelled, outcome read_failed; nothing filled: the cancel as before, once", async () => {
  for (const read of [async () => { throw new AlpacaError("internal error (test)", 500); }, async () => null]) {
    const w = expiry({ read });
    w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
    await w.fire();
    assert.deepEqual(w.reads, ["a1"], "one read, no retry");
    assert.deepEqual(w.cancels, []);
    assert.deepEqual(outcomes(w), ["read_failed"]);
    assert.equal(typeof w.events.at(-1)!.data.error, "string");
  }
  const z = expiry({ read: async () => ({ filledQty: 0, qty: 9, status: "new" }) });
  z.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: z.capped }, CAPPED_WAIT_MS);
  await z.fire();
  assert.deepEqual(z.cancels, ["a1"]);
  assert.deepEqual(outcomes(z), ["expired"]);
  // A fill already seen on the live updates needs no read.
  const s = expiry({ filled: true, state: { filledQty: 9, final: true }, read: async () => ({ filledQty: 9, qty: 9, status: "filled" }) });
  s.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: s.capped }, CAPPED_WAIT_MS);
  await s.fire();
  assert.deepEqual(s.reads, []);
});

test("choice 1: a fill that arrives on the live updates while the read is in flight (the read said nothing filled): not cancelled", async () => {
  const o: { filled?: boolean; state?: { filledQty: number; final: boolean } | null } = {};
  const w = expiry({
    read: async () => {
      // The live update lands while Alpaca's answer (taken a moment earlier) is on its way.
      o.filled = true;
      o.state = { filledQty: 4, final: false };
      return { filledQty: 0, qty: 9, status: "new" };
    },
  });
  // expiry() reads `filled` and `state` from its own options object: point them at `o`.
  (w.ex as any).d.wasFilled = () => o.filled === true;
  (w.ex as any).d.fillState = () => o.state ?? null;
  w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
  await w.fire();
  assert.deepEqual(w.reads, ["a1"]);
  assert.deepEqual(w.cancels, [], "not cancelled");
  assert.equal(w.ex.cancelSentAt("c1"), undefined);
  assert.deepEqual(outcomes(w), ["partial_at_limit"]);
  assert.equal(w.events.find((e) => e.event === "capped_partial_at_limit")!.data.filledQty, 4);
});

test("choice 1: load entries are exactly as before: never read", async () => {
  const w = expiry({ read: async () => ({ filledQty: 1, qty: 1, status: "filled" }) });
  w.ex.schedule({ clientOrderId: "l1", alpacaOrderId: "a1", symbol: "AAA", qty: 1 }, 5_000);
  await w.fire();
  assert.deepEqual(w.reads, []);
  assert.deepEqual(w.cancels, ["a1"]);
});

test("choice 1: the worker's read scope leaves the Alpaca client no retry: a 500 is one request, not three", async () => {
  let calls = 0;
  const impl = (async () => {
    calls++;
    return new Response(JSON.stringify({ message: "internal" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const c = new AlpacaTrading(loadSettings({ ...FAKE_ENV }), { fetchImpl: impl, retryDelayMs: 0 });
  await assert.rejects(inRequestScope({ tag: "entry", reservation: READ_ONCE }, () => c.getOrderById("0123abcd-0000-0000-0000-000000000000")));
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(c.getOrderById("0123abcd-0000-0000-0000-000000000000"));
  assert.equal(calls, 3, "outside it the client's usual retries (the control)");
});

test("G2-1: a first fill handled before the entry was scheduled (the live update before the HTTP answer's continuation) is timed from the update's own time: filled at once, not \"within the limit\" with no time", async () => {
  const w = expiry({ filled: true, state: { filledQty: 9, final: true } });
  const fillAt = w.now() - 40; // Alpaca's time of the fill, just before the gate's continuation ran
  w.ex.noteEntryFill("c1", 9, fillAt);
  w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
  w.tick(5_000);
  await w.fire();
  const row = w.events.find((e) => e.event === "capped_entry")!.data;
  assert.deepEqual([row.outcome, row.msToFill, row.fillBeforeAnswer], ["filled_at_once", 0, true]);
  // After scheduling, the update's own time is used too (not the moment it was handled).
  const v = expiry({ filled: true, state: { filledQty: 9, final: true } });
  const t0 = v.now();
  v.ex.schedule({ clientOrderId: "c2", alpacaOrderId: "a2", symbol: "AAA", qty: 9, capped: v.capped }, CAPPED_WAIT_MS);
  v.tick(2_000);
  v.ex.noteEntryFill("c2", 9, t0 + 300);
  await v.fire();
  assert.deepEqual([v.events.at(-1)!.data.outcome, v.events.at(-1)!.data.msToFill], ["filled_at_once", 300]);
});

test("G2-1: the fills kept before scheduling are bounded (the newest 500)", async () => {
  const w = expiry({ filled: true, state: { filledQty: 9, final: true } });
  w.ex.noteEntryFill("old", 9, w.now() - 100);
  for (let i = 0; i < 500; i++) w.ex.noteEntryFill(`m${i}`, 1, w.now());
  w.ex.schedule({ clientOrderId: "old", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
  w.tick(1_500);
  await w.fire();
  assert.equal(w.events.at(-1)!.data.fillBeforeAnswer, undefined, "the oldest was dropped");
  assert.equal(((w.ex as any).earlyFills as Map<string, number>).size, 500);
});

test("the load window's summary counts load entries only: a capped morning's failed cancel never shows as the load window's \"cancels failed\"; the stored counts still hold both", async () => {
  const w = expiry({ fail: true, read: async () => ({ filledQty: 0, qty: 9, status: "new" }) });
  w.ex.schedule({ clientOrderId: "c1", alpacaOrderId: "a1", symbol: "AAA", qty: 9, capped: w.capped }, CAPPED_WAIT_MS);
  w.ex.schedule({ clientOrderId: "l1", alpacaOrderId: "a2", symbol: "BBB", qty: 1 }, 5_000);
  await w.fire();
  assert.deepEqual(w.ex.loadCounts, { scheduled: 1, cancelled: 0, filledFirst: 0, failed: 1 });
  assert.deepEqual(w.ex.counts, { scheduled: 2, cancelled: 0, filledFirst: 0, failed: 2 });
  w.ex.resetDay();
  assert.deepEqual(w.ex.loadCounts, { scheduled: 0, cancelled: 0, filledFirst: 0, failed: 0 });
});
