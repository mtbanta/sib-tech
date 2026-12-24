// P1 (Michael's approval of 2026-12-21, evening, word for word: "P1 uses the last good price read only if it is at most 20 seconds old (not 30)";
// "P1 at 20 s: no retry, no extra requests"). A pause list only: when just the window's latest price read failed, the list is built from the
// reads up to the last good one. Since 2026-12-22, evening, also when that read never started (Michael: "a last price read that never starts is
// handled like one that fails: use the last good read if it is at most 20 seconds old"). The case behind it: Friday 2026-12-18, 12:29:34 CT, one read timed out and session 3 had no list. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { listHoldOn } from "../src/list-hold.ts";
import { OpenWatch, type OpenWatchResult } from "../src/after-open.ts";
import { PAUSE_LAST_GOOD_WITHIN_MS, lastReadFailedLine } from "../src/pause-list.ts";
import { rescreenPhase } from "../src/rescreen.ts";

const D = "2026-11-02";
const W1 = z("16:15:00").getTime(); // the first pause (10:30 CT) less the conservative window of 15 minutes
const L1 = z("16:29:30").getTime(); // the list time: the window's last read is due
const W2 = z("18:15:00").getTime(); // the same for the second pause (12:30 CT)
const L2 = z("18:29:30").getTime();
const WATCH = ["WAA", "WAB", "WAC"];
const iso = (ms: number) => new Date(ms).toISOString();

// A real watch on the pause window (the first pause's, or the one that `start` and `list` give). WAB is up 2% from the second read on; the others are flat. `fail(now)`: the error a read at `now` ends with.
function watch(o: { fail?: (now: number) => Error | null; busy?: (now: number) => boolean; start?: number; list?: number } = {}) {
  const start = o.start ?? W1;
  const list = o.list ?? L1;
  let now = start - 60_000;
  const calls: number[] = [];
  const ow = new OpenWatch({
    now: () => new Date(now),
    log: () => undefined,
    busy: () => o.busy?.(now) ?? false,
    clock: () => now,
    snapshots: async (s) => {
      calls.push(now);
      const e = o.fail?.(now);
      if (e) throw e;
      const up = now >= start + 15_000;
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: x === "WAB" && up ? 51 : 50, t: iso(now) }, dailyBar: { o: 40, t: `${D}T05:00:00Z`, v: 100_000 + (now - start) / 100, vw: 50 }, minuteBar: { l: 50.2, t: iso(now - 60_000) } }])), rateRemaining: 190 };
    },
  });
  const begin = () => ow.begin(D, WATCH, new Date(start), new Date(list));
  // The worker's passes, 4.5 s after each 5 s mark (as on Friday: reads at 19.5 s, 34.5 s ...).
  const passes = async (until = list + 29_000) => {
    begin();
    for (now = start + 4_500; now <= until; now += 5_000) {
      ow.onPass();
      for (let i = 0; i < 12; i++) await Promise.resolve();
    }
  };
  const roundAt = async (ms: number) => { now = ms; await ow.freshRound(); };
  return { ow, calls, passes, begin, roundAt, setNow: (ms: number) => void (now = ms) };
}
const timeout = () => new Error("The operation was aborted due to timeout");
const lastFails = (now: number) => (now >= L1 ? timeout() : null);

test("the watch: 20 s before the list time still counts, 1 ms more does not; the failed read is left out and named", async () => {
  assert.equal(PAUSE_LAST_GOOD_WITHIN_MS, 20_000);
  for (const [before, state] of [[20_000, "ready"], [20_001, "failed"], [11_000, "ready"], [30_000, "failed"]] as const) {
    const w = watch({ fail: lastFails });
    w.begin();
    await w.roundAt(W1);
    await w.roundAt(L1 - before);
    await w.roundAt(L1 + 4_500);
    const r = w.ow.result({ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS });
    assert.equal(r.state, state, `${before} ms before`);
    if (r.state !== "ready") continue;
    assert.deepEqual(r.rounds.map((x) => x.at), [W1, L1 - before]);
    assert.deepEqual(r.lastFailed, { at: L1 + 4_500, cause: "timeout", lastGoodAt: L1 - before });
  }
});

