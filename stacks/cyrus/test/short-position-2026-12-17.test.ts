// Fixes 1 and 2 of the short-position check (Michael, 2026-12-17: "Fixes 1 and 2: build them, group 1, on their own branch. ... Not deployed
// tonight. They must be in place before any live trade." and "Fix 3 (buy to cover): hold. I'll close a short by hand if one ever happens.";
// builds/build-c2-log.md, "The short-position check, parts 1 and 2"). Alpaca says both linked exits may fill in a very fast market and leave a
// negative share count. Fix 1: notice it (a `short_position_seen` row, one alert naming Michael per symbol a day) and keep the symbol held,
// never flat. Fix 2: the close-out does not count a short as covered by its own sells and says plainly, here and in the loss stop, not-flat,
// morning and status texts, that the stack cannot close it. No buy-to-cover path exists. Long positions: every text and behaviour as before.
// Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { OrderGate } from "../src/gate.ts";
import type { Signal } from "../src/strategy.ts";
import { enforceDailyLoss } from "../src/risk.ts";
import { buildChecklist, ensureDay } from "../src/morning.ts";
import { CONTROL_NOT_FLAT, MemoryStore, type NotFlatState } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { closeOut } from "../src/closeout.ts";
import { heldCounts } from "../src/commands.ts";
import { OrderUpdateHandler, type TradeUpdate } from "../src/order-stream.ts";
import { SHORT_ALERTS_PER_DAY, SHORT_ROWS_PER_DAY, ShortWatch, shortAlertText, shortSentence, type ShortWhere } from "../src/short-watch.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { FakeBroker, FakeBot, order } from "./helpers.ts";
import { SimBroker } from "./sim-broker.ts";
import { D, rig, z } from "./rig.ts";
import type { Position } from "../src/alpaca-trading.ts";

const T0 = Date.parse("2026-11-02T15:30:00Z"); // 10:30 New York, an hour into the session
const SHORT_TEXT = "**Michael: XYZ reads -5 shares (a short).** The stack is long only and cannot buy to cover; close it by hand in Alpaca.";
const short = (symbol: string, qty: number): Position => ({ symbol, qty, marketValue: qty * 10, avgEntryPrice: 10, unrealizedPl: 0 });

function watch(startMs = T0) {
  let nowMs = startMs;
  const rows: Array<Record<string, unknown>> = [];
  const alerts: string[] = [];
  const w = new ShortWatch({ now: () => nowMs, dateOf: (ms) => new Date(ms - 5 * 3600_000).toISOString().slice(0, 10), row: (f) => rows.push(f), alert: (t) => alerts.push(t) });
  return { w, rows, alerts, later: (ms: number) => (nowMs += ms) };
}

test("the alert text is the one asked for, naming Michael", () => {
  assert.equal(shortAlertText("XYZ", -5), SHORT_TEXT);
  assert.equal(shortSentence([]), "");
  assert.equal(shortSentence([{ symbol: "XYZ", qty: -5 }, { symbol: "QQ", qty: -1 }]), "XYZ reads -5 shares (a short). QQ reads -1 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca.");
});

test("fix 1: a negative position from a positions read writes the row and one alert, not two the same day; a new day alerts again", async () => {
  const s = watch();
  const broker = new FakeBroker();
  broker.positions = [short("XYZ", -5), { symbol: "AAA", qty: 3, marketValue: 30, avgEntryPrice: 10, unrealizedPl: 0 }];
  const view = new BrokerView(broker, () => T0, (sym, qty, where) => s.w.seen(sym, qty, where));
  await view.refreshFast();
  await view.refreshFast();
  assert.deepEqual(s.alerts, [SHORT_TEXT], "one alert, only for the short");
  assert.equal(s.rows.length, 1, "one row per symbol and place a day");
  assert.deepEqual({ ...s.rows[0], at: undefined }, { symbol: "XYZ", qty: -5, where: "positions read", at: undefined });
  s.w.seen("XYZ", -5, "order sync");
  assert.equal(s.rows.length, 2, "another place: one more row");
  assert.equal(s.alerts.length, 1, "still one alert that day");
  s.later(24 * 3600_000);
  await view.refreshFast();
  assert.equal(s.alerts.length, 2, "the next day alerts again");
  assert.equal(broker.count("submitEntry") + broker.count("submitSell") + broker.count("cancelOrder") + broker.count("cancelAllOrders"), 0, "noticing sends nothing");
});

