// Piece a of the night build of 2026-12-02 (Michael's request: wording, logs and review briefs only; no Alpaca request, order, decision or
// timing changes): the three record fields, the status line for exit pairs, the `pair on` reply naming its trading day, and the limits post's
// calendar line. Every test ends on its own (bounded loops, the rigs' own clocks).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { helpTopic, pairGoesToToday, pairNextReply, pairNextWhy, pairReply } from "../src/commands.ts";
import { calendarNote, ensureDay, formatLimitsRequest, NextSessionFinder, postLimitsRequest, type CalendarAnswer } from "../src/morning.ts";
import { closeOut, goneWithoutSale, UNREAD_POSITIONS } from "../src/closeout.ts";
import { LIMIT_PIECES_KEPT, STOP_CANCEL_AT_PIECE_MS, stopCancelledBy } from "../src/worker.ts";
import { exitPairOn } from "../src/exit-pair.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { etInstant } from "../src/time.ts";
import { FakeBroker } from "./helpers.ts";
import { SimBroker } from "./sim-broker.ts";
import { D, settle } from "./rig.ts";
import { trailRig } from "./trail-rig.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);

const tradingDay = (date: string, close = "16:00", status: DayRecord["status"] = "approved"): DayRecord =>
  ({ tradeDate: date, isTradingDay: true, openAt: etInstant(date, "09:30"), closeAt: etInstant(date, close), status, phases: {}, limits: { maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, suggested: { maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, decided: {}, liveList: null, dayStartEquity: 20000 }) as unknown as DayRecord;

// ---- the `pair on` reply names the day it was stored for ----

test("pair reply: before the open names the day and its open; in session says today; both truthful about one day only", () => {
  const day = tradingDay("2026-12-03");
  const before = pairReply(true, day, "2026-12-03", false, new Date("2026-12-03T13:00:00Z")); // 7:00 AM CT
  assert.match(before, /^Exit pairs on for Thursday 2026-12-03 \(its session opens at 8:30 AM CT\):/);
  assert.match(before, /For that day only: off again at the start of the next trading day, or with `pair off`\./);
  const open = pairReply(true, day, "2026-12-03", true, new Date("2026-12-03T16:00:00Z"));
  assert.match(open, /^Exit pairs on for today, Thursday 2026-12-03 \(they were already on\): leftover shares after a partial take-profit now get/);
  assert.match(open, /For today only: off again at the start of the next trading day, or with `pair off`\.$/);
  const off = pairReply(false, day, "2026-12-03", true, new Date("2026-12-03T16:00:00Z"));
  assert.match(off, /^Exit pairs off for today, Thursday 2026-12-03: leftover shares get a stop alone again\./);
  for (const t of [before, open, off]) assert.doesNotMatch(t, /[\u2013\u2014]/, "no dashes");
});

test("pair after the close (piece b of 2026-12-02 replaces piece a's wording): the switch goes to the next trading day, and the reply names it", () => {
  const day = tradingDay("2026-12-02");
  assert.equal(pairGoesToToday(day, new Date("2026-12-02T22:00:00Z")), false, "4:00 PM CT Wednesday: not today");
  const why = pairNextWhy("2026-12-02", day);
  const on = pairNextReply(true, "2026-12-03", etInstant("2026-12-03", "09:30"), why, false);
  assert.match(on, /^Exit pairs on stored for Thursday 2026-12-03, the next trading day \(its session opens at 8:30 AM CT\), because Wednesday 2026-12-02's session has closed\. /);
  const off = pairNextReply(false, "2026-12-03", etInstant("2026-12-03", "09:30"), why, true);
  assert.equal(off, "Exit pairs off stored for Thursday 2026-12-03, the next trading day (its session opens at 8:30 AM CT), because Wednesday 2026-12-02's session has closed; the `pair on` stored for that day is cleared. That day, leftover shares get a stop alone.");
  // An early close (2026-12-24 closes at 1:00 PM ET): 12:30 PM CT is after it, 11:59 AM CT is not.
  assert.equal(pairGoesToToday(tradingDay("2026-12-24", "13:00"), new Date("2026-12-24T18:30:00Z")), false);
  assert.equal(pairGoesToToday(tradingDay("2026-12-24", "13:00"), new Date("2026-12-24T17:59:00Z")), true);
});

test("pair reply late at night: after midnight Eastern the command stores to the next day's record, and the reply names that day", () => {
  // 11:30 PM CT Wednesday is 12:30 AM ET Thursday: the Eastern date (the record written) is Thursday, before its open.
  const r = pairReply(true, tradingDay("2026-12-03"), "2026-12-03", false, new Date("2026-12-03T05:30:00Z"));
  assert.match(r, /^Exit pairs on for Thursday 2026-12-03 \(its session opens at 8:30 AM CT\)/);
});

test("pair reply on a lapsed day, a weekend, a holiday and a day with no record", () => {
  const lapsed = pairReply(true, tradingDay("2026-12-03", "16:00", "lapsed"), "2026-12-03", false, new Date("2026-12-03T16:00:00Z"));
  assert.equal(lapsed, "Exit pairs on stored for Thursday 2026-12-03, but that day opened with limits undecided, so there is no trading and this changes nothing. It does not carry to the next trading day: a `pair on` sent after this day's close is stored for the next trading day.");
  // Piece b: a day with no session sends the switch to the next trading day; the reply says why, naming the date in New York.
  const sat = { ...tradingDay("2026-12-05"), isTradingDay: false, openAt: null, closeAt: null, status: "not_trading_day" } as unknown as DayRecord;
  assert.equal(pairGoesToToday(sat, new Date("2026-12-05T16:00:00Z")), false);
  assert.equal(pairNextWhy("2026-12-05", sat), "Saturday 2026-12-05 (the date now in New York) is not a trading day");
  const xmas = { ...sat, tradeDate: "2026-12-25" } as DayRecord;
  assert.equal(pairNextWhy("2026-12-25", xmas), "Friday 2026-12-25 (the date now in New York) is not a trading day");
  assert.equal(pairGoesToToday(null, new Date("2026-12-06T16:00:00Z")), false);
  assert.equal(pairNextWhy("2026-12-06", null), "Sunday 2026-12-06 (the date now in New York) is not set up as a trading day");
});

async function worker() {
  const { rig, z } = await import("./rig.ts");
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.calendar = [{ date: "2026-11-02", open: "09:30", close: "16:00" }, { date: "2026-11-03", open: "09:30", close: "16:00" }];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  return { r, sim, z };
}

test("the worker: `pair on` before the open and in session stores to that day's record, after the close to the next trading day's (piece b); each reply names its day; status shows the switch", async () => {
  const { r, sim, z } = await worker();
  await r.at("13:00:00"); // 7:00 AM CT Monday, before the open
  r.ownerSays("status", "13:00:01");
  await r.at("13:00:05");
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: off"), r.said("commands").at(-1)!);
  r.ownerSays("pair on", "13:00:06");
  await r.at("13:00:10");
  assert.equal(exitPairOn(await r.store.getDay(D)), true);
  // Michael's messaging fix of 2026-12-17: the reply is the day's summary naming the day; the old words are in `help pair`.
  assert.match(r.said("commands").at(-1)!, /^\*\*Monday 2026-11-02: set \(approved\)\*\*\n[^]*\n- Exit pairs: on\n/);
  assert.ok(helpTopic("pair").includes("Before the day's open: Exit pairs on for <day> (its session opens at <open time>)"), helpTopic("pair"));
  r.ownerSays("status", "13:00:11");
  await r.at("13:00:15");
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: on"), r.said("commands").at(-1)!);
  // in session
  await r.at("14:25:00");
  sim.advanceTo(z("15:00:00").getTime());
  await r.at("15:00:00");
  r.ownerSays("pair off", "15:00:05");
  await r.at("15:00:10");
  assert.match(r.said("commands").at(-1)!, /^\*\*Monday 2026-11-02: set \(approved\)\*\*\n[^]*\n- Exit pairs: off\n/);
  r.ownerSays("status", "15:00:11");
  await r.at("15:00:15");
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: off"));
  // after the close (3:00 PM CT is 21:00 UTC), once Tuesday's limits request is posted: stored for Tuesday (piece b of 2026-12-02)
  sim.advanceTo(z("21:30:00").getTime());
  await r.at("21:30:00");
  r.ownerSays("pair on", "21:30:05");
  await r.at("21:30:10");
  assert.equal(exitPairOn(await r.store.getDay(D)), false, "the closed day keeps its own switch");
  assert.equal(exitPairOn(await r.store.getDay("2026-11-03")), true, "stored for the next trading day");
  const reply = r.said("commands").at(-1)!;
  assert.match(reply, /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n[^]*\n- Exit pairs: on\n/);
  assert.equal(pairNextWhy(D, await r.store.getDay(D)), "Monday 2026-11-02's session has closed");
});

test("the worker on a Saturday: `pair on` is stored for Monday and the reply names both days (piece b); status has no exit pair line", async () => {
  const { rig } = await import("./rig.ts");
  const sat = new SimBroker(Date.UTC(2026, 10, 7, 16, 0)); // Saturday 2026-11-07
  sat.calendar = [{ date: "2026-11-09", open: "09:30", close: "16:00" }];
  const s = rig<SimBroker>({ broker: sat, sleep: sat.sleep, simClock: sat });
  await s.at("2026-11-07T16:00:00Z");
  s.ownerSays("pair on", "2026-11-07T16:00:05Z");
  await s.at("2026-11-07T16:00:10Z");
  // Michael's messaging fix of 2026-12-17: the reply is Monday's summary; why it went to Monday is pairNextWhy's text.
  assert.ok(s.said("commands").some((t) => t.startsWith("**Monday 2026-11-09: set (pending)**\n") && t.includes("\n- Exit pairs: on\n")), JSON.stringify(s.said("commands")));
  assert.equal(pairNextWhy("2026-11-07", await s.store.getDay("2026-11-07")), "Saturday 2026-11-07 (the date now in New York) is not a trading day");
  assert.equal(exitPairOn(await s.store.getDay("2026-11-07")), false);
  assert.equal(exitPairOn(await s.store.getDay("2026-11-09")), true);
  s.ownerSays("status", "2026-11-07T16:00:11Z");
  await s.at("2026-11-07T16:00:15Z");
  assert.ok(!s.said("commands").at(-1)!.includes("Exit pairs today"));
});

// ---- the limits post's calendar line ----

const full = (date: string) => ({ date, open: "09:30", close: "16:00" });
const DECEMBER = ["2026-12-21", "2026-12-22", "2026-12-23", full("2026-12-24").date, "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-04", "2027-01-05"].map((d) => (d === "2026-12-24" ? { date: d, open: "09:30", close: "13:00" } : full(d)));
const ans = (from: string, to: string, days = DECEMBER): CalendarAnswer => ({ from, to, days });

test("calendar line: the post for 2026-12-23 names the early close of 12-24 (12:00 PM CT) and the holiday of 12-25", () => {
  const note = calendarNote(tradingDay("2026-12-23"), ans("2026-12-22", "2027-01-05"), new Date("2026-12-22T21:10:00Z"));
  assert.equal(note, "**Calendar:** Thursday 2026-12-24 closes early at 12:00 PM CT; Friday 2026-12-25 has no session (the market is closed).");
});

test("calendar line: the day being requested closes early (named once), and the holiday after it", () => {
  const note = calendarNote(tradingDay("2026-12-24", "13:00"), ans("2026-12-23", "2027-01-06"), new Date("2026-12-23T21:10:00Z"));
  assert.equal(note, "**Calendar:** Thursday 2026-12-24, the day these limits are for, closes early at 12:00 PM CT; Friday 2026-12-25 has no session (the market is closed).");
});

test("calendar line: nothing upcoming gives no line; days past 7 calendar days are not named; weekends are not holidays", () => {
  assert.equal(calendarNote(tradingDay("2026-12-15"), ans("2026-12-14", "2026-12-28", [full("2026-12-14"), full("2026-12-15"), full("2026-12-16"), full("2026-12-17"), full("2026-12-18"), full("2026-12-21"), full("2026-12-22"), full("2026-12-23")]), new Date("2026-12-14T21:10:00Z")), null);
  // posted 2026-12-16: the window is 12-17 to 12-23, so 12-24 and 12-25 are not yet named
  assert.equal(calendarNote(tradingDay("2026-12-17"), ans("2026-12-16", "2026-12-30", [full("2026-12-16"), full("2026-12-17"), full("2026-12-18"), full("2026-12-21"), full("2026-12-22"), full("2026-12-23"), { date: "2026-12-24", open: "09:30", close: "13:00" }, full("2026-12-28")]), new Date("2026-12-16T21:10:00Z")), null);
});

test("calendar line: a short or partial answer is never read as a holiday; no answer leaves the line out", () => {
  // Alpaca listed nothing after 12-23, so 12-25 (a weekday with no row) is not named: the answer may not cover it.
  assert.equal(calendarNote(tradingDay("2026-12-23"), ans("2026-12-22", "2027-01-05", [full("2026-12-22"), full("2026-12-23")]), new Date("2026-12-22T21:10:00Z")), null);
  // Outside the dates Alpaca was asked about: not named.
  assert.equal(calendarNote(tradingDay("2026-12-23"), ans("2026-12-22", "2026-12-24", DECEMBER), new Date("2026-12-22T21:10:00Z")), "**Calendar:** Thursday 2026-12-24 closes early at 12:00 PM CT.");
  assert.equal(calendarNote(tradingDay("2026-12-23"), null, new Date("2026-12-22T21:10:00Z")), null);
  // A row it cannot read is skipped, never thrown on.
  assert.equal(calendarNote(tradingDay("2026-12-23"), ans("2026-12-22", "2027-01-05", [...DECEMBER.filter((d) => d.date !== "2026-12-24"), { date: "2026-12-24", open: "09:30", close: "?" }]), new Date("2026-12-22T21:10:00Z")), "**Calendar:** Friday 2026-12-25 has no session (the market is closed).");
});

test("the evening post carries the line after the limits; without a line (or with the line builder failing) it is unchanged; the morning post never carries it", async () => {
  const day = tradingDay("2026-12-23");
  const line = "**Calendar:** Thursday 2026-12-24 closes early at 12:00 PM CT; Friday 2026-12-25 has no session (the market is closed).";
  const withLine = formatLimitsRequest(day, "evening", [], line);
  const without = formatLimitsRequest(day, "evening", []);
  assert.ok(withLine.includes(`\n\n${line}\n`));
  assert.equal(withLine.replace(`\n\n${line}`, ""), without, "only the line (and its blank line) differs");
  assert.ok(!formatLimitsRequest(day, "morning", []).includes("Calendar"));

  // postLimitsRequest: a throwing builder posts the request without the line.
  for (const [builder, expectLine] of [[() => { throw new Error("broken"); }, false], [() => line, true], [undefined, false]] as const) {
    const store = new MemoryStore();
    const broker = new FakeBroker();
    broker.calendar = DECEMBER;
    const posts: string[] = [];
    const now = new Date("2026-12-22T21:10:00Z");
    const target = await ensureDay({ store, broker, now: () => now }, "2026-12-23");
    await postLimitsRequest({ store, broker, now: () => now, feed: "iex", say: async (_c, t) => (posts.push(t), true), ...(builder ? { calendarNote: builder } : {}) }, target);
    assert.equal(posts.length, 1);
    assert.equal(posts[0]!.includes(line), expectLine);
    assert.ok(posts[0]!.includes("Suggested limits for Wednesday 2026-12-23"));
  }
});

test("NextSessionFinder keeps the rows of its own calendar answer (no request of its own) and its answer is unchanged", async () => {
  const broker = new FakeBroker();
  broker.calendar = DECEMBER;
  const f = new NextSessionFinder(broker);
  assert.equal(f.calendar(), null);
  const now = new Date("2026-12-22T21:10:00Z");
  const next = await f.next(now);
  assert.equal(next!.date, "2026-12-23");
  const cal = f.calendar()!;
  assert.deepEqual([cal.from, cal.to, cal.days.length], ["2026-12-22", "2027-01-05", 9]);
  assert.equal(broker.calls.filter((c) => c.fn === "getCalendar").length, 1, "the one request next() always made");
  assert.equal(f.calendar(), cal, "reading the rows asks nothing");
  assert.equal(broker.calls.length, 1);
});

test("the worker's evening post names 12-24's early close and 12-25's holiday from the finder's answer; a missing answer leaves it out and logs once", async () => {
  const { rig } = await import("./rig.ts");
  const broker = new FakeBroker();
  broker.calendar = DECEMBER;
  broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "" };
  const logs: Array<{ e: string; d: any }> = [];
  const r = rig({ broker, log: (_l, e, d) => void logs.push({ e, d }) });
  await r.at("2026-12-22T21:10:00Z");
  await r.at("2026-12-22T21:10:10Z");
  const post = r.said("commands").find((t) => t.includes("Suggested limits for Wednesday 2026-12-23"));
  assert.ok(post, JSON.stringify(r.said("commands")));
  assert.ok(post!.includes("**Calendar:** Thursday 2026-12-24 closes early at 12:00 PM CT; Friday 2026-12-25 has no session (the market is closed)."), post);
  const calendarCalls = broker.calls.filter((c) => c.fn === "getCalendar").length;
  // The line builder with no kept answer: the post is built without it, and the miss is logged once.
  const w: any = r.worker;
  w.sessions.rows = null;
  const day = await r.store.getDay("2026-12-23");
  assert.equal(w.limitsCalendarNote(day), null);
  assert.equal(w.limitsCalendarNote(day), null);
  assert.equal(logs.filter((x) => x.e === "limits_calendar_note_missing").length, 1);
  assert.equal(broker.calls.filter((c) => c.fn === "getCalendar").length, calendarCalls, "the line asks Alpaca nothing");
});

// ---- the three record fields ----

const plain = { ours: false, atFromAlpaca: true, firstDelivery: true } as const; // (`firstDelivery`: round 4; its own tests are in piece-a-round4-2026-12-02.test.ts)
test("stopCancelledBy: 0 to 10 ms after the bracket's selling-limit piece, no sale of ours, Alpaca's clock: Alpaca's own cancel; otherwise not known", () => {
  assert.equal(STOP_CANCEL_AT_PIECE_MS, 10);
  assert.deepEqual(stopCancelledBy(1_001, 1_000, plain), { pieceAt: new Date(1_000).toISOString(), msAfterPiece: 1, cancelAtClock: "Alpaca", cancelledBy: "Alpaca" });
  assert.equal(stopCancelledBy(1_010, 1_000, plain).cancelledBy, "Alpaca");
  assert.equal(stopCancelledBy(1_011, 1_000, plain).cancelledBy, "not known");
  assert.equal(stopCancelledBy(999, 1_000, plain).cancelledBy, "not known");
  assert.deepEqual(stopCancelledBy(1_000, undefined, plain), { pieceAt: null, msAfterPiece: null, cancelAtClock: "Alpaca", cancelledBy: "not known" });
  // group 2, round 1: any sale of ours (`ours`), or the worker's clock standing in for Alpaca's, is never "Alpaca"
  assert.deepEqual(stopCancelledBy(1_001, 1_000, { ours: true, atFromAlpaca: true, firstDelivery: true }), { pieceAt: new Date(1_000).toISOString(), msAfterPiece: 1, cancelAtClock: "Alpaca", cancelledBy: "not known" });
  assert.deepEqual(stopCancelledBy(1_001, 1_000, { ours: false, atFromAlpaca: false, firstDelivery: true }), { pieceAt: new Date(1_000).toISOString(), msAfterPiece: 1, cancelAtClock: "worker", cancelledBy: "not known" });
  assert.equal(stopCancelledBy(1_001, 1_000, { ours: false, atFromAlpaca: undefined, firstDelivery: true }).cancelAtClock, "worker", "an older caller without the flag: not Alpaca's clock");
});

test("goneWithoutSale: positions the sale's first read held, not in `sold` and not held at the end (RBRK and XYZ of 2026-12-02)", () => {
  const res = {
    heldBefore: { CBRS: 2, RBRK: 2, SR: 2, XYZ: 3, OSCR: 9 },
    sold: [{ symbol: "CBRS", qty: 2 }, { symbol: "SR", qty: 2 }, { symbol: "OSCR", qty: 9 }],
    steps: { cancelsSentAt: [], cancelsAnsweredAt: [], sells: [], replaces: [{ symbol: "CBRS", at: "", accepted: true }, { symbol: "RBRK", at: "", accepted: true }, { symbol: "SR", at: "", accepted: true }, { symbol: "XYZ", at: "", accepted: true }] },
  } as any;
  assert.deepEqual(goneWithoutSale(res, [], true), [{ symbol: "RBRK", qty: 2, moveAccepted: true }, { symbol: "XYZ", qty: 3, moveAccepted: true }]);
  assert.deepEqual(goneWithoutSale(res, ["XYZ"], false), [{ symbol: "RBRK", qty: 2, moveAccepted: true }], "still held at the end: not gone");
  assert.deepEqual(goneWithoutSale({ ...res, steps: undefined, sold: [] }, [], true)!.map((x: any) => x.moveAccepted), [false, false, false, false, false]);
  assert.equal(goneWithoutSale({ sold: [] } as any, [], true), null);
  // group 2, round 1: the end not read gives null, never a list of every unsold position
  assert.equal(UNREAD_POSITIONS, "(could not read positions)");
  assert.equal(goneWithoutSale(res, [UNREAD_POSITIONS], false), null, "the marker: the end was not read");
  assert.equal(goneWithoutSale(res, ["XYZ", UNREAD_POSITIONS], false), null);
  assert.equal(goneWithoutSale(res, [], false), null, "not flat with nothing named: not a read");
});

test("the trail's stop-cancel row: Alpaca's cancel at the take-profit's piece is labelled Alpaca; `ours` is unchanged", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  w.sim.partialTakeProfitLive(id, 3, 120);
  await settle();
  await w.go(10_000, 500);
  const rows = w.rows("trail_stop_cancelled_at_partial_take_profit");
  assert.equal(rows.length, 1, JSON.stringify(rows));
  assert.equal(rows[0].ours, false, "no sale of ours owned the selling");
  assert.equal(rows[0].cancelledBy, "Alpaca");
  assert.equal(rows[0].cancelAtClock, "Alpaca");
  assert.ok(rows[0].msAfterPiece >= 0 && rows[0].msAfterPiece <= 10, JSON.stringify(rows[0]));
  assert.equal(typeof rows[0].pieceAt, "string");
});

test("a close-out's moved take-profit that fills: `stop_raise_ended.movedTakeProfit` is its limit, `takeProfit` unchanged in meaning; `closeout_result.goneWithoutOwnSale` stored", async () => {
  const w = await trailRig({ trail: true });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.r.setNow("2026-11-02T16:29:59.900Z");
  await w.r.worker.tick();
  await settle();
  await w.go(20_000, 250);
  const moved = w.rows("take_profit_moved").filter((r) => r.accepted);
  assert.ok(moved.length >= 1, JSON.stringify(w.rows("take_profit_moved")));
  const ended = w.rows("stop_raise_ended");
  assert.ok(ended.length >= 1, "rows for the tracked positions");
  assert.ok(ended.some((e) => e.exitedBy === "moved take-profit" && typeof e.movedTakeProfit === "number"), JSON.stringify(ended.map((e) => [e.symbol, e.exitedBy, e.takeProfit, e.movedTakeProfit])));
  for (const e of ended) {
    assert.ok("movedTakeProfit" in e, "the field is always present");
    const m = moved.find((x) => x.symbol === e.symbol);
    if (e.exitedBy === "moved take-profit") assert.equal(e.movedTakeProfit, m.limit, JSON.stringify({ e, m }));
    if (!m) assert.equal(e.movedTakeProfit, null);
  }
  const result = w.store.events.filter((e) => e.event === "closeout_result").map((e) => e.data!);
  assert.ok(result.length >= 1 && result.every((r) => Array.isArray(r.goneWithoutOwnSale) || r.goneWithoutOwnSale === null), JSON.stringify(result));
});

// The three findings of 2026-12-02's 2:45 close-out, reproduced on the simulator: the moves are accepted and do not fill by themselves; as the
// close-out's cancel-all goes out, Alpaca fills BBB's moved limit whole (as XYZ) and AAA's in part, cancelling AAA's stop 0 ms after that piece
// (as CHYM, RBRK and PCVX). CCC is sold at market by the close-out.
test("the 2:45 findings reproduced: `ours` true with `cancelledBy` not known (a whole-account sale may have sent it; the exact answer is parked); `takeProfit` 20% with `movedTakeProfit` the moved limit; BBB in `goneWithoutOwnSale`, not in `sold`", async () => {
  const w = await trailRig({ trail: true });
  const ids: Record<string, string> = {};
  for (const s of ["AAA", "BBB", "CCC"]) ids[s] = await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.replaceFillDelayMs = 600_000; // the moved limits do not fill by themselves
  const cancelAll = w.sim.cancelAllOrders.bind(w.sim);
  let first = true;
  (w.sim as any).cancelAllOrders = async () => {
    if (first) {
      first = false;
      w.sim.partialTakeProfitLive(ids.BBB!, 10, 99.99);
      w.sim.partialTakeProfitLive(ids.AAA!, 4, 99.99);
      await settle();
    }
    return cancelAll();
  };
  w.r.setNow("2026-11-02T16:29:59.900Z");
  await w.r.worker.tick();
  await settle();
  await w.go(20_000, 250);
  assert.equal(w.sim.heldQty("AAA") + w.sim.heldQty("BBB") + w.sim.heldQty("CCC"), 0, "flat");
  const moved = w.rows("take_profit_moved").filter((r) => r.accepted);
  assert.deepEqual(moved.map((r) => r.symbol).sort(), ["AAA", "BBB", "CCC"], JSON.stringify(w.rows("take_profit_moved")));
  // 1. the raised stop's cancel at the moved limit's piece, during the close-out
  const cancelRows = w.rows("trail_stop_cancelled_at_partial_take_profit");
  assert.equal(cancelRows.length, 1, JSON.stringify(cancelRows));
  assert.deepEqual([cancelRows[0].symbol, cancelRows[0].ours, cancelRows[0].cancelledBy, cancelRows[0].msAfterPiece, cancelRows[0].cancelAtClock], ["AAA", true, "not known", 0, "Alpaca"]);
  // 2. BBB's end-of-position row: the order sync never saw the moved order, so `takeProfit` is still the 20% price
  const ended = w.rows("stop_raise_ended");
  const bbb = ended.find((e) => e.symbol === "BBB");
  const bbbMove = moved.find((r) => r.symbol === "BBB");
  assert.ok(bbb, JSON.stringify(ended));
  assert.equal(bbb.exitedBy, "moved take-profit");
  assert.equal(bbb.takeProfit, 120, "unchanged meaning: the last take-profit the order sync saw");
  assert.equal(bbb.movedTakeProfit, bbbMove.limit);
  // 3. the close-out's record
  const result = w.store.events.filter((e) => e.event === "closeout_result").map((e) => e.data as any);
  assert.equal(result.length, 1, JSON.stringify(result));
  const soldSyms = result[0].sold.map((x: any) => x.symbol);
  assert.ok(!soldSyms.includes("BBB") && soldSyms.includes("AAA") && soldSyms.includes("CCC"), JSON.stringify(result[0].sold));
  assert.deepEqual(result[0].goneWithoutOwnSale, [{ symbol: "BBB", qty: 10, moveAccepted: true }]);
  assert.deepEqual([...new Set([...soldSyms, ...result[0].goneWithoutOwnSale.map((x: any) => x.symbol)])].sort(), ["AAA", "BBB", "CCC"], "sold plus goneWithoutOwnSale: every position held");
  assert.equal(soldSyms.filter((s: string) => result[0].goneWithoutOwnSale.some((x: any) => x.symbol === s)).length, 0, "no overlap");
});



// ---- group 2, round 1 fixes ----

// A piece of an entry's take-profit with its stop KEPT (brief case 7: Alpaca kept the stop at a piece), as the reviewer's probe.
function keptPiece(sim: SimBroker, clientOrderId: string, qty: number, price: number): void {
  const s: any = sim;
  const o = s.orders.find((x: any) => x.clientOrderId === clientOrderId);
  const tp = o.legs.find((l: any) => l.type === "limit" && ["new", "accepted", "held", "partially_filled"].includes(l.status));
  tp.filledQty += qty;
  tp.filledAvgPrice = price;
  tp.status = "partially_filled";
  s.removeShares(o.symbol, qty, price);
  s.onOrderEvent?.("partial_fill", structuredClone(tp), s.simMs);
}
// Our own cancel of an entry's stop, landing `ms` after now on Alpaca's clock.
async function cancelStopAfter(w: Awaited<ReturnType<typeof trailRig>>, clientOrderId: string, ms: number): Promise<void> {
  (w.sim as any).cancelMs = ms;
  await w.sim.cancelOrder(w.stopOf(clientOrderId).id);
  w.sim.advance(ms);
  await settle();
}

test("cancelledBy, worker level: a cancel 5 ms after a kept-stop piece reads Alpaca with no sale of ours, and not known while this entry's own sale runs, a whole-account sale owns selling with the queue idle, any sale is in the sell queue (the fast sale) or the loss stop fired today", async () => {
  for (const variant of ["none", "own sale", "whole account", "sell queue", "loss stop"] as const) {
    const w = await trailRig({ midday: false });
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000, 1_000);
    const wk: any = w.r.worker;
    const realBusy = wk.loop.busy.bind(wk.loop);
    const realLiquidating = wk.liquidator.isLiquidating.bind(wk.liquidator);
    if (variant === "own sale") wk.loop.busy = (x: string) => x === id || realBusy(x); // this entry's own sale is running (it may send the cancel)
    if (variant === "whole account") wk.middayOwnsSelling = true; // the mid-day close-out owns selling, nothing in the sell queue yet
    if (variant === "sell queue") wk.liquidator.isLiquidating = () => true; // a one-entry sale outside the protection loop (the fast sale)
    if (variant === "loss stop") wk.lossMemory.firedDate = D; // the daily loss stop fired today: its retry cancels exits itself
    keptPiece(w.sim, id, 4, 120);
    await settle();
    await cancelStopAfter(w, id, 5);
    wk.loop.busy = realBusy;
    wk.liquidator.isLiquidating = realLiquidating;
    wk.lossMemory.firedDate = null;
    wk.middayOwnsSelling = false;
    await w.go(5_000, 500);
    const rows = w.rows("trail_stop_cancelled_at_partial_take_profit");
    assert.equal(rows.length, 1, `${variant}: ${JSON.stringify(rows)}`);
    // `ours` keeps its old meaning (whole-account sale or this entry's own sale), unchanged by this piece
    assert.deepEqual([rows[0].ours, rows[0].msAfterPiece, rows[0].cancelAtClock, rows[0].cancelledBy], [variant === "own sale" || variant === "whole account", 5, "Alpaca", variant === "none" ? "Alpaca" : "not known"], `${variant}: ${JSON.stringify(rows[0])}`);
  }
});

