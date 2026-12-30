// Piece 5 (builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 4.3 and 6; Michael's answer 12): the pause lists from each
// pause window, only with the after-open list on. The hold written again at each pause, the list built at the pause from the window's reads,
// none or no list keeps the hold and empties the stream, and `go` is refused after an empty or failed pause list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { LIST_HOLD_PHASE, LIST_WRITTEN_PHASE, holdPhase, holdSession, listHoldOn, writtenPhase } from "../src/list-hold.ts";
import { OpenWatch, type OpenWatchResult } from "../src/after-open.ts";
import { PAUSE_LIST_LAST_READ_BEFORE_MS, goRefusedForNoList, pauseListMarkPhase, pauseListMarked, pauseWindow } from "../src/pause-list.ts";
import { rescreenPhase, rescreenValue, rescreenWords } from "../src/rescreen.ts";
import { TURN_DOWN_CONTROL, latestListBy, parseTurnDownState } from "../src/turn-down.ts";
import { readPause } from "../src/midday.ts";
import { PRESETS, type Round, type NameRead } from "../src/shadow-watch.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const W1 = z("16:15:00").getTime(); // the first pause (10:30 CT) less the conservative window of 15 minutes
const L1 = z("16:29:30").getTime(); // the window's last read, 30 s before the pause (item 2 of 2026-12-14, after the 12:30 review)
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });

// The morning: WAA up 2% from its open, so the 8:45 list is ["WAA"].
function morningRounds(): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 15_000) {
    const reads = new Map<string, NameRead>();
    reads.set("WAA", read({ p: 51, dayO: 50, tt: t, dayV: 100_000, dayVW: 50, mT: t - 30_000, mL: 50.5 }));
    for (const s of ["WAB", "WAC"]) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
// A window's reads: `up` names start at the given price and are 2% up from the second read on; `flat` names stay at 50.
function windowRounds(up: Record<string, number>, flat: string[] = [], o: { from?: number; failAt?: number[]; start?: number; last?: number } = {}): Round[] {
  const times: number[] = [];
  const last = o.last ?? L1;
  for (let t = o.from ?? o.start ?? W1; t < last; t += 15_000) times.push(t);
  times.push(last);
  return times.map((t, i) => {
    const reads = new Map<string, NameRead>();
    for (const [s, p0] of Object.entries(up)) reads.set(s, read({ p: i === 0 ? p0 : Math.round(p0 * 1.02 * 100) / 100, dayO: 40, tt: t, dayV: 100_000 + i * 1_000, dayVW: p0, mT: t - 30_000, mL: p0 * 1.005 }));
    for (const s of flat) reads.set(s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 }));
    return { at: t, ok: !(o.failAt ?? []).includes(i), reads };
  });
}
function fakeWatch(result: () => OpenWatchResult) {
  return { begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) };
}
const WATCH = ["WAA", "WAB", "WAC"];

async function day(o: { pause1?: () => OpenWatchResult; pause2?: () => OpenWatchResult; begins?: Array<{ n: number; start: string; end: string }>; dayOf?: string | null; noPauseWatch?: boolean; setSymbols?: boolean } = {}) {
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  let screenCalls = 0;
  const pw = (n: 1 | 2) => ({
    begin: (_d: string, _s: string[], start: Date, end: Date) => void o.begins?.push({ n, start: start.toISOString(), end: end.toISOString() }),
    onPass: () => undefined,
    result: n === 1 ? (o.pause1 ?? (() => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) as OpenWatchResult)) : (o.pause2 ?? (() => ({ state: "pending" }) as OpenWatchResult)),
    dayOf: () => (o.dayOf === undefined ? D : o.dayOf),
    causes: () => ({}),
  });
  const r = rig<FakeBroker, MemoryStore>({
    liveList: ["BBB", "CCC"],
    log: (level, event, data) => logs.push({ level, event, ...(data ? { data } : {}) }),
    liveListTime: 15,
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: fakeWatch(() => ({ state: "ready", rounds: morningRounds() })),
    ...(o.noPauseWatch ? {} : { pauseWatch: pw }),
    ...(o.setSymbols ? { streamSetSymbols: true } : {}),
    screen: async () => {
      screenCalls++;
      return { symbols: ["BBB", "CCC"], names: {} };
    },
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  return { r, logs, ev: (e: string) => logs.filter((l) => l.event === e), get: () => r.store.getDay(D), screens: () => screenCalls };
}
const pause = async (r: Awaited<ReturnType<typeof day>>["r"], times = ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15"]) => {
  for (const t of times) await r.at(t);
  await settle();
};

test("the pause list from the window: written, streamed, the pause's own hold written then cleared, posted; no daily-bar screen; its turn-down from the window's start prices", async () => {
  const m = await day();
  assert.deepEqual((await m.get())!.liveList, ["WAA"], "the 8:45 list");
  await pause(m.r);
  const d = (await m.get())!;
  assert.deepEqual(d.liveList, ["WAB"]);
  assert.deepEqual(m.r.streamSymbols.at(-1), ["WAB"]);
  assert.ok(d.phases[holdPhase(1)], "the hold written again for the pause");
  assert.match(String(d.phases[writtenPhase(1)]), /\|rescreen\|1$/, "and cleared by the pause list");
  assert.ok(!listHoldOn(d));
  assert.match(String(d.phases[rescreenPhase(1)]), /^done\|/);
  assert.equal(m.screens(), 0, "the daily-bar screen never runs in this mode");
  const td = parseTurnDownState(await m.r.store.getControl(TURN_DOWN_CONTROL(D)));
  assert.equal(td?.by, "pause1");
  assert.deepEqual(td?.list, ["WAB"]);
  assert.deepEqual(td?.refs, { WAB: 50 });
  assert.equal(td?.pct, PRESETS[0]!.downPct);
  assert.equal(m.r.said("trading").filter((t) => /^\*\*Session 2 list \(10:30 AM CT\): 1 name\*\*\nWAB \+2\.00\n1 in, 1 out · skipped: 2 not up enough\n`help list` explains the rule and the skips\.\nPaper trading only\.$/.test(t)).length, 1);
  assert.equal(m.ev("pause_list_built").length, 1);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  assert.ok(m.r.said("commands").some((t) => /^Resumed: the mid-day pause is over/.test(t)), "go works after a pause list");
});

test("no names qualify in the window: the hold stays, the stream ends and the day's list is emptied; one line to trading; `go` is refused with why and the pause stays on (answer 12)", async () => {
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({}, WATCH) }) });
  const before = m.r.streamSymbols.length;
  const stops = m.r.counts().streamStops;
  await pause(m.r);
  assert.ok(m.r.counts().streamStops > stops, "the stream ended");
  assert.equal((m.r.worker as unknown as { stream: unknown }).stream, null);
  const d = (await m.get())!;
  assert.deepEqual(d.liveList, []);
  assert.ok(listHoldOn(d), "the pause's hold stays on");
  assert.match(String(d.phases[rescreenPhase(1)]), /^none\|/);
  assert.equal(m.r.said("trading").filter((t) => /^\*\*No names qualify for the live list for session 2 at the mid-day pause \(10:30 AM CT\)\*\* \(up more than 1% over the last 15 minutes, held 5 minutes\)\nThe "list pending" hold stays and `go` is refused for this pause, so no entries until a list is built at 12:30 PM CT from the minutes before it and posted in trading; the pause stays on until you send `go`; `load afternoon` is still accepted until 1:30 PM CT\.\nSkipped: not up enough 3\./.test(t)).length, 1);
  assert.equal(m.r.said("alerts").filter((t) => /No live list for session 2/.test(t)).length, 0, "none is not an alert");
  await m.r.at("16:31:20");
  await settle();
  assert.equal(m.r.streamSymbols.length, before, "no stream started again on the old names");
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  // Michael's answer 4 of 2026-12-13 (evening): the 12:30 pause builds its own list; the go refusal says so.
  assert.ok(m.r.said("commands").some((t) => t === "**Refused** `go`: Not resumed: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on. A new list is tried at 12:30 PM CT from the minutes before it and posted in trading; send `go` once it is posted."), JSON.stringify(m.r.said("commands").slice(-2)));
  assert.equal((await readPause(m.r.store, D))?.on, true);
});