test("the watch: only the latest read may have failed; two failed, a stopped watch, no read at the list time, or the morning list: as before", async () => {
  const why = async (o: Parameters<typeof watch>[0], times: number[], opt: { lastGoodWithinMs?: number } = { lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS }) => {
    const w = watch(o);
    w.begin();
    for (const t of times) await w.roundAt(t);
    w.setNow(L1 + 30_000);
    const r = w.ow.result(opt);
    return r.state === "failed" ? r.why : r.state;
  };
  assert.equal(await why({ fail: (n) => (n >= L1 - 5_000 ? timeout() : null) }, [W1, L1 - 18_000, L1 - 3_000, L1 + 4_000]), "the latest price read failed");
  assert.match(await why({ fail: (n) => (n > W1 ? timeout() : null) }, [W1, L1 - 18_000, L1 - 3_000, L1 + 4_000]), /stopped after 3 failed in a row/);
  assert.equal(await why({}, [W1, L1 - 10_000]), "no price read at the list time");
  assert.equal(await why({ fail: lastFails }, [W1, L1 - 10_000, L1 + 4_500], {}), "the latest price read failed");
  assert.equal(await why({ fail: lastFails }, [W1, L1 - 10_000, L1 + 4_500]), "ready");
});

test("Friday's case through the passes: the last read, at 10:29:34, times out; no further request; the good read at 10:29:19 is the last used", async () => {
  const w = watch({ fail: lastFails });
  await w.passes();
  assert.equal(w.calls.at(-1), L1 + 4_500);
  assert.equal(w.calls.filter((t) => t >= L1).length, 1, "no retry, no extra request");
  const good = watch();
  await good.passes();
  assert.equal(w.calls.length, good.calls.length, "as many requests as when nothing fails");
  const r = w.ow.result({ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS });
  assert.equal(r.state, "ready");
  assert.equal(r.state === "ready" ? r.rounds.at(-1)!.at : 0, L1 - 10_500);
});

// ---------------- through the worker's pause list step ----------------

async function day(o: Parameters<typeof watch>[0] & { until?: number; second?: ReturnType<typeof watch> } = {}) {
  const w = watch(o);
  await w.passes(o.until);
  w.setNow(z("16:30:20").getTime());
  const asked: unknown[] = [];
  const logs: Array<{ event: string; data?: Record<string, any> }> = [];
  const morning: OpenWatchResult = { state: "ready", rounds: [0, 1, 2, 3, 4].map((i) => ({ at: z("14:45:00").getTime() - (4 - i) * 15_000, ok: true, reads: new Map() })) };
  const fake = (result: (x?: any) => OpenWatchResult, from = w) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => from.ow.causes() });
  const r = rig<FakeBroker, MemoryStore>({
    liveList: ["BBB", "CCC"],
    log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }),
    liveListTime: 15,
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: fake(() => morning),
    pauseWatch: (n: 1 | 2) => fake((x) => (asked.push(x), n === 1 ? w.ow.result(x) : (o.second?.ow.result(x) ?? { state: "pending" })), n === 2 && o.second ? o.second : w),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(iso(t));
  await settle();
  for (const t of ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15"]) await r.at(t);
  await settle();
  return { r, w, asked, logs, built: logs.filter((l) => l.event === "pause_list_built").map((l) => l.data!), d: (await r.store.getDay(D))! };
}

