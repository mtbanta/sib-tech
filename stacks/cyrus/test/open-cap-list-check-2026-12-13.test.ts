// Pieces 2 and 2b of the screen-after-open proposal (builds/c2-proposal-2026-12-13-screen-after-open-revised.md, "Final decisions" and section 5):
// the position cap (MAX_OPEN_POSITIONS; Michael's answers 10 and 11 of 2026-12-13, "Position cap 20.", "On paper, a list of 30 with a cap of 20.") and
// the list check (LIST_CHECK; his answer 13, "Add the gate check that refuses any name not on the current list."). Both ship switched off (his rule:
// "Every piece ships switched off, so a deploy changes nothing about trading until I turn it on (... the position cap off until I say)").
// Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_MAX_OPEN_POSITIONS, MIN_MAX_OPEN_POSITIONS, loadSettings, parseListCheck, parseMaxOpenPositions } from "../src/config.ts";
import { NOT_ON_LIST, OPEN_CAP_REACHED, OrderGate, openCapApplies, openSymbolCount } from "../src/gate.ts";
import type { Signal } from "../src/strategy.ts";
import { ensureDay } from "../src/morning.ts";
import { CONTROL_STOP, MemoryStore, type DayRecord, type OrderRecord } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { LOAD_AFTERNOON_PHASE, LOAD_PHASE } from "../src/load-mode.ts";
import { FakeBroker } from "./helpers.ts";
import { FAKE_ENV } from "./fakes.ts";

const D = "2026-11-02";
const NOW = new Date("2026-11-02T15:30:00Z"); // 10:30 New York, an hour into the session

async function setup(opts: { maxOpenPositions?: number | null; listCheck?: boolean; liveList?: string[] | null } = {}) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const said: Array<{ ch: string; text: string }> = [];
  const now = NOW;
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const governor = new Governor(() => now.getTime());
  const view = new BrokerView(broker, () => now.getTime());
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now: () => now, sleep: async () => undefined });
  await ensureDay({ broker, store, now: () => now, say: say as any, liquidator } as any, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" }, ...(opts.liveList !== undefined ? { liveList: opts.liveList } : {}) });
  const gate = new OrderGate({ broker, store, view, governor, now: () => now, say: say as any, note: () => undefined, ...(opts.maxOpenPositions !== undefined ? { maxOpenPositions: opts.maxOpenPositions } : {}), ...(opts.listCheck !== undefined ? { listCheck: opts.listCheck } : {}) });
  const signal = (symbol: string, price = 50, ageSeconds = 5): Signal => ({ symbol, price, tradeTime: new Date(now.getTime() - ageSeconds * 1000), stopPrice: Math.round(price * 0.985 * 100) / 100, takeProfitPrice: Math.round(price * 1.0025 * 100) / 100 });
  return { store, broker, gate, signal, view, governor };
}

// ---------------- the settings ----------------

test("MAX_OPEN_POSITIONS: off by default and when absent; \"off\" (any case); a whole number from 1 to 28; anything else is off with a warning naming the setting", () => {
  assert.equal(MIN_MAX_OPEN_POSITIONS, 1);
  assert.equal(MAX_MAX_OPEN_POSITIONS, 28, "the most open symbols the fixed reserve of 80 covers (section 9.3)");
  for (const off of [undefined, "", "  ", "off", "OFF", " Off "]) assert.deepEqual(parseMaxOpenPositions(off), { cap: null, warning: null }, String(off));
  for (const ok of ["1", "20", " 25 ", "28"]) assert.deepEqual(parseMaxOpenPositions(ok), { cap: Number(ok.trim()), warning: null }, ok);
  for (const bad of ["0", "29", "100", "-5", "2.5", "20x", "twenty", "1e1", "0x14", "123456789012345678901234567890"]) {
    const p = parseMaxOpenPositions(bad);
    assert.equal(p.cap, null, bad);
    assert.match(p.warning ?? "", /^Setting MAX_OPEN_POSITIONS is ".{1,23}", not "off" or a whole number from 1 to 28: using the default, off$/, bad);
  }
});

test("LIST_CHECK: off by default and when absent; \"on\" or \"off\" in any case; anything else is off with a warning naming the setting", () => {
  for (const off of [undefined, "", "off", "OFF"]) assert.deepEqual(parseListCheck(off), { on: false, warning: null }, String(off));
  for (const on of ["on", "ON", " On "]) assert.deepEqual(parseListCheck(on), { on: true, warning: null }, on);
  for (const bad of ["yes", "true", "1", "onn"]) {
    const p = parseListCheck(bad);
    assert.equal(p.on, false, bad);
    assert.match(p.warning ?? "", /^Setting LIST_CHECK is ".{1,23}", not "on" or "off": using the default, off$/, bad);
  }
});