test("fix 1: the row writing and the alerts are bounded a day, however long a short persists", () => {
  const s = watch();
  const wheres: ShortWhere[] = ["positions read", "live update", "order sync", "sale", "close-out", "loss stop", "not-flat check"];
  for (let i = 0; i < 1_000; i++) s.w.seen(`S${i % 40}`, -1, wheres[i % wheres.length]!);
  assert.equal(s.rows.length, SHORT_ROWS_PER_DAY);
  assert.equal(s.alerts.length, SHORT_ALERTS_PER_DAY);
  s.w.seen("AAA", 5, "sale");
  s.w.seen("AAA", 0, "sale");
  assert.equal(s.w.counts.seen, 1_000, "a long or flat count is never a short");
});

// The leftover test's world (test/leftover-new-entry-2026-12-15.test.ts): the gate, its view and the live updates wired as the worker wires them.
async function gateWorld() {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  let nowMs = T0;
  const say = async () => true;
  const s = watch();
  const governor = new Governor(() => nowMs);
  const view = new BrokerView(broker, () => nowMs, (sym, qty, where) => s.w.seen(sym, qty, where));
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now: () => new Date(nowMs), sleep: async () => undefined });
  const deps = { broker, store, now: () => new Date(nowMs), say: say as any, liquidator };
  await ensureDay(deps, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" } });
  const gate = new OrderGate({ broker, store, view, governor, now: () => new Date(nowMs), say: say as any, note: () => undefined });
  const signal = (symbol = "AAA", price = 50): Signal => ({ symbol, price, tradeTime: new Date(nowMs - 5_000), stopPrice: Math.round(price * 0.985 * 100) / 100, takeProfitPrice: Math.round(price * 1.0025 * 100) / 100 });
  const later = (ms: number) => {
    nowMs += ms;
    view.invalidate();
  };
  const handler = new OrderUpdateHandler({
    getOrder: (id) => store.getOrder(id),
    closeOrder: (id, p) => store.updateOrder(id, p),
    dropPosition: (sym) => view.dropPosition(sym),
    setPosition: (sym, qty, price) => view.setPositionFromUpdate(sym, qty, price),
    onShort: (sym, qty) => s.w.seen(sym, qty, "live update"),
    now: () => nowMs,
  });
  return { store, broker, gate, view, signal, later, handler, s, nowMs: () => nowMs };
}

const refusal = async (g: Awaited<ReturnType<typeof gateWorld>>, symbol = "AAA") => {
  const r = await g.gate.enter(g.signal(symbol, 50));
  return r.status === "refused" ? (r as { reason: string }).reason : r.status;
};

test("fix 1: a live update with position_qty below zero is not flat: the symbol stays held in the view, the gate refuses a new entry, and one alert", async () => {
  const g = await gateWorld();
  const r = await g.gate.enter(g.signal("AAA", 50));
  assert.equal(r.status, "sent");
  await g.gate.settled();
  const row = (await g.store.listOrders(D))[0]!;
  g.broker.positions = [{ symbol: "AAA", qty: 20, marketValue: 1000, avgEntryPrice: 50, unrealizedPl: 0 }];
  g.later(1_000);
  await g.view.refreshFast();
  const buy: TradeUpdate = { event: "fill", order: order({ id: "entry-1", clientOrderId: row.clientOrderId, symbol: "AAA", side: "buy", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50, groupId: "g1" }), positionQty: 20, atMs: g.nowMs() };
  await g.handler.handle(buy);
  // Both exits filled: the take-profit first (0 shares, flat), then the stop (Alpaca now shows -20).
  const tp: TradeUpdate = { event: "fill", order: order({ id: "tp-1", clientOrderId: "tp-uuid", symbol: "AAA", side: "sell", type: "limit", status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 50.13, groupId: "g1" }), positionQty: 0, atMs: g.nowMs() };
  await g.handler.handle(tp);
  assert.equal(g.view.cachedPositions()!.some((p) => p.symbol === "AAA"), false, "0 shares is flat, as before");
  const stop: TradeUpdate = { event: "fill", order: order({ id: "stop-1", clientOrderId: "stop-uuid", symbol: "AAA", side: "sell", type: "stop", stopPrice: 49.25, status: "filled", qty: 20, filledQty: 20, filledAvgPrice: 49.2, groupId: "g1" }), positionQty: -20, atMs: g.nowMs() };
  const freedBefore = g.handler.counts.freed;
  await g.handler.handle(stop);
  assert.equal(g.handler.counts.freed, freedBefore, "a short is not freed");
  assert.equal(g.view.cachedPositions()!.find((p) => p.symbol === "AAA")?.qty, -20, "the view holds the short");
  assert.equal(g.view.heldSince("AAA", g.nowMs()), true);
  assert.deepEqual(g.s.alerts, ["**Michael: AAA reads -20 shares (a short).** The stack is long only and cannot buy to cover; close it by hand in Alpaca."]);
  assert.equal(g.s.rows[0]!.where, "live update");
  // The gate, from the cached view the update set: already holding. Then from a fresh read of Alpaca's -20: still held.
  assert.equal(await refusal(g), "already holding this symbol");
  g.broker.positions = [short("AAA", -20)];
  g.later(1_000);
  assert.equal(await refusal(g), "already holding this symbol");
  assert.equal(g.broker.count("submitEntry"), 1, "only the first entry was ever sent");
  assert.equal(g.s.alerts.length, 1, "still one alert");
});