test("the window's reads stopped: no list at once (no retry can change them), one alert naming why; `go` refused", async () => {
  const m = await day({ pause1: () => ({ state: "failed", why: "the price reads stopped after 3 failed in a row", rounds: [], final: true }) });
  await pause(m.r);
  const d = (await m.get())!;
  assert.match(String(d.phases[rescreenPhase(1)]), /^nolist\|.*\|the price reads stopped after 3 failed in a row$/);
  assert.deepEqual(d.liveList, []);
  assert.ok(listHoldOn(d));
  assert.equal(m.r.said("alerts").filter((t) => /^\*\*No live list for session 2\*\* \(the list at the mid-day pause \(10:30 AM CT\)\): the price reads stopped after 3 failed in a row\. The "list pending" hold stays and `go` is refused for this pause, so no entries until a list is built at 12:30 PM CT from the minutes before it and posted in trading; the pause stays on until you send `go`; `load afternoon` is still accepted until 1:30 PM CT\. The stop flag is not touched\./.test(t)).length, 1);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  assert.ok(m.r.said("commands").some((t) => t === "**Refused** `go`: Not resumed: this session's live list could not be built (the price reads stopped after 3 failed in a row), so there is no list and nothing can be entered. The pause stays on. A new list is tried at 12:30 PM CT from the minutes before it and posted in trading; send `go` once it is posted."), JSON.stringify(m.r.said("commands").slice(-2)));
});

test("a restart inside the window (reads from 10:20 only): no start prices, so no list (fails closed), never 'none'", async () => {
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { from: z("16:20:00").getTime() }) }) });
  await pause(m.r);
  const d = (await m.get())!;
  assert.match(String(d.phases[rescreenPhase(1)]), /^nolist\|.*first price read failed or is missing/);
  assert.ok(listHoldOn(d));
});

// M9 (the tests-and-comments commit, Michael's answer 4 of 2026-12-14; group 1 round 1's note 1, accepted by his answer 1): the window's
// first read must come within one poll interval (15 s) of the window's start. A first read 15 to 30 s late loses that pause's list (fails
// toward no list), where with the old 30 s slot it would not have.
test("M9: the window's first read 15, 20 or 29 s late is no start prices, so no list (the 15 s slot); 5 s late still builds the list", async () => {
  for (const late of [15_000, 20_000, 29_000]) {
    const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { from: W1 + late }) }) });
    await pause(m.r);
    const d = (await m.get())!;
    assert.match(String(d.phases[rescreenPhase(1)]), /^nolist\|.*first price read failed or is missing/, `${late / 1000} s late`);
    assert.ok(listHoldOn(d));
  }
  const ok = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { from: W1 + 5_000 }) }) });
  await pause(ok.r);
  assert.match(String((await ok.get())!.phases[rescreenPhase(1)]), /^done\|.*\|1$/, "a first read 5 s late (a pass late on the 5 s grid)");
});

// Changed by Michael's decision 2 of 2026-12-14: failed reads in the hold time are missing reads, not failures. At 15 s reads (item 3 of
// 2026-12-14, after the 12:30 review) the hold time has 21 slots (rounds 38 to 58 of the window), 17 needed: one failed read (20 of 21) or four
// (17 of 21, exactly the 80%) still build the list; five (16 of 21) are too few. A failed first read is still no start prices.
test("a failed first read, or too few good reads in the hold time (under 80%): no list, never 'none'; one or two failed reads in it: the list is built", async () => {
  const a = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { failAt: [0] }) }) });
  await pause(a.r);
  assert.match(String((await a.get())!.phases[rescreenPhase(1)]), /^nolist\|.*first price read failed or is missing/);
  const b = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { failAt: [57] }) }) });
  await pause(b.r);
  assert.match(String((await b.get())!.phases[rescreenPhase(1)]), /^done\|.*\|1$/);
  const b2 = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { failAt: [54, 55, 56, 57] }) }) });
  await pause(b2.r);
  assert.match(String((await b2.get())!.phases[rescreenPhase(1)]), /^done\|.*\|1$/, "17 of 21: exactly the 80%");
  const c = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { failAt: [52, 53, 54, 55, 56] }) }) });
  await pause(c.r);
  assert.match(String((await c.get())!.phases[rescreenPhase(1)]), /^nolist\|.*\|only 16 of 21 price reads due in the last 5 minutes of the window were good \(17 needed\), so the 5-minute hold could not be checked$/);
});

