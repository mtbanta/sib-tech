// Michael's request of 2026-12-14 (about 8:30 AM CT): "Build now, group 2: status shows the after-open settings (shadow watch, list time,
// position cap, list check)." Words only: the line reads the worker's settings and decides nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CommandProcessor, afterOpenSettingsLine, bracketStatusLine, pendingLimitsShort } from "../src/commands.ts";
import { CONTROL_STOP, MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { AFTERNOON_FLAT_PHASE, AFTERNOON_PAUSE_REASON, LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import { MIDDAY2_SKIPPED_PHASE, setHold, updatePause } from "../src/midday.ts";
import { CAPPED_PHASE } from "../src/capped.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { R1_PHASE } from "../src/r1.ts";
import { TRAIL_PHASE } from "../src/trail.ts";
import { lastProblemLine } from "../src/worker.ts";
import { loadSettings } from "../src/config.ts";
import { FAKE_ENV } from "./fakes.ts";
import { rig } from "./rig.ts";
import { SimBroker } from "./sim-broker.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";

const ALL_OFF = "After the open: shadow watch off; list time off; position cap off; list check off; first-entries gap off; trend preset conservative";

test("status settings: every after-open setting off (the default) reads off", () => {
  assert.equal(afterOpenSettingsLine(loadSettings({ ...FAKE_ENV })), ALL_OFF);
  assert.equal(afterOpenSettingsLine({}), ALL_OFF);
});

test("status settings: the Friday 2026-12-18 fly.toml values (decision 1 of 2026-12-16 evening: all on)", () => {
  const toml = readFileSync(new URL("../fly.toml", import.meta.url), "utf8");
  const val = (k: string) => toml.match(new RegExp(`^\\s*${k}\\s*=\\s*"([^"]*)"`, "m"))?.[1];
  const env = { ...FAKE_ENV, SHADOW_WATCH: val("SHADOW_WATCH") ?? "", LIVE_LIST_TIME: val("LIVE_LIST_TIME") ?? "", MAX_OPEN_POSITIONS: val("MAX_OPEN_POSITIONS") ?? "", LIST_CHECK: val("LIST_CHECK") ?? "", FIRST_ENTRIES_GAP_SECONDS: val("FIRST_ENTRIES_GAP_SECONDS") ?? "", TREND_PRESET: val("TREND_PRESET") ?? "" };
  assert.equal(
    afterOpenSettingsLine(loadSettings(env)),
    "After the open: shadow watch on; list time 25 min; position cap 20; list check on; first-entries gap 3 s; trend preset aggressive",
  );
});

test("status settings: each setting on reads its value", () => {
  const s = loadSettings({ ...FAKE_ENV, SHADOW_WATCH: "on", LIVE_LIST_TIME: "15", MAX_OPEN_POSITIONS: "20", LIST_CHECK: "on" });
  assert.equal(
    afterOpenSettingsLine(s),
    "After the open: shadow watch on; list time 15 min; position cap 20; list check on; first-entries gap off; trend preset conservative",
  );
});

test("status settings: a bad value has fallen back to off, and the line says off", () => {
  const s = loadSettings({ ...FAKE_ENV, SHADOW_WATCH: "yes", LIVE_LIST_TIME: "99", MAX_OPEN_POSITIONS: "40", LIST_CHECK: "maybe" });
  assert.equal(afterOpenSettingsLine(s), ALL_OFF);
  assert.equal(s.warnings.length, 4);
});

test("status settings: the `status` reply carries the line, after the pause settings line", async () => {
  for (const [opts, want] of [
    [{}, ALL_OFF],
    [{ liveListTime: 15 }, "After the open: shadow watch off; list time 15 min; position cap off; list check off; first-entries gap off; trend preset conservative"],
  ] as const) {
    const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
    const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot: new FakeBot(), ...opts });
    await r.at("2026-11-01T22:10:00Z");
    r.ownerSays("status", "2026-11-01T22:11:00Z");
    await r.at("2026-11-01T22:11:05Z");
    const st = r.said("commands").find((t) => t.startsWith("**Status**"));
    assert.ok(st, r.said("commands").join(" | "));
    const lines = st!.split("\n");
    const i = lines.indexOf(want);
    assert.ok(i > 0, st);
    assert.ok(lines[i - 1]!.startsWith("Settings: "), st);
  }
});