test("positive holdings unchanged: a live update above zero sets the count, 0 frees the symbol", async () => {
  const g = await gateWorld();
  g.broker.positions = [{ symbol: "BBB", qty: 10, marketValue: 100, avgEntryPrice: 10, unrealizedPl: 0 }];
  await g.view.refreshFast();
  const fill = (positionQty: number): TradeUpdate => ({ event: "fill", order: order({ id: `s-${positionQty}`, clientOrderId: `cyrus-x-BBB-${positionQty}`, symbol: "BBB", side: "sell", type: "market", status: "filled", qty: 4, filledQty: 4, filledAvgPrice: 10 }), positionQty, atMs: g.nowMs() });
  await g.handler.handle(fill(6));
  assert.equal(g.view.cachedPositions()!.find((p) => p.symbol === "BBB")?.qty, 6);
  await g.handler.handle(fill(0));
  assert.equal(g.view.cachedPositions()!.some((p) => p.symbol === "BBB"), false);
  assert.equal(g.view.heldSince("BBB", g.nowMs()), false);
  assert.equal(g.s.alerts.length + g.s.rows.length, 0);
});

// The close-out on the simulated broker (as test/closeout-early-alert-2026-11-17.test.ts).
const CLOSE = new Date(Date.UTC(2026, 10, 2, 21, 0)); // 3:00 PM Central
const AT_245 = CLOSE.getTime() - 15 * 60_000;

function simWorld(startMs: number) {
  const sim = new SimBroker(startMs);
  const said: Array<{ ch: string; text: string; mention?: boolean; at: number }> = [];
  const say = (ch: string, text: string, opts?: { mentionOwner?: boolean }): Promise<boolean> => (said.push({ ch, text, mention: opts?.mentionOwner, at: sim.simMs }), Promise.resolve(true));
  const s = watch(startMs);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, onShort: (sym, qty, where) => s.w.seen(sym, qty, where) });
  const store = new MemoryStore();
  const events: Array<{ level: string; event: string; data: any }> = [];
  const origAdd = store.addEvent.bind(store);
  store.addEvent = async (level: string, event: string, data?: Record<string, unknown>) => (events.push({ level, event, data }), origAdd(level as any, event, data));
  return { sim, said, say, liquidator, store, events, s, now: () => new Date(sim.simMs) };
}
const setShort = (sim: SimBroker, symbol: string, qty: number) => (sim as any).positionsMap.set(symbol, { qty, avg: 10 });
async function hold(w: ReturnType<typeof simWorld>, symbol: string, qty: number, price: number) {
  const id = clientOrderIdFor(D, symbol, 1);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.06, takeProfitPrice: price + 0.01, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
}

