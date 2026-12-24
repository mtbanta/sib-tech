// Piece 3, round 1 fixes (group 1 B2 to B5, group 2 B1, B2, B5 and notes): the watch set's 3 tries, the list step's one limit with no rebuild,
// the list step never without the hold, the hold write's backoff, the hold refusal counted as one flow row, a "none" then the pause list
// streams, the cushion through the list step, the watch set at the day's ceiling, the first entry wording with the list on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { LIST_HOLD_PHASE, LIST_PENDING, listHoldOn } from "../src/list-hold.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
import type { Round, NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(up: Record<string, number>, flat: string[] = [], untilMs = OPEN + 15 * 60_000): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= untilMs; t += 15_000) {
    const reads = new Map<string, NameRead>();
    for (const [s, open] of Object.entries(up)) reads.set(s, read({ p: Math.round(open * 1.02 * 100) / 100, dayO: open, tt: t, dayV: 100_000, dayVW: open, mT: t - 30_000, mL: open * 1.01 }));
    for (const s of flat) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
function fakeWatch(result: () => OpenWatchResult) {
  const calls = { fresh: 0, results: 0 };
  return { calls, watch: { begin: () => undefined, onPass: () => undefined, result: () => (calls.results++, result()), freshRound: async () => void calls.fresh++, dayOf: () => D, causes: () => ({}) } };
}
const WATCH = ["WAA", "WAB", "WAC"];

async function morning(o: { result?: () => OpenWatchResult; set?: string[]; store?: MemoryStore; watchSet?: (opts?: { priceCeilingUsd?: number }) => Promise<{ symbols: string[]; names: Record<string, string>; passFloor: number }>; commands?: string; until?: string; listTime?: number; pause1?: number } = {}) {
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const fw = fakeWatch(o.result ?? (() => ({ state: "pending" })));
  const r = rig<FakeBroker, MemoryStore>({
    liveList: ["BBB", "CCC"],
    log: (level, event, data) => logs.push({ level, event, ...(data ? { data } : {}) }),
    liveListTime: o.listTime ?? 15,
    ...(o.pause1 === undefined ? {} : { middayPause1: o.pause1 }),
    watchSet: o.watchSet ?? (async () => ({ symbols: o.set ?? WATCH, names: {}, passFloor: 700 })),
    openWatch: fw.watch,
    ...(o.store ? { store: o.store } : {}),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(o.commands ?? "position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  return { r, logs, fw, day: () => r.store.getDay(D), ev: (e: string) => logs.filter((l) => l.event === e) };
}
const run = async (r: Awaited<ReturnType<typeof morning>>["r"], fromIso: string, toIso: string, stepMs = 5_000) => {
  for (let t = Date.parse(fromIso); t <= Date.parse(toIso); t += stepMs) await r.at(new Date(t).toISOString());
  await settle();
};

test("the 8:15 watch set: at most 3 tries (at once, 30 s, 60 s later), one alert, the list step's outcome stored failed; no 4th try, no list step", async () => {
  let calls = 0;
  const at: string[] = [];
  const m = await morning({ watchSet: async () => { calls++; at.push(new Date(Date.now()).toISOString()); throw new Error("bars down"); }, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  // Group 1 round 2, B2: the waits. The first try at 8:15:00; the second not before 30 s after it, the third not before 60 s after the second.
  assert.equal(calls, 1);
  await run(m.r, "2026-11-02T14:15:05Z", "2026-11-02T14:15:25Z");
  assert.equal(calls, 1, "no second try within 30 s");
  await run(m.r, "2026-11-02T14:15:30Z", "2026-11-02T14:15:30Z");
  assert.equal(calls, 2, "the second try 30 s after the first");
  await run(m.r, "2026-11-02T14:15:35Z", "2026-11-02T14:16:25Z");
  assert.equal(calls, 2, "no third try within 60 s of the second");
  await run(m.r, "2026-11-02T14:16:30Z", "2026-11-02T14:20:00Z");
  assert.equal(calls, 3);
  assert.equal(m.ev("watch_set_retry").length, 2);
  assert.equal(m.ev("watch_set_failed").length, 1);
  assert.equal(m.r.said("alerts").filter((t) => /No watch set today:.*failed 3 times/.test(t)).length, 1);
  assert.equal(m.r.said("alerts").filter((t) => /Step "(watchset|screen)" failed/.test(t)).length, 0, "never the open-ended screen retry's alerts");
  assert.match((await m.day())!.phases[LIST_TIME_PHASE]!, /\|failed\|no watch set: bars down$/);
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:50:00Z", 30_000);
  assert.equal(calls, 3, "no 4th try");
  assert.equal(m.ev("list_time_built").length, 0, "the list step never runs");
  assert.equal(m.fw.calls.results, 0);
});

test("the 8:15 watch set works on its second try: one try failed, no alert", async () => {
  let calls = 0;
  const m = await morning({ watchSet: async () => { calls++; if (calls === 1) throw new Error("bars down"); return { symbols: WATCH, names: {}, passFloor: 700 }; } });
  await run(m.r, "2026-11-02T14:15:05Z", "2026-11-02T14:16:00Z");
  assert.equal(calls, 2);
  assert.ok((await m.day())!.phases.screen);
  assert.equal(m.r.said("alerts").filter((t) => /watch set/i.test(t)).length, 0);
});

test("an empty watch set ends the list step at once ('none'): no second message at the list time", async () => {
  const m = await morning({ set: [], result: () => ({ state: "failed", why: "the watch set is empty", rounds: [], final: true }) });
  assert.match((await m.day())!.phases[LIST_TIME_PHASE]!, /\|none\|the watch set is empty$/);
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:47:00Z");
  assert.equal(m.r.said("alerts").filter((t) => /live list/.test(t)).length, 0);
  assert.equal(m.r.said("trading").filter((t) => /watch set is empty.*no live list at 8:45 AM/s.test(t)).length, 1);
});

test("the list write fails twice, then works: built once (never rebuilt, no fresh read), tried 30 s then 60 s later, then written, the hold cleared", async () => {
  class WriteFails extends MemoryStore {
    fails = 2;
    override async updateDay(date: string, patch: any) {
      if (patch?.liveList && this.fails > 0) { this.fails--; throw new Error("database down"); }
      return super.updateDay(date, patch);
    }
  }
  const store = new WriteFails();
  const m = await morning({ store, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:48:00Z");
  assert.equal(m.ev("list_time_built").length, 1, "built once");
  assert.equal(m.fw.calls.fresh, 0, "no fresh read for a write failure");
  assert.deepEqual(m.ev("list_time_retry").map((l) => [l.data?.tries, l.data?.stage]), [[1, "write"], [2, "write"]]);
  const day = await m.day();
  assert.deepEqual(day!.liveList, ["WAA"]);
  assert.ok(!listHoldOn(day));
  assert.match(day!.phases[LIST_TIME_PHASE]!, /\|done\|1$/);
  assert.equal(m.r.said("alerts").filter((t) => /live list/.test(t)).length, 0);
});

test("the list write fails every time: 3 tries in all, then failed with one alert, the hold stays; nothing more after", async () => {
  class WriteFails extends MemoryStore {
    override async updateDay(date: string, patch: any) {
      if (patch?.liveList) throw new Error("database down");
      return super.updateDay(date, patch);
    }
  }
  const m = await morning({ store: new WriteFails(), result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:52:00Z");
  assert.equal(m.ev("list_time_built").length, 1);
  assert.equal(m.ev("list_time_retry").length, 2);
  // Michael's decision 1 of 2026-12-14 (wording only): the list was built (its write failed), so the alert says it could not be put in force.
  assert.equal(m.r.said("alerts").filter((t) => /\*\*Today's live list was built but could not be put in force at the list time\*\* \(database down; 3 tries\)/.test(t)).length, 1);
  assert.equal(m.r.said("alerts").filter((t) => /could not be built at the list time/.test(t)).length, 0);
  const day = await m.day();
  assert.ok(listHoldOn(day));
  assert.match(day!.phases[LIST_TIME_PHASE]!, /\|failed\|database down$/);
});

test("the 'none' outcome's write throws: the step still ends in memory (no rerun, one post), and the stream ends", async () => {
  class PhaseFails extends MemoryStore {
    override async updateDay(date: string, patch: any) {
      if (patch?.phases?.[LIST_TIME_PHASE]) throw new Error("database down");
      return super.updateDay(date, patch);
    }
  }
  const m = await morning({ store: new PhaseFails(), result: () => ({ state: "ready", rounds: rounds({}, WATCH) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:48:00Z");
  assert.equal(m.ev("list_time_built").length, 1, "never run again");
  assert.equal(m.r.said("trading").filter((t) => /No names qualify/.test(t)).length, 0, "the post follows only a stored outcome");
  assert.ok(m.ev("list_time_retry").length <= 2);
});

test("the list step never runs without the hold (the hold write failing all morning)", async () => {
  class HoldFails extends MemoryStore {
    override async updateDay(date: string, patch: any) {
      if (patch?.phases?.[LIST_HOLD_PHASE]) throw new Error("database down");
      return super.updateDay(date, patch);
    }
  }
  const m = await morning({ store: new HoldFails(), result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:47:00Z", 10_000);
  assert.equal(m.ev("list_time_built").length, 0);
  assert.deepEqual((await m.day())!.liveList ?? [], []);
  assert.equal(m.r.said("alerts").filter((t) => /could not write today's "list pending" hold/.test(t)).length, 1, "posted once");
});

test("the hold write's backoff: after a failure the next try waits at least 5 s", async () => {
  class HoldFailsOnce extends MemoryStore {
    tries: number[] = [];
    override async updateDay(date: string, patch: any) {
      if (patch?.phases?.[LIST_HOLD_PHASE]) {
        this.tries.push(Date.now());
        if (this.tries.length === 1) throw new Error("database down");
      }
      return super.updateDay(date, patch);
    }
  }
  const store = new HoldFailsOnce();
  const m = await morning({ store });
  for (const t of ["14:25:00", "14:25:01", "14:25:02", "14:25:03", "14:25:04"]) await m.r.at(t);
  assert.equal(store.tries.length, 1, "no second try within 5 s");
  await m.r.at("14:25:06");
  assert.equal(store.tries.length, 2);
  assert.ok(listHoldOn(await m.day()));
});

test("the hold refusal is a flow reason: refusals during the hold are counted, never one row each", async () => {
  const m = await morning({ result: () => ({ state: "pending" }) });
  await m.r.at("14:25:00");
  m.r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await m.r.ramp("WAA", [50, 50.01, 50.02, 50.03, 50.04, 50.05, 50.06, 50.07, 50.08, 50.09, 50.1, 50.11, 50.12, 50.13], "14:41:00");
  await m.r.ramp("WAB", [50, 50.01, 50.02, 50.03, 50.04, 50.05, 50.06, 50.07, 50.08, 50.09, 50.1, 50.11, 50.12, 50.13], "14:41:20");
  const store = m.r.store as MemoryStore;
  assert.ok(m.ev("signal").length >= 2, "signals were made");
  assert.equal(store.refusals.filter((x) => x.reason === LIST_PENDING && x.symbol !== "(many)").length, 0);
  await m.r.at("14:42:30");
  await settle();
  assert.ok(store.refusals.some((x) => x.reason === LIST_PENDING && x.symbol === "(many)"), "counted in one row a minute");
});

test("'none' at the list time, then the pause re-screen's list: the stream starts again on it", async () => {
  const m = await morning({ result: () => ({ state: "ready", rounds: rounds({}, WATCH) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:46:00Z");
  assert.match((await m.day())!.phases[LIST_TIME_PHASE]!, /\|none\|0$/);
  const n = m.r.streamSymbols.length;
  for (const t of ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15"]) await m.r.at(t);
  await settle();
  assert.deepEqual((await m.day())!.liveList, ["BBB", "CCC"]);
  assert.ok(m.r.streamSymbols.length > n);
  assert.deepEqual(m.r.streamSymbols.at(-1), ["BBB", "CCC"]);
});

test("the capped-entry cushion through the list step: on 0.2, the ceiling 250 / 1.002 = 249.50 keeps 249.39 and skips 249.65", async () => {
  const m = await morning({ set: ["X", "Y"], result: () => ({ state: "ready", rounds: rounds({ X: 244.5, Y: 244.75 }) }) });
  m.r.ownerSays("bracket stop 1% take 2%\ncapped on", "14:20:00");
  await m.r.at("14:20:10");
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:46:00Z");
  const built = m.ev("list_time_built")[0]!;
  assert.equal(built.data?.cushionFraction, 0.002);
  assert.deepEqual((await m.day())!.liveList, ["X"]);
  assert.deepEqual(built.data?.skips, { "above the ceiling": 1 });
});

test("the watch set is built under the day's price ceiling", async () => {
  const seen: Array<{ priceCeilingUsd?: number } | undefined> = [];
  await morning({ watchSet: async (o) => (seen.push(o), { symbols: WATCH, names: {}, passFloor: 700 }) });
  assert.equal(seen.length, 1);
  assert.equal(seen[0]?.priceCeilingUsd, 250);
});

test("the first entry with the list on: the Armed line and status name the list time, 'after the live list'", async () => {
  const m = await morning({});
  await m.r.at("14:25:00");
  await settle();
  assert.ok(m.r.said("commands").some((t) => /^\*\*Armed for .*\n- First entry 8:45 AM CT, after the live list$/s.test(t)), m.r.said("commands").filter((t) => t.startsWith("**Armed")).join(" | "));
  m.r.ownerSays("status", "14:26:00");
  await m.r.at("14:26:10");
  await settle();
  assert.ok(m.r.said("commands").some((t) => t.includes("Entries from 8:45 AM CT today, once the live list is built (15 minutes after the open)")));
});

test("structure: the hold-clear alert is quiet in the list step's own tries and with the list off, and names the writer in words", () => {
  const w = src("src/worker.ts");
  assert.match(w, /if \(!quiet && !off\) await this\.say\("alerts", `The live list from \$\{LIST_WRITER_WORDS\[by\]\} was written/);
  assert.match(w, /await this\.clearListHold\(date, "list_time", b\.list\.length, true, 0\)/);
});

// A store whose writes of one day phase can be made to fail (the test switches it).
class FailPhase extends MemoryStore {
  failPhase: string | null = null;
  override async updateDay(date: string, patch: any) {
    if (this.failPhase && patch?.phases?.[this.failPhase]) throw new Error("database down");
    return super.updateDay(date, patch);
  }
}
const restart = async (store: MemoryStore, at: string) => {
  const logs: Array<{ event: string }> = [];
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["BBB", "CCC"], liveListTime: 15, log: (_l, event) => logs.push({ event }), watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 700 }), openWatch: fakeWatch(() => ({ state: "pending" })).watch });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at(at);
  await r2.at(new Date(Date.parse(`2026-11-02T${at}Z`) + 5_000).toISOString());
  await settle();
  return { r2, logs };
};

test("the hold cannot be cleared: the step tries again (stage 'hold'), never records 'done', and after 3 tries one alert says the list streams but entries stay refused", async () => {
  const store = new FailPhase();
  store.failPhase = "listWritten";
  const m = await morning({ store, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:48:00Z");
  assert.deepEqual(m.ev("list_time_retry").map((l) => l.data?.stage), ["hold", "hold"]);
  const day = await m.day();
  assert.ok(listHoldOn(day));
  assert.equal(day!.phases[LIST_TIME_PHASE], undefined);
  assert.equal(m.r.said("alerts").filter((t) => /written and streaming, but I could not clear the "list pending" hold.*3 tries/.test(t)).length, 1);
  assert.equal(m.r.said("trading").filter((t) => /Session 1 list|Today's list/.test(t)).length, 0);
});

test("a restart inside the settle wait (the list written, the hold still on, no outcome): the stream takes the written list, not the provisional names", async () => {
  const store = new FailPhase();
  store.failPhase = "listWritten";
  const m = await morning({ store, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:46:45Z");
  store.failPhase = null;
  // Within the list step's 3 minutes, so the new process's step is still waiting for its first try (the watch is pending).
  const { r2 } = await restart(store, "14:47:00");
  assert.deepEqual(r2.streamSymbols.at(-1), ["WAA"]);
});

test("a restart after the hold was cleared but the outcome not recorded: the stream takes the list and the list step never runs again (no 'failed', no alert)", async () => {
  const store = new FailPhase();
  store.failPhase = LIST_TIME_PHASE;
  const m = await morning({ store, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:48:00Z");
  assert.ok(!listHoldOn(await m.day()));
  assert.equal(m.r.said("alerts").filter((t) => /in force \(posted in trading\), but I could not record/.test(t)).length, 1);
  store.failPhase = null;
  const { r2 } = await restart(store, "14:52:00");
  assert.deepEqual(r2.streamSymbols.at(-1), ["WAA"]);
  assert.equal((await store.getDay(D))!.phases[LIST_TIME_PHASE], undefined, "no 'failed' written over a list in force");
  assert.equal(r2.said("alerts").filter((t) => /live list/.test(t)).length, 0);
});

test("round 2 (group 2 note 1): a list time after the first pause (9:15 against 9:00): the step ends failed once at the pause, with one alert; no list step, the hold stays until the pause's list", async () => {
  const m = await morning({ listTime: 45, pause1: 9 * 60, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T15:05:00Z", 15_000);
  assert.match((await m.day())!.phases[LIST_TIME_PHASE]!, /\|failed\|the first pause \(9:00 AM CT\) began before the list time \(9:15 AM CT\)$/);
  assert.equal(m.r.said("alerts").filter((x) => /could not be built at the list time.*the first pause \(9:00 AM CT\) began before the list time.*before any try/.test(x)).length, 1);
  assert.equal(m.ev("list_time_built").length, 0);
  // The hold stays until a later list: here the 9:00 pause's re-screen, once flat and paused.
  assert.deepEqual(m.ev("list_hold_cleared").map((l) => l.data?.by), ["rescreen"]);
  await run(m.r, "2026-11-02T15:05:15Z", "2026-11-02T15:20:00Z", 15_000);
  assert.equal(m.r.said("alerts").filter((x) => /could not be built at the list time/.test(x)).length, 1, "once");
});

test("round 2 (group 2 notes 2 and 3): the outcome write fails: the list is posted anyway; the hold clear fails: the alert carries the database error", async () => {
  const store = new FailPhase();
  store.failPhase = LIST_TIME_PHASE;
  const m = await morning({ store, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m.r, "2026-11-02T14:25:00Z", "2026-11-02T14:48:00Z");
  assert.equal(m.r.said("trading").filter((x) => /^\*\*Session 1 list \(8:45 AM CT\): 1 name\*\*/.test(x)).length, 1);
  assert.equal(m.r.said("alerts").filter((x) => /in force \(posted in trading\), but I could not record/.test(x)).length, 1);
  const s2 = new FailPhase();
  s2.failPhase = "listWritten";
  const m2 = await morning({ store: s2, result: () => ({ state: "ready", rounds: rounds({ WAA: 50 }) }) });
  await run(m2.r, "2026-11-02T14:25:00Z", "2026-11-02T14:48:00Z");
  assert.equal(m2.r.said("alerts").filter((x) => /could not clear the "list pending" hold\*\* \(the list pending hold could not be cleared: database down; 3 tries\)/.test(x)).length, 1);
});
