// P1 at the after-open list (Michael, 2026-12-22, evening, word for word: "if the last price read before the after-open list can't start or fails,
// build the list from the last good read if it is at most 20 seconds old, as P1 does at the pauses"). A real watch through the worker's list
// step. On the first try only; no extra request. The pauses' own case: pause-last-good-2026-12-21.test.ts. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { listHoldOn } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, OpenWatch } from "../src/after-open.ts";
import { PAUSE_LAST_GOOD_WITHIN_MS } from "../src/pause-list.ts";

const D = "2026-11-02";
const O = z("14:30:00").getTime();
const L = z("14:45:00").getTime(); // the list time, 15 minutes after the open
const WATCH = ["WAA", "WAB", "WAC"];
const P1 = { lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS, orNeverStarted: true };
const iso = (ms: number) => new Date(ms).toISOString();
const timeout = () => new Error("The operation was aborted due to timeout");

interface O1 { fail?: (now: number) => Error | null; busy?: (now: number) => boolean; up?: boolean }

// WAB is up 2% from its opening price, the others flat (`up: false`: all flat).
function watch(o: O1 = {}) {
  let now = O - 60_000;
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
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: x === "WAB" && o.up !== false ? 51 : 50, t: iso(now) }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 100_000, vw: 50 }, minuteBar: { l: 50.2, t: iso(now - 60_000) } }])), rateRemaining: 190 };
    },
  });
  const begin = () => ow.begin(D, WATCH, new Date(O), new Date(L));
  const pass = async (ms: number) => { now = ms; ow.onPass(); for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const roundAt = async (ms: number) => { now = ms; await ow.freshRound(); };
  return { ow, calls, begin, pass, roundAt, setNow: (ms: number) => void (now = ms) };
}

// ---------------- the watch ----------------

test("never started: 20 s before the list time still counts, 1 ms more does not; without the option (a retry) it is a failure as before", async () => {
  for (const [before, state] of [[20_000, "ready"], [20_001, "failed"], [15_000, "ready"]] as const) {
    const w = watch({ busy: (n) => n >= L });
    w.begin();
    await w.roundAt(O);
    await w.roundAt(L - before);
    await w.pass(L + 1_000);
    const r = w.ow.result(P1);
    assert.equal(r.state, state, `${before} ms before`);
    assert.equal(w.calls.length, 2, "no request");
    for (const opt of [{}, { lastGoodWithinMs: PAUSE_LAST_GOOD_WITHIN_MS }]) {
      const as = w.ow.result(opt);
      assert.equal(as.state === "failed" ? as.why : as.state, "no price read at the list time");
    }
    if (r.state !== "ready") continue;
    assert.deepEqual(r.rounds.map((x) => x.at), [O, L - before]);
    assert.deepEqual(r.lastFailed, { at: L, cause: "busy", lastGoodAt: L - before, neverStarted: true });
  }
});

test("failed: 20 s before the list time still counts, 1 ms more does not", async () => {
  for (const [before, state] of [[20_000, "ready"], [20_001, "failed"]] as const) {
    const w = watch({ fail: (n) => (n >= L ? timeout() : null) });
    w.begin();
    await w.roundAt(O);
    await w.roundAt(L - before);
    await w.pass(L + 1_000);
    const r = w.ow.result(P1);
    assert.equal(r.state, state);
    if (r.state === "ready") assert.deepEqual(r.lastFailed, { at: L + 1_000, cause: "timeout", lastGoodAt: L - before });
  }
});

test("a read that can still start is waited for, never replaced by the older one", async () => {
  // Good at 14:44:41, failed at 14:44:46.5: the next read is due 15 s later, 1.5 s after the list time.
  const w = watch({ fail: (n) => (n === L - 13_500 ? timeout() : null) });
  w.begin();
  await w.roundAt(L - 19_000);
  await w.pass(L - 13_500);
  await w.pass(L + 1_000);
  assert.equal(w.ow.result(P1).state, "pending");
  await w.pass(L + 5_000);
  const r = w.ow.result(P1);
  assert.equal(r.state, "ready");
  assert.equal(r.state === "ready" && r.lastFailed, undefined, "the fresh read is the answer");
  // The same, but the next pass is too late for that read: the good read is used.
  const l = watch({ fail: (n) => (n === L - 13_500 ? timeout() : null) });
  l.begin();
  await l.roundAt(L - 19_000);
  await l.pass(L - 13_500);
  await l.pass(L + 1_000);
  await l.pass(L + 6_000);
  const t = l.ow.result(P1);
  assert.deepEqual(t.state === "ready" && t.lastFailed, { at: L - 13_500, cause: "timeout", lastGoodAt: L - 19_000 });
  // A good read, the list-time read not due to a pass yet: pending too.
  const g = watch();
  g.begin();
  await g.roundAt(L - 15_000);
  g.setNow(L + 1_000);
  assert.equal(g.ow.result(P1).state, "pending");
});

