// R1 (Michael's item b of 2026-12-07, night, word for word): "R1, behind a setting or day switch, off by default: when a move is partly filled
// and no further piece comes within a short grace (set from the gaps between pieces in Alpaca's fill records, Friday and today), replace its
// limit once at the stop plus 2 cents; one per position per close-out, no loop; any refusal or unclear answer leaves today's path. Group 1
// and group 2. I switch it on for a close-out as the live test." CC's readings R1-1 to R1-8 (for Michael to confirm).
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { R1_CLIENT_TIMEOUT_FLOOR_MS, R1_GRACE_MS, R1_MIN_LEFT_MS, R1_VIEW_MAX_AGE_MS, MOVE_FILL_WAIT_MS, MoveWatch, type R1Row } from "../src/moved-take-profit.ts";
import type { Liquidator } from "../src/sells.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { parseCommand, ensureDay, NextSessionFinder } from "../src/morning.ts";
import { R1_PHASE, r1On, r1StatusLine } from "../src/r1.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";
import { CommandProcessor, helpTopic } from "../src/commands.ts";
import { closeOut } from "../src/closeout.ts";
import type { Order } from "../src/alpaca-trading.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";
import { D, driveSale, holdPosition, partialScenario, r1World, type R1World } from "./r1-sim.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle } from "./rig.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { MOVE_PRICE_ALL_AT_FLOOR } from "../src/moved-take-profit.ts";

// P-all (Michael's item 1 of 2026-12-08) is switched off for each test of this file and back on after it (CC's decision of 2026-12-08):
// these tests drive R1, which acts only on a move priced above the floor; under P-all every move is at the floor and R1 skips it.
// The release's own setting, read before any hook changes it (the R1 replies' P-all clause depends on it).
const PALL_DEFAULT_ON = MOVE_PRICE_ALL_AT_FLOOR.on;
beforeEach(() => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
});
afterEach(() => {
  MOVE_PRICE_ALL_AT_FLOOR.on = true;
});

const KEY = `${D}|close-out`;
// The 1 s the fill wait grew by (Michael's item 2 of 2026-12-08, evening: 2 s to 3 s); the tests that depend on the time left in the fill
// wait move their pieces this much later.
const SHIFT = MOVE_FILL_WAIT_MS - 2_000;
const rows = (w: R1World) => w.logs.filter((l) => l.e === "r1_replace").map((l) => l.d as unknown as R1Row);
const skips = (w: R1World) => w.logs.filter((l) => l.e === "r1_skipped").map((l) => l.d as Record<string, unknown>);
const summary = (w: R1World) => w.logs.filter((l) => l.e === "r1_summary").map((l) => l.d as Record<string, unknown>);
const rel = (w: R1World, t0: number) => ({ replaces: w.sim.replaceCalls.map((x) => [x.at - t0, x.change.limitPrice]), sells: w.sim.sellLog.map((x) => [x.symbol, x.qty, x.at - t0]), cancelAll: w.sim.cancelAllAt.map((x) => x - t0) });
async function sale(w: R1World, r1: boolean, reason = "close-out") {
  const r = await w.liquidator.flatten({ reason, tradeDate: D, ...(r1 ? { r1: { key: KEY } } : {}) });
  w.sim.advance(5_000);
  return r;
}
// The lane requests the sale asked the gate for (the quantity named).
function spyLane(w: R1World): Array<{ orderId: string; qty: number; limitPrice: number; heldAtAsk: number }> {
  const seen: Array<{ orderId: string; qty: number; limitPrice: number; heldAtAsk: number }> = [];
  const orig = w.gate.replaceInLane.bind(w.gate);
  w.gate.replaceInLane = ((req, v, o) => {
    seen.push({ orderId: req.orderId, qty: req.qty, limitPrice: req.limitPrice, heldAtAsk: w.sim.heldQty(req.symbol) });
    return orig(req, v, o);
  }) as typeof w.gate.replaceInLane;
  return seen;
}

