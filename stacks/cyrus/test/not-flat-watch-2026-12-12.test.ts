// Michael's instructions of Saturday 2026-12-12 (the C2 log, "New session: Michael's instructions (Saturday 2026-12-12, evening), saved
// verbatim"), with his answers "All outside hours" and "Same as no-session days" (only the alerts about the check failing; the alert that the
// account is not flat is unchanged). The not-flat check outside market hours: (1) retries on growing waits, 5 s, 30 s, 2 min, 10 min, then
// every 30 min; (2) one alert when failures start, one when they clear, at most one reminder every 6 hours; (3) one clear alert if it is
// still failing 60 minutes before Armed on a trading day; (4) the session unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeBot, FakeBroker } from "./helpers.ts";
import { rig } from "./rig.ts";
import { NOT_FLAT_PREARM_CHECK_BEFORE_OPEN_MS, NOT_FLAT_PREARM_MAX_WAIT_MS, NOT_FLAT_REMINDER_MS, NOT_FLAT_RETRY_WAITS_MS, NotFlatWatch, centralDayClock, type BeforeOpen } from "../src/not-flat-watch.ts";

const S = 1000;
const M = 60 * S;
const H = 60 * M;

test("the retry waits are 5 s, 30 s, 2 min, 10 min, then 30 min for as long as failures continue; a success starts over", () => {
  assert.deepEqual([...NOT_FLAT_RETRY_WAITS_MS], [5 * S, 30 * S, 2 * M, 10 * M, 30 * M]);
  const w = new NotFlatWatch();
  let t = Date.UTC(2026, 11, 12, 19, 10);
  assert.equal(w.due(t, null), true);
  const waits: number[] = [];
  for (let i = 0; i < 8; i++) {
    w.failed(t, "boom", null);
    const next = w.dueAt(null);
    waits.push(next - t);
    assert.equal(w.due(next - 1, null), false);
    assert.equal(w.due(next, null), true);
    t = next;
  }
  assert.deepEqual(waits, [5 * S, 30 * S, 2 * M, 10 * M, 30 * M, 30 * M, 30 * M, 30 * M]);
  w.succeeded(t);
  assert.equal(w.failedTries, 0);
  w.failed(t, "boom", null);
  assert.equal(w.dueAt(null) - t, 5 * S, "a new streak starts from 5 s");
});

test("alerts: one when failures start (no mention), at most one reminder every 6 hours, one when they clear; nothing for a success with no failure", () => {
  const w = new NotFlatWatch();
  assert.deepEqual(w.succeeded(0), []);
  const t0 = Date.UTC(2026, 11, 12, 19, 10); // Saturday 1:10 PM CT
  const start = w.failed(t0, "Alpaca GET /v2/positions answered 503", null);
  assert.equal(start.length, 1);
  assert.equal(start[0]!.mention, false);
  assert.match(start[0]!.text, /failed \(Alpaca GET \/v2\/positions answered 503\)/);
  assert.match(start[0]!.text, /5 s, 30 s, 2 min and 10 min, then every 30 minutes/);
  assert.match(start[0]!.text, /Paper trading only\.$/);
  const reminders: number[] = [];
  let t = t0;
  while (t < t0 + 20 * H) {
    t = w.dueAt(null);
    for (const a of w.failed(t, "timeout", null)) {
      assert.match(a.text, /still failing \(since Saturday 1:10 PM CT, \d+ failed tries, last: timeout\)/);
      assert.equal(a.mention, false);
      reminders.push(t);
    }
  }
  assert.equal(reminders.length, 3, "20 hours: reminders near 6, 12 and 18 hours");
  for (let i = 0; i < reminders.length; i++) assert.ok(reminders[i]! - (i === 0 ? t0 : reminders[i - 1]!) >= NOT_FLAT_REMINDER_MS);
  const cleared = w.succeeded(t + 5 * M);
  assert.equal(cleared.length, 1);
  assert.match(cleared[0]!.text, /works again: the try at Sunday \d+:\d\d (AM|PM) CT worked \(failing since Saturday 1:10 PM CT, \d+ failed tries\)/);
  assert.deepEqual(w.succeeded(t + 6 * M), [], "only once");
  assert.equal(centralDayClock(t0), "Saturday 1:10 PM CT");
});

