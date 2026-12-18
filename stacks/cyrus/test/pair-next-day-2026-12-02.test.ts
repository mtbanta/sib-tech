// Piece b of the night build of 2026-12-02 (Michael's request: "pair on sent after the close is stored for the next trading day, and its
// reply says so. Group 2."). `pair on` / `pair off` after today's close, or on a day with no session, is stored in the next trading day's
// record (the session Alpaca's calendar lists next that has not opened, as `bracket stop` finds it after the close); before the open and in
// session on a trading day it is stored for today, as before. No record for the next trading day yet, or no calendar: nothing is stored.
// Every test ends on its own (the rigs' own clocks, bounded loops).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { CommandProcessor, helpTopic, pairGoesToToday, pairNextReply, pairNextWhy, pairNotStoredReply, pairReply } from "../src/commands.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { EXIT_PAIR_PHASE, exitPairOn } from "../src/exit-pair.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";
import { storedBracket } from "../src/bracket.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MoveWatch } from "../src/moved-take-profit.ts";
import { SyncMemory, syncOrders } from "../src/risk.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);

const full = (date: string, close = "16:00") => ({ date, open: "09:30", close });
// Michael's messaging fix of 2026-12-17: a setting reply is now the day's summary (heading naming the day, then one line a setting);
// the old long words live in `help pair`. `summary` checks the heading and the exit pairs line.
const summary = (reply: string, day: string, status: string, pair: "on" | "off"): void => {
  assert.ok(reply.startsWith(`**${day}: set (${status})**\n`), reply);
  assert.ok(reply.includes(`\n- Exit pairs: ${pair}\n`), reply);
};
const THU = "Thursday 2026-12-03";
const HELP_PAIR = helpTopic("pair");
const ON_NEXT_HELP = "Exit pairs on stored for <day>, the next trading day (its session opens at <open time>), because <the day it was sent>'s session has closed.";
const OFF_NEXT_HELP = "Exit pairs off stored for <day>, the next trading day (its session opens at <open time>), because <the day it was sent>'s session has closed; the `pair on` stored for that day is cleared. That day, leftover shares get a stop alone.";

// A command processor on a fake broker with the given calendar; `records` are the days whose records exist (as the evening post makes them).
async function setup(nowIso: string, calendar: Array<{ date: string; open: string; close: string }>, records: string[]) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = calendar;
  const bot = new FakeBot();
  let now = new Date(nowIso);
  const events: Array<{ event: string; data: any }> = [];
  for (const r of records) await ensureDay({ store, broker }, r);
  const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: (event, data) => void events.push({ event, data }) });
  await proc.poll(); // the first read only sets the cursor
  const send = async (text: string) => {
    bot.say(text, now);
    await proc.poll();
    return bot.last();
  };
  return { store, broker, bot, proc, events, send, setNow: (iso: string) => (now = new Date(iso)) };
}
const pairOf = async (store: MemoryStore, date: string) => (await store.getDay(date))?.phases[EXIT_PAIR_PHASE];

test("after the close: `pair on` is stored for the next trading day and the reply names it; a repeat says already on; `pair off` clears it", async () => {
  const s = await setup("2026-12-02T22:00:00Z", [full("2026-12-02"), full("2026-12-03")], ["2026-12-02", "2026-12-03"]); // 4:00 PM CT Wednesday
  summary(await s.send("pair on"), THU, "pending", "on");
  assert.ok(HELP_PAIR.includes(ON_NEXT_HELP), HELP_PAIR);
  assert.equal(await pairOf(s.store, "2026-12-03"), "on");
  assert.equal(await pairOf(s.store, "2026-12-02"), undefined, "the closed day's record is not touched");
  assert.deepEqual(s.events.at(-1), { event: "exit_pair_switch", data: { date: "2026-12-03", on: true, was: false, sentOn: "2026-12-02", nextTradingDay: true } });
  summary(await s.send("pair on"), THU, "pending", "on");
  summary(await s.send("pair off"), THU, "pending", "off");
  assert.ok(HELP_PAIR.includes(OFF_NEXT_HELP), HELP_PAIR);
  assert.equal(await pairOf(s.store, "2026-12-03"), "off");
  assert.equal(exitPairOn(await s.store.getDay("2026-12-03")), false);
  summary(await s.send("pair off"), THU, "pending", "off");
  for (const t of s.bot.posts.map((p) => p.text)) assert.doesNotMatch(t, /[\u2013\u2014]|today/i, t);
});