// Michael's answers of 2026-12-14: (before 8:47 AM CT) "trim the other long explanatory lines in status too (capped, trail, bracket) so the
// longest state leaves at least 200 characters free, keeping every line true. Words only, group 2. Status stays one post."; (before 9:03 AM CT)
// the R1 line, the afternoon load window line and the short pending view, "with two conditions: (a) in the short pending view, each limit still
// shows whether it is decided or waiting ... (b) the R1 line can be one short phrase"; and (before 9:24 AM CT, after the builder's correction
// that one Discord post holds 2,000 characters and 1,800 only batches several replies) "Ordinary states only". So: in ordinary states,
// `status` with the worker's own two lines leaves at least 200 characters free of the 2,000 in one post; the rarest stacked states (group 2's
// round 1 states: a stop flag, `hold`, the window's close-out overtaken, the loss stop's restart reason) stay one post. Every after-open setting
// on, at its longest values; the trail on with distance "day"; five-letter names (group 2 round 1). Then (before 9:56 AM CT, after group 2
// round 2 found ordinary-looking states with `hold` or an overtaken close-out under 200 free, and the untested "Last problem" line) "Option 2"
// (`hold` and an overtaken close-out count as rare; Last problem cut to 80 characters with a pointer to where the full text is) and "Option 1.
// Store the full text in the run log once per distinct problem, not on every status call." (the rarest stacked states may be two posts while a
// step is failing; nothing is lost: the second post is marked as continued; ordinary states stay one post).
const SD = "2026-11-02";
const ST = "2026-11-03";
const fullDay = (date: string) => ({ date, open: "09:30", close: "16:00" });
const IN_WINDOW = `${SD}T19:45:00Z`; // 1:45 PM CT, inside an afternoon window started at 1:30
const EVENING = `${SD}T22:00:00Z`; // 4:00 PM CT
const NAMES5 = Array.from({ length: 30 }, (_, i) => `SY${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}Q`);
const WORKER = [
  "Live prices: connected (iex, 30 symbols), last trade seen 1:59:59 PM CT",
  "Orders in the last minute: 150; Alpaca requests in the last minute: about 200 of 200",
];
// The worker's third line at its longest: a problem text cut to 80 characters plus the pointer (worker.ts lastProblemLine).
const FAILING = [...WORKER, lastProblemLine(`protection (stop for SYAAQ): ${"x".repeat(150)}`).line];
const ONE_POST = 2000;

type StateOpts = { at: string; approved: boolean; window: boolean; flat?: boolean; nextDay?: boolean; stop?: string; hold?: boolean; afterPause?: boolean; resumedByLoad?: boolean; skipped2?: string; worker: boolean | "failing" };
async function statusIn(o: StateOpts): Promise<string[]> {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [fullDay(SD), fullDay(ST)];
  broker.clock = { ...broker.clock, isOpen: o.at !== EVENING };
  const bot = new FakeBot();
  const now = new Date(o.at);
  for (const d of [SD, ST]) await ensureDay({ store, broker }, d);
  await setPhase(store, ST, "request", "2026-11-02T21:10:00.000Z");
  if (o.approved) await store.updateDay(SD, { status: "approved" });
  await setPhase(store, SD, "bracket", "stop 1.00 take 2.00");
  await setPhase(store, SD, CAPPED_PHASE, "off");
  if (o.window) await setPhase(store, SD, LOAD_AFTERNOON_PHASE, `${SD}T19:30:00.000Z`);
  if (o.flat) await setPhase(store, SD, AFTERNOON_FLAT_PHASE, `${SD}T20:01:00.000Z`);
  await setPhase(store, SD, EXIT_PAIR_PHASE, "on");
  await setPhase(store, SD, R1_PHASE, "on");
  await setPhase(store, SD, TRAIL_PHASE, "on uncapped distance day start 0.50 step 0.25");
  if (o.nextDay) {
    await setPhase(store, ST, "bracket", "stop 1.00 take 2.00");
    await setPhase(store, ST, EXIT_PAIR_PHASE, "on");
    await setPhase(store, ST, CAPPED_PHASE, "on 0.25");
    await setPhase(store, ST, TRAIL_PHASE, "on uncapped distance day start 0.50 step 0.25");
  }
  await store.updateDay(SD, { liveList: NAMES5 });
  if (o.afterPause) await updatePause(store, SD, { on: true, since: `${SD}T20:00:00.000Z`, reason: AFTERNOON_PAUSE_REASON });
  if (o.resumedByLoad) await updatePause(store, SD, { on: false, since: `${SD}T16:30:00.000Z`, resumedAt: `${SD}T19:30:00.000Z`, resumedBy: "load afternoon" });
  if (o.skipped2) await setPhase(store, SD, MIDDAY2_SKIPPED_PHASE, o.skipped2);
  if (o.hold) await setHold(store, SD, `${SD}T20:01:00.000Z`);
  if (o.stop) await store.setControl(CONTROL_STOP, { on: true, reason: o.stop, at: o.at });
  const proc = new CommandProcessor({ settings: { ...settings, shadowWatch: true, liveListTime: 45, maxOpenPositions: 28, listCheck: true, firstEntriesGapSeconds: 10, trendPreset: "conservative" }, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: () => undefined, dayWritten: () => undefined, ...(o.worker ? { extraStatus: async () => (o.worker === "failing" ? FAILING : WORKER) } : {}) });
  await proc.poll();
  const before = bot.posts.length;
  bot.say("status", now);
  await proc.poll();
  return bot.posts.slice(before).filter((p) => p.channel === "commands").map((p) => p.text);
}