test("cancelledBy: a selling-limit piece without a group id is never kept, below the cap too (group 1, round 2, break I5)", async () => {
  const { rig } = await import("./rig.ts");
  const r = rig({ orderStream: true });
  const wk: any = r.worker;
  wk.startOrderStream(D);
  for (const groupId of [null, undefined, ""]) wk.afterOrderUpdate({ event: "partial_fill", order: { id: "x", clientOrderId: "x", symbol: "AAA", side: "sell", type: "limit", stopPrice: null, limitPrice: 120, qty: 10, filledQty: 1, filledAvgPrice: 120, status: "partially_filled", legs: [], groupId }, positionQty: null, atMs: 1_000, price: 120, fillQty: 1 });
  assert.equal(wk.lastLimitSellPieceAt.size, 0);
});

test("cancelledBy: at most LIMIT_PIECES_KEPT brackets' pieces are kept a day, the oldest dropped first (a dropped one reads not known)", async () => {
  const { rig } = await import("./rig.ts");
  const r = rig({ orderStream: true });
  const wk: any = r.worker;
  wk.startOrderStream(D);
  const piece = (g: string, atMs: number) => wk.afterOrderUpdate({ event: "partial_fill", order: { id: `tp-${g}`, clientOrderId: `tp-${g}`, symbol: "AAA", side: "sell", type: "limit", stopPrice: null, limitPrice: 120, qty: 10, filledQty: 1, filledAvgPrice: 120, status: "partially_filled", legs: [], groupId: g }, positionQty: null, atMs, price: 120, fillQty: 1 });
  for (let i = 0; i <= LIMIT_PIECES_KEPT; i++) piece(`g${i}`, 1_000 + i);
  assert.equal(LIMIT_PIECES_KEPT, 5_000);
  assert.equal(wk.lastLimitSellPieceAt.size, LIMIT_PIECES_KEPT);
  assert.equal(wk.lastLimitSellPieceAt.has("g0"), false, "the oldest dropped");
  assert.equal(wk.lastLimitSellPieceAt.get(`g${LIMIT_PIECES_KEPT}`), 1_000 + LIMIT_PIECES_KEPT);
  // a newer piece of a kept bracket moves it to the newest place, so it is dropped last
  piece("g1", 9_999_999);
  piece("gNew", 10_000_000);
  assert.equal(wk.lastLimitSellPieceAt.has("g1"), true);
  assert.equal(wk.lastLimitSellPieceAt.has("g2"), false);
  // a piece without a group id is not kept (not a bracket's)
  const before = wk.lastLimitSellPieceAt.size;
  wk.afterOrderUpdate({ event: "fill", order: { id: "x", clientOrderId: "x", symbol: "AAA", side: "sell", type: "limit", stopPrice: null, limitPrice: 1, qty: 1, filledQty: 1, filledAvgPrice: 1, status: "filled", legs: [], groupId: null }, positionQty: null, atMs: 5, price: 1, fillQty: 1 });
  assert.equal(wk.lastLimitSellPieceAt.size, before);
});