test("weekend: a Saturday with its record and a Sunday with none both store for Monday and say why", async () => {
  const s = await setup("2026-12-05T16:00:00Z", [full("2026-12-04"), full("2026-12-07")], ["2026-12-04", "2026-12-05", "2026-12-07"]);
  assert.equal((await s.store.getDay("2026-12-05"))!.isTradingDay, false);
  summary(await s.send("pair on"), "Monday 2026-12-07", "pending", "on");
  assert.equal(pairNextWhy("2026-12-05", await s.store.getDay("2026-12-05")), "Saturday 2026-12-05 (the date now in New York) is not a trading day");
  assert.equal(await pairOf(s.store, "2026-12-07"), "on");
  assert.equal(await pairOf(s.store, "2026-12-05"), undefined);
  s.setNow("2026-12-06T16:00:00Z"); // Sunday: no record at all
  summary(await s.send("pair off"), "Monday 2026-12-07", "pending", "off");
  assert.equal(pairNextWhy("2026-12-06", await s.store.getDay("2026-12-06")), "Sunday 2026-12-06 (the date now in New York) is not set up as a trading day");
  assert.equal(await pairOf(s.store, "2026-12-07"), "off");
  assert.equal(await s.store.getDay("2026-12-06"), null, "no record is made for Sunday");
});

test("early close and holiday: Alpaca's close of 2026-12-24 (12:00 PM CT) decides; after it, and on the 25th, the switch goes to Monday 2026-12-28", async () => {
  const cal = [full("2026-12-24", "13:00"), full("2026-12-28")];
  const s = await setup("2026-12-24T17:59:00Z", cal, ["2026-12-24", "2026-12-25", "2026-12-28"]); // 11:59 AM CT, still in session
  summary(await s.send("pair on"), "Thursday 2026-12-24", "pending", "on");
  assert.equal(await pairOf(s.store, "2026-12-24"), "on");
  assert.equal(await pairOf(s.store, "2026-12-28"), undefined);
  s.setNow("2026-12-24T18:30:00Z"); // 12:30 PM CT, after the early close
  summary(await s.send("pair on"), "Monday 2026-12-28", "pending", "on");
  assert.equal(pairNextWhy("2026-12-24", await s.store.getDay("2026-12-24")), "Thursday 2026-12-24's session has closed");
  assert.equal(await pairOf(s.store, "2026-12-28"), "on");
  s.setNow("2026-12-25T16:00:00Z"); // the holiday
  summary(await s.send("pair off"), "Monday 2026-12-28", "pending", "off");
  assert.equal(pairNextWhy("2026-12-25", await s.store.getDay("2026-12-25")), "Friday 2026-12-25 (the date now in New York) is not a trading day");
  assert.equal(await pairOf(s.store, "2026-12-28"), "off");
  assert.equal(await pairOf(s.store, "2026-12-24"), "on", "the closed day keeps what was stored in its session");
});

test("before the evening limits post (no record for the next trading day): nothing is stored, the reply says when to send it again", async () => {
  const s = await setup("2026-12-02T21:05:00Z", [full("2026-12-02"), full("2026-12-03")], ["2026-12-02"]); // 3:05 PM CT
  assert.equal(await s.send("pair on"), "**Refused** `pair on`: Nothing was stored: Wednesday 2026-12-02's session has closed, so `pair on` is for the next trading day, Thursday 2026-12-03, and there is no limits request for that day yet. I post it after the market closes; send `pair on` again after that post.");
  assert.equal(await s.store.getDay("2026-12-03"), null);
  assert.equal(await pairOf(s.store, "2026-12-02"), undefined);
  assert.deepEqual(s.events.at(-1), { event: "exit_pair_not_stored", data: { sentOn: "2026-12-02", on: true, reason: "no_record", date: "2026-12-03" } });
  await ensureDay({ store: s.store, broker: s.broker }, "2026-12-03"); // the evening post
  s.setNow("2026-12-02T21:15:00Z");
  summary(await s.send("pair on"), THU, "pending", "on");
  assert.equal(await pairOf(s.store, "2026-12-03"), "on");
});

