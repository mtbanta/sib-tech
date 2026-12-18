// Michael's item 1 of 2026-12-11 (evening): `trail on uncapped` sent after the close (or on a day with no session) is stored for the next
// trading day, exactly like `pair on`, `bracket` and `capped on`: the same day-finding, the same reply naming the day, shown in `status`. Its
// rules carry over to the stored day (refused without a bracket set for that day, a stored one counting; normal days only; `uncapped` takes no
// percent). `trail off` after the close clears what is stored. In session it behaves exactly as before (test/trail-rules-2026-11-30.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { TRAIL_PHASE, TRAIL_UNCAPPED_PHASE, isUncappedEntry, trailAt, trailUsed, uncappedTakeAt } from "../src/trail.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { MemoryStore, clearPhases, setPhase, type DayRecord } from "../src/store.ts";
import { LOAD_PHASE } from "../src/load-mode.ts";
import { BRACKET_PHASE } from "../src/bracket.ts";
import { CommandProcessor, helpTopic } from "../src/commands.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";
import { rig, D } from "./rig.ts";

const T = "2026-11-03";
const BRACKET = "stop 1.00 take 2.00";
const full = (date: string, close = "16:00") => ({ date, open: "09:30", close });
// Messaging fix of 2026-12-17: a stored or cleared trail is confirmed by the day's summary (its Trail line); the old words are in `help trail`.
const TRAIL_ON_LINE = "\n- Trail: on, uncapped (take-profit 20%), distance 1%, start 0.5%, step 0.25%\n";
const summaryOf = (day: string) => `**${day}: set (pending)**\n`;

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
const phasesOf = async (store: MemoryStore, date: string) => (await store.getDay(date))!.phases;

test("after the close: `trail on uncapped` is stored for the next trading day (its record only, with an open span), the reply names that day, `status` shows it, one `trail_switch` row; today is untouched; sent again it says it was already stored", async () => {
  const w = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full(T)], [D, T]); // 4:00 PM CT Monday
  await setPhase(w.store, T, BRACKET_PHASE, BRACKET);
  const todayBefore = JSON.stringify(await phasesOf(w.store, D));
  const reply = await w.send("trail on uncapped");
  assert.ok(reply.startsWith(summaryOf("Tuesday 2026-11-03")) && reply.includes(TRAIL_ON_LINE), reply);
  assert.ok(!reply.includes("Monday 2026-11-02"), "only the next trading day is summarised");
  assert.ok(helpTopic("trail").includes("Before the day's open, or sent after the close: That day, entries get a take-profit 20% away instead of 2%; only uncapped entries are trailed. Not in a load window, and not used if that day becomes a load day. For that day only: off again at the start of the trading day after it, or with `trail off` at any time before that day's close."));
  assert.ok(reply.length < 2000);
  const p = await phasesOf(w.store, T);
  assert.equal(p[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
  assert.equal(p[TRAIL_UNCAPPED_PHASE], "2026-11-02T22:00:00.000Z>");
  assert.equal(JSON.stringify(await phasesOf(w.store, D)), todayBefore, "Monday's record is not touched");
  assert.equal(w.written.length, 0, "not today's record, so the worker's copy is not replaced");
  assert.deepEqual(w.events.at(-1), { event: "trail_switch", data: { date: T, on: true, was: false, uncapped: true, distancePct: null, startPct: 0.5, stepPct: 0.25, sentOn: D, nextTradingDay: true } });
  assert.match(await w.send("status"), /\nNext session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending, trail on \(uncapped\)\n/);
  w.setNow("2026-11-02T22:01:00Z");
  assert.match(await w.send("trail on uncapped start 1%"), /^\*\*Tuesday 2026-11-03: set \(pending\)\*\*\n[^]*\n- Trail: on, uncapped \(take-profit 20%\), distance 1%, start 1%, step 0\.25%\n/);
  assert.equal((await phasesOf(w.store, T))[TRAIL_UNCAPPED_PHASE], "2026-11-02T22:00:00.000Z>", "the span stays the one opened first");
});