// ------------------------------------------------------------------ the constants and the switch ------------------------------------------------------------------
test("R1-2: the grace is 300 ms (CC's decision from Alpaca's fill records); the sale's read serves R1's check for 9 s (8 s before the 3 s fill wait of 2026-12-08, evening), under the lane's 10 s cap; every new row is stored", () => {
  assert.equal(R1_GRACE_MS, 300);
  assert.equal(R1_VIEW_MAX_AGE_MS, 9_000);
  assert.ok(R1_VIEW_MAX_AGE_MS <= 10_000);
  for (const e of ["r1_switch", "r1_not_stored", "r1_replace", "r1_skipped", "r1_summary"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
});

test("R1-1: `r1 on`, `r1 off` and `r1` are commands; anything else after `r1` is not; the switch reads only an exact stored \"on\", so every day starts off", () => {
  assert.deepEqual(parseCommand("r1 on"), { kind: "r1", on: true });
  assert.deepEqual(parseCommand("R1 OFF"), { kind: "r1", on: false });
  assert.deepEqual(parseCommand("r1"), { kind: "r1Status" });
  assert.equal(parseCommand("r1 maybe").kind, "unknown");
  assert.equal(parseCommand("r1 on now").kind, "unknown");
  assert.equal(r1On(null), false);
  assert.equal(r1On({ phases: {} }), false);
  assert.equal(r1On({ phases: { [R1_PHASE]: "off" } }), false);
  assert.equal(r1On({ phases: { [R1_PHASE]: "On" } }), false);
  assert.equal(r1On({ phases: { [R1_PHASE]: "on" } }), true);
  assert.equal(r1StatusLine({ phases: {} } as unknown as DayRecord), "", "nothing in `status` on a day it is off");
  assert.match(r1StatusLine({ tradeDate: D, phases: { [R1_PHASE]: "on" } } as unknown as DayRecord), /^R1 today: on \(sends nothing under P-all\)$/);
});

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
  return { store, events, written, send, bot };
}

test("R1-1: in session `r1 on` is stored for today only, the worker's copy at once, one `r1_switch` row; `r1` says so; `r1 off` clears it; plain one-line replies with no footer and no dashes", async () => {
  const w = await cmdWorld(`${D}T15:00:00Z`, [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  // Michael's messaging fix of 2026-12-17: the reply is the day's summary (with "- R1: on"); the old words are in `help r1`.
  const on = await w.send("r1 on");
  assert.match(on, /^\*\*Monday 2026-11-02: set \(pending\)\*\*\n[^]*\n- R1: on\n/);
  const help = helpTopic("r1");
  assert.match(help, /\nBefore the day's open: R1 on for <day> \(its session opens at <open time>\): in the regular close-out, the first mid-day close-out and the afternoon window's close-out \(each with its retries; not the second mid-day close-out, 12:30 PM CT by default\), .* has its limit replaced once at the stop plus 2 cents; it is sent only when at least 1\.3 s of the 3 s fill wait is left, so it may not fire often; any refusal or unclear answer leaves the usual sale; while every close-out move is priced at the stop plus 2 cents \(P-all\), R1 finds each one already there and sends nothing\. It applies from the next close-out try that starts\. A try already selling keeps its setting; the close-out's next try reads the switch again\. For that day only: off again at the start of the next trading day, or with `r1 off`\.\n/);
  assert.ok(help.includes("\nIn its session: For today only: off again at the start of the next trading day, or with `r1 off`.\n"), help);
  assert.equal((await w.store.getDay(D))?.phases[R1_PHASE], "on");
  assert.equal((await w.store.getDay("2026-11-03"))?.phases[R1_PHASE], undefined);
  assert.equal(w.written.at(-1)!.phases[R1_PHASE], "on");
  assert.deepEqual(w.events.at(-1), { event: "r1_switch", data: { date: D, on: true, was: false } });
  // The reply's P-all clause is fixed text in r1.ts; it is true only while MOVE_PRICE_ALL_AT_FLOOR is on (switch it off and these words
  // must change with it). The test file's hooks switch P-all off for each test, so the release default is read from the hooks' own value.
  assert.equal(PALL_DEFAULT_ON, true, "the R1 replies say P-all is on: the switch must be on by default");
  // The reply's 1.3 s and 3 s are written out in r1.ts; they must be R1_MIN_LEFT_MS and MOVE_FILL_WAIT_MS.
  assert.ok(help.includes(`at least ${R1_MIN_LEFT_MS / 1000} s of the ${MOVE_FILL_WAIT_MS / 1000} s fill wait is left`));
  assert.match(await w.send("r1 on"), /^\*\*Monday 2026-11-02: set \(pending\)\*\*\n[^]*\n- R1: on\n/);
  assert.match(await w.send("r1"), /^R1 for Monday 2026-11-02: on\. /);
  const off = await w.send("r1 off");
  assert.match(off, /^\*\*Monday 2026-11-02: set \(pending\)\*\*\n/);
  assert.ok(!off.includes("- R1:"), off);
  assert.ok(help.includes("\n`r1 off`: R1 off for <day> (its session opens at <open time>): close-outs sell partly filled moves the usual way."), help);
  assert.equal((await w.store.getDay(D))?.phases[R1_PHASE], "off");
  assert.match(await w.send("r1"), /^R1 for Monday 2026-11-02: off\. /);
  for (const t of w.bot.posts.map((p) => p.text)) {
    assert.doesNotMatch(t, /[\u2013\u2014]/, t);
    assert.doesNotMatch(t, /Paper trading only|research input/i, t);
    // The `r1` status reply stays one line; a setting reply is now the day's summary, one line a setting.
    assert.ok(!t.includes("\n") || t.startsWith("**Monday 2026-11-02: set (pending)**\n"), "one line, or the summary: " + t);
  }
});

test("R1-1: after the close `r1 on` is stored for the next trading day (named), not the closed day; `r1` shows it; no record yet: nothing stored, one `r1_not_stored` row", async () => {
  const w = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  // Michael's messaging fix of 2026-12-17: the reply is the summary of the day it was stored for; the old words are in `help r1`.
  assert.match(await w.send("r1 on"), /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n[^]*\n- R1: on\n/);
  assert.ok(helpTopic("r1").includes("Sent after the close: R1 on stored for <day>, the next trading day (its session opens at <open time>), because <the day it was sent>'s session has closed."), helpTopic("r1"));
  assert.equal((await w.store.getDay("2026-11-03"))?.phases[R1_PHASE], "on");
  assert.equal((await w.store.getDay(D))?.phases[R1_PHASE], undefined);
  assert.deepEqual(w.events.at(-1), { event: "r1_switch", data: { date: "2026-11-03", on: true, was: false, sentOn: D, nextTradingDay: true } });
  assert.match(await w.send("r1"), /Stored on for Tuesday 2026-11-03, the next trading day\./);
  const n = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full("2026-11-03")], [D]);
  assert.match(await n.send("r1 on"), /^\*\*Refused\*\* `r1 on`: Nothing was stored: .*there is no limits request for that day yet/);
  assert.equal(n.events.at(-1)!.event, "r1_not_stored");
});

test("R1-1 (group 2, round 1): `r1 on` after today's regular close-out has run but before the close is still stored for today, and the reply says plainly that nothing is left today and to send it after the close for the next trading day", async () => {
  const w = await cmdWorld(`${D}T20:50:00Z`, [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  await setPhase(w.store, D, "closeout", `${D}T20:45:30Z`, { flat: "yes" });
  const on = await w.send("r1 on");
  // Michael's messaging fix of 2026-12-17: the summary first, then this warning kept whole with its marker.
  assert.match(on, /^\*\*Monday 2026-11-02: set \(pending\)\*\*\n[^]*\n- R1: on\n/);
  assert.ok(on.endsWith("\n**Warning** `r1 on`: R1 on stored for Monday 2026-11-02, but its regular close-out has already run, so nothing is left for R1 to do that day. For the next trading day, send `r1 on` after the close."), on);
  assert.equal((await w.store.getDay(D))?.phases[R1_PHASE], "on", "where it is stored is unchanged");
  assert.equal((await w.store.getDay("2026-11-03"))?.phases[R1_PHASE], undefined);
});

test("R1-1 (group 2, note): after 11:00 PM CT `r1` names the trading day it reads (New York's date), not \"today\"", async () => {
  const w = await cmdWorld("2026-11-03T05:30:00Z", [full(D), full("2026-11-03")], [D, "2026-11-03"]);
  assert.match(await w.send("r1"), /^R1 for Tuesday 2026-11-03: off\. /);
});

test("R1-1: the close-out passes R1 to its sale only when given it (the worker gives it for the regular, mid-day and afternoon close-outs, never the carried or emergency path, `flatten` or the loss stop)", async () => {
  const w = r1World();
  const seen: Array<Record<string, unknown>> = [];
  const liquidator = { flatten: async (o: Record<string, unknown>) => (seen.push(o), { flat: true, remaining: [], sold: [], errors: [] }) } as unknown as Liquidator;
  const deps = { broker: w.sim, liquidator, store: new MemoryStore(), now: () => new Date(w.sim.simMs), say: async () => true };
  await closeOut(deps, D, { path: "midday", alert: false, r1: { key: "k1" } });
  await closeOut(deps, D, { path: "midday", alert: false });
  assert.deepEqual(seen[0]!.r1, { key: "k1" });
  assert.equal(seen[1]!.r1, undefined);
  // The worker's callers, read from its source: r1For only at the three close-out phases, with their own keys.
  const src = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  const calls = [...src.matchAll(/closeOut\(this\.closeoutDeps\(\), date, \{([^\n]*)\}\)/g)].map((m) => m[1]!);
  // Six on main since piece A (three sessions): the emergency, regular, first mid-day, second mid-day (12:30), afternoon and carried
  // close-outs; three carry R1. The second mid-day close-out does not (Michael's item names no such close-out; giving it R1 is for him).
  assert.equal(calls.length, 6);
  assert.equal(calls.filter((c) => c.includes("...(r1 ? { r1 } : {})")).length, 3);
  for (const c of calls.filter((x) => /path: "(emergency|carried)"/.test(x))) assert.ok(!c.includes("r1"), c);
  const phase2 = src.slice(src.indexOf("private async middayPhase2("), src.indexOf("private async afternoonCloseoutPhase("));
  assert.ok(phase2.includes("closeOut(this.closeoutDeps()") && !phase2.includes("r1"), "the second mid-day close-out has no R1");
  assert.deepEqual([...src.matchAll(/this\.r1For\(date, `([^`]*)`\)/g)].map((m) => m[1]), ["${date}|close-out", "${date}|midday", '${date}|afternoon|${windowStart ?? ""}']);
});

// The worker (r1For): off unless that day's record has it on. An approved, armed day in the simulator with one filled position, the
// mid-day cycle off; the worker's liquidator is watched for what each close-out sale is given.
async function armedDay(r1Command: string | null) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.calendar = [{ date: D, open: "09:30", close: "16:00" }, { date: "2026-11-03", open: "09:30", close: "16:00" }];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, midday: false });
  const given: Array<Record<string, unknown>> = [];
  const liq = (r.worker as unknown as { liquidator: Liquidator }).liquidator;
  const orig = liq.flatten.bind(liq);
  liq.flatten = ((o: Parameters<Liquidator["flatten"]>[0]) => (given.push(o as unknown as Record<string, unknown>), orig(o))) as Liquidator["flatten"];
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  await r.at("14:30:05");
  const id = clientOrderIdFor(D, "AAA", 1);
  await sim.submitEntry({ symbol: "AAA", qty: 3, stopPrice: 18, takeProfitPrice: 22, referencePrice: 20, clientOrderId: id });
  sim.fillEntry(id, 20);
  await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "AAA", qty: 3, referencePrice: 20, stopPrice: 18, takeProfitPrice: 22, status: "filled", alpacaOrderId: null, filledQty: 3, filledAvgPrice: 20, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
  if (r1Command) {
    r.ownerSays(r1Command, "15:00:00");
    await r.at("15:00:05");
  }
  await r.at("20:54:00");
  await r.at("20:55:00");
  for (let i = 0; i < 400 && !(await r.store.getDay(D))!.phases.closeout; i++) await settle();
  return { sim, r, closeouts: given.filter((o) => o.reason === "close-out") };
}

test("R1-1, the worker: with no `r1 on` the close-out's sale is given no R1 (today's path); after `r1 on` the same day it is given the close-out's key; the next trading day's record starts off", async () => {
  const off = await armedDay(null);
  assert.ok(off.closeouts.length >= 1, "the close-out sold");
  for (const o of off.closeouts) assert.equal(o.r1, undefined);
  assert.equal(off.sim.positionsCount(), 0);
  const on = await armedDay("r1 on");
  assert.ok(on.closeouts.length >= 1);
  for (const o of on.closeouts) assert.deepEqual(o.r1, { key: `${D}|close-out` });
  const offAgain = await armedDay("r1 off");
  for (const o of offAgain.closeouts) assert.equal(o.r1, undefined);
  // The evening post builds the next trading day's record: R1 is off there.
  await on.r.at("22:10:00");
  const next = await on.r.store.getDay("2026-11-03");
  assert.ok(next, "the next day's record exists");
  assert.equal(r1On(next), false);
});

// ------------------------------------------------------------------ R1-8: off by default ------------------------------------------------------------------
// The backstop: the figures are piece a's own (1e7ec7f), measured by running these same scenarios (r1-sim.ts imports nothing R1 adds) on
// piece a's code before R1 was added: the same replace at the same moment, the same cancel and market sale, the same number of requests.
for (const [name, waitEvent, pieces] of [
  ["one piece, plain pauses", false, [{ atMs: 200, qty: 6 }]],
  ["one piece, live wait", true, [{ atMs: 200, qty: 6 }]],
  ["two pieces 200 ms apart, live wait", true, [{ atMs: 200, qty: 3 }, { atMs: 400, qty: 3 }]],
] as const) {
  // Piece a's moments plus the 1 s the fill wait grew by (Michael's item 2 of 2026-12-08, evening): the cancel at 3.0 s (2.0 before), the
  // market sale at 3.5 s (2.5 before).
  test(`R1-8, off: a partly filled move (${name}) is sold exactly as by piece a (with the 3 s fill wait): one replace, the cancel at 3.0 s, the leftover at market at 3.5 s, 28 requests, no R1 row`, async () => {
    const w = r1World({ waitEvent });
    const { t0 } = await partialScenario(w, pieces as unknown as Array<{ atMs: number; qty: number }>);
    const r0 = w.sim.requests;
    const res = await sale(w, false);
    assert.deepEqual(rel(w, t0), { replaces: [[0, 19.99]], sells: [["AAA", 4, 2_500 + SHIFT]], cancelAll: [2_000 + SHIFT] });
    assert.equal(w.sim.requests - r0, 28);
    assert.equal(res.flat, true);
    assert.equal(w.logs.filter((l) => l.e.startsWith("r1")).length, 0);
    assert.equal(w.sim.oversellAttempts, 0);
  });
}

// ------------------------------------------------------------------ R1-8: on ------------------------------------------------------------------
for (const waitEvent of [true, false]) {
  test(`R1-2/3, on (${waitEvent ? "live wait, the worker's path" : "plain pauses"}): a move filled 6 of 10 with no further piece in 300 ms is replaced once, 300 ms after its piece, at the floor (stop plus 2 cents), naming the 4 left; the floor fills them; no market sale; one row of each kind`, async () => {
    const w = r1World({ waitEvent });
    const lane = spyLane(w);
    const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
    const r0 = w.sim.requests;
    const res = await sale(w, true);
    const moveId = w.sim.replaceCalls[0] && lane[0] ? w.sim.replaceCalls[1]!.id : "";
    assert.deepEqual(rel(w, t0).replaces, [[0, 19.99], [500, 19.94]], "the move, then R1 at piece + 300 ms at the floor");
    assert.ok(!("qty" in w.sim.replaceCalls[1]!.change), "no quantity is sent to Alpaca (it keeps the order's own)");
    assert.deepEqual(lane.map((x) => [x.qty, x.limitPrice]), [[10, 19.99], [4, 19.94]]);
    assert.ok(lane[1]!.qty <= lane[1]!.heldAtAsk, "never more than held");
    assert.equal(w.sim.sellLog.length, 0, "no market sale: R1's order sold the leftover");
    assert.deepEqual(w.sim.cancelAllAt.map((x) => x - t0), [], "nothing left to cancel");
    assert.equal(res.flat, true);
    assert.equal(w.sim.positionsCount(), 0);
    assert.equal(w.sim.oversellAttempts, 0);
    const r = rows(w);
    assert.equal(r.length, 1);
    const row = r[0]!;
    assert.deepEqual([row.symbol, row.key, row.moveId, row.result, row.filledQty, row.remaining, row.qty, row.moveLimit, row.newLimit, row.stopPrice, row.graceMs, row.sinceLastPieceMs, row.filledByR1, row.timeToFillMs, row.filledQtyAtEnd, row.liveUpdates], ["AAA", KEY, moveId, "accepted", 6, 4, 10, 19.99, 19.94, 19.92, 300, 300, true, 600, 10, true]);
    assert.equal(row.requestSentAtMs! - t0, 500);
    assert.equal(row.fillWaitEndsAtMs - t0, MOVE_FILL_WAIT_MS, "R1 never moves the fill wait's end");
    assert.ok(row.newId && row.newId !== moveId && row.clientId!.startsWith("cyrus-m-") && row.clientId!.endsWith("r"));
    assert.equal(row.lastPieceAtMs! - t0, 200, "Alpaca's time of the piece");
    assert.deepEqual(summary(w).map((s) => [s.due, s.sent, s.accepted, s.skipped, s.inFlightAtEnd, s.stoppedBy]), [[1, 1, 1, 0, 0, null]]);
    // Piece a's 28 (above) against 8: the clock, positions and open orders, the move, R1, then the second look (clock, positions, open
    // orders) finds the account flat; no cancel, no market sale, no waiting looks.
    assert.equal(w.sim.requests - r0, 8, "the R1 replace is one request; the leftover's cancel, market sale and waits are not needed");
    // The move's own row follows R1's order: the move completed (by R1's order), so it is counted filled.
    const mv = w.logs.find((l) => l.e === "take_profit_moved")!.d;
    assert.equal(mv.filledQtySeen, 10);
  });
}

test("R1-2: a further piece inside 300 ms puts R1 off until 300 ms after the latest piece (pieces at 200 and 400 ms: R1 at 700 ms)", async () => {
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 3 }, { atMs: 400, qty: 3 }]);
  await sale(w, true);
  assert.deepEqual(rel(w, t0).replaces, [[0, 19.99], [700, 19.94]]);
  assert.equal(rows(w)[0]!.filledQty, 6);
  assert.equal(w.sim.sellLog.length, 0);
});

test("R1-3: once per position: a move refused by Alpaca (422, its text kept) and then filled further and quiet again gets no second R1; today's path sells what is left, as piece a would (cancel at 3.0 s, market at 3.5 s, with the 3 s fill wait)", async () => {
  const w = r1World({ waitEvent: true });
  const body = JSON.stringify({ code: 42210000, message: "order is not replaceable (test)" });
  w.sim.how = ({ n }) => (n === 1 ? { status: 422, body } : undefined);
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }, { atMs: 900, qty: 2 }]);
  await sale(w, true);
  assert.deepEqual(rel(w, t0), { replaces: [[0, 19.99], [500, 19.94]], sells: [["AAA", 2, 2_500 + SHIFT]], cancelAll: [2_000 + SHIFT] });
  const row = rows(w)[0]!;
  assert.deepEqual([row.result, row.httpStatus, row.alpacaText, row.newId], ["refused", 422, body, null]);
  assert.deepEqual(summary(w).map((s) => [s.due, s.sent, s.accepted]), [[1, 1, 0]]);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(w.sim.positionsCount(), 0);
});

test("R1-3: a move already priced at the floor is not replaced: one `r1_skipped` (\"already at floor\"), no request; today's path as piece a", async () => {
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }], { bid: 19.94, price: 19.93 }); // the bid less 1 cent is under the floor: priced at the floor
  await sale(w, true);
  assert.deepEqual(rel(w, t0), { replaces: [[0, 19.94]], sells: [["AAA", 4, 2_500 + SHIFT]], cancelAll: [2_000 + SHIFT] }); // with the 3 s fill wait
  assert.deepEqual(skips(w).map((s) => [s.symbol, s.why, s.moveLimit, s.floor, s.filledQty]), [["AAA", "already at floor", 19.94, 19.94, 6]]);
  assert.equal(rows(w).length, 0);
});

for (const [kind, how, result] of [
  ["a 429", { status: 429 }, "rate_limited"],
  ["a 503 (unclear)", { status: 503 }, "unclear"],
  ["no answer in 2 s (unclear, did not happen)", { hold: true }, "unclear"],
  ["a 403 refusal", { status: 403, body: "{\"message\":\"forbidden (test)\"}" }, "refused"],
] as const) {
  test(`R1-4: ${kind} to R1 leaves today's path: the leftover cancelled and sold at market as piece a would; after a 429 or unclear answer no further R1 in the sale`, async () => {
    const w = r1World({ waitEvent: true });
    w.sim.how = ({ n }) => (n === 2 ? how : undefined); // the two moves, then AAA's R1
    // The pieces come SHIFT (1 s) later than when the fill wait was 2 s, so R1 still has 1,500 ms of the wait left.
    const { t0 } = await partialScenario(w, [{ atMs: 200 + SHIFT, qty: 6 }]);
    const b = await holdPosition(w, "BBB", 10, 30, 29.88, 30.08);
    w.bids.set("BBB", 30);
    w.sim.setPrice("BBB", 29.95);
    w.sim.plan.push({ at: t0 + 400 + SHIFT, run: () => w.sim.partialTakeProfitLive(b, 5, 29.99) });
    const late = "hold" in how;
    if (late) {
      // AAA's R1 (sent at 1,500 ms, with a time limit of the 1,500 ms left of the fill wait) has no answer until the sale's cancel of every
      // order has gone out; then the client's time limit: unclear.
      const p = w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY } });
      await driveSale(p, w.sim, () => (w.sim.cancelAllAt.length === 0 ? "wait" : { unclear: true }));
      w.sim.advance(5_000);
    } else await sale(w, true);
    const r = rows(w).sort((x, y) => x.symbol.localeCompare(y.symbol));
    assert.equal(r[0]!.symbol, "AAA");
    assert.equal(r[0]!.result, result);
    // AAA's R1 at 1,500 ms; BBB's due at 1,700 ms: stopped after a 429 or unclear answer already received, sent after a refusal, or while
    // AAA's answer is still awaited (nothing is known yet).
    if (result !== "refused" && !late) {
      assert.equal(r.length, 1);
      assert.deepEqual(skips(w).map((s) => [s.symbol, s.why]), [["BBB", result === "rate_limited" ? "no further R1 after a rate-limit answer" : "no further R1 after an unclear answer"]]);
    } else assert.deepEqual(r.map((x) => [x.symbol, x.result]), [["AAA", result], ["BBB", "accepted"]]);
    const sells = w.sim.sellLog.map((x) => [x.symbol, x.qty]);
    assert.deepEqual(sells.filter((x) => x[0] === "AAA"), [["AAA", 4]], "AAA's leftover at market");
    assert.equal(w.sim.cancelAllAt[0]! - t0, MOVE_FILL_WAIT_MS, "the cancel at the fill wait's end, as piece a (R1 never delays it)");
    assert.equal(r[0]!.timeoutMs, 1_500, "the request's time limit: what was left of the fill wait");
    assert.equal(w.sim.replaceCalls.find((x) => x.change.limitPrice === 19.94)!.timeoutMs, 1_500);
    assert.equal(w.sim.oversellAttempts, 0);
    assert.equal(w.sim.positionsCount(), 0);
  });
}

test("R1-4: an unclear answer to an R1 that did happen: the live updates find its order (by the order it replaces), the row names it, its fill completes the move; no market sale, nothing oversold", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { unclear: true, happened: true } : undefined);
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  await sale(w, true);
  const row = rows(w)[0]!;
  assert.equal(row.result, "unclear");
  assert.ok(row.newId, "learned from the live updates");
  assert.equal(row.newId, w.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id);
  assert.equal(row.filledByR1, true);
  assert.equal(row.timeToFillMs, 600);
  assert.equal(w.sim.sellLog.length, 0);
  assert.equal(w.sim.positionsCount(), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(rel(w, t0).replaces.length, 2);
});

test("R1-4: an unclear answer to an R1 that happened and rests: today's cancel of every order reaches R1's new order; the leftover sold at market; nothing open or oversold at the end", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { unclear: true, happened: true } : undefined);
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }], { price: 19.93 }); // under the floor: R1's order rests
  await sale(w, true);
  assert.equal(rows(w)[0]!.result, "unclear");
  assert.deepEqual(rel(w, t0).sells, [["AAA", 4, 2_500 + SHIFT]]); // with the 3 s fill wait
  assert.equal(w.sim.positionsCount(), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal((await w.sim.listOrders("open")).length, 0, "nothing left open");
});