test("loadSettings: both off without the settings; the values in use and their warnings otherwise", () => {
  const s = loadSettings({ ...FAKE_ENV });
  assert.equal(s.maxOpenPositions, null);
  assert.equal(s.listCheck, false);
  assert.deepEqual(s.warnings, []);
  const on = loadSettings({ ...FAKE_ENV, MAX_OPEN_POSITIONS: "20", LIST_CHECK: "on" });
  assert.equal(on.maxOpenPositions, 20);
  assert.equal(on.listCheck, true);
  const bad = loadSettings({ ...FAKE_ENV, MAX_OPEN_POSITIONS: "40", LIST_CHECK: "maybe" });
  assert.equal(bad.maxOpenPositions, null);
  assert.equal(bad.listCheck, false);
  assert.equal(bad.warnings.length, 2);
});

// Friday 2026-12-18 release (Michael's decision 1 of 2026-12-16 evening): the after-open list switched on.
test("fly.toml: the cap 20 and the list check on; LIVE_LIST_SIZE 30 (Friday 2026-12-18 release)", () => {
  const toml = readFileSync(new URL("../fly.toml", import.meta.url), "utf8");
  assert.match(toml, /\n  MAX_OPEN_POSITIONS = "20"\n/);
  assert.match(toml, /\n  LIST_CHECK = "on"\n/);
  assert.match(toml, /\n  LIVE_LIST_SIZE = "30"\n/);
});

test("structure: the worker gives the gate both settings; worker_started records both", () => {
  const worker = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.match(worker, /maxOpenPositions: deps\.settings\.maxOpenPositions \?\? null,/);
  assert.match(worker, /listCheck: deps\.settings\.listCheck === true,/);
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /logWorkerStarted\(logAndStore, \{[^}]*maxOpenPositions: settings\.maxOpenPositions === null \? "off" : settings\.maxOpenPositions, listCheck: settings\.listCheck \? "on" : "off" \}\);/);
});

// ---------------- the position cap ----------------

test("openSymbolCount: held or working symbols, each once, never the signal's own symbol", () => {
  assert.equal(openSymbolCount(new Set(["A", "B"]), [{ symbol: "B" }, { symbol: "C" }], "Z"), 3);
  assert.equal(openSymbolCount(new Set(["A", "B"]), [{ symbol: "B" }, { symbol: "C" }], "A"), 2);
  assert.equal(openSymbolCount(new Set(), [], "A"), 0);
});

test("openCapApplies: a normal day; not a load day (window on or ended); not in the afternoon load window", () => {
  const base = { openAt: new Date("2026-11-02T14:30:00.000Z"), closeAt: new Date("2026-11-02T21:00:00.000Z"), isTradingDay: true } as Pick<DayRecord, "openAt" | "closeAt" | "isTradingDay">;
  assert.equal(openCapApplies({ ...base, phases: {} } as any, NOW), true);
  assert.equal(openCapApplies({ ...base, phases: { [LOAD_PHASE]: "on" } } as any, NOW), false);
  assert.equal(openCapApplies({ ...base, phases: { [LOAD_PHASE]: "ended" } } as any, NOW), false);
  const afternoon = { ...base, phases: { [LOAD_AFTERNOON_PHASE]: "2026-11-02T17:00:00.000Z" } } as any; // 12:00 New York
  assert.equal(openCapApplies(afternoon, new Date("2026-11-02T17:10:00.000Z")), false, "inside the window");
  assert.equal(openCapApplies(afternoon, new Date("2026-11-02T18:00:00.000Z")), true, "after the window's 30 minutes");
});

test("cap off (not given, or null): no cap at all", async () => {
  for (const cap of [undefined, null] as const) {
    const s = await setup(cap === undefined ? {} : { maxOpenPositions: cap });
    for (const sym of ["A", "B", "C", "D", "E"]) assert.equal((await s.gate.enter(s.signal(sym))).status, "sent", `${sym} with cap ${cap}`);
  }
});