test("the reads still running at the pause: tried again 30 s, then 60 s later (at most 3 tries); still running: no list, with the tries counted", async () => {
  let calls = 0;
  const m = await day({ pause1: () => (calls++ < 1 ? { state: "pending" } : { state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) });
  await pause(m.r, ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15", "16:31:20", "16:31:30", "16:31:40", "16:31:50"]);
  assert.deepEqual(m.ev("rescreen_failed").map((l) => l.data?.final), [false]);
  assert.deepEqual((await m.get())!.liveList, ["WAB"], "the second try built it");
  const n = await day({ pause1: () => ({ state: "pending" }) });
  const times: string[] = [];
  for (let t = Date.parse("2026-11-02T16:30:00Z"); t <= Date.parse("2026-11-02T16:34:00Z"); t += 5_000) times.push(new Date(t).toISOString().slice(11, 19));
  await pause(n.r, times);
  const tries = n.ev("rescreen_failed");
  assert.equal(tries.length, 3);
  assert.match(String((await n.get())!.phases[rescreenPhase(1)]), /^nolist\|.*\|the window's price reads were still running; 3 tries$/);
  assert.equal(n.r.said("alerts").filter((t) => /No live list for session 2/.test(t)).length, 1);
});

test("without the pause watches (and always with the list time off) the pause keeps today's daily-bar re-screen", async () => {
  const m = await day({ noPauseWatch: true });
  await pause(m.r);
  assert.equal(m.screens(), 1);
  assert.deepEqual((await m.get())!.liveList, ["BBB", "CCC"]);
  assert.equal((await m.get())!.phases[holdPhase(1)], undefined, "no pause hold");
});

test("the window's reads: begun for the first pause from 10:15:00 to 10:29:30 (30 s before the pause), not before; the real watch's last read at 10:29:30 and none started after 10:29:35 (item 2 of 2026-12-14)", async () => {
  const begins: Array<{ n: number; start: string; end: string }> = [];
  const m = await day({ begins });
  for (let t = Date.parse("2026-11-02T16:10:00Z"); t <= Date.parse("2026-11-02T16:29:55Z"); t += 5_000) await m.r.at(new Date(t).toISOString());
  const p1 = begins.filter((b) => b.n === 1);
  assert.ok(p1.length > 0);
  assert.ok(p1.every((b) => b.start === "2026-11-02T16:15:00.000Z" && b.end === "2026-11-02T16:29:30.000Z"));
  // The real watch on that window.
  let now = W1 - 60_000;
  const calls: number[] = [];
  const ow = new OpenWatch({ now: () => new Date(now), log: () => undefined, busy: () => false, snapshots: async (s) => {
    calls.push(now);
    return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 1000, vw: 50 } }])), rateRemaining: 190 };
  } });
  const win = pauseWindow(new Date(z("16:30:00").getTime()), PRESETS[0]!);
  assert.equal(win.listAtMs, L1);
  assert.equal(PAUSE_LIST_LAST_READ_BEFORE_MS, 30_000);
  ow.begin(D, WATCH, new Date(win.startMs), new Date(win.listAtMs));
  while (now <= z("16:30:00").getTime()) {
    ow.onPass();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    now += 5_000;
  }
  const times = [...new Set(calls)];
  assert.equal(times[0], W1);
  assert.equal(times.at(-1), L1);
  assert.ok(times.every((t) => t <= z("16:29:35").getTime()));
  assert.equal(times.length, 59); // 0 to 870 s every 15 s
  assert.equal(ow.result().state, "ready");
});

// M11 (the tests-and-comments commit, Michael's answer 4 of 2026-12-14; group 1 round 1's note 3, with its probe P1): the worker's own
// pause-pass bound, with a fake watch so OpenWatch's own bound (pinned in timing-guards-2026-12-14.test.ts as M8) cannot hide it. A pass 7 s
// after the window's last read is due (23 s before the pause) neither begins the window nor calls its onPass; exactly 5 s after still does.
test("M11 (probe P1): the worker's pause pass 7 s late at the window's last read does not reach the watch; 5 s late still does", async () => {
  const run = async (last: string) => {
    const begins: Array<{ n: number; start: string; end: string }> = [];
    const m = await day({ begins });
    for (let t = Date.parse("2026-11-02T16:28:00Z"); t <= L1; t += 5_000) await m.r.at(new Date(t).toISOString());
    const before = begins.filter((b) => b.n === 1).length;
    assert.ok(before > 0, "the window was begun on time");
    await m.r.at(last);
    return begins.filter((b) => b.n === 1).length - before;
  };
  assert.equal(await run("16:29:37"), 0, "no pass into the watch 23 s before the pause");
  assert.equal(await run("16:29:35"), 1, "a pass exactly 25 s before the pause still reaches it");
});