test("the pause list is built from the reads up to 10:29:19 (the 5-minute hold rule included), stored and posted as such; go works", async () => {
  const m = await day({ fail: lastFails });
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.ok(!listHoldOn(m.d));
  assert.match(String(m.d.phases[rescreenPhase(1)]), /^done\|/);
  assert.equal(m.built.length, 1);
  const b = m.built[0]!;
  assert.deepEqual([b.rounds, b.roundsOk, b.windowEnd, b.lastReadFailed, b.failedRounds], [59, 58, iso(L1 - 10_500), { at: iso(L1 + 4_500), cause: "timeout" }, { error: 1 }]);
  assert.equal(b.holdSlotsGood, b.holdSlots, "the hold rule expects no read after the last good one");
  const posts = m.r.said("trading").filter((t) => /^\*\*Session 2 list \(1[02]:30 [AP]M CT\): 1 name\*\*\n/.test(t));
  assert.equal(posts.length, 1);
  assert.match(posts[0]!, /\nBuilt from price reads up to 10:29:19 AM CT: the last read, at 10:29:34 AM CT, failed \(no answer in time\)\.\n`help list` explains the rule and the skips\.\nPaper trading only\.$/);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  assert.ok(m.r.said("commands").some((t) => /^Resumed: the mid-day pause is over/.test(t)));
});

test("nothing failed: the same list, no extra words, the window's end at its last read", async () => {
  const m = await day();
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.deepEqual([m.built[0]!.rounds, m.built[0]!.roundsOk, m.built[0]!.windowEnd, m.built[0]!.lastReadFailed], [59, 59, iso(L1 + 4_500), null]);
  assert.ok(!m.r.said("trading").some((t) => /Built from price reads up to/.test(t)));
});

test("the two last reads failed: no list, the hold stays (as before)", async () => {
  const m = await day({ fail: (n) => (n >= L1 - 11_000 ? timeout() : null) });
  assert.deepEqual(m.d.liveList, []);
  assert.ok(listHoldOn(m.d));
  assert.match(String(m.d.phases[rescreenPhase(1)]), /^nolist\|.*the latest price read failed/);
});

test("the first read failed too: no start prices, so no list (every other check is kept)", async () => {
  const m = await day({ fail: (n) => (n >= L1 || n < W1 + 5_000 ? timeout() : null) });
  assert.match(String(m.d.phases[rescreenPhase(1)]), /^nolist\|.*first price read failed or is missing/);
});

test("the last read never starts (a sale holds it back): the list is built from the reads up to 10:29:19, no request, and go works", async () => {
  const m = await day({ busy: (n) => n >= L1 });
  assert.equal(m.w.calls.filter((t) => t >= L1).length, 0, "no request");
  assert.deepEqual(m.asked, [{ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true }], "one look, no retry");
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.ok(!listHoldOn(m.d));
  assert.match(String(m.d.phases[rescreenPhase(1)]), /^done\|/);
  const b = m.built[0]!;
  assert.deepEqual([m.built.length, b.rounds, b.roundsOk, b.windowEnd, b.lastReadFailed, b.failedRounds], [1, 58, 58, iso(L1 - 10_500), { at: iso(L1), cause: "busy", neverStarted: true }, {}]);
  assert.equal(b.holdSlotsGood, b.holdSlots, "the hold rule expects no read after the last good one");
  const posts = m.r.said("trading").filter((t) => /^\*\*Session 2 list \(1[02]:30 [AP]M CT\): 1 name\*\*\n/.test(t));
  assert.equal(posts.length, 1);
  assert.match(posts[0]!, /\nBuilt from price reads up to 10:29:19 AM CT: the last read, due at 10:29:30 AM CT, could not start\.\n`help list` explains the rule and the skips\.\nPaper trading only\.$/);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  assert.ok(m.r.said("commands").some((t) => /^Resumed: the mid-day pause is over/.test(t)));
});