test("R1-5: an R1 replace still without an answer when the fill wait ends is not waited for: the cancel of every order goes out at the fill wait's end, as with R1 off; the leftover is sold once the gate no longer counts the replace as open; nothing open or oversold", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { hold: true } : undefined);
  // The piece SHIFT (1 s) later than with the 2 s fill wait, so R1's time limit still ends with the wait.
  const { t0 } = await partialScenario(w, [{ atMs: 200 + SHIFT, qty: 6 }]);
  const p = w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY } });
  let releasedAt: number | null = null;
  await driveSale(p, w.sim, () => {
    if (w.sim.cancelAllAt.length === 0) return "wait";
    releasedAt ??= w.sim.simMs - t0;
    return undefined; // answered now: Alpaca took the cancel first, so the replace of a cancelled order is refused
  });
  w.sim.advance(5_000);
  assert.equal(w.sim.cancelAllAt[0]! - t0, MOVE_FILL_WAIT_MS, "the cancel at the fill wait's end, not delayed by R1");
  assert.ok(releasedAt !== null && releasedAt >= MOVE_FILL_WAIT_MS);
  assert.deepEqual(summary(w).map((s) => [s.sent, s.inFlightAtEnd]), [[1, 1]]);
  const row = rows(w)[0]!;
  assert.equal(row.result, "refused");
  assert.equal(row.timeoutMs, MOVE_FILL_WAIT_MS - (500 + SHIFT), "its time limit ended with the fill wait");
  assert.deepEqual(rel(w, t0).sells.map((x) => [x[0], x[1]]), [["AAA", 4]]);
  assert.equal((await w.sim.listOrders("open")).length, 0);
  assert.equal(w.sim.positionsCount(), 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

// Group 1, round 1 of R1 (G1-1): an R1 replace Alpaca is still processing when the cancel of every order arrives makes Alpaca refuse that
// cancel, and R1's resting order then held the sale's wait for every symbol (AAA sold at 10,050 ms and CCC, untouched by R1, at 8,550, against
// 2,500 with R1 off). With R1_MIN_LEFT_MS 1,300 an R1 is sent only when its answer is expected before the wait ends. `world(pendingMs)`:
// AAA partly filled (R1's order would rest: the price is under the floor), CCC a second position whose move rests and that R1 never touches.
// The fill wait became 3 s (Michael's item 2 of 2026-12-08, evening; 2 s when these tests were written). So that every moment keeps its
// distance from the fill wait's end, this world counts its moments from an origin SHIFT (1 s) after the sale starts: the move is sent at
// -1,000 and the wait ends at 2,000 from that origin, where the 2 s wait ended before, and the figures of the tests below are unchanged.
async function twoPositions(r1: boolean, pieceAtMs: number, pendingMs: number | null) {
  const w = r1World({ waitEvent: true });
  if (pendingMs !== null) w.sim.how = ({ change }) => (change.limitPrice === 19.94 ? { pendingMs } : undefined);
  const start = await partialScenario(w, [{ atMs: pieceAtMs + SHIFT, qty: 6 }], { price: 19.93 });
  const t0 = start.t0 + SHIFT; // the origin (see above)
  await holdPosition(w, "CCC");
  w.bids.set("CCC", 20);
  w.sim.setPrice("CCC", 19.93);
  const r0 = w.sim.requests;
  await sale(w, r1);
  const soldAt = (s: string) => w.sim.sellLog.filter((x) => x.symbol === s).map((x) => [x.qty, x.at - t0]);
  return { w, t0, soldAt, requests: w.sim.requests - r0, cancels: w.sim.cancelAllAt.map((x) => x - t0) };
}

test("R1-5 (G1-1): with the 1,300 ms minimum, an R1 Alpaca holds 1,000 ms (sent at 500, in force at 1,500) is answered before the fill wait ends: the cancel of every order at 2,000 reaches R1's order, and AAA's leftover and CCC (untouched by R1) are sold at 2,500, exactly when R1 off sells them", async () => {
  const on = await twoPositions(true, 200, 1_000);
  const off = await twoPositions(false, 200, null);
  assert.deepEqual(rows(on.w).map((x) => [x.result, x.requestSentAtMs! - on.t0, x.answeredAtMs! - on.t0, x.timeoutMs]), [["accepted", 500, 1_500, 1_500]]);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 0, "nothing was still being replaced at the cancel");
  assert.deepEqual(off.soldAt("AAA"), [[4, 2_500]]);
  assert.deepEqual(off.soldAt("CCC"), [[10, 2_500]]);
  assert.deepEqual(on.soldAt("AAA"), off.soldAt("AAA"));
  assert.deepEqual(on.soldAt("CCC"), off.soldAt("CCC"));
  assert.deepEqual(on.cancels, off.cancels);
  assert.equal(on.requests, off.requests + 1, "one request more: R1's replace");
  assert.equal(on.w.sim.oversellAttempts, 0);
  assert.equal(on.w.sim.positionsCount(), 0);
});