test("the hold per session: the latest session's hold counts; a written list clears only its own session's", () => {
  const p = (o: Record<string, string>) => ({ phases: o });
  assert.equal(holdSession(p({})), null);
  assert.equal(listHoldOn(p({})), false);
  assert.equal(listHoldOn(p({ [LIST_HOLD_PHASE]: "x" })), true);
  assert.equal(listHoldOn(p({ [LIST_HOLD_PHASE]: "x", [LIST_WRITTEN_PHASE]: "y" })), false);
  assert.equal(listHoldOn(p({ [LIST_HOLD_PHASE]: "x", [LIST_WRITTEN_PHASE]: "y", listHold1: "z" })), true, "the pause's hold");
  assert.equal(listHoldOn(p({ [LIST_HOLD_PHASE]: "x", listHold1: "z", listWritten1: "w" })), false, "the pause's list clears it even after a failed morning");
  assert.equal(listHoldOn(p({ [LIST_HOLD_PHASE]: "x", listHold1: "z", listWritten1: "w", listHold2: "v" })), true);
  assert.equal(holdSession(p({ listHold2: "v" })), 2);
  assert.equal(holdPhase(0), LIST_HOLD_PHASE);
  assert.equal(writtenPhase(0), LIST_WRITTEN_PHASE);
  // clearListHold writes the current session's phase.
  assert.match(src("src/worker.ts"), /const w = await setPhase\(this\.d\.store, date, writtenPhase\(session \?\? holdSession\(day\) \?\? 0\), listWrittenValue\(this\.d\.now\(\), by, names\)\);/);
});

test("structure: the pause hold is written before each pause's flat mark (before `go` can be accepted); the pause list replaces the daily-bar screen only in pause-list mode", () => {
  const w = src("src/worker.ts");
  for (const [n, phase] of [[1, `MIDDAY_PHASE, { middayFlat: "yes" }`], [2, `MIDDAY2_PHASE, { midday2Flat: "yes" }`]] as const) {
    const h = w.indexOf(`await this.writePauseHold(date, ${n});`);
    const f = w.indexOf(phase);
    assert.ok(h > 0 && f > h && f - h < 300, `pause ${n}`);
  }
  assert.match(w, /this\.background\("rescreen", \(\) => \(this\.pauseListMode\(day\) \? this\.pauseListPhase\(date, n, state, heldBy\) : this\.rescreenPhase\(date, n, state\)\)\);/);
  assert.match(w, /return this\.listMode\(day\) && Boolean\(this\.d\.pauseWatch\);/);
  assert.match(src("src/main.ts"), /pauseWatch: \(n: 1 \| 2\) => pauseWatches\[n - 1\]!/);
});

test("words and helpers: the two new outcomes, the go refusal, the list in force after a restart", () => {
  const at = new Date("2026-11-02T16:31:00Z");
  assert.equal(rescreenWords(rescreenValue("none", at, "0")), "found no qualifying names at 10:31 AM CT, so the session had no live list");
  assert.equal(rescreenWords(rescreenValue("nolist", at, "no price reads ran in the window")), "could not give the session a list at 10:31 AM CT (no price reads ran in the window), so it had no live list");
  assert.equal(goRefusedForNoList(rescreenValue("done", at, "3")), null);
  assert.equal(goRefusedForNoList(rescreenValue("failed", at, "x")), null, "today's re-screen failure keeps the list, so go works");
  assert.equal(goRefusedForNoList(undefined), null);
  assert.match(goRefusedForNoList(rescreenValue("nolist", at, "why"))!, /could not be built \(why\)/);
  const ph = (o: Record<string, string>) => ({ phases: o });
  assert.equal(latestListBy(ph({}), false), "list_time");
  assert.equal(latestListBy(ph({ rescreen1: "done|x|3" }), false), "pause1");
  assert.equal(latestListBy(ph({ rescreen1: "done|x|3", rescreen2: "done|y|2" }), false), "pause2");
  assert.equal(latestListBy(ph({ rescreen1: "nolist|x|y" }), false), "list_time");
  assert.equal(latestListBy(ph({ rescreen1: "done|x|3" }), true), null);
  assert.equal(parseTurnDownState({ by: "pause2", list: ["A"], refs: { A: 1 }, turned: {}, pct: 0.5, writtenAt: "t" })?.by, "pause2");
  assert.equal(parseTurnDownState({ by: "pause3", list: ["A"], refs: {}, turned: {}, pct: 0.5, writtenAt: "t" }), null);
  for (const e of ["pause_list_built", "pause_list_none", "pause_list_failed"]) assert.ok(STORED_INFO_EVENTS.has(e), e);
});

test("a restart after the pause list: the stored pause1 turn-down is put back (and the morning's never is)", async () => {
  const m = await day();
  await pause(m.r);
  const store = m.r.store;
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["BBB"], liveListTime: 15, watchSet: async () => { throw new Error("not again"); }, openWatch: fakeWatch(() => ({ state: "pending" })), pauseWatch: () => fakeWatch(() => ({ state: "pending" })) });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("16:40:00");
  await r2.at("16:40:05");
  await settle();
  const w = r2.worker as unknown as { turnDownState: { state: { by: string } | null } | null };
  assert.equal(w.turnDownState?.state?.by, "pause1");
});

test("the second pause: its own hold written and cleared by its own list from its window (12:15 to 12:29:30); the first pause's turn-down ends", async () => {
  const W2 = z("18:15:00").getTime();
  const L2 = z("18:29:30").getTime();
  const m = await day({ pause2: () => ({ state: "ready", rounds: windowRounds({ WAC: 40 }, ["WAA", "WAB"], { start: W2, last: L2 }) }) });
  await pause(m.r);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  for (const x of ["18:30:00", "18:30:30", "18:31:05", "18:31:10", "18:31:15"]) await m.r.at(x);
  await settle();
  const d = (await m.get())!;
  assert.deepEqual(d.liveList, ["WAC"]);
  assert.ok(d.phases[holdPhase(2)] && d.phases[writtenPhase(2)]);
  assert.ok(!listHoldOn(d));
  assert.match(String(d.phases[rescreenPhase(2)]), /^done\|/);
  const td = parseTurnDownState(await m.r.store.getControl(TURN_DOWN_CONTROL(D)));
  assert.equal(td?.by, "pause2");
  assert.deepEqual(td?.refs, { WAC: 40 });
  assert.ok(m.r.said("trading").some((x) => /^\*\*Session 3 list \(12:30 PM CT\): 1 name\*\*\nWAC \+/.test(x)));
});