test("cancelledBy, worker level: the 2:45 close-out's cancel-all taking a stop Alpaca kept at a piece 5 ms earlier reads not known (the reviewer's case)", async () => {
  const w = await trailRig({ trail: true });
  const ids: Record<string, string> = {};
  for (const s of ["AAA", "CCC"]) ids[s] = await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.replaceFillDelayMs = 600_000;
  (w.sim as any).cancelMs = 5;
  const cancelAll = w.sim.cancelAllOrders.bind(w.sim);
  let first = true;
  (w.sim as any).cancelAllOrders = async () => {
    if (first) {
      first = false;
      keptPiece(w.sim, ids.AAA!, 4, 99.99);
      await settle();
    }
    return cancelAll(); // our cancel-all now cancels the kept stop
  };
  w.r.setNow("2026-11-02T16:29:59.900Z");
  await w.r.worker.tick();
  await settle();
  await w.go(20_000, 250);
  const rows = w.rows("trail_stop_cancelled_at_partial_take_profit");
  assert.equal(rows.length, 1, JSON.stringify(rows));
  assert.deepEqual([rows[0].symbol, rows[0].ours, rows[0].msAfterPiece, rows[0].cancelledBy], ["AAA", true, 5, "not known"], JSON.stringify(rows[0]));
});