test("fix 2: the close-out with a short is not 'covered': it reports NOT FLAT at once with the short wording, and sends no order for it", async () => {
  const w = simWorld(AT_245 - 6 * 3600_000);
  setShort(w.sim, "XYZ", -5);
  w.sim.advanceTo(AT_245);
  const res = await closeOut({ broker: w.sim, liquidator: w.liquidator, store: w.store, now: w.now, say: w.say, sleep: w.sim.sleep }, D, { closeAt: CLOSE });
  assert.deepEqual(res, { flat: false, remaining: ["XYZ"] });
  assert.ok(w.sim.simMs - AT_245 < 60_000, `reported within a minute, not at 2:58 (${(w.sim.simMs - AT_245) / 1000} s)`);
  const alerts = w.said.filter((m) => m.ch === "alerts" && m.text.includes("NOT FLAT"));
  assert.equal(alerts.length, 1, w.said.map((m) => m.text).join("\n"));
  assert.ok(alerts[0]!.text.startsWith("**Michael: NOT FLAT after the close-out: XYZ.** XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca. Please check Alpaca now and close by hand."), alerts[0]!.text);
  assert.equal(alerts[0]!.mention, true);
  assert.ok(!alerts[0]!.text.includes("covered by a sell of ours") && !alerts[0]!.text.includes("sell sent"));
  assert.ok(w.said.some((m) => m.ch === "commands" && m.text === "**Michael: NOT FLAT after the close-out: XYZ.** XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca."));
  assert.equal(w.sim.maxSellQtyEver, 0, "no sell for a short");
  assert.equal(w.sim.oversellAttempts, 0);
  const row = w.events.find((e) => e.event === "closeout_result")!;
  assert.deepEqual(row.data.shorts, [{ symbol: "XYZ", qty: -5 }]);
  assert.deepEqual(w.s.alerts, [SHORT_TEXT], "the sale's own read noticed it (one alert)");
});

test("fix 2: a short that appears while the close-out waits for its own sells ends the wait at once, with the short wording", async () => {
  const w = simWorld(AT_245 - 6 * 3600_000);
  await hold(w, "ADT", 7, 9.9);
  w.sim.advanceTo(AT_245);
  w.sim.sellFillDelayMs = 30 * 60_000; // the close-out's own sell never fills in time
  const flipAt = AT_245 + 60_000;
  // Only the close-out's own looks see the flip (the sale is over by then): both exits filled in a fast market, ADT now reads -7.
  let ordersReadAfterFlip = 0;
  const broker = new Proxy(w.sim, {
    get(t, p) {
      if (p === "listPositions") return async () => (t.simMs >= flipAt ? [short("ADT", -7)] : t.listPositions());
      if (p === "listOrdersPaged" && t.simMs >= flipAt) ordersReadAfterFlip++;
      const v = Reflect.get(t, p, t);
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  const seen: string[] = [];
  const res = await closeOut({ broker, liquidator: w.liquidator, store: w.store, now: w.now, say: w.say, sleep: w.sim.sleep, onShort: (sym, qty, where) => seen.push(`${sym} ${qty} ${where}`) }, D, { closeAt: CLOSE });
  assert.equal(res.flat, false);
  assert.ok(w.sim.simMs < flipAt + 2_500, `the wait ended at the first look after the flip (${(w.sim.simMs - flipAt) / 1000} s after it)`);
  assert.equal(ordersReadAfterFlip, 0, "ended by the positions read itself, not by a later open-orders check");
  const fin = w.said.filter((m) => m.ch === "alerts" && m.text.includes("NOT FLAT after the close-out"));
  assert.equal(fin.length, 1);
  assert.ok(fin[0]!.text.includes("ADT reads -7 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca."), fin[0]!.text);
  assert.ok(!w.said.some((m) => m.text.includes("minutes into the close-out")), "no early 'covered' alert");
  assert.deepEqual(seen, ["ADT -7 close-out"]);
});

test("fix 2, the mixed case (reported, from the literal request): a short beside a long whose own sell is working: the close-out no longer waits for that sell and reports both at once", async () => {
  const w = simWorld(AT_245 - 6 * 3600_000);
  await hold(w, "ADT", 7, 9.9);
  setShort(w.sim, "XYZ", -5);
  w.sim.advanceTo(AT_245);
  w.sim.sellFillDelayMs = 30 * 60_000;
  const res = await closeOut({ broker: w.sim, liquidator: w.liquidator, store: w.store, now: w.now, say: w.say, sleep: w.sim.sleep }, D, { closeAt: CLOSE });
  assert.equal(res.flat, false);
  assert.deepEqual([...res.remaining].sort(), ["ADT", "XYZ"]);
  assert.ok(w.sim.simMs - AT_245 < 60_000, `reported at once (${(w.sim.simMs - AT_245) / 1000} s)`);
  const fin = w.said.filter((m) => m.ch === "alerts" && m.text.includes("NOT FLAT after the close-out"));
  assert.equal(fin.length, 1);
  assert.ok(fin[0]!.text.includes("XYZ reads -5 shares (a short).") && !fin[0]!.text.includes("ADT reads"), fin[0]!.text);
  assert.equal(w.sim.maxSellQtyEver, 7, "the long's own sell, never more");
});

test("fix 2: the sale itself does not count a short as covered by its own sells (no 'working' hand-back to the close-out's wait)", async () => {
  const w = simWorld(AT_245 - 6 * 3600_000);
  setShort(w.sim, "XYZ", -5);
  w.sim.advanceTo(AT_245);
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, returnWhenOnlyOwnSells: true });
  assert.equal(res.flat, false);
  assert.deepEqual(res.remaining, ["XYZ"]);
  assert.equal(res.working, undefined, "a short is never 'covered by a sell of ours'");
  assert.deepEqual(res.shorts, [{ symbol: "XYZ", qty: -5 }]);
  assert.equal(w.sim.maxSellQtyEver, 0);
});

test("positive holdings unchanged: the sale hands a long position covered by its own working sell back to the close-out, as before", async () => {
  const w = simWorld(AT_245 - 6 * 3600_000);
  await hold(w, "ADT", 7, 9.9);
  w.sim.advanceTo(AT_245);
  w.sim.sellFillDelayMs = 30 * 60_000;
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, returnWhenOnlyOwnSells: true });
  assert.deepEqual(res.working, ["ADT"]);
  assert.equal(res.shorts, undefined);
});