test("item 3 (unit): a try at exactly 60 minutes before Armed, then at most 5 minutes apart until the open; one mention alert, once a day", () => {
  const openAtMs = Date.UTC(2026, 11, 14, 14, 30); // Monday 8:30 AM CT
  const bo: BeforeOpen = { tradeDate: "2026-12-14", dayLabel: "Monday 2026-12-14", openAtMs };
  const checkpoint = openAtMs - NOT_FLAT_PREARM_CHECK_BEFORE_OPEN_MS;
  assert.equal(new Date(checkpoint).toISOString(), "2026-12-14T13:25:00.000Z", "7:25 AM CT, 60 minutes before Armed at 8:25");
  const w = new NotFlatWatch();
  let t = Date.UTC(2026, 11, 13, 22, 0); // Sunday 4:00 PM CT (a day with no session: no BeforeOpen)
  w.failed(t, "timeout", null);
  const tries: number[] = [];
  const preArm: string[] = [];
  while (true) {
    const day = t >= Date.UTC(2026, 11, 14, 5, 0) ? bo : null; // from 11 PM CT Sunday the record is Monday's
    const next = w.dueAt(day);
    if (next >= openAtMs) break;
    t = next;
    tries.push(t);
    for (const a of w.failed(t, "timeout", day)) if (a.mention) preArm.push(a.text);
  }
  assert.ok(tries.includes(checkpoint), "a fresh try at 7:25 AM CT, not a 29-minute-old result");
  assert.equal(preArm.length, 1);
  assert.match(preArm[0]!, /^\*\*Michael: the not-flat check is still failing 60 minutes before Armed for Monday 2026-12-14\*\* \(failing since Sunday 4:00 PM CT/);
  assert.match(preArm[0]!, /Arming at 8:25 AM CT also needs Alpaca/);
  assert.match(preArm[0]!, /no entry is sent until arming works/);
  const after = tries.filter((x) => x >= checkpoint);
  for (let i = 1; i < after.length; i++) assert.ok(after[i]! - after[i - 1]! <= NOT_FLAT_PREARM_MAX_WAIT_MS);
  assert.ok(openAtMs - 5 * M - after.filter((x) => x < openAtMs - 5 * M).at(-1)! <= NOT_FLAT_PREARM_MAX_WAIT_MS, "a try within 5 minutes before Armed");
});

test("item 3 (unit): failures that start after 60 minutes before Armed get the start alert only; a success before the checkpoint means no item 3 alert", () => {
  const openAtMs = Date.UTC(2026, 11, 14, 14, 30);
  const bo: BeforeOpen = { tradeDate: "2026-12-14", dayLabel: "Monday 2026-12-14", openAtMs };
  const late = new NotFlatWatch();
  const a = late.failed(Date.UTC(2026, 11, 14, 13, 40), "timeout", bo);
  assert.equal(a.length, 1);
  assert.equal(a[0]!.mention, false);
  const b = late.failed(late.dueAt(bo), "timeout", bo);
  assert.equal(b.length, 0);
  const ok = new NotFlatWatch();
  ok.failed(Date.UTC(2026, 11, 14, 12, 0), "timeout", bo);
  ok.succeeded(Date.UTC(2026, 11, 14, 12, 1));
  assert.deepEqual(ok.failed(Date.UTC(2026, 11, 14, 13, 30), "timeout", bo).filter((x) => x.mention), []);
});

// ---------------- the worker ----------------

function weekendRig(o: { failFrom: number; failTo: number }) {
  const b = new FakeBroker();
  b.calendar = [
    { date: "2026-12-11", open: "09:30", close: "16:00" },
    { date: "2026-12-14", open: "09:30", close: "16:00" },
    { date: "2026-12-15", open: "09:30", close: "16:00" },
  ];
  b.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "" };
  const real = b.listPositions.bind(b);
  const reads: number[] = [];
  let nowMs = 0;
  b.listPositions = async () => {
    reads.push(nowMs);
    if (nowMs >= o.failFrom && nowMs < o.failTo) throw new Error(nowMs < o.failFrom + 20 * M ? "Alpaca GET /v2/positions answered 503: service temporary unavailable." : "The operation was aborted due to timeout");
    return real();
  };
  const bot = new FakeBot();
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r = rig({ broker: b, bot, log: (_l: string, event: string, data?: Record<string, unknown>) => void logs.push({ event, ...(data ? { data } : {}) }) });
  const at = async (ms: number) => {
    nowMs = ms;
    await r.at(new Date(ms).toISOString());
  };
  return { r, bot, reads, logs, at };
}
const checkAlerts = (bot: FakeBot) => bot.posts.filter((p) => p.channel === "alerts" && /not-flat check/.test(p.text));