test("cancelledBy, worker level: when Alpaca's update of the cancel carries no time, the worker's clock stands in, `cancelAtClock` says so and the answer is not known", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  const send = w.sim.onOrderEvent!;
  w.sim.onOrderEvent = (event, ord, atMs) => send(event, ord, event === "canceled" && ord.type === "stop" ? (null as unknown as number) : atMs);
  w.sim.partialTakeProfitLive(id, 3, 120); // Alpaca's own cancel at the piece: "Alpaca" if its time had come with it
  await settle();
  // the report without Alpaca's time is still acted on as before (group 1, round 2, break F2): marked and the entry woken
  const wk: any = w.r.worker;
  assert.equal(wk.syncMemory.liveStopCancelSeenAt.has(id), true, "the cancel report was taken");
  assert.equal(wk.stopCancelSeen.has("AAA"), true, "the entry was marked and woken");
  w.sim.onOrderEvent = send;
  await w.go(5_000, 500);
  const rows = w.rows("trail_stop_cancelled_at_partial_take_profit");
  assert.equal(rows.length, 1, JSON.stringify(rows));
  assert.deepEqual([rows[0].ours, rows[0].cancelAtClock, rows[0].cancelledBy], [false, "worker", "not known"], JSON.stringify(rows[0]));
});