test("a pause list name that falls more than Y below the window's start price turns down (one row), from the pause list's own references", async () => {
  const m = await day();
  await pause(m.r);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  await m.r.ramp("WAB", [50, 49.8, 49.7, 49.6], "16:33:00");
  await settle();
  const rows = m.ev("turned_down");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.data?.symbol, "WAB");
  assert.equal(rows[0]!.data?.ref, 50);
});

test("the pause ended before its list was built (a try still running, then trading resumed): the session has no list; the stream ends and the day's list is emptied; the hold stays", async () => {
  let calls = 0;
  const m = await day({ pause1: () => (calls++ < 1 ? { state: "pending" } : { state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) });
  // Pass by pass until the first try has found the reads still running (its next try is 30 s later).
  for (let x = z("16:30:00").getTime(); x <= z("16:31:00").getTime() && m.ev("rescreen_failed").length === 0; x += 5_000) {
    await m.r.at(new Date(x).toISOString());
    await settle();
  }
  assert.equal(m.ev("rescreen_failed").length, 1, "the first try found the reads still running");
  const { updatePause } = await import("../src/midday.ts");
  await updatePause(m.r.store, D, { on: false, resumedAt: "2026-11-02T16:30:40Z", resumedBy: "deploy" });
  await pause(m.r, ["16:31:15", "16:31:40", "16:31:50", "16:32:30"]);
  const d = (await m.get())!;
  assert.deepEqual(d.liveList, []);
  assert.ok(listHoldOn(d));
  assert.match(String(d.phases[rescreenPhase(1)]), /^skipped\|.*\|failed once, then trading resumed before the next try/);
  assert.equal(m.ev("pause_list_built").length, 0);
});

test("a stream that switches its names in place is switched to the pause list", async () => {
  const m = await day({ setSymbols: true });
  await pause(m.r);
  assert.deepEqual(m.r.setSymbolsCalls.at(-1), ["WAB"]);
});

test("the second window is read once trading resumed after the first pause, or while the first pause stays on, after an empty first list (answer 4) or with its list waiting for `go` (entry 245)", async () => {
  // Michael's answer 4 of 2026-12-13 (evening) changes the reading "window 2 is read only once trading resumed after the first pause".
  const held: Array<{ n: number; start: string; end: string }> = [];
  const a = await day({ begins: held, pause1: () => ({ state: "ready", rounds: windowRounds({}, WATCH) }) });
  await pause(a.r);
  for (let x = Date.parse("2026-11-02T18:14:00Z"); x <= Date.parse("2026-11-02T18:29:55Z"); x += 15_000) await a.r.at(new Date(x).toISOString());
  const h2 = held.filter((b) => b.n === 2);
  assert.ok(h2.length > 0 && h2.every((x) => x.start === "2026-11-02T18:15:00.000Z" && x.end === "2026-11-02T18:29:30.000Z"), "still paused after an empty first list: the second window is read for the 12:30 list");
  // Still paused after a written first list (no go yet): read too since Michael's item 1 of 2026-12-30 (entry 245; before it, no reads), so a
  // `go` before 12:30 finds them. What follows with no `go` by 12:30 (no list) is in list-reads-during-pause-2026-12-30.test.ts.
  const none: Array<{ n: number; start: string; end: string }> = [];
  const c = await day({ begins: none });
  await pause(c.r);
  for (let x = Date.parse("2026-11-02T18:14:00Z"); x <= Date.parse("2026-11-02T18:29:55Z"); x += 15_000) await c.r.at(new Date(x).toISOString());
  const w2 = none.filter((b) => b.n === 2);
  assert.ok(w2.length > 0 && w2.every((x) => x.start === "2026-11-02T18:15:00.000Z" && x.end === "2026-11-02T18:29:30.000Z"), "paused after a written first list, waiting for `go`: the same window is read");
  const some: Array<{ n: number; start: string; end: string }> = [];
  const b = await day({ begins: some });
  await pause(b.r);
  b.r.ownerSays("go", "16:32:00");
  await b.r.at("16:32:05");
  for (let x = Date.parse("2026-11-02T18:14:00Z"); x <= Date.parse("2026-11-02T18:29:55Z"); x += 15_000) await b.r.at(new Date(x).toISOString());
  const p2 = some.filter((x) => x.n === 2);
  assert.ok(p2.length > 0 && p2.every((x) => x.start === "2026-11-02T18:15:00.000Z" && x.end === "2026-11-02T18:29:30.000Z"));
});

test("after an afternoon load window started: no window reads and no pause hold (today's rule: the later pause is not held)", async () => {
  const begins: Array<{ n: number; start: string; end: string }> = [];
  const m = await day({ begins });
  const { setPhase } = await import("../src/store.ts");
  await setPhase(m.r.store, D, "loadAfternoon", "2026-11-02T15:40:00.000Z");
  for (let x = Date.parse("2026-11-02T16:14:00Z"); x <= Date.parse("2026-11-02T16:29:55Z"); x += 15_000) await m.r.at(new Date(x).toISOString());
  assert.equal(begins.length, 0);
  const w = m.r.worker as unknown as { writePauseHold: (d: string, n: 1 | 2) => Promise<boolean> };
  assert.equal(await w.writePauseHold(D, 2), true);
  assert.equal((await m.get())!.phases[holdPhase(2)], undefined);
});

// Points (a) to (e), before review.
test("(a) no list at the second pause: no entries for the rest of the day, the afternoon window still named; never 'a later list'", async () => {
  const W2 = z("18:15:00").getTime();
  const L2 = z("18:29:30").getTime();
  const m = await day({ pause2: () => ({ state: "ready", rounds: windowRounds({}, WATCH, { start: W2, last: L2 }) }) });
  await pause(m.r);
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  for (const x of ["18:30:00", "18:30:30", "18:31:05", "18:31:10", "18:31:15"]) await m.r.at(x);
  await settle();
  assert.equal(m.r.said("trading").filter((x) => /^\*\*No names qualify for the live list for session 3 at the second mid-day pause \(12:30 PM CT\)\*\* .*\nThe "list pending" hold stays and `go` is refused for this pause, so no entries for the rest of the day; `load afternoon` is still accepted until 1:30 PM CT\./s.test(x)).length, 1);
  assert.ok(!m.r.said("trading").some((x) => /a later list/.test(x)));
});

async function flatAtPause(m: Awaited<ReturnType<typeof day>>) {
  for (let x = z("16:30:00").getTime(); x <= z("16:30:20").getTime(); x += 5_000) {
    await m.r.at(new Date(x).toISOString());
    await settle();
  }
  assert.ok((await m.get())!.phases.midday, "flat at the pause");
}

test("(b), answer 4: a `go` before the pause list is written is refused with a line saying the list isn't ready yet; the pause stays on", async () => {
  // Michael's answer 4 of 2026-12-13 (evening): "A go sent before a pause list is written is refused, with a Discord line saying the list
  // isn't ready yet." (Replaces point (b), which accepted it.)
  const m = await day({ pause1: () => ({ state: "pending" }) });
  await flatAtPause(m);
  m.r.ownerSays("go", "16:30:25");
  await m.r.at("16:30:30");
  await settle();
  assert.ok(m.r.said("commands").some((x) => x === "**Refused** `go`: Not resumed: the live list for after the mid-day pause isn't ready yet (it is built from the minutes before the pause once the close-out is flat, and posted in trading). The pause stays on; send `go` once the list is posted."), JSON.stringify(m.r.said("commands").slice(-2)));
  assert.equal((await readPause(m.r.store, D))?.on, true, "the pause stays on");
  assert.ok(listHoldOn(await m.get()), "the hold stays");
  assert.ok(!m.r.said("commands").some((x) => /^Resumed:/.test(x)));
});

test("(c) the pause ended before its list was written (a deploy, not `go`) with the hold not written at the flat mark: the hold is written then and the morning list ends", async () => {
  // Point (c) cannot be reached through `go` any more (answer 4: `go` is refused until the list is written); the path is any other end of
  // the pause, here the record a deploy writes.
  const m = await day({ pause1: () => ({ state: "pending" }) });
  await flatAtPause(m);
  const d0 = (await m.get())!;
  const ph = { ...d0.phases };
  delete ph[holdPhase(1)];
  await m.r.store.updateDay(D, { phases: ph });
  assert.ok(!listHoldOn(await m.get()), "the morning hold was cleared at 8:45");
  const { updatePause } = await import("../src/midday.ts");
  await updatePause(m.r.store, D, { on: false, resumedAt: z("16:30:25").toISOString(), resumedBy: "deploy" }, 1);
  await pause(m.r, ["16:30:30", "16:30:35", "16:30:40", "16:31:10"]);
  const d = (await m.get())!;
  assert.ok(d.phases[holdPhase(1)], "the pause hold written once the pause had ended");
  assert.ok(listHoldOn(d));
  assert.deepEqual(d.liveList, []);
});

test("(d) the pause list written, then a restart before its outcome: the written list is finished (switched in, hold cleared, its turned names kept), never rebuilt", async () => {
  const m = await day();
  await pause(m.r);
  const store = m.r.store;
  const d0 = (await store.getDay(D))!;
  assert.deepEqual(pauseListMarked(d0, 1), ["WAB"], "the mark holds the written list");
  // The state at the crash: the list and its mark written, WAB turned, the hold still on, no outcome.
  const ph = { ...d0.phases };
  delete ph[writtenPhase(1)];
  delete ph[rescreenPhase(1)];
  await store.updateDay(D, { phases: ph });
  const td = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
  await store.setControl(TURN_DOWN_CONTROL(D), { ...td, turned: { WAB: "2026-11-02T16:30:50.000Z" } });
  assert.ok(listHoldOn(await store.getDay(D)));
  const logs: string[] = [];
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["BBB"], liveListTime: 15, log: (_l, e) => void logs.push(e), watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }), openWatch: fakeWatch(() => ({ state: "pending" })), pauseWatch: () => ({ ...fakeWatch(() => ({ state: "pending" })), dayOf: () => null }) });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const x of ["16:31:30", "16:31:35", "16:31:40", "16:32:10"]) await r2.at(x);
  await settle();
  const d = (await store.getDay(D))!;
  assert.deepEqual(d.liveList, ["WAB"], "the written list kept");
  assert.match(String(d.phases[rescreenPhase(1)]), /^done\|/);
  assert.ok(!listHoldOn(d));
  assert.ok(!logs.includes("pause_list_built") && !logs.includes("pause_list_failed"), "never built again, never 'no list'");
  const w = r2.worker as unknown as { turnDownState: { state: { by: string; turned: Record<string, unknown> } | null } | null };
  assert.equal(w.turnDownState?.state?.by, "pause1");
  assert.ok(w.turnDownState?.state?.turned.WAB, "its turned name kept");
  assert.ok(r2.said("trading").some((x) => /^\*\*Session 2 list \(10:30 AM CT\): 1 name\*\*\nWAB\nIts switch was interrupted/.test(x)));
});