test("calendar failure or no session listed: nothing is stored anywhere and the reply says so (not \"that command failed\")", async () => {
  const s = await setup("2026-12-02T22:00:00Z", [full("2026-12-02"), full("2026-12-03")], ["2026-12-02", "2026-12-03"]);
  s.broker.failOn.add("getCalendar");
  const reply = await s.send("pair on");
  assert.equal(reply, "**Refused** `pair on`: Nothing was stored: Wednesday 2026-12-02's session has closed, so `pair on` is for the next trading day, and I cannot read that day from Alpaca's calendar. Send `pair on` again in a few minutes, or on the morning of the trading day.");
  assert.equal(await pairOf(s.store, "2026-12-03"), undefined);
  assert.equal(await pairOf(s.store, "2026-12-02"), undefined);
  assert.equal(s.events.at(-1)!.event, "exit_pair_not_stored");
  assert.equal(s.events.at(-1)!.data.reason, "calendar");
  // An answer that lists no session ahead (the finder returns nothing): the same.
  s.broker.failOn.delete("getCalendar");
  s.broker.calendar = [full("2026-12-02")];
  assert.match(await s.send("pair off"), /^\*\*Refused\*\* `pair off`: Nothing was stored: Wednesday 2026-12-02's session has closed, so `pair off` is for the next trading day, and I cannot read that day from Alpaca's calendar\./);
  assert.equal(await pairOf(s.store, "2026-12-03"), undefined);
});

test("the calendar lists a session but the stored record says that day is not a trading day: nothing is stored, the reply says so", async () => {
  const s = await setup("2026-12-02T22:00:00Z", [full("2026-12-02")], ["2026-12-02", "2026-12-03"]); // 12-03 recorded as not a trading day
  assert.equal((await s.store.getDay("2026-12-03"))!.isTradingDay, false);
  s.broker.calendar = [full("2026-12-02"), full("2026-12-03")];
  assert.equal(await s.send("pair on"), "**Refused** `pair on`: Nothing was stored: Wednesday 2026-12-02's session has closed, so `pair on` is for the next trading day, Thursday 2026-12-03, and my record of that day says it is not a trading day. Send `pair on` on the morning of the trading day.");
  assert.equal(await pairOf(s.store, "2026-12-03"), undefined);
  assert.deepEqual(s.events.at(-1), { event: "exit_pair_not_stored", data: { sentOn: "2026-12-02", on: true, reason: "not_trading_day", date: "2026-12-03" } });
});

test("before the open and in session on a trading day: stored for today exactly as before; the next day's record is not touched", async () => {
  const s = await setup("2026-12-02T13:00:00Z", [full("2026-12-02"), full("2026-12-03")], ["2026-12-02", "2026-12-03"]); // 7:00 AM CT
  summary(await s.send("pair on"), "Wednesday 2026-12-02", "pending", "on");
  assert.ok(HELP_PAIR.includes("Before the day's open: Exit pairs on for <day> (its session opens at <open time>): leftover shares after a partial take-profit get an exit pair"), HELP_PAIR);
  assert.equal(await pairOf(s.store, "2026-12-02"), "on");
  s.setNow("2026-12-02T20:59:59Z"); // 2:59:59 PM CT, one second before the close
  summary(await s.send("pair off"), "Wednesday 2026-12-02", "pending", "off");
  assert.ok(HELP_PAIR.includes("leftover shares get a stop alone again. Pairs already placed stay as they are and are still moved at a close-out."), HELP_PAIR);
  assert.equal(await pairOf(s.store, "2026-12-02"), "off");
  assert.equal(await pairOf(s.store, "2026-12-03"), undefined);
  assert.deepEqual(s.events.at(-1), { event: "exit_pair_switch", data: { date: "2026-12-02", on: false, was: true } });
  // A day that opened with limits undecided, in session: stored for it as before, and the reply says how to reach the next trading day.
  await s.store.updateDay("2026-12-02", { status: "lapsed" });
  s.setNow("2026-12-02T16:00:00Z");
  const lapsedOn = await s.send("pair on");
  summary(lapsedOn, "Wednesday 2026-12-02", "lapsed", "on");
  assert.ok(lapsedOn.endsWith("\n**Warning** `pair on`: Exit pairs on stored for Wednesday 2026-12-02, but that day opened with limits undecided, so there is no trading and this changes nothing. It does not carry to the next trading day: a `pair on` sent after this day's close is stored for the next trading day."), lapsedOn);
  assert.equal(await pairOf(s.store, "2026-12-02"), "on");
  assert.equal(await pairOf(s.store, "2026-12-03"), undefined);
  // Group 2, round 1: `pair off` on that lapsed day no longer claims every day starts off (a `pair on` may be stored after a close).
  const lapsedOff = await s.send("pair off");
  summary(lapsedOff, "Wednesday 2026-12-02", "lapsed", "off");
  assert.ok(lapsedOff.endsWith("\n**Warning** `pair off`: Exit pairs off stored for Wednesday 2026-12-02, but that day opened with limits undecided, so there is no trading and this changes nothing. Every trading day starts with exit pairs off unless `pair on` was stored for it after the previous close."), lapsedOff);
  assert.equal(await pairOf(s.store, "2026-12-02"), "off");
  assert.equal(await pairOf(s.store, "2026-12-03"), undefined);
});