test("cancelledBy, worker level: the piece is the same bracket's (Alpaca's group id), not another entry's of the same symbol; a stop's own piece is not a selling limit's", async () => {
  // Two entries of AAA: entry 2's take-profit had a kept-stop piece 30 s ago; entry 1's has one now; entry 2's stop is cancelled 3 ms later.
  {
    const w = await trailRig({ midday: false });
    const id1 = await w.hold("AAA", 10, 100);
    const id2 = await w.hold("AAA", 10, 100);
    await w.go(11_000, 1_000);
    keptPiece(w.sim, id2, 2, 120);
    await settle();
    await w.go(30_000, 1_000);
    keptPiece(w.sim, id1, 2, 120);
    await settle();
    await cancelStopAfter(w, id2, 3);
    await w.go(5_000, 500);
    const rows = w.rows("trail_stop_cancelled_at_partial_take_profit").filter((r) => r.clientOrderId === id2);
    assert.equal(rows.length, 1, JSON.stringify(w.rows("trail_stop_cancelled_at_partial_take_profit")));
    assert.ok(rows[0].msAfterPiece >= 30_000, JSON.stringify(rows[0]));
    assert.equal(rows[0].cancelledBy, "not known", "entry 1's piece 3 ms before is not entry 2's");
  }
  // One entry: a take-profit piece 20 s ago, then a piece of its stop (a stop order, not a selling limit) and the stop's cancel 3 ms later.
  {
    const w = await trailRig({ midday: false });
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000, 1_000);
    keptPiece(w.sim, id, 4, 120);
    await settle();
    await w.go(20_000, 1_000);
    const s: any = w.sim;
    const stop = w.stopOf(id);
    stop.filledQty += 2;
    stop.filledAvgPrice = 99;
    stop.status = "partially_filled";
    s.removeShares("AAA", 2, 99);
    s.onOrderEvent?.("partial_fill", structuredClone(stop), s.simMs);
    await settle();
    await cancelStopAfter(w, id, 3);
    await w.go(5_000, 500);
    const rows = w.rows("trail_stop_cancelled_at_partial_take_profit");
    assert.equal(rows.length, 1, JSON.stringify(rows));
    assert.ok(rows[0].msAfterPiece >= 20_000, JSON.stringify(rows[0]));
    assert.equal(rows[0].cancelledBy, "not known");
  }
});

