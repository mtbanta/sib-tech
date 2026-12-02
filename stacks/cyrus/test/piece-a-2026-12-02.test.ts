// Piece a of the night build of 2026-12-02 (Michael's request: wording, logs and review briefs only; no Alpaca request, order, decision or
// timing changes): the three record fields, the status line for exit pairs, the `pair on` reply naming its trading day, and the limits post's
// calendar line. Every test ends on its own (bounded loops, the rigs' own clocks).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { pairReply } from "../src/commands.ts";
import { calendarNote, ensureDay, formatLimitsRequest, NextSessionFinder, postLimitsRequest, type CalendarAnswer } from "../src/morning.ts";
import { goneWithoutSale } from "../src/closeout.ts";
import { STOP_CANCEL_AT_PIECE_MS, stopCancelledBy } from "../src/worker.ts";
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
  for (const t of [before, open, off]) assert.doesNotMatch(t, /[–—]/, "no dashes");
});

test("pair reply after the close: stored for the closed day, changes nothing, does not carry to the next trading day", () => {
  const day = tradingDay("2026-12-02");
  const on = pairReply(true, day, "2026-12-02", false, new Date("2026-12-02T22:00:00Z")); // 4:00 PM CT Wednesday
  assert.equal(on, "Exit pairs on stored for Wednesday 2026-12-02, whose session has closed, so this changes nothing for trading. It does not carry to the next trading day: send `pair on` again on the morning of that day.");
  const off = pairReply(false, day, "2026-12-02", true, new Date("2026-12-02T22:00:00Z"));
  assert.equal(off, "Exit pairs off stored for Wednesday 2026-12-02, whose session has closed, so this changes nothing for trading. Every trading day starts with exit pairs off anyway.");
  // An early close (2026-12-24 closes at 1:00 PM ET): 12:30 PM CT is after it.
  const half = pairReply(true, tradingDay("2026-12-24", "13:00"), "2026-12-24", false, new Date("2026-12-24T18:30:00Z"));
  assert.match(half, /^Exit pairs on stored for Thursday 2026-12-24, whose session has closed/);
});

test("pair reply late at night: after midnight Eastern the command stores to the next day's record, and the reply names that day", () => {
  // 11:30 PM CT Wednesday is 12:30 AM ET Thursday: the Eastern date (the record written) is Thursday, before its open.
  const r = pairReply(true, tradingDay("2026-12-03"), "2026-12-03", false, new Date("2026-12-03T05:30:00Z"));
  assert.match(r, /^Exit pairs on for Thursday 2026-12-03 \(its session opens at 8:30 AM CT\)/);
});

test("pair reply on a lapsed day, a weekend, a holiday and a day with no record", () => {
  const lapsed = pairReply(true, tradingDay("2026-12-03", "16:00", "lapsed"), "2026-12-03", false, new Date("2026-12-03T16:00:00Z"));
  assert.match(lapsed, /^Exit pairs on stored for Thursday 2026-12-03, but that day opened with limits undecided, so there is no trading and this changes nothing\. It does not carry/);
  const sat = { ...tradingDay("2026-12-05"), isTradingDay: false, openAt: null, closeAt: null, status: "not_trading_day" } as unknown as DayRecord;
  assert.equal(pairReply(true, sat, "2026-12-05", false, new Date("2026-12-05T16:00:00Z")), "Today, Saturday 2026-12-05, is not a trading day, so `pair on` changes nothing and nothing was stored. Exit pairs are for one trading day only: send `pair on` on the morning of the trading day.");
  const xmas = { ...sat, tradeDate: "2026-12-25" } as DayRecord;
  assert.match(pairReply(false, xmas, "2026-12-25", false, new Date("2026-12-25T16:00:00Z")), /^Today, Friday 2026-12-25, is not a trading day, so `pair off` changes nothing and nothing was stored\./);
  assert.match(pairReply(true, null, "2026-12-06", false, new Date("2026-12-06T16:00:00Z")), /^Today, Sunday 2026-12-06, is not set up as a trading day, so `pair on` changes nothing and nothing was stored\./);
});

async function worker() {
  const { rig, z } = await import("./rig.ts");
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  return { r, sim, z };
}