test("a several-line evening message: approve, the bracket and `pair on` all go to the next trading day, one reply line each", async () => {
  const s = await setup("2026-12-02T22:00:00Z", [full("2026-12-02"), full("2026-12-03")], ["2026-12-02", "2026-12-03"]);
  await setPhase(s.store, "2026-12-03", "request", "2026-12-02T21:10:00.000Z"); // the evening post went out at 3:10 PM CT
  const reply = await s.send("approve\nbracket stop 1% take 2%\npair on");
  const thu = (await s.store.getDay("2026-12-03"))!;
  assert.equal(thu.status, "approved");
  assert.ok(storedBracket(thu), "the bracket is stored for Thursday");
  assert.equal(exitPairOn(thu), true);
  assert.equal(await pairOf(s.store, "2026-12-02"), undefined);
  // The new reply: one summary of Thursday (the day all three went to), with each setting on its own line; Wednesday is not named.
  summary(reply, THU, "approved", "on");
  assert.ok(reply.includes("\n- Limits: position $1000, loss stop $200, 20 orders a minute, borrowing cap 1 (no borrowing)\n"), reply);
  assert.ok(reply.includes("\n- Bracket: stop 1%, take-profit 2%\n"), reply);
  assert.equal(reply.split("**Thursday 2026-12-03: set").length, 2, "one summary for the day: " + reply);
  assert.ok(!reply.includes("Wednesday"), reply);
});

test("the pure pieces: which day, why, and every reply shape", () => {
  const day = (over: Partial<DayRecord>) => ({ isTradingDay: true, closeAt: new Date("2026-12-02T21:00:00Z"), openAt: new Date("2026-12-02T14:30:00Z"), status: "approved", phases: {}, tradeDate: "2026-12-02", ...over }) as unknown as DayRecord;
  assert.equal(pairGoesToToday(day({}), new Date("2026-12-02T20:59:59Z")), true);
  assert.equal(pairGoesToToday(day({}), new Date("2026-12-02T21:00:00Z")), false, "at the close itself: the next trading day");
  assert.equal(pairGoesToToday(day({ closeAt: null }), new Date("2026-12-02T23:00:00Z")), true, "a trading day kept without times: today, as before");
  assert.equal(pairGoesToToday(day({ isTradingDay: false }), new Date("2026-12-02T16:00:00Z")), false);
  assert.equal(pairGoesToToday(null, new Date("2026-12-02T16:00:00Z")), false);
  assert.equal(pairNextWhy("2026-12-02", day({})), "Wednesday 2026-12-02's session has closed");
  assert.equal(pairNextWhy("2026-12-05", null), "Saturday 2026-12-05 (the date now in New York) is not set up as a trading day");
  assert.equal(pairNextReply(true, "2026-12-03", null, "", false).slice(0, 72), "Exit pairs on stored for Thursday 2026-12-03, the next trading day. That");
  assert.match(pairNotStoredReply(false, "2026-12-07", "", "not_trading_day"), /^Nothing was stored: `pair off` is for the next trading day, Monday 2026-12-07, and my record of that day says it is not a trading day\./);
  // Piece a's in-session and before-open wording is unchanged.
  assert.match(pairReply(true, day({}), "2026-12-02", false, new Date("2026-12-02T16:00:00Z")), /^Exit pairs on for today, Wednesday 2026-12-02: leftover shares after a partial take-profit now get an exit pair .* For today only: off again at the start of the next trading day, or with `pair off`\.$/);
});

// ---- the next morning: the protection code reads what was stored the evening before ----