test("positive holdings unchanged: the close-out's NOT FLAT texts for a long position are as before, byte for byte", async () => {
  // Never filled: the final alert after the wait (its sell sent).
  const w = simWorld(AT_245 - 6 * 3600_000);
  await hold(w, "ADT", 7, 9.9);
  w.sim.advanceTo(AT_245);
  w.sim.sellFillDelayMs = 30 * 60_000;
  const res = await closeOut({ broker: w.sim, liquidator: w.liquidator, store: w.store, now: w.now, say: w.say, sleep: w.sim.sleep }, D, { closeAt: CLOSE });
  assert.equal(res.flat, false);
  const fin = w.said.filter((m) => m.ch === "alerts" && m.text.includes("NOT FLAT after the close-out"))[0]!.text;
  assert.match(fin, /^\*\*Michael: NOT FLAT after the close-out: ADT\.\*\* 1 sell sent at \d{1,2}:\d{2}(:\d{2})? [AP]M( CT)? for ADT; Alpaca had not filled it by \d{1,2}:\d{2}(:\d{2})? [AP]M( CT)?\. Please check Alpaca now\.$/);
  assert.ok(!w.events.find((e) => e.event === "closeout_result")!.data.shorts);
  assert.equal(w.s.rows.length + w.s.alerts.length, 0);
  // The market closed: the exact texts.
  const b = new FakeBroker();
  b.clock = { ...b.clock, isOpen: false };
  b.positions = [{ symbol: "AAA", qty: 5, marketValue: 50, avgEntryPrice: 10, unrealizedPl: 0 }];
  const said: Array<{ ch: string; text: string }> = [];
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const liq = new Liquidator({ broker: b, gate: new SellGate({ broker: b, say: say as any }), now: () => new Date(T0), sleep: async () => undefined });
  await closeOut({ broker: b, liquidator: liq, store: new MemoryStore(), now: () => new Date(T0), say: say as any }, D, {});
  assert.deepEqual(said.map((m) => m.text), [
    "**Michael: NOT FLAT and the market is closed: AAA.** I will not queue sell orders after hours. I will sell at the next open, or close by hand in Alpaca now.",
    "**Michael: NOT FLAT: AAA.** The market is closed, so nothing was sent. I will sell at the next open unless you close by hand first.",
  ]);
  // With a short, the market-closed texts say so.
  b.positions = [short("XYZ", -5)];
  said.length = 0;
  await closeOut({ broker: b, liquidator: liq, store: new MemoryStore(), now: () => new Date(T0), say: say as any }, D, {});
  assert.deepEqual(said.map((m) => m.text), [
    "**Michael: NOT FLAT and the market is closed: XYZ.** I will not queue sell orders after hours. I will sell at the next open, or close by hand in Alpaca now. XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca.",
    "**Michael: NOT FLAT: XYZ.** The market is closed, so nothing was sent. I will sell at the next open unless you close by hand first. XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca.",
  ]);
});