// ---------------- through the worker's list step ----------------

async function day(o: O1 & { passes?: number[]; from?: number; until?: number; dbFailsOnce?: boolean } = {}) {
  const w = watch(o);
  const logs: Array<{ event: string; data?: Record<string, any> }> = [];
  let asked = 0;
  let trip = false;
  const real = (x?: any) => {
    if (x?.orNeverStarted && w.ow.result(x).state === "ready" && ++asked === 2 && o.dbFailsOnce) trip = true; // the step's own look, its first try
    return w.ow.result(x);
  };
  const r = rig<FakeBroker, MemoryStore>({
    liveList: ["BBB", "CCC"],
    log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }),
    liveListTime: 15,
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: { begin: (...a: Parameters<OpenWatch["begin"]>) => w.ow.begin(...a), onPass: () => w.ow.onPass(), result: real, freshRound: () => w.ow.freshRound(), dayOf: () => w.ow.dayOf(), causes: () => w.ow.causes() },
  });
  const getDay = r.store.getDay.bind(r.store);
  r.store.getDay = async (d: string) => {
    if (trip) { trip = false; throw new Error("database down"); }
    return getDay(d);
  };
  const at = async (ms: number) => { w.setNow(ms); await r.at(iso(ms)); await settle(); };
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await at(z("14:15:00").getTime());
  await at(z("14:25:00").getTime());
  const times = o.passes ?? [];
  if (!o.passes) for (let t = o.from ?? O; t <= (o.until ?? L + 40_000); t += 5_000) times.push(t);
  for (const t of times) await at(t);
  await settle();
  return { r, w, at, logs, built: logs.filter((l) => l.event === "list_time_built").map((l) => l.data!), ev: (e: string) => logs.filter((l) => l.event === e), d: (await getDay(D))!, live: () => r.said("trading").filter((t) => /^\*\*Session 1 list \(8:45 AM CT\): /.test(t)) };
}

test("the last read fails: the list is built at once from the reads before it (the hold rule included), with no extra request, and says so", async () => {
  const m = await day({ fail: (n) => (n >= L ? timeout() : null) });
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.ok(!listHoldOn(m.d));
  assert.match(String(m.d.phases[LIST_TIME_PHASE]), /\|done\|1$/);
  assert.equal(m.ev("list_time_retry").length, 0);
  assert.equal(m.w.calls.filter((t) => t >= L).length, 1, "no retry, no extra request");
  const b = m.built[0]!;
  assert.deepEqual([m.built.length, b.rounds, b.roundsOk, b.windowEnd, b.lastReadFailed], [1, 61, 60, iso(L - 15_000), { at: iso(L), cause: "timeout" }]);
  assert.equal(b.holdSlotsGood, b.holdSlots, "the hold rule expects no read after the last good one");
  assert.ok(b.holdSlots > 0);
  assert.equal(m.live().length, 1);
  assert.match(m.live()[0]!, /\nBuilt from price reads up to 8:44:45 AM CT: the last read, at 8:45:00 AM CT, failed \(no answer in time\)\.\n`help list` explains the rule and the skips\.\nPaper trading only\.$/);
});

test("the last read cannot start (the worker is busy): the same list, no request, and the post says it could not start", async () => {
  const m = await day({ busy: (n) => n >= L });
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.ok(!listHoldOn(m.d));
  assert.equal(m.w.calls.filter((t) => t >= L).length, 0);
  assert.equal(m.ev("list_time_retry").length, 0);
  assert.deepEqual([m.built[0]!.rounds, m.built[0]!.roundsOk, m.built[0]!.lastReadFailed], [60, 60, { at: iso(L), cause: "busy", neverStarted: true }]);
  assert.match(m.live()[0]!, /\nBuilt from price reads up to 8:44:45 AM CT: the last read, due at 8:45:00 AM CT, could not start\.\n/);
});