function protectionWorld(startMs: number) {
  const sim = new SimBroker(startMs);
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const say = async () => true;
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const moves = { quotes: async () => new Map(), stopsFor: async () => new Map<string, number>(), watch: new MoveWatch(() => sim.simMs), room: () => true };
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, moves });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: new SyncMemory(), log, onRemainderSold: () => undefined, onFreshStop: () => undefined };
  return { sim, store, now, risk, liquidator };
}

for (const sendPair of [true, false]) {
  test(`the next morning: a remainder ${sendPair ? "gets an exit pair from the `pair on` sent the evening before" : "gets a plain stop when no `pair on` was sent (control)"}`, async () => {
    const w = protectionWorld(Date.UTC(2026, 10, 1, 22, 0)); // Sunday 2026-11-01, 4:00 PM CT; the rig's day D is Monday 2026-11-02
    await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D); // the evening post's record for Monday
    const bot = new FakeBot();
    const proc = new CommandProcessor({ settings, store: w.store, broker: w.sim as any, bot, liquidator: w.liquidator, now: w.now, sessions: new NextSessionFinder(w.sim) });
    await proc.poll();
    if (sendPair) {
      bot.say("pair on", w.now());
      await proc.poll();
      summary(bot.last(), "Monday 2026-11-02", "pending", "on");
    }
    w.sim.advanceTo(Date.UTC(2026, 10, 2, 15, 0)); // Monday 9:00 AM CT, in session
    const dd = (await w.store.getDay(D))!;
    assert.equal(exitPairOn(dd), sendPair);
    const id = clientOrderIdFor(D, "QXO", 11);
    await w.sim.submitEntry({ symbol: "QXO", qty: 10, stopPrice: 13.37, takeProfitPrice: 13.58, referencePrice: 13.5, clientOrderId: id });
    w.sim.fillEntry(id, 13.5);
    await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "QXO", qty: 10, referencePrice: 13.5, stopPrice: 13.37, takeProfitPrice: 13.58, status: "filled", alpacaOrderId: null, filledQty: 10, filledAvgPrice: 13.5, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
    w.sim.advance(5_000);
    w.sim.partialTakeProfit(id, 3, 13.58);
    w.sim.advance(300);
    await syncOrders(w.risk, dd, { protect: true });
    if (sendPair) {
      assert.deepEqual(w.sim.pairLog.map((x) => [x.symbol, x.qty]), [["QXO", 7]], "one exit pair on the 7 left");
      assert.equal(w.sim.stopLog.length, 0);
    } else {
      assert.equal(w.sim.pairLog.length, 0);
      assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.qty]), [["QXO", 7]]);
    }
    assert.equal(w.sim.sellLog.length, 0);
  });
}

// ---- the worker: the evening `pair on` survives the limits flow, the morning steps, Armed and a re-arm, and status reads it ----