const ORDINARY: Array<[string, StateOpts]> = [
  ["in the afternoon window", { at: IN_WINDOW, approved: true, window: true, worker: true }],
  ["pending, stop flag on", { at: IN_WINDOW, approved: false, window: false, stop: "flatten by the owner at 1:44 PM CT", worker: true }],
  ["an ordinary evening: the window ran and finished flat, the next day's switches stored", { at: EVENING, approved: true, window: true, flat: true, nextDay: true, afterPause: true, worker: true }],
  // The round 3 reviewer's O3, the tightest ordinary state it found (exactly 200 free; added by Michael's item 4 of 2026-12-14, after the 12:30
  // review): in the window, the first pause resumed by `load afternoon`, the second pause not run with the longest reason.
  ["O3: in the window, resumed by `load afternoon`, the second pause not run (the longest reason)", { at: IN_WINDOW, approved: true, window: true, resumedByLoad: true, skipped2: "trading did not resume by `go` or a deploy after the first mid-day pause", worker: true }],
];
const RAREST: Array<[string, StateOpts]> = [
  ["in the afternoon window, stop flag on (Michael's own `stop` or `flatten`; the builder's first longest state)", { at: IN_WINDOW, approved: true, window: true, stop: "flatten by the owner at 1:44 PM CT", worker: true }],
  ["an evening with `hold` set, the window finished flat (group 2 round 2's O8)", { at: EVENING, approved: true, window: true, flat: true, nextDay: true, afterPause: true, hold: true, worker: true }],
  ["an evening, the window's close-out overtaken by the regular close-out (O9)", { at: EVENING, approved: true, window: true, nextDay: true, afterPause: true, worker: true }],
  ["the same with `hold` (O10)", { at: EVENING, approved: true, window: true, nextDay: true, afterPause: true, hold: true, worker: true }],
  ["evening, owner stop, `hold`, the regular close-out took over", { at: EVENING, approved: true, window: true, nextDay: true, afterPause: true, hold: true, stop: "owner command (stop)", worker: true }],
  ["evening, the loss stop's restart reason, `hold`, the regular close-out took over", { at: EVENING, approved: true, window: true, nextDay: true, afterPause: true, hold: true, stop: "daily loss stop reached earlier today (equity fell to 19800.00, found after a restart)", worker: true }],
];

test("status length: ordinary states leave at least 200 characters free of one Discord post, counting the worker's own lines", async () => {
  for (const [name, o] of ORDINARY) {
    const posts = await statusIn(o);
    assert.equal(posts.length, 1, `${name}: ${posts.length} posts`);
    assert.ok(posts[0]!.length <= ONE_POST - 200, `${name}: ${posts[0]!.length} characters`);
    assert.ok(posts[0]!.includes("\nAfter the open: shadow watch on; list time 45 min; position cap 28; list check on; first-entries gap 10 s; trend preset conservative"), posts[0]!);
  }
});

test("status length: the rarest stacked states stay one Discord post", async () => {
  for (const [name, o] of RAREST) {
    const posts = await statusIn(o);
    assert.equal(posts.length, 1, `${name}: ${posts.length} posts`);
    assert.ok(posts[0]!.length <= ONE_POST, `${name}: ${posts[0]!.length} characters`);
  }
});

test("status length: with a step failing (the cut Last problem line), ordinary states stay one post", async () => {
  for (const [name, o] of ORDINARY) {
    const posts = await statusIn({ ...o, worker: "failing" });
    assert.equal(posts.length, 1, `${name}: ${posts.length} posts`);
    assert.ok(posts[0]!.includes("... (full text in the run log)"), posts[0]!);
  }
});