test("`movedTakeProfit` from the order list: a move accepted and seen by an order read, never filled, then sold at market by the close-out", async () => {
  const w = await trailRig({ trail: true });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  w.sim.replaceFillDelayMs = 600_000; // the moved limit never fills: the close-out's backup step sells at market
  const wk: any = w.r.worker;
  const replace = w.sim.replaceOrder.bind(w.sim);
  let seen = 0;
  (w.sim as any).replaceOrder = async (orderId: string, change: any, t?: number) => {
    const nu = await replace(orderId, change, t);
    if (nu.clientOrderId.startsWith("cyrus-m-")) {
      // what an order read made right after the move would show the trail (the order sync's copy of the entry)
      const parent = (w.sim as any).orders.find((o: any) => o.legs.some((l: any) => l.id === nu.id));
      wk.trail.observeEntry(await w.store.getOrder(id), structuredClone(parent), w.sim.simMs);
      seen++;
    }
    return nu;
  };
  w.r.setNow("2026-11-02T16:29:59.900Z");
  await w.r.worker.tick();
  await settle();
  await w.go(20_000, 250);
  await w.go(30_000, 1_000);
  assert.equal(seen, 1);
  const moved = w.rows("take_profit_moved").filter((r) => r.symbol === "AAA" && r.accepted);
  assert.equal(moved.length, 1, JSON.stringify(w.rows("take_profit_moved")));
  const ended = w.rows("stop_raise_ended").filter((e) => e.symbol === "AAA");
  assert.equal(ended.length, 1, JSON.stringify(ended));
  assert.notEqual(ended[0].exitedBy, "moved take-profit", "not reported by a live fill of the moved limit");
  assert.equal(ended[0].movedTakeProfit, moved[0].limit, JSON.stringify(ended[0]));
});