test("the worker: after Monday's close `pair on` waits for Tuesday's limits post, is then stored for Tuesday, survives approve, bracket, load on/off, Armed and a re-arm, and Tuesday's status shows it on", async () => {
  const { rig, z } = await import("./rig.ts");
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.calendar = [full("2026-11-02"), full("2026-11-03")];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  sim.advanceTo(z("15:00:00").getTime());
  await r.at("15:00:00");
  // 3:02 PM CT: Tuesday's limits request is not posted yet (it goes out 10 minutes after the close).
  sim.advanceTo(z("21:02:00").getTime());
  await r.at("21:02:00");
  assert.equal(await r.store.getDay("2026-11-03"), null);
  r.ownerSays("pair on", "21:02:05");
  await r.at("21:02:10");
  assert.equal(r.said("commands").at(-1), "**Refused** `pair on`: Nothing was stored: Monday 2026-11-02's session has closed, so `pair on` is for the next trading day, Tuesday 2026-11-03, and there is no limits request for that day yet. I post it after the market closes; send `pair on` again after that post.");
  assert.equal(exitPairOn(await r.store.getDay(D)), false);
  // 3:30 PM CT: the request is posted; `pair on` is stored for Tuesday.
  sim.advanceTo(z("21:30:00").getTime());
  await r.at("21:30:00");
  assert.ok(await r.store.getDay("2026-11-03"), "Tuesday's record made by the evening post");
  // Michael's yes of 2026-12-03 (item 4): before the switch, the status "Next session" line has no exit pairs words.
  r.ownerSays("status", "21:30:02");
  await r.at("21:30:04");
  const before = r.said("commands").at(-1)!;
  assert.match(before, /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending\n/, before);
  r.ownerSays("pair on", "21:30:05");
  await r.at("21:30:10");
  summary(r.said("commands").at(-1)!, "Tuesday 2026-11-03", "pending", "on");
  assert.equal(exitPairOn(await r.store.getDay("2026-11-03")), true);
  assert.equal(exitPairOn(await r.store.getDay(D)), false, "Monday is not touched");
  // After it: the "Next session" line ends ", exit pairs on"; "Exit pairs today" still reads Monday's record (off).
  r.ownerSays("status", "21:30:20");
  await r.at("21:30:25");
  const after = r.said("commands").at(-1)!;
  assert.match(after, /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending, exit pairs on\n/, after);
  assert.ok(after.includes("\nExit pairs today: off"), after);
  // And `pair off` takes the words away again.
  r.ownerSays("pair off", "21:30:30");
  await r.at("21:30:35");
  r.ownerSays("status", "21:30:40");
  await r.at("21:30:45");
  assert.ok(!r.said("commands").at(-1)!.includes("exit pairs on"), r.said("commands").at(-1)!);
  r.ownerSays("pair on", "21:30:50");
  await r.at("21:30:55");
  assert.equal(exitPairOn(await r.store.getDay("2026-11-03")), true);
  // Everything else Michael sends that evening and morning writes the same record; none of it may wipe the switch.
  r.ownerSays("approve\ncap 2\nbracket stop 1% take 2%", "21:31:00");
  await r.at("21:31:10");
  r.ownerSays("load on", "21:32:00");
  await r.at("21:32:10");
  r.ownerSays("load off", "21:33:00");
  await r.at("21:33:10");
  const evening = (await r.store.getDay("2026-11-03"))!;
  assert.equal(evening.limits.borrowingCap, 2);
  assert.equal(evening.status, "approved");
  assert.equal(exitPairOn(evening), true, "after approve, cap, bracket, load on and load off");
  // Tuesday morning: the review, the reminder, Armed, then a lowered cap after Armed (which re-arms).
  const T = (t: string) => `2026-11-03T${t}Z`;
  for (const t of ["13:00:00", "13:30:00", "14:20:00", "14:25:30"]) {
    sim.advanceTo(new Date(T(t)).getTime());
    await r.at(T(t));
  }
  const armed = (await r.store.getDay("2026-11-03"))!;
  assert.ok(armed.phases.armed, "Tuesday is armed");
  assert.equal(exitPairOn(armed), true, "after the morning steps and Armed");
  r.ownerSays("cap 1", T("14:26:00"));
  await r.at(T("14:26:10"));
  const rearmed = (await r.store.getDay("2026-11-03"))!;
  assert.ok(rearmed.phases.rearm !== undefined || rearmed.phases.armed !== armed.phases.armed, "the lowered cap took the re-arm path: " + JSON.stringify(rearmed.phases));
  assert.equal(exitPairOn(rearmed), true, "after the re-arm write");
  sim.advanceTo(new Date(T("14:27:00")).getTime());
  await r.at(T("14:27:00"));
  sim.advanceTo(new Date(T("15:00:00")).getTime());
  await r.at(T("15:00:00"));
  const tue = (await r.store.getDay("2026-11-03"))!;
  assert.equal(tue.limits.borrowingCap, 1);
  assert.equal(exitPairOn(tue), true, "after a re-arm and the open");
  r.ownerSays("status", T("15:00:05"));
  await r.at(T("15:00:10"));
  assert.ok(r.said("commands").at(-1)!.includes("\nExit pairs today: on"), r.said("commands").at(-1)!);
  // And Wednesday starts with exit pairs off again (nothing carries).
  assert.equal(exitPairOn(await r.store.getDay("2026-11-04")), false);
});

test("store helper sanity: setPhase keeps the switch when another phase is written to the same record", async () => {
  const store = new MemoryStore();
  await ensureDay({ store, broker: new FakeBroker() }, D);
  await setPhase(store, D, EXIT_PAIR_PHASE, "on");
  await setPhase(store, D, "armed", "2026-11-02T14:25:00.000Z");
  assert.equal(exitPairOn(await store.getDay(D)), true);
});