test("after the close: refused (nothing stored, one `trail_not_stored` row) without a bracket set for that day (today's bracket does not count), on a load day, and for `trail on` without `uncapped`; `uncapped` with a percent is refused by the parser", async () => {
  const w = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full(T)], [D, T]);
  await setPhase(w.store, D, BRACKET_PHASE, BRACKET); // Monday's own bracket
  assert.equal(
    await w.send("trail on uncapped"),
    "**Refused** `trail on uncapped`: Nothing was stored: `trail on uncapped` is for Tuesday 2026-11-03, the next trading day (Monday 2026-11-02's session has closed), and no `bracket stop X% take Y%` is set for that day, and trailing needs it (its stop percent is the default distance, and with the default take-profit of 0.25% the price never gains enough); a bracket is set before `Armed`.",
  );
  assert.deepEqual({ event: w.events.at(-1)!.event, reason: w.events.at(-1)!.data.reason, date: w.events.at(-1)!.data.date, sentOn: w.events.at(-1)!.data.sentOn }, { event: "trail_not_stored", reason: "refused", date: T, sentOn: D });
  assert.equal((await phasesOf(w.store, T))[TRAIL_PHASE], undefined);
  await setPhase(w.store, T, BRACKET_PHASE, BRACKET);
  await setPhase(w.store, T, LOAD_PHASE, "on");
  assert.match(await w.send("trail on uncapped"), /^\*\*Refused\*\* `trail on uncapped`: Nothing was stored: `trail on uncapped` is for Tuesday 2026-11-03, the next trading day \(Monday 2026-11-02's session has closed\), and it is a load day, and trailing is for normal days only\.$/);
  await setPhase(w.store, T, LOAD_PHASE, "off");
  assert.match(await w.send("trail on"), /^\*\*Refused\*\* `trail on`: Nothing was stored: `trail on` is for Tuesday 2026-11-03, .*, and only `trail on uncapped` can be switched on until a real partial fill/);
  assert.match(await w.send("trail on uncapped 20%"), /`uncapped` takes no percent/);
  const p = await phasesOf(w.store, T);
  assert.equal(p[TRAIL_PHASE], undefined);
  assert.equal(p[TRAIL_UNCAPPED_PHASE], undefined);
  assert.equal(w.events.filter((e) => e.event === "trail_switch").length, 0);
});

test("after the close: `trail off` clears what is stored (both keys removed, so the day reads as never on); with nothing stored it writes nothing", async () => {
  const w = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full(T)], [D, T]);
  await setPhase(w.store, T, BRACKET_PHASE, BRACKET);
  const before = JSON.stringify(await phasesOf(w.store, T));
  assert.equal(await w.send("trail off"), "**No change** `trail off`: Nothing was stored for Tuesday 2026-11-03, the next trading day (its session opens at 8:30 AM CT), because Monday 2026-11-02's session has closed: trailing was not on for that day, so `trail off` changes nothing.");
  assert.equal(JSON.stringify(await phasesOf(w.store, T)), before);
  assert.deepEqual(w.events.at(-1), { event: "trail_not_stored", data: { sentOn: D, on: false, reason: "nothing_stored", date: T } });
  await w.send("trail on uncapped");
  // (`bracket default` refuses while a trail is stored for that day: decideBracketDefault reads storedTrail of that day's record, unchanged.)
  const cleared = await w.send("trail off");
  assert.ok(cleared.startsWith(summaryOf("Tuesday 2026-11-03")) && cleared.includes("\n- Trail: off\n"), cleared);
  assert.ok(helpTopic("trail").includes("Trailing cleared for <day>, the next trading day (its session opens at <open time>), because <the day it was sent>'s session has closed: the `trail on` stored for that day is removed, so that day starts with trailing off and entries get the bracket's own take-profit."));
  const after = await w.store.getDay(T);
  assert.equal(JSON.stringify(after!.phases), before, "the record is as it was before `trail on`");
  assert.equal(trailUsed(after), false);
  assert.deepEqual(w.events.at(-1), { event: "trail_switch", data: { date: T, on: false, was: true, cleared: true, sentOn: D, nextTradingDay: true } });
  assert.ok(!(await w.send("status")).includes("trail on"));
});