test("cap 2: the third symbol is refused while two are working; when one closes, the next signal takes the slot; refusals are one row a minute", async () => {
  const s = await setup({ maxOpenPositions: 2 });
  assert.equal((await s.gate.enter(s.signal("A"))).status, "sent");
  assert.equal((await s.gate.enter(s.signal("B"))).status, "sent");
  for (let i = 0; i < 3; i++) assert.deepEqual(await s.gate.enter(s.signal("C")), { status: "refused", reason: OPEN_CAP_REACHED });
  assert.equal(s.broker.count("submitEntry"), 2);
  assert.equal((await s.store.listRefusals(D)).length, 0, "not one row each");
  await s.gate.flush();
  const rows = await s.store.listRefusals(D);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.reason, OPEN_CAP_REACHED);
  assert.deepEqual(rows[0]!.detail, { count: 3 });
  // A closes: its slot is free for the next signal.
  const a = (await s.store.listOrders(D)).find((o) => o.symbol === "A")!;
  await s.store.updateOrder(a.clientOrderId, { status: "filled", closedAt: NOW.toISOString() });
  assert.equal((await s.gate.enter(s.signal("C"))).status, "sent");
  assert.deepEqual(await s.gate.enter(s.signal("D")), { status: "refused", reason: OPEN_CAP_REACHED });
});

test("cap 1: a symbol held in the account view counts even after its order row closed; the signal's own symbol is never counted against itself", async () => {
  const s = await setup({ maxOpenPositions: 1 });
  assert.equal((await s.gate.enter(s.signal("A"))).status, "sent");
  // A filled and its row closed, but the (up to 15 s old) view still shows it held.
  const a = (await s.store.listOrders(D)).find((o) => o.symbol === "A")!;
  await s.store.updateOrder(a.clientOrderId, { status: "filled", closedAt: NOW.toISOString() });
  s.broker.positions = [{ symbol: "A", qty: 20, qtyAvailable: 0, marketValue: 1000, avgEntryPrice: 50, unrealizedPl: 0 }];
  s.view.invalidate();
  assert.deepEqual(await s.gate.enter(s.signal("B")), { status: "refused", reason: OPEN_CAP_REACHED });
  // A again: refused by the existing "already holding" rule, not by the cap.
  const again = await s.gate.enter(s.signal("A"));
  assert.equal(again.status, "refused");
  assert.notEqual((again as { reason: string }).reason, OPEN_CAP_REACHED);
});

test("cap 1: two signals at the same moment cannot both take the last slot (calls are handled one at a time)", async () => {
  const s = await setup({ maxOpenPositions: 1 });
  const [x, y, z] = await Promise.all([s.gate.enter(s.signal("A")), s.gate.enter(s.signal("B")), s.gate.enter(s.signal("C"))]);
  assert.deepEqual([x.status, y.status, z.status], ["sent", "refused", "refused"]);
  assert.equal(s.broker.count("submitEntry"), 1);
});