test("status length: the rarest stacked states with a step failing may be two posts; every line is still shown, the first post marked as continued", async () => {
  for (const [name, o] of RAREST) {
    const posts = await statusIn({ ...o, worker: "failing" });
    assert.ok(posts.length <= 2, `${name}: ${posts.length} posts`);
    for (const p of posts) assert.ok(p.length <= ONE_POST, `${name}: a post of ${p.length}`);
    const all = posts.join("\n");
    for (const line of FAILING) assert.ok(all.includes(line), `${name}: missing ${line}`);
    assert.ok(all.includes("\nAfter the open: "), name);
    if (posts.length === 2) assert.ok(posts[0]!.endsWith("(continued in the next message)"), posts[0]!);
  }
});

test("status length: the short pending view marks each limit decided or waiting, and names no evening-post line", async () => {
  const st = (await statusIn({ at: IN_WINDOW, approved: false, window: false, worker: false }))[0]!;
  assert.ok(st.includes("\nToday (2026-11-02): pending, limits: position 1000 dollars (waiting), loss stop 200 dollars (waiting), 20 orders a minute (waiting), borrowing cap 1 (waiting)"), st);
  assert.ok(!/\n\d\. /.test(st), st);
  assert.ok(st.includes("\nBracket today: stop 1%, take-profit 2% (not in a load window)"), st);
  assert.ok(st.includes("\nR1 today: on (sends nothing under P-all)"), st);
  assert.ok(st.includes("\nTrail today: on, uncapped (take-profit 20%), distance 1% (the bracket's stop), start 0.5%, step 0.25%; not in a load window"), st);
  const one = pendingLimitsShort({ limits: { maxPositionUsd: 250, dailyLossStopUsd: 100, maxTradesPerMinute: 30, borrowingCap: 1 }, decided: { position: true, loss: false, trades: true, cap: false } } as never);
  assert.equal(one, "position 250 dollars (decided), loss stop 100 dollars (waiting), 30 orders a minute (decided), borrowing cap 1 (waiting)");
});

test("status length: the shortened lines, in the window and after it", async () => {
  const inWin = (await statusIn({ at: IN_WINDOW, approved: true, window: true, stop: "owner command (stop)", worker: false }))[0]!;
  assert.ok(inWin.includes("\nCapped entries today: off for new entries (any already sent follow the capped rules)"), inWin);
  assert.ok(inWin.includes("\nAfternoon load window: on, 1:30 PM to 2:00 PM CT, then a close-out to flat and entries paused; 1 share churn, stop 2 cents and take-profit 1 cent, at most 75 dollars a position, up to 150 orders a minute"), inWin);
  assert.ok(inWin.includes("; no raises while the stop flag is on"), inWin);
  const flat = (await statusIn({ at: EVENING, approved: true, window: true, flat: true, afterPause: true, worker: false }))[0]!;
  assert.ok(flat.includes("\nAfternoon load window: ran 1:30 PM to 2:00 PM CT (stop 2 cents and take-profit 1 cent); close-out flat, entries paused"), flat);
  const over = (await statusIn({ at: EVENING, approved: true, window: true, afterPause: true, worker: false }))[0]!;
  assert.ok(over.includes("\nAfternoon load window: ran 1:30 PM to 2:00 PM CT (stop 2 cents and take-profit 1 cent); close-out not flat when the regular close-out took over, entries paused"), over);
  assert.equal(bracketStatusLine({ phases: { bracket: "stop 1.00 take 2.00", load: "on" } } as never), "Bracket today: stop 1%, take-profit 2%, stored but NOT used: a load day");
});

// Michael's item 4 of 2026-12-14 (after the 12:30 review): the O3 entry above is the reviewer's state, not a shorter one that misses a line.
test("O3 is the round 3 reviewer's tightest ordinary state: the first pause resumed by load afternoon, the second pause not run with the longest reason, about 200 free", async () => {
  const o3 = ORDINARY.find(([name]) => name.startsWith("O3"))![1];
  const posts = await statusIn(o3);
  assert.equal(posts.length, 1);
  const st = posts[0]!;
  assert.match(st, /\nMid-day cycle: resumed at 1:30 PM( CT)? \(by `load afternoon`\)/);
  assert.ok(st.includes("\nSecond mid-day pause: not run today (trading did not resume by `go` or a deploy after the first mid-day pause)"), st);
  assert.ok(st.length >= ONE_POST - 230 && st.length <= ONE_POST - 200, String(st.length));
});