async function lossStop(positions: Position[], failSells = false) {
  const fb = new FakeBroker();
  const store = new MemoryStore();
  await ensureDay({ store, broker: fb, now: () => z("15:00:00") }, D);
  await store.updateDay(D, { status: "approved", phases: { armed: "x" }, dayStartEquity: 20000 });
  fb.account = { ...fb.account, equity: 19400 };
  fb.positions = positions;
  if (failSells) fb.failOn.add("submitSell");
  const said: Array<{ ch: string; text: string; mention: boolean }> = [];
  const liquidator = new Liquidator({ broker: fb, gate: new SellGate({ broker: fb, say: async () => true }), now: () => z("15:00:00"), sleep: async () => undefined });
  await enforceDailyLoss({ broker: fb, store, now: () => z("15:00:00"), say: async (c, t, o) => (said.push({ ch: c, text: t, mention: o?.mentionOwner === true }), true), liquidator }, (await store.getDay(D))!);
  for (let i = 0; i < 20 && said.length < 2; i++) await new Promise((r) => setImmediate(r));
  return { fb, said };
}

test("fix 2: the daily loss stop with a short says it cannot close it, not 'could not sell ... I retry'", async () => {
  const { fb, said } = await lossStop([short("XYZ", -5)]);
  const alerts = said.filter((m) => m.ch === "alerts");
  assert.deepEqual(alerts.map((m) => m.text), ["**Michael: daily loss stop reached, and I cannot close XYZ.** XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca."]);
  assert.equal(alerts[0]!.mention, true);
  const cmd = said.find((m) => m.ch === "commands" && m.text.includes("Daily loss stop reached"))!.text;
  assert.ok(cmd.endsWith("Stopped for the day and had nothing it could sell. XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca."), cmd);
  assert.equal(fb.count("submitSell") + fb.count("submitEntry"), 0);
});

test("positive holdings unchanged: the loss stop's 'could not sell' alert for a long position, byte for byte", async () => {
  const { said } = await lossStop([{ symbol: "AAA", qty: 5, marketValue: 50, avgEntryPrice: 10, unrealizedPl: 0 }], true);
  assert.deepEqual(said.filter((m) => m.ch === "alerts").map((m) => m.text), ["**Michael: daily loss stop reached but I could not sell AAA yet.** Check Alpaca now. I retry about 5 seconds apart at first, longer while Alpaca keeps refusing, at most about a minute."]);
  const cmd = said.find((m) => m.ch === "commands" && m.text.includes("Daily loss stop reached"))!.text;
  assert.ok(cmd.endsWith("Stopped for the day and sent sells, but could not sell AAA yet (I retry only those, about 5 seconds apart at first, longer while Alpaca keeps refusing, at most about a minute)."), cmd);
});

test("fix 2: the morning checklist names a short as one the stack cannot close; a long position's line is as before", async () => {
  const b = new FakeBroker();
  const store = new MemoryStore();
  b.positions = [short("XYZ", -5)];
  let lines = await buildChecklist({ store, broker: b, feed: "iex" });
  assert.ok(lines.includes("- Account is HOLDING XYZ. XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca. No entries until the account is flat."), lines.join("\n"));
  b.positions = [{ symbol: "AAA", qty: 5, marketValue: 50, avgEntryPrice: 10, unrealizedPl: 0 }, short("XYZ", -5)];
  lines = await buildChecklist({ store, broker: b, feed: "iex" });
  assert.ok(lines.includes("- Account is HOLDING AAA, XYZ. I will sell AAA at the open. XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca. No entries until the account is flat."), lines.join("\n"));
  b.positions = [{ symbol: "AAA", qty: 5, marketValue: 50, avgEntryPrice: 10, unrealizedPl: 0 }];
  lines = await buildChecklist({ store, broker: b, feed: "iex" });
  assert.ok(lines.includes("- Account is HOLDING AAA. I will sell it at the open and make no entries until the account is flat."), lines.join("\n"));
});