test("calendar line: posted on 12-24 after its early close (for 12-28) does not name 12-24 itself, only 12-25", () => {
  const dec = { from: "2026-12-24", to: "2027-01-07", days: ["2026-12-24", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"].map((d) => ({ date: d, open: "09:30", close: d === "2026-12-24" ? "13:00" : "16:00" })) };
  assert.equal(calendarNote(tradingDay("2026-12-28"), dec, new Date("2026-12-24T18:10:00Z")), "**Calendar:** Friday 2026-12-25 has no session (the market is closed).");
});

test("goneWithoutOwnSale: null when the close-out could not read the end (its own read after named symbols, or the liquidator's every read after its first)", async () => {
  const { Liquidator, SellGate } = await import("../src/sells.ts");
  const { clientOrderIdFor } = await import("../src/gate.ts");
  const close = new Date(Date.UTC(2026, 10, 2, 21, 0));
  const world = () => {
    const sim = new SimBroker(close.getTime() - 15 * 60_000);
    const say = async () => true;
    const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log: () => undefined });
    const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log: () => undefined });
    const store = new MemoryStore();
    return { sim, liquidator, store, deps: { broker: sim, liquidator, store, now: () => new Date(sim.simMs), say: say as any, sleep: sim.sleep } };
  };
  const hold = async (sim: SimBroker, symbol: string, n: number) => {
    const id = clientOrderIdFor(D, symbol, n);
    await sim.submitEntry({ symbol, qty: 10, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
    sim.fillEntry(id, 20);
  };
  const result = (store: MemoryStore) => store.events.filter((e) => e.event === "closeout_result").at(-1)!.data as any;

  // 1. Named symbols: the liquidator sells AAA, then the close-out's own read of the positions fails (its marker).
  {
    const w = world();
    await hold(w.sim, "AAA", 1);
    await hold(w.sim, "BBB", 2);
    const flatten = w.liquidator.flatten.bind(w.liquidator);
    const positions = w.sim.listPositions.bind(w.sim);
    let failing = false;
    (w.liquidator as any).flatten = async (o: any) => {
      const r = await flatten(o);
      failing = true;
      return r;
    };
    w.sim.listPositions = async () => {
      if (failing) throw new Error("positions read failed (test)");
      return positions();
    };
    const res = await closeOut(w.deps, D, { closeAt: close, path: "carried", onlySymbols: ["AAA"] });
    assert.deepEqual([res.flat, res.remaining], [false, [UNREAD_POSITIONS]]);
    assert.equal(result(w.store).goneWithoutOwnSale, null);
  }
  // 2. The whole account: the liquidator's first read works (AAA and BBB held), every later read fails, so nothing is sold and its own
  //    marker is what it returns. Before the fix both were listed as gone.
  {
    const w = world();
    await hold(w.sim, "AAA", 1);
    await hold(w.sim, "BBB", 2);
    const positions = w.sim.listPositions.bind(w.sim);
    let reads = 0;
    w.sim.listPositions = async () => {
      if (++reads > 1) throw new Error("positions read failed (test)");
      return positions();
    };
    const orders = (w.sim as any).listOrdersPaged.bind(w.sim);
    (w.sim as any).listOrdersPaged = async (...a: any[]) => {
      if (reads >= 1) throw new Error("orders read failed (test)");
      return orders(...a);
    };
    const res = await closeOut(w.deps, D, { closeAt: close, path: "carried", maxRounds: 2 });
    const row = result(w.store);
    assert.equal(res.flat, false);
    assert.ok(res.remaining.includes(UNREAD_POSITIONS), JSON.stringify({ res, row }));
    assert.equal(row.sold.length, 0, JSON.stringify(row.sold));
    assert.equal(row.goneWithoutOwnSale, null, JSON.stringify(row));
  }
});