test("(d) the mark: written before the list; parsed only when every name is well formed", () => {
  const w = src("src/worker.ts");
  const i = w.indexOf("await setPhase(this.d.store, date, pauseListMarkPhase(n)");
  const j = w.indexOf("const updated = await this.d.store.updateDay(date, { liveList: list });", i);
  assert.ok(i > 0 && j > i, "the mark before the list write");
  assert.equal(pauseListMarkPhase(2), "pauseList2");
  assert.deepEqual(pauseListMarked({ phases: { pauseList1: "2026-11-02T16:30:05.000Z|WAB,BRK.B" } }, 1), ["WAB", "BRK.B"]);
  assert.equal(pauseListMarked({ phases: { pauseList1: "2026-11-02T16:30:05.000Z|WAB,bad name" } }, 1), null);
  assert.equal(pauseListMarked({ phases: { pauseList1: "2026-11-02T16:30:05.000Z|" } }, 1), null);
  assert.equal(pauseListMarked({ phases: {} }, 1), null);
});

test("(e) the pause switch starts a fresh strategy, as today's re-screen (no prices carried across the pause)", () => {
  const w = src("src/worker.ts");
  const a = w.indexOf("  private switchPauseList(");
  const b = w.indexOf("  private endStream(): void {", a);
  assert.ok(a > 0 && b > a);
  assert.ok(!w.slice(a, b).includes("carryPricesFrom"));
  const p = w.indexOf("  private async pauseListPhase(");
  const q = w.indexOf("  private switchPauseList(", p);
  assert.ok(!w.slice(p, q).includes("carryPricesFrom"));
});