// Michael's item of 2026-12-22 (entry 228, built the same day by entry 229): "status should show today's close-out time, the first-entries gap
// setting and the trend preset; on a day already approved, the "Next session ... limits request not posted yet" line should not contradict
// "Today: approved"." Words only.
async function statusAt(o: { at: string; close?: string; closeoutMinutes?: number; approved?: boolean; todayRecord?: boolean; nextRecord?: boolean; gap?: number | null; preset?: "conservative" | "aggressive" }): Promise<string> {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [{ date: SD, open: "09:30", close: o.close ?? "16:00" }, fullDay(ST)];
  const bot = new FakeBot();
  const now = new Date(o.at);
  if (o.todayRecord !== false) await ensureDay({ store, broker }, SD);
  if (o.nextRecord) await ensureDay({ store, broker }, ST);
  if (o.approved !== false && o.todayRecord !== false) await store.updateDay(SD, { status: "approved" });
  const proc = new CommandProcessor({ settings: { ...settings, closeoutMinutesBeforeClose: o.closeoutMinutes ?? 15, firstEntriesGapSeconds: o.gap ?? null, trendPreset: o.preset ?? "conservative" }, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: () => undefined, dayWritten: () => undefined });
  await proc.poll();
  bot.say("status", now);
  await proc.poll();
  return bot.posts.filter((p) => p.channel === "commands").at(-1)!.text;
}
const lineOf = (text: string, start: string) => text.split("\n").find((l) => l.startsWith(start));

test("next session, before the open: the line gives its date and open only, and nothing says the limits request is not posted", async () => {
  for (const approved of [true, false]) {
    const st = await statusAt({ at: `${SD}T12:00:00Z`, approved });
    assert.equal(lineOf(st, "Next session: "), "Next session: Monday 2026-11-02, opens 8:30 AM CT");
    assert.ok(lineOf(st, "Today (2026-11-02): ")!.startsWith(`Today (2026-11-02): ${approved ? "approved" : "pending"}, limits: `), st);
    assert.ok(!st.includes("not posted yet"), st);
  }
});

// Group 2, round 1 of 2026-12-22: from 11:00 PM CT the stack's "today" (the New York date) is tomorrow for Michael, so neither line says "today".
test("at 11:15 PM CT the evening before, the next session line gives the date, not \"today\", and the close-out part has no \"today\"", async () => {
  const st = await statusAt({ at: `${SD}T05:15:00Z` });
  assert.equal(lineOf(st, "Next session: "), "Next session: Monday 2026-11-02, opens 8:30 AM CT");
  assert.ok(lineOf(st, "Settings: ")!.includes("; close-out 2:45 PM CT; "), st);
});

test("next session, no record yet: the line still says the limits request is not posted, for today and for a later day", async () => {
  const noToday = await statusAt({ at: `${SD}T12:00:00Z`, todayRecord: false });
  assert.equal(lineOf(noToday, "Next session: "), "Next session: Monday 2026-11-02, opens 8:30 AM CT, limits request not posted yet");
  assert.equal(lineOf(noToday, "Today: "), "Today: not set up yet");
  const inSession = await statusAt({ at: `${SD}T18:00:00Z` });
  assert.equal(lineOf(inSession, "Next session: "), "Next session: Tuesday 2026-11-03, opens 8:30 AM CT, limits request not posted yet");
  const evening = await statusAt({ at: `${SD}T22:00:00Z`, nextRecord: true });
  assert.equal(lineOf(evening, "Next session: "), "Next session: Tuesday 2026-11-03, opens 8:30 AM CT, limits pending");
});

test("today's close-out time: from the setting and today's own close, a half day's too; left out with no session today", async () => {
  const at = `${SD}T16:00:00Z`;
  const cases: Array<[Parameters<typeof statusAt>[0], string]> = [
    [{ at }, "2:45 PM CT"],
    [{ at, closeoutMinutes: 30 }, "2:30 PM CT"],
    [{ at, close: "13:00" }, "11:45 AM CT"],
    [{ at, close: "13:00", closeoutMinutes: 30 }, "11:30 AM CT"],
  ];
  for (const [o, want] of cases) assert.equal(lineOf(await statusAt(o), "Settings: "), `Settings: pauses 10:30 AM and 12:30 PM CT; close-out ${want}; list size ${settings.liveListSize} (load day 30)`);
  const sunday = "2026-11-01T18:00:00Z";
  assert.equal(lineOf(await statusAt({ at: sunday, todayRecord: false }), "Settings: "), `Settings: pauses 10:30 AM and 12:30 PM CT; list size ${settings.liveListSize} (load day 30)`);
});

test("the first-entries gap and the trend preset, as in use", async () => {
  const at = `${SD}T16:00:00Z`;
  assert.ok(lineOf(await statusAt({ at, gap: 3, preset: "aggressive" }), "After the open: ")!.endsWith("; first-entries gap 3 s; trend preset aggressive"));
  assert.ok(lineOf(await statusAt({ at }), "After the open: ")!.endsWith("; first-entries gap off; trend preset conservative"));
});