test("after the close, before the evening post (no record for the next day) and on a weekend: the same day-finding and \"nothing stored\" cases as `pair on`", async () => {
  const w = await cmdWorld("2026-11-02T21:05:00Z", [full(D), full(T)], [D]); // 3:05 PM CT, before the evening post
  assert.equal(await w.send("trail on uncapped"), "**Refused** `trail on uncapped`: Nothing was stored: Monday 2026-11-02's session has closed, so `trail on uncapped` is for the next trading day, Tuesday 2026-11-03, and there is no limits request for that day yet. I post it after the market closes; send `trail on uncapped` again after that post.");
  assert.equal(await w.send("trail off"), "**Refused** `trail off`: Nothing was stored: Monday 2026-11-02's session has closed, so `trail off` is for the next trading day, Tuesday 2026-11-03, and there is no limits request for that day yet. I post it after the market closes; send `trail off` again after that post.");
  assert.deepEqual(w.events.at(-1), { event: "trail_not_stored", data: { sentOn: D, on: false, reason: "no_record", date: T } });
  // The record says the next day is not a trading day, and the calendar cannot be read: the command as sent is named.
  const n = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full(T)], [D, T]);
  await n.store.updateDay(T, { isTradingDay: false });
  assert.match(await n.send("trail on uncapped"), /my record of that day says it is not a trading day\. Send `trail on uncapped` on the morning of the trading day\.$/);
  const c = await cmdWorld("2026-11-02T22:00:00Z", [full(D)], [D]); // no next session in the calendar
  assert.match(await c.send("trail on uncapped"), /^\*\*Refused\*\* `trail on uncapped`: Nothing was stored: .*`trail on uncapped` is for the next trading day, and I cannot read that day from Alpaca's calendar\. Send `trail on uncapped` again in a few minutes/);
  assert.equal(c.events.at(-1)!.event, "trail_not_stored");
  assert.equal(c.events.at(-1)!.data.reason, "calendar");
  // A Saturday: the next trading day is Monday, whose record exists.
  const s = await cmdWorld("2026-11-07T18:00:00Z", [full("2026-11-09")], ["2026-11-09"]);
  await setPhase(s.store, "2026-11-09", BRACKET_PHASE, BRACKET);
  const sat = await s.send("trail on uncapped");
  assert.ok(sat.startsWith(summaryOf("Monday 2026-11-09")) && sat.includes(TRAIL_ON_LINE), sat);
  assert.equal((await phasesOf(s.store, "2026-11-09"))[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
});

test("in session, the day path is as before: stored in today's record, the worker's copy replaced at once, the next day untouched", async () => {
  const w = await cmdWorld(`${D}T15:00:00Z`, [full(D), full(T)], [D, T]); // 9:00 AM CT
  await setPhase(w.store, D, BRACKET_PHASE, BRACKET);
  const on = await w.send("trail on uncapped");
  assert.ok(on.startsWith(summaryOf("Monday 2026-11-02")) && on.includes(TRAIL_ON_LINE) && !on.includes("Tuesday"), on);
  assert.ok(helpTopic("trail").includes("In its session: Trailing on for today: "));
  assert.equal((await phasesOf(w.store, D))[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
  assert.equal((await phasesOf(w.store, T))[TRAIL_PHASE], undefined);
  assert.equal(w.written.at(-1)!.phases[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
  assert.deepEqual(w.events.at(-1), { event: "trail_switch", data: { date: D, on: true, was: false, uncapped: true, distancePct: null, startPct: 0.5, stepPct: 0.25 } });
});

test("the stored record on its day: trailing applies from the open (an evening span start counts), entries signalled that day are uncapped, and a cleared record reads as off", async () => {
  const w = await cmdWorld("2026-11-02T22:00:00Z", [full(D), full(T)], [D, T]);
  await setPhase(w.store, T, BRACKET_PHASE, BRACKET);
  await w.send("trail on uncapped");
  const day = (await w.store.getDay(T))!;
  const t = new Date("2026-11-03T15:00:00Z");
  assert.equal(uncappedTakeAt(day, t), 20);
  assert.deepEqual(trailAt(day, t), { uncapped: true, distancePct: null, startPct: 0.5, stepPct: 0.25, distance: 1 });
  assert.equal(isUncappedEntry(day, { createdAt: "2026-11-03T14:45:00.000Z", referencePrice: 100, takeProfitPrice: 120 }), true);
  assert.equal(isUncappedEntry(day, { createdAt: "2026-11-03T14:45:00.000Z", referencePrice: 100, takeProfitPrice: 102 }), false);
  const cleared = await clearPhases(w.store, T, [TRAIL_PHASE, TRAIL_UNCAPPED_PHASE]);
  assert.equal(uncappedTakeAt(cleared, t), null);
  assert.equal(isUncappedEntry(cleared, { createdAt: "2026-11-03T14:45:00.000Z", referencePrice: 100, takeProfitPrice: 120 }), false);
});

test("through the worker: `bracket` and `trail on uncapped` sent on the Sunday before are stored for Monday, and Monday's entries are sent with a take-profit 20% away", async () => {
  const r = rig();
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("trades 20\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.ownerSays("bracket stop 1% take 2%\ntrail on uncapped", "2026-11-01T22:25:00Z");
  await r.at("2026-11-01T22:25:10Z");
  const said = r.said("commands").join("\n");
  assert.ok(said.includes(summaryOf("Monday 2026-11-02").replace("pending", "approved")) && said.includes(TRAIL_ON_LINE), said);
  assert.equal((await r.store.getDay(D))!.phases[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
  await r.at("14:25:00");
  await r.at("14:30:05");
  await r.at("14:41:00");
  for (let i = 0; i < 13; i++) await r.trade("AAA", 100 + i * 0.01, `14:41:${String(i + 10).padStart(2, "0")}`);
  await r.at("14:41:40");
  const sent = (await r.store.listOrders(D)).filter((o) => o.symbol === "AAA" && o.takeProfitPrice != null);
  assert.ok(sent.length > 0, `an entry was sent: ${r.said("commands").slice(-3).join(" | ")}`);
  for (const o of sent) assert.equal(o.takeProfitPrice, Math.max(Math.round(o.referencePrice * 1.2 * 100) / 100, Math.round((o.referencePrice + 0.02) * 100) / 100), JSON.stringify(o));
  assert.ok(sent.every((o) => isUncappedEntry(r.store.days.get(D)!, o)));
});

// Michael's answer of 2026-12-11 (evening), on group 2's round 3 finding: outside the open session the replies name the day, and `trail off`
// on a day trailing has not run yet clears the setting instead of writing "off". From 11:00 PM Central the date in New York is already the
// next trading day, so that hour takes the day's own record before its open; so does the morning before the open.
test("from 11:00 PM Central after the close (the date in New York is already the next day): replies name the day, never \"today\"; `trail off` clears exactly as at 10:55 PM; refusals and \"nothing stored\" name the day", async () => {
  const w = await cmdWorld("2026-11-03T05:15:00Z", [full(D), full(T)], [D, T]); // 11:15 PM CT Monday = Tuesday in New York
  assert.match(await w.send("trail on uncapped"), /^\*\*Refused\*\* `trail on uncapped`: Nothing was stored: `trail on uncapped` is for Tuesday 2026-11-03 \(its session opens at 8:30 AM CT\), and no `bracket stop X% take Y%` is set for that day, and trailing needs it/);
  assert.equal(w.events.at(-1)!.event, "trail_not_stored");
  assert.equal(w.events.at(-1)!.data.reason, "refused");
  assert.equal(await w.send("trail off"), "**No change** `trail off`: Nothing was stored for Tuesday 2026-11-03 (its session opens at 8:30 AM CT): trailing was not on for that day, so `trail off` changes nothing.");
  await setPhase(w.store, T, BRACKET_PHASE, BRACKET);
  const before = JSON.stringify(await phasesOf(w.store, T));
  const on = await w.send("trail on uncapped");
  assert.ok(on.startsWith(summaryOf("Tuesday 2026-11-03")) && on.includes(TRAIL_ON_LINE), on);
  assert.ok(!/today/.test(on), on);
  assert.equal((await phasesOf(w.store, T))[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25");
  assert.equal(w.written.at(-1)!.phases[TRAIL_PHASE], "on uncapped distance day start 0.50 step 0.25", "the day's own record: the worker's copy is replaced at once");
  assert.equal(w.events.at(-1)!.data.beforeOpen, true);
  w.setNow("2026-11-03T05:20:00Z");
  const off = await w.send("trail off");
  assert.ok(off.startsWith(summaryOf("Tuesday 2026-11-03")) && off.includes("\n- Trail: off\n"), off);
  assert.ok(!/today/.test(off), off);
  assert.equal(JSON.stringify(await phasesOf(w.store, T)), before, "cleared: the record is as before, as `trail off` at 10:55 PM leaves it");
  assert.equal(trailUsed(await w.store.getDay(T)), false);
  assert.equal(w.written.at(-1)!.phases[TRAIL_PHASE], undefined);
  assert.deepEqual(w.events.at(-1), { event: "trail_switch", data: { date: T, on: false, was: true, cleared: true, beforeOpen: true } });
  // The same pair of commands at 10:55 PM gives the same record.
  const e = await cmdWorld("2026-11-03T04:55:00Z", [full(D), full(T)], [D, T]);
  await setPhase(e.store, T, BRACKET_PHASE, BRACKET);
  await e.send("trail on uncapped");
  await e.send("trail off");
  assert.equal(JSON.stringify(await phasesOf(e.store, T)), before);
});

test("the morning before the open: the reply names the day; `trail off` clears; from the open on, the day path is as before (\"today\", and `trail off` writes \"off\")", async () => {
  const w = await cmdWorld(`${D}T13:00:00Z`, [full(D), full(T)], [D, T]); // 7:00 AM CT Monday
  await setPhase(w.store, D, BRACKET_PHASE, BRACKET);
  const mOn = await w.send("trail on uncapped");
  assert.ok(mOn.startsWith(summaryOf("Monday 2026-11-02")) && mOn.includes(TRAIL_ON_LINE) && !/today/.test(mOn), mOn);
  const mOff = await w.send("trail off");
  assert.ok(mOff.startsWith(summaryOf("Monday 2026-11-02")) && mOff.includes("\n- Trail: off\n") && !/today/.test(mOff), mOff);
  assert.equal((await phasesOf(w.store, D))[TRAIL_PHASE], undefined);
  await w.send("trail on uncapped");
  w.setNow(`${D}T14:31:00Z`); // 8:31 AM CT, in session
  const sOn = await w.send("trail on uncapped");
  assert.ok(sOn.startsWith(summaryOf("Monday 2026-11-02")) && sOn.includes(TRAIL_ON_LINE), sOn);
  const sOff = await w.send("trail off");
  assert.ok(sOff.startsWith(summaryOf("Monday 2026-11-02")) && sOff.includes("\n- Trail: off since `trail off`\n"), sOff);
  assert.ok(helpTopic("trail").includes("`trail off` in its session: Trailing off for today: "));
  assert.equal((await phasesOf(w.store, D))[TRAIL_PHASE], "off");
  assert.deepEqual(w.events.at(-1), { event: "trail_switch", data: { date: D, on: false, was: true } });
});