test("(d) a crash between the mark and the list write: the marked list is written on the later try, then switched in", async () => {
  const m = await day();
  await pause(m.r);
  const store = m.r.store;
  const d0 = (await store.getDay(D))!;
  const ph = { ...d0.phases };
  delete ph[writtenPhase(1)];
  delete ph[rescreenPhase(1)];
  await store.updateDay(D, { phases: ph, liveList: ["WAA"] });
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["BBB"], liveListTime: 15, watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 700 }), openWatch: fakeWatch(() => ({ state: "pending" })), pauseWatch: () => ({ ...fakeWatch(() => ({ state: "pending" })), dayOf: () => null }) });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const x of ["16:31:30", "16:31:35", "16:31:40", "16:32:10"]) await r2.at(x);
  await settle();
  const d = (await store.getDay(D))!;
  assert.deepEqual(d.liveList, ["WAB"]);
  assert.match(String(d.phases[rescreenPhase(1)]), /^done\|/);
  assert.ok(!listHoldOn(d));
});

// ---------------- Michael's answer 4 of 2026-12-13 (evening) ----------------
// "after an empty or failed 10:30 list, the 12:30 pause builds its own list, but it never ends the pause by itself: post the list and wait for
// my go, as every pause does today. A go sent before a pause list is written is refused, with a Discord line saying the list isn't ready yet."
const W2 = z("18:15:00").getTime();
const L2 = z("18:29:30").getTime();
const AT2 = ["18:30:00", "18:30:05", "18:30:10", "18:30:15", "18:30:20", "18:30:40"];

test("answer 4: an empty 10:30 list, then at 12:30 a list from the second window, posted with the pause still on; `go` then resumes; no second close-out follows", async () => {
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({}, WATCH) }), pause2: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { start: W2, last: L2 }) }) });
  await pause(m.r);
  assert.match(String((await m.get())!.phases[rescreenPhase(1)]), /^none\|/);
  for (const t of AT2) { await m.r.at(t); await settle(); }
  const d = (await m.get())!;
  assert.equal((await readPause(m.r.store, D))?.on, true, "the mid-day pause is still on: the list never ends it");
  assert.deepEqual(d.liveList, ["WAB"]);
  assert.match(String(d.phases[rescreenPhase(2)]), /^done\|/);
  assert.ok(!listHoldOn(d), "the list cleared its hold");
  assert.ok(d.phases.midday2Skipped, "the second pause's own close-out recorded as not running (the first pause was still on)");
  assert.equal(d.phases.midday2, undefined);
  const post = m.r.said("trading").filter((t) => /^\*\*List for the session after the mid-day pause \(12:30 PM CT\): 1 name\*\*\n/.test(t));
  assert.equal(post.length, 1, JSON.stringify(m.r.said("trading").slice(-2)));
  assert.match(post[0]!, /\nThe mid-day pause is still on: trading starts on this list when you send `go`, or after a mid-day deploy before 1:30 PM CT \(unless `hold` is set or a stop is on\)\.\n`help list` explains the rule and the skips\.\nPaper trading only\.$/);
  const n = m.r.said("commands").length;
  m.r.ownerSays("go", "18:35:00");
  await m.r.at("18:35:05");
  await settle();
  assert.ok(m.r.said("commands").slice(n).some((t) => t === "Resumed: the mid-day pause is over. Same limits as this morning; the loss stop counts from the open."), JSON.stringify(m.r.said("commands").slice(n)));
  assert.equal((await readPause(m.r.store, D))?.on, false);
  for (const t of ["18:35:30", "18:40:00", "18:45:00"]) { await m.r.at(t); await settle(); }
  const d2 = (await m.get())!;
  assert.equal(d2.phases.midday2, undefined, "no second close-out after the go");
  assert.deepEqual(d2.liveList, ["WAB"]);
});

test("answer 4: a `go` at 12:30 before the 12:30 list is written is refused with the list-not-ready line; a `go` before 12:30 names the 12:30 list", async () => {
  let ready = false;
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({}, WATCH) }), pause2: () => (ready ? { state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { start: W2, last: L2 }) } : { state: "pending" }) });
  await pause(m.r);
  m.r.ownerSays("go", "17:00:00");
  await m.r.at("17:00:05");
  await settle();
  assert.ok(m.r.said("commands").some((t) => t === "**Refused** `go`: Not resumed: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on. A new list is tried at 12:30 PM CT from the minutes before it and posted in trading; send `go` once it is posted."));
  await m.r.at("18:30:00");
  await settle();
  const n = m.r.said("commands").length;
  m.r.ownerSays("go", "18:30:02");
  await m.r.at("18:30:03");
  await settle();
  assert.ok(m.r.said("commands").slice(n).some((t) => t === "**Refused** `go`: Not resumed: the live list built at the second pause's time isn't ready yet (it is built from the minutes before that time, and posted in trading). The pause stays on; send `go` once the list is posted."), JSON.stringify(m.r.said("commands").slice(n)));
  assert.equal((await readPause(m.r.store, D))?.on, true);
  ready = true;
  for (const t of ["18:30:35", "18:31:35", "18:32:00"]) { await m.r.at(t); await settle(); }
  assert.match(String((await m.get())!.phases[rescreenPhase(2)]), /^done\|/);
  assert.equal((await readPause(m.r.store, D))?.on, true, "still on until go");
});