test("R1-5 (G1-1): a piece too late for the minimum (at 800 ms: R1 due at 1,100 with 900 ms left) gives `r1_skipped` and exactly R1 off's sale, the refused cancel case cannot arise", async () => {
  const on = await twoPositions(true, 800, 1_000);
  const off = await twoPositions(false, 800, null);
  assert.deepEqual(skips(on.w).map((s) => [s.symbol, s.why]), [["AAA", "under 1300 ms of the fill wait left"]]);
  assert.equal(rows(on.w).length, 0);
  assert.deepEqual([on.soldAt("AAA"), on.soldAt("CCC"), on.cancels, on.requests], [off.soldAt("AAA"), off.soldAt("CCC"), off.cancels, off.requests]);
});

// Changed by R1 fix 1 (Michael's item b of 2026-12-08): before it this test pinned AAA at 10,050 ms and CCC at 8,550, twice R1 off's
// requests. With fix 1 the sale's first look after R1's order came into force (2,500) sends one cancel of it by id, and both leftovers are
// sold at 2,750. The refused and unclear re-cancel cases, which keep the old figures, are in test/r1-recancel-2026-12-08.test.ts.
test("R1-5 (G1-1, the residual risk for Michael, since fix 1): a replace Alpaca still holds past the fill wait's end (sent at 500, held 1,800 ms) is refused its cancel; the client gives up at 2,000 (unclear), R1's order comes into force at 2,300; the next look (2,500) sends one cancel of it by id and the leftovers are sold at 2,750 (AAA and CCC; 10,050 and 8,550 before fix 1, 2,500 with R1 off); nothing oversold or left open", async () => {
  const on = await twoPositions(true, 200, 1_800);
  const off = await twoPositions(false, 200, null);
  assert.deepEqual(rows(on.w).map((x) => [x.result, x.timeoutMs]), [["unclear", 1_500]]);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 1);
  assert.equal(on.cancels[0], 2_000, "the cancel of every order still at the fill wait's end");
  const aaa = on.soldAt("AAA");
  const ccc = on.soldAt("CCC");
  assert.equal(aaa.length, 1);
  assert.equal(ccc.length, 1);
  assert.deepEqual([aaa, ccc], [[[4, 2_750]], [[10, 2_750]]]);
  assert.deepEqual(on.w.logs.filter((l) => l.e === "r1_recancel").map((l) => [l.d.symbol, l.d.result, l.d.msAfterCancelAll]), [["AAA", "accepted", 500]]);
  assert.deepEqual(off.soldAt("AAA"), [[4, 2_500]]);
  // Four requests more than R1 off (34 against 30; before fix 1, twice R1 off's): R1's replace, the one re-cancel, and one more look of
  // the wait (its open orders and positions).
  assert.deepEqual([on.requests, off.requests], [34, 30]);
  assert.equal((await on.w.sim.listOrders("open")).length, 0);
  assert.equal(on.w.sim.positionsCount(), 0);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

test("R1-5: an R1 replace that never settles holds nothing up (no real-time wait, the sale's cancel at the fill wait's end); the sell gate still counts the hung replace's shares as open, so nothing is oversold; its row is written when it settles, after the sale; then a later sale sells the leftover", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { hold: true } : undefined);
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  const started = Date.now();
  const p = w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY }, maxRounds: 1 });
  await driveSale(p, w.sim, () => "wait");
  assert.ok(Date.now() - started < 2_000, `no real-time wait (${Date.now() - started} ms)`);
  assert.equal(w.sim.cancelAllAt[0]! - t0, MOVE_FILL_WAIT_MS);
  assert.deepEqual(summary(w).map((s) => s.inFlightAtEnd), [1]);
  assert.equal(rows(w).length, 0, "no row yet: no answer");
  assert.equal(w.sim.sellLog.length, 0, "the gate counted the replace in flight as open");
  assert.ok(w.logs.some((l) => l.e === "sell_refused" && l.d.symbol === "AAA" && l.d.laneOpen === 4));
  assert.equal(w.sim.oversellAttempts, 0);
  // It settles (Alpaca refuses a replace of a cancelled order): its row is written then; a later sale sells the 4.
  w.sim.pending.shift()?.release();
  for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r));
  assert.deepEqual(rows(w).map((x) => x.result), ["refused"], "written when it settled");
  w.sim.advance(2_000);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D });
  w.sim.advance(5_000);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]]);
  assert.equal(w.sim.positionsCount(), 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("R1-5 (G1-2): R1 is sent only with at least 1,300 ms of the fill wait left: a piece at 1,400 ms is replaced at 1,700 ms with a 1,300 ms time limit (above the client's 500 floor, recorded as the client uses it); a piece at 1,500 ms gives `r1_skipped` (1,200 ms left) and exactly R1 off's sale", async () => {
  // The pieces SHIFT (1 s) later than with the 2 s fill wait (400 and 500 ms then), so the time left is as before.
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 400 + SHIFT, qty: 6 }]);
  await sale(w, true);
  assert.deepEqual(rel(w, t0).replaces, [[0, 19.99], [700 + SHIFT, 19.94]]);
  assert.equal(w.sim.replaceCalls[1]!.timeoutMs, 1_300);
  assert.equal(rows(w)[0]!.timeoutMs, Math.max(R1_CLIENT_TIMEOUT_FLOOR_MS, 1_300));
  const late = r1World({ waitEvent: true });
  const off = r1World({ waitEvent: true });
  const a = await partialScenario(late, [{ atMs: 500 + SHIFT, qty: 6 }]);
  const b = await partialScenario(off, [{ atMs: 500 + SHIFT, qty: 6 }]);
  await sale(late, true);
  await sale(off, false);
  assert.deepEqual(skips(late).map((s) => [s.symbol, s.why]), [["AAA", "under 1300 ms of the fill wait left"]]);
  assert.deepEqual(rel(late, a.t0), rel(off, b.t0), "the same replaces, cancel and sale as R1 off");
  assert.equal(late.sim.requests, off.sim.requests);
});