test("the worker, a whole failing weekend (Saturday 1:10 PM CT to Sunday 8:10 PM CT, passes every 5 s, then every minute): bounded tries, one start alert, reminders at most every 6 hours, one clear alert", async () => {
  const failFrom = Date.UTC(2026, 11, 12, 19, 10); // Saturday 1:10 PM CT
  const failTo = Date.UTC(2026, 11, 14, 2, 10); // Sunday 8:10 PM CT
  const w = weekendRig({ failFrom, failTo });
  let t = failFrom - 1 * M;
  const end = failTo + 35 * M;
  while (t < end) {
    await w.at(t);
    t += t < failFrom + 20 * M ? 5 * S : 1 * M;
  }
  const failed = w.logs.filter((l) => l.event === "not_flat_check_failed");
  // 31 hours of failures: the first 4 waits (about 13 minutes), then one try every 30 minutes (the pass every minute adds at most 1 minute each).
  assert.ok(failed.length >= 55 && failed.length <= 70, `tries: ${failed.length}`);
  const perHour = new Map<number, number>();
  for (const x of w.reads.filter((r) => r >= failFrom + 20 * M && r < failTo)) perHour.set(Math.floor(x / H), (perHour.get(Math.floor(x / H)) ?? 0) + 1);
  assert.ok(Math.max(...perHour.values()) <= 2, "at most 2 tries an hour once the wait has grown");
  assert.equal(typeof failed[0]!.data?.failedTries, "number");
  assert.ok(typeof failed[0]!.data?.nextTryAt === "string");
  const alerts = checkAlerts(w.bot);
  const starts = alerts.filter((a) => /outside market hours failed/.test(a.text));
  const reminders = alerts.filter((a) => /is still failing \(since/.test(a.text));
  const clears = alerts.filter((a) => /works again: the try at/.test(a.text));
  assert.equal(starts.length, 1);
  assert.match(starts[0]!.text, /answered 503/);
  assert.equal(reminders.length, 5, "31 hours: at 6, 12, 18, 24 and 30 hours");
  assert.equal(clears.length, 1);
  assert.match(clears[0]!.text, /the try at Sunday 8:[1-4]\d PM CT worked \(failing since Saturday 1:10 PM CT/);
  assert.ok(alerts.every((a) => a.mention === false), "no mention on a day with no session");
  assert.equal(alerts.length, 7);
});

test("the worker, a Sunday outage running into Monday: one item 3 alert with a mention from a try at 7:25 AM CT; tries at most 5 minutes apart until the open; nothing new in the session", async () => {
  const failFrom = Date.UTC(2026, 11, 13, 22, 0); // Sunday 4:00 PM CT
  const failTo = Date.UTC(2026, 11, 14, 16, 0); // Monday 10:00 AM CT (it never clears outside the session)
  const w = weekendRig({ failFrom, failTo });
  let t = failFrom - 1 * M;
  const end = Date.UTC(2026, 11, 14, 15, 0); // Monday 9:00 AM CT
  while (t < end) {
    await w.at(t);
    t += t < failFrom + 20 * M ? 5 * S : 1 * M;
  }
  const alerts = checkAlerts(w.bot);
  const preArm = alerts.filter((a) => a.mention);
  assert.equal(preArm.length, 1);
  assert.match(preArm[0]!.text, /still failing 60 minutes before Armed for Monday 2026-12-14/);
  const checkpoint = Date.UTC(2026, 11, 14, 13, 25);
  assert.ok(w.reads.includes(checkpoint), "a try at exactly 7:25 AM CT");
  const before = w.reads.filter((x) => x >= checkpoint && x < Date.UTC(2026, 11, 14, 14, 30));
  for (let i = 1; i < before.length; i++) assert.ok(before[i]! - before[i - 1]! <= 5 * M);
  assert.equal(alerts.filter((a) => /outside market hours failed/.test(a.text)).length, 1, "one start alert, Sunday 4:00 PM");
  assert.equal(alerts.filter((a) => /works again: the try at/.test(a.text)).length, 0);
  // Overnight Sunday to Monday (from 11 PM CT the record is Monday's, a trading day): reminders only, at most every 6 hours.
  assert.ok(alerts.filter((a) => /is still failing \(since/.test(a.text)).length <= 3);
  // In the session (from 8:30 AM CT) no alert about the failing check is posted, as before.
  const sessionStart = alerts.length;
  await w.at(Date.UTC(2026, 11, 14, 15, 1));
  assert.equal(checkAlerts(w.bot).length, sessionStart);
});

test("the worker, after the close on a trading day: a failing check alerts once at the start and once when it clears (no 30-minute repeats)", async () => {
  const failFrom = Date.UTC(2026, 11, 14, 22, 0); // Monday 4:00 PM CT
  const failTo = Date.UTC(2026, 11, 15, 0, 30); // Monday 6:30 PM CT
  const w = weekendRig({ failFrom, failTo });
  let t = failFrom - 1 * M;
  while (t < failTo + 35 * M) {
    await w.at(t);
    t += t < failFrom + 20 * M ? 5 * S : 1 * M;
  }
  const alerts = checkAlerts(w.bot);
  assert.equal(alerts.length, 2);
  assert.match(alerts[0]!.text, /outside market hours failed/);
  assert.match(alerts[1]!.text, /works again: the try at Monday 6:[3-5]\d PM CT worked \(failing since Monday 4:00 PM CT/);
});

test("group 2 round 1: a streak that runs into the open is dropped without a post (the session is unchanged), and the alerts say so; no clear alert at the open or after the close", async () => {
  const failFrom = Date.UTC(2026, 11, 14, 11, 0); // Monday 5:00 AM CT
  const failTo = Date.UTC(2026, 11, 14, 14, 40); // Monday 8:40 AM CT, in the session
  const w = weekendRig({ failFrom, failTo });
  let t = failFrom - 1 * M;
  while (t < Date.UTC(2026, 11, 14, 23, 0)) { // to Monday 5:00 PM CT, after the close
    await w.at(t);
    t += t < failFrom + 20 * M ? 5 * S : 1 * M;
  }
  const alerts = checkAlerts(w.bot);
  const start = alerts.filter((a) => /outside market hours failed/.test(a.text));
  assert.equal(start.length, 1);
  assert.match(start[0]!.text, /from the open the in-session checks take over and nothing more is posted about this failure/);
  assert.equal(alerts.filter((a) => /works again: the try at/.test(a.text)).length, 0, "no clear alert at the open or after the close");
  const preArm = alerts.filter((a) => a.mention);
  assert.equal(preArm.length, 1);
  assert.match(preArm[0]!.text, /from the open the in-session checks take over/);
});

test("group 1 round 1, item 4: a check failing before the open does not carry its wait into the session; the first session pass runs the in-session carried-position scan", async () => {
  const open = Date.UTC(2026, 11, 14, 14, 30); // Monday 8:30 AM CT
  const failFrom = Date.UTC(2026, 11, 14, 12, 0); // Monday 6:00 AM CT
  const w = weekendRig({ failFrom, failTo: open });
  // A position this worker did not enter, never seen before the open (every try failed) and no saved flag: only the check's
  // in-session scan (scanForCarried) can find it.
  w.r.broker.positions = [{ symbol: "XYZ", qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 }];
  // Passes every minute, 37 s past the minute, so the tries before the open fall at 8:25:37 and the next one would be due at 8:30:37.
  let t = failFrom + 37 * S;
  while (t < open) {
    await w.at(t);
    t += 1 * M;
  }
  const worker = w.r.worker as unknown as { notFlatWatch: NotFlatWatch };
  assert.ok(worker.notFlatWatch.failedTries > 0, "failing at the open");
  assert.equal(w.bot.posts.filter((p) => /did not enter today/.test(p.text)).length, 0);
  for (let x = open + 2 * S; x <= open + 12 * S; x += 5 * S) await w.at(x);
  assert.equal(worker.notFlatWatch.failedTries, 0, "the session clears the streak silently");
  assert.equal(w.bot.posts.filter((p) => /positions are held that this worker did not enter today \(XYZ\)/.test(p.text)).length, 1, "the carried position is found in the first seconds of the session");
});

test("group 1 round 1: a pass that skips the check (a close-out or carried sale running) is neither a success nor a failure: no clear alert, the failed tries unchanged, the next real try on schedule", async () => {
  const failFrom = Date.UTC(2026, 11, 12, 19, 10); // Saturday 1:10 PM CT
  const w = weekendRig({ failFrom, failTo: Date.UTC(2026, 11, 13, 19, 10) });
  const worker = w.r.worker as unknown as { closingOut: boolean; notFlatWatch: NotFlatWatch };
  for (let t = failFrom; t < failFrom + 20 * M; t += 5 * S) await w.at(t);
  const tries = worker.notFlatWatch.failedTries;
  assert.equal(tries, 5, "5 s, 30 s, 2 min and 10 min waits: 5 tries in 20 minutes");
  worker.closingOut = true;
  for (let t = failFrom + 20 * M; t < failFrom + 90 * M; t += 1 * M) await w.at(t);
  assert.equal(worker.notFlatWatch.failedTries, tries, "skipped passes count as nothing");
  assert.equal(checkAlerts(w.bot).filter((a) => /works again: the try at/.test(a.text)).length, 0, "no clear alert from a skipped pass");
  worker.closingOut = false;
  await w.at(failFrom + 90 * M);
  assert.equal(worker.notFlatWatch.failedTries, tries + 1, "the next real try runs (it was due) and fails");
  const next = worker.notFlatWatch.dueAt(null) - (failFrom + 90 * M);
  assert.equal(next, 30 * M, "and the schedule goes on at 30 minutes");
});