test("fixes 1 and 2 in the worker: a short held outside the session: flagged not flat, the short wording, one short alert, and a stored short_position_seen row", async () => {
  const b = new FakeBroker();
  b.calendar = [{ date: "2026-10-30", open: "09:30", close: "16:00" }, { date: "2026-11-02", open: "09:30", close: "16:00" }, { date: "2026-11-03", open: "09:30", close: "16:00" }];
  b.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "" };
  b.positions = [short("XYZ", -5)];
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const r = rig({ broker: b, log: (level, event, data) => logs.push({ level, event, ...(data ? { data } : {}) }) });
  await r.at("2026-11-03T13:00:00Z");
  await r.at("2026-11-03T13:00:10Z");
  assert.equal((await r.store.getControl<NotFlatState>(CONTROL_NOT_FLAT))?.on, true);
  const alerts = r.said("alerts");
  assert.ok(alerts.some((t) => t === "**Michael: positions are held outside the session (XYZ) and nothing had flagged it.** Flagged as not flat: no entries until the account is flat. XYZ reads -5 shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca.\nPaper trading only."), alerts.join("\n"));
  assert.equal(alerts.filter((t) => t.startsWith(SHORT_TEXT)).length, 1, "one short alert that day");
  assert.ok(r.bot.posts.some((p) => p.channel === "alerts" && p.mention && p.text.startsWith(SHORT_TEXT)), "naming Michael");
  const rows = logs.filter((l) => l.event === "short_position_seen");
  assert.ok(rows.length >= 1 && rows.every((l) => l.level === "warn"), "stored (warn level is always stored)");
  assert.deepEqual({ symbol: rows[0]!.data!.symbol, qty: rows[0]!.data!.qty, where: rows[0]!.data!.where }, { symbol: "XYZ", qty: -5, where: "not-flat check" });
  assert.equal(b.count("submitEntry") + b.count("submitSell"), 0);
});

test("fix 2: status shows each held symbol's signed count (shorts first, kept short); nothing held: the line as before", async () => {
  assert.equal(heldCounts([]), "");
  assert.equal(heldCounts([{ symbol: "AAA", qty: 5 }, { symbol: "XYZ", qty: -5 }]), " (XYZ -5, AAA 5)");
  const many = Array.from({ length: 15 }, (_, i) => ({ symbol: `S${i}`, qty: i + 1 }));
  assert.equal(heldCounts(many), ` (${many.slice(0, 12).map((p) => `${p.symbol} ${p.qty}`).join(", ")}, 3 more)`);
  const b = new FakeBroker();
  b.positions = [short("XYZ", -5)];
  const r = rig({ broker: b, bot: new FakeBot() });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("status", "2026-11-01T22:11:00Z");
  await r.at("2026-11-01T22:11:05Z");
  const st = r.said("commands").find((t) => t.startsWith("**Status**"));
  assert.ok(st && /positions now: 1 \(XYZ -5\)$/m.test(st), st ?? "no status reply");
});

// The structure: no buy-to-cover path. Only `submitEntry` sends side buy (alpaca-trading.ts), only the order gate calls it in the worker, and
// the new code sends nothing.
function srcFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? srcFiles(p) : p.endsWith(".ts") ? [p] : [];
  });
}
test("structure: no new buy path; the short-position code sends nothing", () => {
  const src = new URL("../src", import.meta.url).pathname;
  const files = srcFiles(src);
  const buys = files.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => ({ f: f.slice(src.length + 1), i, l })).filter((x) => /side:\s*"buy"\s*,/.test(x.l)));
  assert.deepEqual(buys.map((x) => x.f), ["alpaca-trading.ts"]);
  const at = readFileSync(join(src, "alpaca-trading.ts"), "utf8");
  const buyLine = at.split("\n").findIndex((l) => /side:\s*"buy"\s*,/.test(l));
  const fnStart = at.split("\n").slice(0, buyLine).map((l) => /^\s*async (\w+)\(/.exec(l)?.[1]).filter(Boolean).at(-1);
  assert.equal(fnStart, "submitEntry");
  const callers = files.filter((f) => !f.includes("/tools/")).filter((f) => /\.submitEntry\(/.test(readFileSync(f, "utf8"))).map((f) => f.slice(src.length + 1));
  assert.deepEqual(callers, ["gate.ts"]);
  const sw = readFileSync(join(src, "short-watch.ts"), "utf8");
  for (const word of ["submitEntry", "submitSell", "replaceOrder", "cancelOrder", "cancelAllOrders", "broker"]) assert.ok(!sw.includes(word), `short-watch.ts never names ${word}`);
});