test("answer 4: an empty 12:30 list too: no entries for the rest of the day; `go` refused with no later list named", async () => {
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({}, WATCH) }), pause2: () => ({ state: "ready", rounds: windowRounds({}, WATCH, { start: W2, last: L2 }) }) });
  await pause(m.r);
  for (const t of AT2) { await m.r.at(t); await settle(); }
  const d = (await m.get())!;
  assert.match(String(d.phases[rescreenPhase(2)]), /^none\|/);
  assert.ok(listHoldOn(d));
  assert.equal(m.r.said("trading").filter((t) => /^\*\*No names qualify for the live list for the session after the mid-day pause at the second pause's time \(12:30 PM CT\)\*\* .*so no entries for the rest of the day; `load afternoon` is still accepted until 1:30 PM CT\./s.test(t)).length, 1, JSON.stringify(m.r.said("trading").slice(-1)));
  const n = m.r.said("commands").length;
  m.r.ownerSays("go", "18:35:00");
  await m.r.at("18:35:05");
  await settle();
  assert.ok(m.r.said("commands").slice(n).some((t) => t === "**Refused** `go`: Not resumed: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on."), JSON.stringify(m.r.said("commands").slice(n)));
  m.r.ownerSays("status", "18:36:00");
  await m.r.at("18:36:05");
  assert.match(m.r.said("commands").at(-1) ?? "", /List hold: on, entries refused: no names qualified for the live list at the second pause's time \(for the rest of today\)/);
});

test("answer 4, the hold follows the session: a written 10:30 list after an empty 8:45 list leaves no hold words in go, resume or status", async () => {
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) });
  // An empty 8:45 list: rewrite the morning's outcome as none, its hold on (the day helper's morning list was WAA).
  const d0 = (await m.get())!;
  const ph: Record<string, string> = { ...d0.phases, listTime: `${z("14:45:05").toISOString()}|none|0` };
  delete ph.listWritten;
  await m.r.store.updateDay(D, { phases: ph, liveList: [] });
  await pause(m.r);
  const d = (await m.get())!;
  assert.ok(d.phases[writtenPhase(1)] && !listHoldOn(d), "the 10:30 list cleared its session's hold");
  m.r.ownerSays("status", "16:31:30");
  await m.r.at("16:31:35");
  assert.doesNotMatch(m.r.said("commands").at(-1) ?? "", /List hold/);
  const n = m.r.said("commands").length;
  m.r.ownerSays("go", "16:32:00");
  await m.r.at("16:32:05");
  await settle();
  assert.ok(m.r.said("commands").slice(n).some((t) => /^Resumed: the mid-day pause is over/.test(t)), JSON.stringify(m.r.said("commands").slice(n)));
  m.r.ownerSays("stop", "16:33:00");
  await m.r.at("16:33:05");
  m.r.ownerSays("resume", "16:33:10");
  await m.r.at("16:33:15");
  assert.ok(m.r.said("commands").some((t) => t === "Stop cleared. Entries resume now under today's approved limits."));
});

test("with the list time off, `go` is exactly as in v66", async () => {
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB", "CCC"] });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of ["14:45:00", "16:30:00", "16:30:05", "16:30:40", "16:31:10"]) { await r.at(t); await settle(); }
  const n = r.said("commands").length;
  r.ownerSays("go", "16:30:15");
  await r.at("16:30:20");
  await settle();
  assert.deepEqual(r.said("commands").slice(n).filter((t) => /mid-day pause|Not resumed/.test(t)), ["Resumed: the mid-day pause is over. Same limits as this morning; the loss stop counts from the open."]);
});

test("answer 4's list is only for a first pause still on: once it ended (a deploy) before 12:30, the second pause's own list is never marked skipped by it", async () => {
  const m = await day({ pause1: () => ({ state: "ready", rounds: windowRounds({}, WATCH) }), pause2: () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { start: W2, last: L2 }) }) });
  await pause(m.r);
  const { updatePause } = await import("../src/midday.ts");
  await updatePause(m.r.store, D, { on: false, resumedAt: z("17:00:00").toISOString(), resumedBy: "deploy" }, 1);
  for (const t of ["17:00:05", "18:29:55", ...AT2, "18:31:00", "18:31:30"]) { await m.r.at(t); await settle(); }
  const d = (await m.get())!;
  assert.doesNotMatch(String(d.phases[rescreenPhase(2)] ?? ""), /^skipped\|/, String(d.phases[rescreenPhase(2)]));
  assert.ok(!m.r.said("trading").some((t) => /List for the session after the mid-day pause/.test(t)), "never the held list once pause 1 ended");
});

test("with the list time off, `go` at the flat mark before the daily-bar re-screen's outcome resumes, as in v66 (even with every watch given)", async () => {
  // Every watch is given, so only the list time's own check keeps `go` as in v66 (main.ts gives none with the setting off: a second guard).
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB", "CCC"], watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 700 }), openWatch: fakeWatch(() => ({ state: "pending" })), pauseWatch: () => ({ ...fakeWatch(() => ({ state: "pending" })), dayOf: () => null }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of ["14:45:00", "16:30:00", "16:30:05", "16:30:10"]) { await r.at(t); await settle(); }
  const d0 = (await r.store.getDay(D))!;
  assert.ok(d0.phases.midday, "flat at the pause");
  const ph = { ...d0.phases };
  delete ph[rescreenPhase(1)];
  await r.store.updateDay(D, { phases: ph });
  const n = r.said("commands").length;
  r.ownerSays("go", "16:30:12");
  await r.at("16:30:13");
  await settle();
  assert.deepEqual(r.said("commands").slice(n).filter((t) => /mid-day pause|Not resumed/.test(t)), ["Resumed: the mid-day pause is over. Same limits as this morning; the loss stop counts from the open."]);
});