test("R1-5 (G1-2): the client's own floor on a replace's time limit is 500 ms (AlpacaTrading.replaceOrder), as R1_CLIENT_TIMEOUT_FLOOR_MS says, and R1's minimum is above it", () => {
  const src = readFileSync(new URL("../src/alpaca-trading.ts", import.meta.url), "utf8");
  assert.ok(src.includes("Math.max(500, Math.min(timeoutMs, 10_000))"), "the client's clamp");
  assert.equal(R1_CLIENT_TIMEOUT_FLOOR_MS, 500);
  assert.equal(R1_MIN_LEFT_MS, 1_300);
  assert.ok(R1_MIN_LEFT_MS > R1_CLIENT_TIMEOUT_FLOOR_MS);
});

test("R1-3: more than 4 due at once: 4 go out together (the lane's cap), the fifth is not sent (its one chance used, `r1_skipped`) and today's path sells its leftover", async () => {
  const w = r1World({ waitEvent: true });
  const syms = ["AAA", "BBB", "CCC", "DDD", "EEE"];
  const ids: string[] = [];
  for (const s of syms) {
    ids.push(await holdPosition(w, s));
    w.bids.set(s, 20);
    w.sim.setPrice(s, 19.96);
  }
  const t0 = w.sim.simMs;
  for (const id of ids) w.sim.plan.push({ at: t0 + 200, run: () => w.sim.partialTakeProfitLive(id, 6, 19.99) });
  await sale(w, true);
  assert.equal(w.sim.replaceCalls.filter((x) => x.change.limitPrice === 19.94).length, 4);
  assert.deepEqual(skips(w).map((s) => [s.symbol, s.why]), [["EEE", "4 replaces already in the lane"]]);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["EEE", 4]]);
  assert.deepEqual(summary(w).map((s) => [s.due, s.sent, s.accepted, s.skipped]), [[5, 4, 4, 1]]);
  // The room asked before each R1 request counts R1's requests sent and not yet answered: 1, 2, 3, 4 (the last four asks; the moves' come first).
  assert.deepEqual(w.roomAsked.slice(-4), [1, 2, 3, 4]);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(w.sim.positionsCount(), 0);
});