test("the worker: `pair on` before the open, in session and after the close stores to that day's record and names it; status shows the switch", async () => {
  const { r, sim, z } = await worker();
  await r.at("13:00:00"); // 7:00 AM CT Monday, before the open
  r.ownerSays("status", "13:00:01");
  await r.at("13:00:05");
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: off"), r.said("commands").at(-1)!);
  r.ownerSays("pair on", "13:00:06");
  await r.at("13:00:10");
  assert.equal(exitPairOn(await r.store.getDay(D)), true);
  assert.match(r.said("commands").at(-1)!, /^Exit pairs on for Monday 2026-11-02 \(its session opens at 8:30 AM CT\)/);
  r.ownerSays("status", "13:00:11");
  await r.at("13:00:15");
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: on"), r.said("commands").at(-1)!);
  // in session
  await r.at("14:25:00");
  sim.advanceTo(z("15:00:00").getTime());
  await r.at("15:00:00");
  r.ownerSays("pair off", "15:00:05");
  await r.at("15:00:10");
  assert.match(r.said("commands").at(-1)!, /^Exit pairs off for today, Monday 2026-11-02:/);
  r.ownerSays("status", "15:00:11");
  await r.at("15:00:15");
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: off"));
  // after the close (3:00 PM CT is 21:00 UTC): stored for Monday, which has closed
  sim.advanceTo(z("21:30:00").getTime());
  await r.at("21:30:00");
  r.ownerSays("pair on", "21:30:05");
  await r.at("21:30:10");
  assert.equal(exitPairOn(await r.store.getDay(D)), true, "stored where it always was: today's Eastern date");
  const reply = r.said("commands").find((t) => t.startsWith("Exit pairs on stored for"));
  assert.equal(reply, "Exit pairs on stored for Monday 2026-11-02, whose session has closed, so this changes nothing for trading. It does not carry to the next trading day: send `pair on` again on the morning of that day.");
});

test("the worker on a Saturday: `pair on` stores nothing and names the day; status has no exit pair line", async () => {
  const { rig } = await import("./rig.ts");
  const sat = new SimBroker(Date.UTC(2026, 10, 7, 16, 0)); // Saturday 2026-11-07
  const s = rig<SimBroker>({ broker: sat, sleep: sat.sleep, simClock: sat });
  await s.at("2026-11-07T16:00:00Z");
  s.ownerSays("pair on", "2026-11-07T16:00:05Z");
  await s.at("2026-11-07T16:00:10Z");
  assert.ok(s.said("commands").some((t) => t.startsWith("Today, Saturday 2026-11-07, is not a trading day, so `pair on` changes nothing and nothing was stored.")), JSON.stringify(s.said("commands")));
  assert.equal(exitPairOn(await s.store.getDay("2026-11-07")), false);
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

test("stopCancelledBy: 0 to 10 ms after a selling limit's piece is Alpaca's own cancel; later, earlier or no piece: not known", () => {
  assert.equal(STOP_CANCEL_AT_PIECE_MS, 10);
  assert.deepEqual(stopCancelledBy(1_001, 1_000), { pieceAt: new Date(1_000).toISOString(), msAfterPiece: 1, cancelledBy: "Alpaca" });
  assert.equal(stopCancelledBy(1_010, 1_000).cancelledBy, "Alpaca");
  assert.equal(stopCancelledBy(1_011, 1_000).cancelledBy, "not known");
  assert.equal(stopCancelledBy(999, 1_000).cancelledBy, "not known");
  assert.deepEqual(stopCancelledBy(1_000, undefined), { pieceAt: null, msAfterPiece: null, cancelledBy: "not known" });
});

test("goneWithoutSale: positions the sale's first read held, not in `sold` and not held at the end (RBRK and XYZ of 2026-12-02)", () => {
  const res = {
    heldBefore: { CBRS: 2, RBRK: 2, SR: 2, XYZ: 3, OSCR: 9 },
    sold: [{ symbol: "CBRS", qty: 2 }, { symbol: "SR", qty: 2 }, { symbol: "OSCR", qty: 9 }],
    steps: { cancelsSentAt: [], cancelsAnsweredAt: [], sells: [], replaces: [{ symbol: "CBRS", at: "", accepted: true }, { symbol: "RBRK", at: "", accepted: true }, { symbol: "SR", at: "", accepted: true }, { symbol: "XYZ", at: "", accepted: true }] },
  } as any;
  assert.deepEqual(goneWithoutSale(res, []), [{ symbol: "RBRK", qty: 2, moveAccepted: true }, { symbol: "XYZ", qty: 3, moveAccepted: true }]);
  assert.deepEqual(goneWithoutSale(res, ["XYZ"]), [{ symbol: "RBRK", qty: 2, moveAccepted: true }], "still held at the end: not gone");
  assert.deepEqual(goneWithoutSale({ ...res, steps: undefined, sold: [] }, [])!.map((x: any) => x.moveAccepted), [false, false, false, false, false]);
  assert.equal(goneWithoutSale({ sold: [] } as any, []), null);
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
test("the 2:45 findings reproduced: `ours` true with `cancelledBy` Alpaca; `takeProfit` 20% with `movedTakeProfit` the moved limit; BBB in `goneWithoutOwnSale`, not in `sold`", async () => {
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
  assert.deepEqual([cancelRows[0].symbol, cancelRows[0].ours, cancelRows[0].cancelledBy, cancelRows[0].msAfterPiece], ["AAA", true, "Alpaca", 0]);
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

test("stopCancelledBy: never Alpaca while the entry's own sale ran (that sale may have sent the cancel)", () => {
  assert.equal(stopCancelledBy(1_001, 1_000, true).cancelledBy, "not known");
  assert.equal(stopCancelledBy(1_001, 1_000, false).cancelledBy, "Alpaca");
});
