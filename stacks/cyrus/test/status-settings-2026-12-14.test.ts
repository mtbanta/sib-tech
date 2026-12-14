// Michael's request of 2026-12-14 (about 8:30 AM CT): "Build now, group 2: status shows the after-open settings (shadow watch, list time,
// position cap, list check)." Words only: the line reads the worker's settings and decides nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CommandProcessor, afterOpenSettingsLine, bracketStatusLine, pendingLimitsShort } from "../src/commands.ts";
import { CONTROL_STOP, MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import { CAPPED_PHASE } from "../src/capped.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { R1_PHASE } from "../src/r1.ts";
import { TRAIL_PHASE } from "../src/trail.ts";
import { loadSettings } from "../src/config.ts";
import { FAKE_ENV } from "./fakes.ts";
import { rig } from "./rig.ts";
import { SimBroker } from "./sim-broker.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";

const ALL_OFF = "After-open settings: shadow watch off; list time off; position cap off; list check off";

test("status settings: every after-open setting off (the default) reads off", () => {
  assert.equal(afterOpenSettingsLine(loadSettings({ ...FAKE_ENV })), ALL_OFF);
  assert.equal(afterOpenSettingsLine({}), ALL_OFF);
});

test("status settings: v69's fly.toml values (shadow watch on, the rest off)", () => {
  const toml = readFileSync(new URL("../fly.toml", import.meta.url), "utf8");
  const val = (k: string) => toml.match(new RegExp(`^\\s*${k}\\s*=\\s*"([^"]*)"`, "m"))?.[1];
  const env = { ...FAKE_ENV, SHADOW_WATCH: val("SHADOW_WATCH") ?? "", LIVE_LIST_TIME: val("LIVE_LIST_TIME") ?? "", MAX_OPEN_POSITIONS: val("MAX_OPEN_POSITIONS") ?? "", LIST_CHECK: val("LIST_CHECK") ?? "" };
  assert.equal(
    afterOpenSettingsLine(loadSettings(env)),
    "After-open settings: shadow watch on (logging only); list time off; position cap off; list check off",
  );
});

test("status settings: each setting on reads its value", () => {
  const s = loadSettings({ ...FAKE_ENV, SHADOW_WATCH: "on", LIVE_LIST_TIME: "15", MAX_OPEN_POSITIONS: "20", LIST_CHECK: "on" });
  assert.equal(
    afterOpenSettingsLine(s),
    "After-open settings: shadow watch on (logging only); list time 15 minutes after the open; position cap 20; list check on",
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
    [{ liveListTime: 15 }, "After-open settings: shadow watch off; list time 15 minutes after the open; position cap off; list check off"],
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

// Michael's answers of 2026-12-14 (before 8:47 AM CT): "trim the other long explanatory lines in status too (capped, trail, bracket) so the
// longest state leaves at least 200 characters free, keeping every line true. Words only, group 2. Status stays one post."; and (before 9:03 AM
// CT) the R1 line, the afternoon load window line and the short pending view, "with two conditions: (a) in the short pending view, each limit
// still shows whether it is decided or waiting ... (b) the R1 line can be one short phrase". The longest states, with the trail on and every
// after-open setting on (which the 2026-12-07 cases did not set): at most 1,600 characters (200 free under the 1,800 of one post), and one post
// with the worker's own lines added.
const SD = "2026-11-02";
const ST = "2026-11-03";
const fullDay = (date: string) => ({ date, open: "09:30", close: "16:00" });
const AT = `${SD}T19:45:00Z`; // 1:45 PM CT, inside an afternoon window started at 1:30
const NAMES30 = Array.from({ length: 30 }, (_, i) => `SYM${String.fromCharCode(65 + (i % 26))}${i < 26 ? "" : "X"}`);
const WORKER = [
  "Live prices: connected (iex, 30 symbols), last trade seen 1:59:59 PM CT",
  "Orders in the last minute: 150; Alpaca requests in the last minute: about 200 of 200",
];

async function longest(approvedDay: boolean, workerLines: boolean): Promise<string[]> {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [fullDay(SD), fullDay(ST)];
  const bot = new FakeBot();
  const now = new Date(AT);
  for (const d of [SD, ST]) await ensureDay({ store, broker }, d);
  await setPhase(store, ST, "request", "2026-11-02T21:10:00.000Z");
  if (approvedDay) await store.updateDay(SD, { status: "approved" });
  await setPhase(store, SD, "bracket", "stop 1.00 take 2.00");
  await setPhase(store, SD, CAPPED_PHASE, "off");
  if (approvedDay) await setPhase(store, SD, LOAD_AFTERNOON_PHASE, `${SD}T19:30:00.000Z`);
  await setPhase(store, SD, EXIT_PAIR_PHASE, "on");
  await setPhase(store, SD, R1_PHASE, "on");
  await setPhase(store, SD, TRAIL_PHASE, "on uncapped distance 1.00 start 0.50 step 0.25");
  await store.updateDay(SD, { liveList: NAMES30 });
  await store.setControl(CONTROL_STOP, { on: true, reason: "flatten by the owner at 1:44 PM CT", at: AT });
  const proc = new CommandProcessor({ settings: { ...settings, shadowWatch: true, liveListTime: 15, maxOpenPositions: 20, listCheck: true }, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: () => undefined, dayWritten: () => undefined, ...(workerLines ? { extraStatus: async () => WORKER } : {}) });
  await proc.poll();
  const before = bot.posts.length;
  bot.say("status", now);
  await proc.poll();
  return bot.posts.slice(before).filter((p) => p.channel === "commands").map((p) => p.text);
}

test("status length: the longest approved and pending states leave at least 200 characters free, and stay one post with the worker's lines", async () => {
  for (const approvedDay of [true, false]) {
    const own = await longest(approvedDay, false);
    assert.equal(own.length, 1, `${approvedDay ? "approved" : "pending"}: ${own.length} posts`);
    assert.ok(own[0]!.length <= 1600, `${approvedDay ? "approved" : "pending"}: ${own[0]!.length} characters`);
    assert.ok(own[0]!.includes("\nAfter-open settings: shadow watch on (logging only); list time 15 minutes after the open; position cap 20; list check on"), own[0]!);
    assert.ok(own[0]!.includes("\nTrail today: on, uncapped (take-profit 20%), distance 1%, start 0.5%, step 0.25%; not in a load window; no raises while the stop flag is on"), own[0]!);
    const withWorker = await longest(approvedDay, true);
    assert.equal(withWorker.length, 1, `${approvedDay ? "approved" : "pending"} with the worker's lines: ${withWorker.length} posts`);
  }
});

test("status length: the short pending view marks each limit decided or waiting, and names no evening-post line", async () => {
  const st = (await longest(false, false))[0]!;
  assert.ok(st.includes("\nToday (2026-11-02): pending, limits: position 1000 dollars (waiting), loss stop 200 dollars (waiting), 20 orders a minute (waiting), borrowing cap 1 (waiting)"), st);
  assert.ok(!/\n\d\. /.test(st), st);
  assert.ok(st.includes("\nBracket today: stop 1%, take-profit 2% (not in a load window)"), st);
  assert.ok(st.includes("\nR1 today: on (sends nothing under P-all)"), st);
  const one = pendingLimitsShort({ limits: { maxPositionUsd: 250, dailyLossStopUsd: 100, maxTradesPerMinute: 30, borrowingCap: 1 }, decided: { position: true, loss: false, trades: true, cap: false } } as never);
  assert.equal(one, "position 250 dollars (decided), loss stop 100 dollars (waiting), 30 orders a minute (decided), borrowing cap 1 (waiting)");
});

test("status length: the approved view's shortened lines", async () => {
  const st = (await longest(true, false))[0]!;
  assert.ok(st.includes("\nCapped entries today: off for new entries (one already sent follows the capped rules)"), st);
  assert.ok(st.includes("\nAfternoon load window: 1:30 PM to 2:00 PM CT, then a close-out to flat; 1 share churn, stop 2 cents and take-profit 1 cent, at most 75 dollars a position, up to 150 orders a minute"), st);
  assert.equal(bracketStatusLine({ phases: { bracket: "stop 1.00 take 2.00", load: "on" } } as never), "Bracket today: stop 1%, take-profit 2%, stored but NOT used: a load day");
});