test("reads off the 15 s grid (group 1 round 1, B1): the hold rule's slots end at the last good read's own slot, so 17 good of 21 is enough", async () => {
  // Passes 2.3 s after each 5 s mark; four of the hold time's reads and the last one are held back.
  const passes: number[] = [];
  for (let t = O + 2_300; t <= L + 40_000; t += 5_000) passes.push(t);
  const m = await day({ passes, busy: (n) => n >= L || [240_000, 180_000, 120_000, 60_000].some((b) => n >= L - b && n < L - b + 5_000) });
  const b = m.built[0]!;
  assert.notEqual((Date.parse(b.windowEnd) - O) % 15_000, 0, "the last good read is off the grid");
  assert.deepEqual([b.holdSlots, b.holdSlotsGood, b.holdSlotsNeeded, b.lastReadFailed.neverStarted], [21, 17, 17, true]);
  assert.deepEqual(m.d.liveList, ["WAB"]);
});

test("the last read cannot start (the pass comes 7 s late): the same", async () => {
  const passes: number[] = [];
  for (let t = O; t <= L - 5_000; t += 5_000) passes.push(t);
  const m = await day({ passes: [...passes, L + 7_000, L + 12_000, L + 17_000, L + 22_000] });
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.deepEqual(m.built[0]!.lastReadFailed, { at: iso(L), cause: "late", neverStarted: true });
  assert.equal(m.w.calls.filter((t) => t >= L).length, 0);
});

test("no name qualifies on the reads before it: the line is in that post too, and the hold stays", async () => {
  const m = await day({ up: false, fail: (n) => (n >= L ? timeout() : null) });
  assert.ok(listHoldOn(m.d));
  assert.ok(m.r.said("trading").some((t) => /^\*\*No names qualify[\s\S]*\nBuilt from price reads up to 8:44:45 AM CT: the last read, at 8:45:00 AM CT, failed/.test(t)));
});

test("the two last reads failed, or the good one is too old: a retry with a fresh read, as before", async () => {
  const two = await day({ fail: (n) => (n >= L - 15_000 && n <= L + 5_000 ? timeout() : null), until: L + 50_000 });
  assert.equal(two.ev("list_time_retry").length, 1);
  assert.equal(two.built.length, 1);
  assert.ok(Date.parse(two.built[0]!.windowEnd) >= L + 30_000, "built from the retry's fresh read");
  assert.equal(two.built[0]!.lastReadFailed, null);
  assert.deepEqual(two.d.liveList, ["WAB"]);
  const old = await day({ busy: (n) => n >= L - 20_000 && n <= L + 5_000, until: L + 50_000 });
  assert.equal(old.ev("list_time_retry")[0]!.data!.why, "no price read at the list time");
  assert.equal(old.built[0]!.lastReadFailed, null);
});

test("the first try breaks after its look (the database), then the reads keep failing: no list from the older read on a retry", async () => {
  const m = await day({ dbFailsOnce: true, fail: (n) => (n >= L ? timeout() : null), until: L + 120_000 });
  assert.equal(m.ev("list_time_retry")[0]!.data!.why, "database down");
  assert.equal(m.built.length, 0);
  assert.ok(listHoldOn(m.d));
  assert.match(String(m.d.phases[LIST_TIME_PHASE]), /\|failed\|/);
});

test("the first try breaks after its look, then no read can start (busy): a retry does not take the older read either", async () => {
  const m = await day({ dbFailsOnce: true, busy: (n) => n >= L, until: L + 120_000 });
  assert.deepEqual(m.ev("list_time_retry").map((e) => e.data!.why), ["database down", "no price read at the list time"]);
  assert.equal(m.built.length, 0);
  assert.ok(listHoldOn(m.d));
});

test("a start after the list time has no reads in memory: a retry's fresh read, as before", async () => {
  const m = await day({ from: L + 10_000, until: L + 60_000 });
  assert.equal(m.ev("list_time_retry")[0]!.data!.why, "no price read ran");
  assert.equal(m.built[0]?.lastReadFailed ?? null, null);
});

test("nothing failed: the same list and post as before, one read at the list time", async () => {
  const m = await day();
  assert.deepEqual(m.d.liveList, ["WAB"]);
  assert.deepEqual([m.built[0]!.rounds, m.built[0]!.roundsOk, m.built[0]!.windowEnd, m.built[0]!.lastReadFailed], [61, 61, iso(L), null]);
  assert.equal(m.w.calls.length, 61);
  assert.ok(!/Built from price reads/.test(m.live()[0]!));
});