test("R1-2: its last check right before the request: a move that completed after R1 fell due but before the send (here, while the lane was asked) is not replaced (`r1_skipped`, the move filled), and nothing is sold at market", async () => {
  const w = r1World({ waitEvent: true });
  const { t0, entryId } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  const orig = w.gate.replaceInLane.bind(w.gate);
  w.gate.replaceInLane = ((req, v, o) => {
    if (req.limitPrice === 19.94) w.sim.partialTakeProfitLive(entryId, 4, 19.99); // the rest fills just before R1's send
    return orig(req, v, o);
  }) as typeof w.gate.replaceInLane;
  await sale(w, true);
  assert.deepEqual(rel(w, t0).replaces, [[0, 19.99]], "no R1 request");
  assert.deepEqual(skips(w).map((s) => [s.symbol, s.why]), [["AAA", "the move filled or ended before the send"]]);
  assert.equal(rows(w).length, 0);
  assert.equal(w.sim.sellLog.length, 0);
  assert.equal(w.sim.positionsCount(), 0);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("R1-2: the request budget: R1 asks for room right before its request; with no room it is not sent (`r1_skipped`), and today's path sells the leftover", async () => {
  const w = r1World({ waitEvent: true });
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  w.sim.plan.push({ at: t0 + 300, run: () => w.setRoom(false) });
  await sale(w, true);
  assert.deepEqual(rel(w, t0).replaces, [[0, 19.99]]);
  assert.deepEqual(skips(w).map((s) => [s.symbol, s.why]), [["AAA", "no room in the request budget"]]);
  assert.ok(w.roomCalls.map((x) => x - t0).includes(500), "asked at R1's moment");
  assert.deepEqual(rel(w, t0).sells, [["AAA", 4, 2_500 + SHIFT]]); // with the 3 s fill wait
});

test("R1-4: a 429 to a move earlier in the same sale means no R1 at all in it", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { status: 429 } : undefined); // the second move (BBB) gets a 429
  const { t0 } = await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  await holdPosition(w, "BBB", 10, 30, 29.88, 30.08);
  await sale(w, true);
  assert.equal(rel(w, t0).replaces.length, 2, "the two moves only");
  assert.deepEqual(skips(w).map((s) => [s.symbol, s.why]), [["AAA", "no R1 after a rate-limit answer to a move"]]);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("R1-3: a close-out's second sale (its retry) never gives a position a second R1: a partly filled (or cancelled) take-profit is not moved again, and the close-out's key remembers the position", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { status: 422 } : undefined);
  const { entryId } = await partialScenario(w, [{ atMs: 200, qty: 6 }], { price: 19.5 });
  // The first sale's fallback cannot sell (the market sale is refused), so the position is still there for the retry.
  w.sim.refuseSellIf = () => true;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY }, maxRounds: 1 });
  w.sim.refuseSellIf = null;
  const before = w.sim.replaceCalls.length;
  void entryId;
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY }, maxRounds: 2 });
  w.sim.advance(5_000);
  assert.equal(w.sim.replaceCalls.length, before, "no replace in the retry");
  assert.equal(rows(w).length, 1);
  assert.equal((w.liquidator as unknown as { r1Done: Map<string, Set<string>> }).r1Done.get(KEY)?.has("AAA"), true);
});