test("the 12:30 pause, the last read never starts: session 3's list is built from the reads up to 12:29:19, no request, and go works", async () => {
  const second = watch({ start: W2, list: L2, busy: (n) => n >= L2 });
  await second.passes();
  second.setNow(z("18:30:20").getTime());
  const m = await day({ second });
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  assert.equal(m.built.length, 1, "the 10:30 list, from good reads");
  m.asked.length = 0;
  for (const t of ["18:30:00", "18:30:30", "18:31:05", "18:31:10", "18:31:15"]) await m.r.at(t);
  await settle();
  assert.equal(second.calls.filter((t) => t >= L2).length, 0, "no request");
  assert.deepEqual(m.asked, [{ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true }], "one look, no retry");
  const d = (await m.r.store.getDay(D))!;
  assert.deepEqual(d.liveList, ["WAB"]);
  assert.ok(!listHoldOn(d));
  assert.match(String(d.phases[rescreenPhase(2)]), /^done\|/);
  const built = m.logs.filter((l) => l.event === "pause_list_built").map((l) => l.data!);
  assert.equal(built.length, 2);
  const b = built[1]!;
  assert.deepEqual([b.pause, b.rounds, b.roundsOk, b.windowEnd, b.lastReadFailed], [2, 58, 58, iso(L2 - 10_500), { at: iso(L2), cause: "busy", neverStarted: true }]);
  assert.equal(b.holdSlotsGood, b.holdSlots, "the hold rule expects no read after the last good one");
  const posts = m.r.said("trading").filter((t) => /^\*\*Session 3 list \(1[02]:30 [AP]M CT\): 1 name\*\*\n/.test(t));
  assert.equal(posts.length, 1);
  assert.match(posts[0]!, /\nBuilt from price reads up to 12:29:19 PM CT: the last read, due at 12:29:30 PM CT, could not start\.\n/);
  const resumed = () => m.r.said("commands").filter((t) => /^Resumed: /.test(t)).length;
  const before = resumed();
  m.r.ownerSays("go", "18:32:00");
  await m.r.at("18:32:05");
  await settle();
  assert.equal(resumed(), before + 1);
});

test("the last read never starts because the passes stop before it: the same list, cause late", async () => {
  const m = await day({ until: L1 - 5_000 });
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.deepEqual(m.built[0]!.lastReadFailed, { at: iso(L1), cause: "late", neverStarted: true });
});

test("the last read never starts and the good one before it is over 20 s old: no list, the hold stays (as before)", async () => {
  const m = await day({ busy: (n) => n >= L1 - 11_000 }); // the last good read is at 10:29:04.5, 25.5 s before the list time
  assert.deepEqual(m.d.liveList, []);
  assert.ok(listHoldOn(m.d));
  assert.match(String(m.d.phases[rescreenPhase(1)]), /^nolist\|.*no price read at the list time/);
});

test("only the first read of the window was missed and the last never starts: no start prices, so no list (every other check is kept)", async () => {
  const m = await day({ busy: (n) => n >= L1 || n < W1 + 15_000 });
  assert.match(String(m.d.phases[rescreenPhase(1)]), /^nolist\|.*first price read failed or is missing/);
});

// Changed on purpose on 2026-12-22 (Michael's requests that evening): the after-open list step asks for it too, on its first try only, and the
// pauses ask for the never-started case as well.
test("only the pause step and the after-open list's first try ask for it (structure), and the words for each cause", () => {
  const src = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.equal(src.split("lastGoodWithinMs").length, 3);
  assert.equal(src.split("orNeverStarted").length, 3);
  assert.match(src, /openWatch!\.result\(firstTry \? \{ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true \} : \{\}\)/);
  assert.match(src, /const watch = this\.d\.pauseWatch!\(n\);[\s\S]{0,500}watch\.result\(\{ lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true \}\)/);
  const line = (cause: string) => lastReadFailedLine({ at: L1 + 4_500, cause, lastGoodAt: L1 - 10_500 });
  assert.match(line("busy"), /failed \(cut short by a sale\)\.$/);
  assert.match(line("time limit"), /failed \(it took too long\)\.$/);
  assert.match(line("http 429"), /failed \(http 429\)\.$/);
});