test("pair at 11:30 PM CT: the Eastern date is already the next day; the reply names it and the day the switch went to, never \"today\"", async () => {
  // Friday 2026-12-04 at 11:30 PM CT is Saturday 2026-12-05 in New York: the switch goes to Monday 2026-12-07 (piece b).
  assert.equal(pairNextWhy("2026-12-05", null), "Saturday 2026-12-05 (the date now in New York) is not set up as a trading day");
  // Thursday 2026-12-24 at 11:30 PM CT is Friday 2026-12-25 (a holiday) in New York.
  const xmas = { ...tradingDay("2026-12-25"), isTradingDay: false, openAt: null, closeAt: null, status: "not_trading_day" } as unknown as DayRecord;
  assert.equal(pairGoesToToday(xmas, new Date("2026-12-25T05:30:00Z")), false);
  // A trading day with no session times kept: today, as before; named, never "today".
  const bare = { ...tradingDay("2026-12-07"), openAt: null, closeAt: null } as unknown as DayRecord;
  assert.equal(pairGoesToToday(bare, new Date("2026-12-07T05:30:00Z")), true);
  assert.match(pairReply(true, bare, "2026-12-07", false, new Date("2026-12-07T05:30:00Z")), /^Exit pairs on for Monday 2026-12-07: /);
  for (const t of [pairNextReply(true, "2026-12-07", etInstant("2026-12-07", "09:30"), pairNextWhy("2026-12-05", null), false), pairNextReply(false, "2026-12-28", etInstant("2026-12-28", "09:30"), pairNextWhy("2026-12-25", xmas), false), pairReply(true, bare, "2026-12-07", false, new Date("2026-12-07T05:30:00Z"))]) assert.doesNotMatch(t, /today/i);
  // Through the command processor (the date comes from the clock): Friday 11:30 PM CT.
  const { rig } = await import("./rig.ts");
  const fri = new SimBroker(Date.UTC(2026, 11, 5, 5, 25));
  fri.calendar = [{ date: "2026-12-04", open: "09:30", close: "16:00" }, { date: "2026-12-07", open: "09:30", close: "16:00" }];
  const s = rig<SimBroker>({ broker: fri, sleep: fri.sleep, simClock: fri });
  await s.at("2026-12-05T05:25:00Z");
  s.ownerSays("pair on", "2026-12-05T05:30:00Z");
  await s.at("2026-12-05T05:30:10Z");
  // Michael's messaging fix of 2026-12-17: the reply is the summary of the day the switch went to (Monday), never "today".
  const reply = s.said("commands").find((t) => t.startsWith("**Monday 2026-12-07: set ("));
  assert.ok(reply && /^\*\*Monday 2026-12-07: set \(pending\)\*\*\n/.test(reply) && reply.includes("\n- Exit pairs: on\n"), JSON.stringify(s.said("commands")));
  assert.match(pairNextWhy("2026-12-05", await s.store.getDay("2026-12-05")), /^Saturday 2026-12-05 \(the date now in New York\) is not (set up as )?a trading day$/);
  assert.doesNotMatch(reply!, /today/i);
  assert.equal(exitPairOn(await s.store.getDay("2026-12-07")), true);
});