test("cap 1 on a load day: not applied (for now; section 5)", async () => {
  const s = await setup({ maxOpenPositions: 1 });
  await s.store.updateDay(D, { phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z", [LOAD_PHASE]: "ended" } });
  const a = await s.gate.enter(s.signal("A"));
  const b = await s.gate.enter(s.signal("B"));
  assert.notEqual((a as { reason?: string }).reason, OPEN_CAP_REACHED);
  assert.notEqual((b as { reason?: string }).reason, OPEN_CAP_REACHED);
});

// ---------------- the list check ----------------

test("list check on: a name on the current list passes; one not on it is refused before any request to Alpaca; no list refuses (fails closed)", async () => {
  const s = await setup({ listCheck: true, liveList: ["AAA", "BBB"] });
  assert.equal((await s.gate.enter(s.signal("AAA"))).status, "sent");
  s.view.invalidate(); // a stale view: a check placed after the snapshot would make a request here
  const before = s.broker.calls.length;
  assert.deepEqual(await s.gate.enter(s.signal("ZZZ")), { status: "refused", reason: NOT_ON_LIST });
  assert.equal(s.broker.calls.length, before, "no request for a refused name");
  // A new list is in force at once (a re-screen or the afternoon load window writes it).
  await s.store.updateDay(D, { liveList: ["ZZZ"] });
  assert.equal((await s.gate.enter(s.signal("ZZZ"))).status, "sent");
  assert.deepEqual(await s.gate.enter(s.signal("BBB")), { status: "refused", reason: NOT_ON_LIST });
  for (const list of [null, []] as const) {
    const t = await setup({ listCheck: true, liveList: list as string[] | null });
    assert.deepEqual(await t.gate.enter(t.signal("AAA")), { status: "refused", reason: NOT_ON_LIST }, JSON.stringify(list));
  }
  await s.gate.flush();
  const rows = (await s.store.listRefusals(D)).filter((r) => r.reason === NOT_ON_LIST);
  assert.equal(rows.length, 1, "counted, one row a minute");
});

test("list check off (not given, or false): a name not on the list is not refused for it", async () => {
  for (const listCheck of [undefined, false] as const) {
    const s = await setup({ liveList: ["AAA"], ...(listCheck === undefined ? {} : { listCheck }) });
    assert.equal((await s.gate.enter(s.signal("ZZZ"))).status, "sent", String(listCheck));
  }
});

test("the stop flag and the approval still come first with both switched on", async () => {
  const s = await setup({ listCheck: true, maxOpenPositions: 1, liveList: [] });
  await s.store.setControl(CONTROL_STOP, { on: true, at: "t", reason: "test" });
  assert.deepEqual(await s.gate.enter(s.signal("ZZZ")), { status: "refused", reason: "stop flag is set" });
  await s.store.setControl(CONTROL_STOP, { on: false, at: "t", reason: "test" });
  await s.store.updateDay(D, { status: "pending" });
  assert.deepEqual(await s.gate.enter(s.signal("ZZZ")), { status: "refused", reason: "no limits approved for today" });
});

// ---------------- round 1 of group 1 (B2, N4): the count's rows and the cap's place ----------------

const row = (symbol: string, over: Partial<OrderRecord>): OrderRecord => ({ clientOrderId: `cyrus-20261102-${symbol}-1`, tradeDate: D, symbol, qty: 10, referencePrice: 50, stopPrice: 49, takeProfitPrice: 51, status: "intent", alpacaOrderId: null, filledQty: null, filledAvgPrice: null, note: null, createdAt: NOW.toISOString(), ...over });

test("cap 1: an intent row (recorded, the order not yet confirmed), a filled row not yet in the view and a partly filled row each hold the slot; a row cancelled with nothing filled does not", async () => {
  for (const [label, over, counts] of [
    ["intent", { status: "intent" }, true],
    ["filled, not closed, not in the view", { status: "filled", filledQty: 10, filledAvgPrice: 50 }, true],
    ["partly filled", { status: "submitted", alpacaOrderId: "x1", filledQty: 4, filledAvgPrice: 50 }, true],
    ["cancelled with nothing filled", { status: "canceled", alpacaOrderId: "x2", filledQty: 0 }, false],
  ] as Array<[string, Partial<OrderRecord>, boolean]>) {
    const s = await setup({ maxOpenPositions: 1 });
    await s.store.insertOrder(row("B", over));
    assert.deepEqual(s.broker.positions, [], label);
    const r = await s.gate.enter(s.signal("C"));
    if (counts) assert.deepEqual(r, { status: "refused", reason: OPEN_CAP_REACHED }, label);
    else assert.equal(r.status, "sent", label);
  }
});

test("cap refusals take no trades-a-minute slot (the cap is checked before the governor)", async () => {
  const s = await setup({ maxOpenPositions: 2 });
  await s.gate.enter(s.signal("A"));
  await s.gate.enter(s.signal("B"));
  for (const sym of ["C", "D", "E", "F"]) assert.deepEqual(await s.gate.enter(s.signal(sym)), { status: "refused", reason: OPEN_CAP_REACHED });
  assert.equal(s.governor.tradesInLastMinute(), 2, "only the two entries sent");
});

test("the cap comes after the existing checks: a stale price is reported as such even at the cap", async () => {
  const s = await setup({ maxOpenPositions: 1 });
  await s.gate.enter(s.signal("A"));
  const r = await s.gate.enter(s.signal("B", 50, 600));
  assert.deepEqual(r, { status: "refused", reason: "price is missing or stale" });
});

// Round 3 of group 1, note 1 (the reviewer's measurement M20, adopted): the cap is checked before the broker-settings repair.
test("cap 1: at the cap with the broker settings needing repair, the refusal sends no setAccountConfig", async () => {
  const s = await setup({ maxOpenPositions: 1 });
  assert.equal((await s.gate.enter(s.signal("A"))).status, "sent");
  s.broker.config = { maxMarginMultiplier: 4, noShorting: false, suspendTrade: false };
  s.view.invalidate();
  const before = s.broker.count("setAccountConfig");
  assert.deepEqual(await s.gate.enter(s.signal("B")), { status: "refused", reason: OPEN_CAP_REACHED });
  assert.equal(s.broker.count("setAccountConfig"), before, "no repair request for a refused entry");
});
