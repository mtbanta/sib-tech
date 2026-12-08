// Michael's item d of 2026-12-07, wording only: the `status` reply stays one post. The status line for capped entries "off for new entries"
// is kept no longer than it was before item d (380 characters), and `status` is measured in the states that make it longest: capped entries
// off for new entries, an afternoon load window, the stop flag on, a live list of 30 names, exit pairs and R1 on, limits pending, both
// mid-day pauses set (the default settings). Each case must be one post and under the 1,800 characters the command processor keeps in one
// post; with the worker's own status lines added (live prices, orders and requests in the last minute), one Discord post (under 2,000).
// Every test ends on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTROL_STOP, MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { CommandProcessor } from "../src/commands.ts";
import { LOAD_AFTERNOON_PHASE, LOAD_PHASE } from "../src/load-mode.ts";
import { CAPPED_PHASE, cappedStatusLine } from "../src/capped.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { R1_PHASE } from "../src/r1.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";

const D = "2026-11-02";
const T = "2026-11-03";
const full = (date: string) => ({ date, open: "09:30", close: "16:00" });
const WORKER_LINES = [
  "Live prices: connected (iex, 30 symbols), last trade seen 1:59:59 PM CT",
  "Orders in the last minute: 150; Alpaca requests in the last minute: about 200 of 200",
];
const SESSION = `${D}T19:45:00Z`; // 1:45 PM CT, inside an afternoon window started at 1:30
const EVENING = `${D}T22:00:00Z`; // 4:00 PM CT: the next session line names Tuesday
const LIST30 = Array.from({ length: 30 }, (_, i) => `SYM${String.fromCharCode(65 + (i % 26))}${i < 26 ? "" : "X"}`);
const STOP = { on: true, reason: "flatten by the owner at 1:44 PM CT", at: SESSION };

async function statusOf(nowIso: string, setup: (s: MemoryStore) => Promise<void>, workerLines: boolean) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [full(D), full(T)];
  const bot = new FakeBot();
  const now = new Date(nowIso);
  for (const r of [D, T]) await ensureDay({ store, broker }, r);
  await setPhase(store, T, "request", "2026-11-02T21:10:00.000Z");
  await setup(store);
  const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: () => undefined, dayWritten: () => undefined, ...(workerLines ? { extraStatus: async () => WORKER_LINES } : {}) });
  await proc.poll();
  const before = bot.posts.length;
  bot.say("status", now);
  await proc.poll();
  return bot.posts.slice(before).filter((p) => p.channel === "commands").map((p) => p.text);
}

const approved = async (s: MemoryStore) => {
  await s.updateDay(D, { status: "approved" });
  await setPhase(s, D, "bracket", "stop 1.00 take 2.00");
};
const CASES: Array<[string, string, (s: MemoryStore) => Promise<void>]> = [
  ["capped on", SESSION, async (s) => { await approved(s); await setPhase(s, D, CAPPED_PHASE, "on 0.20"); }],
  ["capped never set", SESSION, async (s) => { await approved(s); }],
  ["off for new entries", SESSION, async (s) => { await approved(s); await setPhase(s, D, CAPPED_PHASE, "off"); }],
  ["off for new entries, evening, next session capped on with exit pairs", EVENING, async (s) => { await approved(s); await setPhase(s, D, CAPPED_PHASE, "off"); await setPhase(s, T, "bracket", "stop 1.00 take 2.00"); await setPhase(s, T, CAPPED_PHASE, "on 0.50"); await setPhase(s, T, EXIT_PAIR_PHASE, "on"); }],
  ["load day, capped on but not used", SESSION, async (s) => { await approved(s); await setPhase(s, D, LOAD_PHASE, "on"); await setPhase(s, D, CAPPED_PHASE, "on 0.20"); }],
  ["afternoon window, off for new entries", SESSION, async (s) => { await approved(s); await setPhase(s, D, CAPPED_PHASE, "off"); await setPhase(s, D, LOAD_AFTERNOON_PHASE, `${D}T19:30:00.000Z`); }],
  ["longest approved: off for new entries, afternoon window, stop flag on, 30 names, exit pairs and R1 on", SESSION, async (s) => { await approved(s); await setPhase(s, D, CAPPED_PHASE, "off"); await setPhase(s, D, LOAD_AFTERNOON_PHASE, `${D}T19:30:00.000Z`); await setPhase(s, D, EXIT_PAIR_PHASE, "on"); await setPhase(s, D, R1_PHASE, "on"); await s.updateDay(D, { liveList: LIST30 }); await s.setControl(CONTROL_STOP, STOP); }],
  ["longest pending: limits pending, off for new entries, stop flag on, 30 names, exit pairs on", SESSION, async (s) => { await setPhase(s, D, CAPPED_PHASE, "off"); await setPhase(s, D, EXIT_PAIR_PHASE, "on"); await s.updateDay(D, { liveList: LIST30 }); await s.setControl(CONTROL_STOP, STOP); }],
];

test("item d, wording: the status line for capped entries off for new entries is no longer than before item d (380 characters)", () => {
  const line = cappedStatusLine({ phases: { [CAPPED_PHASE]: "off" } } as never);
  assert.ok(line.startsWith("Capped entries today: off for new entries ("), line);
  assert.ok(line.length <= 380, `${line.length}: ${line}`);
});

test("item d, wording: `status` is one post under 1,800 characters in each of its longest states (the command processor's own lines)", async () => {
  for (const [name, at, setup] of CASES) {
    const posts = await statusOf(at, setup, false);
    assert.equal(posts.length, 1, `${name}: ${posts.length} posts`);
    assert.ok(posts[0]!.startsWith("**Status**"), name);
    assert.ok(posts[0]!.length < 1800, `${name}: ${posts[0]!.length} characters`);
  }
});

test("item d, wording: with the worker's own status lines added, `status` is still one Discord post (under 2,000) in each case", async () => {
  for (const [name, at, setup] of CASES) {
    const posts = await statusOf(at, setup, true);
    assert.equal(posts.length, 1, `${name}: ${posts.length} posts`);
    assert.ok(posts[0]!.length < 2000, `${name}: ${posts[0]!.length} characters`);
  }
});