// ------------------------------------------------------------------ MoveWatch ------------------------------------------------------------------
test("R1 and the live updates: R1's order is recognised before its answer (it replaces the first replacement), its fills run on in the move's count, its predecessor is the first replacement (no leg counted twice), and each fill that raises the count is a piece", () => {
  let now = 1_000;
  const w = new MoveWatch(() => now);
  const ord = (id: string, filledQty: number, extra: Partial<Order> = {}): Order => ({ id, clientOrderId: `c-${id}`, symbol: "AAA", side: "sell", type: "limit", qty: 10, filledQty, status: "new", limitPrice: 19.99, stopPrice: null, groupId: "g", replaces: null, ...extra }) as unknown as Order;
  w.expect("g", "tp", 10);
  w.register("g", "m1");
  now = 1_200;
  w.onUpdate({ event: "partial_fill", order: ord("m1", 6, { status: "partially_filled" }), positionQty: null, atMs: 1_190 });
  assert.deepEqual(w.r1State("g"), { curId: "m1", qty: 10, filledQty: 6, pieceAtMs: 1_190, pieceSeenAtMs: 1_200, open: true, r1Id: null, r1Pending: false, filledAtMs: null, filledById: null });
  // Before expectR1, another order in the group is not the move's.
  w.onUpdate({ event: "new", order: ord("x9", 0, { replaces: "m1" }), positionQty: null, atMs: 1_250 });
  assert.equal(w.r1State("g")!.curId, "m1");
  w.expectR1("g");
  now = 1_500;
  w.onUpdate({ event: "replaced", order: ord("m1", 6, { status: "replaced" }), positionQty: null, atMs: 1_500 });
  assert.equal(w.r1State("g")!.open, true, "the first replacement's own \"replaced\" is not an end");
  w.onUpdate({ event: "new", order: ord("r1", 6, { replaces: "m1", limitPrice: 19.94 }), positionQty: null, atMs: 1_500 });
  assert.equal(w.r1State("g")!.curId, "r1");
  assert.equal(w.replacedOf(ord("r1", 6)), "m1");
  assert.equal(w.replacedOf(ord("m1", 6)), "tp");
  now = 2_100;
  w.onUpdate({ event: "fill", order: ord("r1", 10, { status: "filled" }), positionQty: 0, atMs: 2_090 });
  const s = w.r1State("g")!;
  assert.deepEqual([s.filledQty, s.open, s.filledById, s.pieceSeenAtMs], [10, false, "r1", 2_100]);
  assert.equal(w.filled("g"), true);
  assert.deepEqual(w.r1Seen("g"), { r1Id: "r1", filledAtMs: 2_090, filledById: "r1", filledQty: 10 });
  // A refused R1 is no longer expected: an order of the same shape is not taken for it.
  const w2 = new MoveWatch(() => now);
  w2.expect("g", "tp", 10);
  w2.register("g", "m1");
  w2.expectR1("g");
  w2.dropR1("g");
  w2.onUpdate({ event: "new", order: ord("zz", 0, { replaces: "m1" }), positionQty: null, atMs: 1 });
  assert.equal(w2.r1State("g")!.curId, "m1");
});
