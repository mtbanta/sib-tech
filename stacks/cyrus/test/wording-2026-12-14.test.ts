// Michael's decision 1 of 2026-12-14 (about 12:30 AM CT): the wording items listed under "Piece 5 group 2 round 5 (of 6): PASS", wording and
// messages only, no change to what the code decides. Pins for each item. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { flatNextLine, heldDeployUntil, heldLine } from "../src/pause-list.ts";
import { firstEntryStatus } from "../src/commands.ts";
import { firstEntryClause, laterListWritten } from "../src/first-entry.ts";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { readPause, readPause2 } from "../src/midday.ts";
import { LIST_TIME_PHASE, type OpenWatchResult } from "../src/after-open.ts";
import { LIST_HOLD_PHASE, LIST_TIME_MARK_PHASE, LIST_WRITTEN_PHASE, listHoldState, listStepWords } from "../src/list-hold.ts";
import { type Round, type NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const W1 = z("16:15:00").getTime();
const L1 = z("16:29:30").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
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
function windowRounds(up: Record<string, number>, flat: string[]): Round[] {
  const times: number[] = [];
  for (let t = W1; t < L1; t += 15_000) times.push(t);
  times.push(L1);
  return times.map((t, i) => {
    const reads = new Map<string, NameRead>();
    for (const [s, p0] of Object.entries(up)) reads.set(s, read({ p: i === 0 ? p0 : Math.round(p0 * 1.02 * 100) / 100, dayO: 40, tt: t, dayV: 100_000 + i * 1_000, dayVW: p0, mT: t - 30_000, mL: p0 * 1.005 }));
    for (const s of flat) reads.set(s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 }));
    return { at: t, ok: true, reads };
  });
}
const WATCH = ["WAA", "WAB", "WAC"];
const EMPTY1 = () => ({ state: "ready", rounds: windowRounds({}, WATCH) }) as OpenWatchResult;
const FULL1 = () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) as OpenWatchResult;
const PENDING = () => ({ state: "pending" }) as OpenWatchResult;
const fakeWatch = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const pw = (p1: () => OpenWatchResult, p2: () => OpenWatchResult) => (n: 1 | 2) => ({ begin: () => undefined, onPass: () => undefined, result: n === 1 ? p1 : p2, dayOf: () => D, causes: () => ({}) });
function mk(o: { p1?: () => OpenWatchResult; p2?: () => OpenWatchResult; store?: MemoryStore; bot?: any; broker?: FakeBroker }) {
  return rig<FakeBroker, MemoryStore>({
    ...(o.store ? { store: o.store } : {}), ...(o.bot ? { bot: o.bot } : {}), ...(o.broker ? { broker: o.broker } : {}),
    liveList: ["BBB", "CCC"], liveListTime: 15, loadAfternoon: true,
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: fakeWatch(() => ({ state: "ready", rounds: morningRounds() })),
    pauseWatch: pw(o.p1 ?? EMPTY1, o.p2 ?? PENDING),
    screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }),
  });
}
async function steps(r: { at: (t: string) => Promise<void> }, times: string[]) { for (const t of times) { await r.at(t); await settle(); } }
async function morning(o: { p1?: () => OpenWatchResult; p2?: () => OpenWatchResult } = {}) {
  const r = mk(o);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  return r;
}
const PAUSE = ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15"];
const said = (r: { bot: { posts: Array<{ channel: string; text: string }> } }, from: number, ch: string) => r.bot.posts.slice(from).filter((p) => p.channel === ch).map((p) => p.text);

test("item A: a failed check whose `go` refusal could not be read either never offers `go` to trade; it says `go` checks the list itself", async () => {
  const r = await morning();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  const c = (r2.worker as unknown as { commands: { pauseNoListRefusal: () => Promise<string | null>; pauseGoRefusal: () => Promise<string | null> } }).commands;
  c.pauseNoListRefusal = async () => { throw new Error("read failed"); };
  c.pauseGoRefusal = async () => { throw new Error("read failed"); };
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["17:00:00", "17:00:05", "17:00:10", "17:00:15"]);
  const line = said(r2, n, "commands").find((t) => t.startsWith("Release NEWREL started")) ?? "";
  assert.equal(line, "Release NEWREL started while flat and paused. I stay paused: I could not check whether this session has a live list, so I do not resume on my own. Send `go` to try (until 2:00 PM CT, the last entry): it checks this session's list first and is refused if there is none.");
  assert.equal((await readPause(r.store, D))?.on, true, "the pause stays on, as before");
});

test("item A: with `go`'s refusal readable, the failed-check line keeps it, as before", async () => {
  const r = await morning();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  (r2.worker as unknown as { commands: { pauseNoListRefusal: () => Promise<string | null> } }).commands.pauseNoListRefusal = async () => { throw new Error("read failed"); };
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["17:00:00", "17:00:05", "17:00:10", "17:00:15"]);
  const line = said(r2, n, "commands").find((t) => t.startsWith("Release NEWREL started")) ?? "";
  assert.match(line, /I do not resume on my own\. A `go` now would be refused: no names qualified for this session's live list/, line);
});

test("item B: the flat-mark sentence, with pause lists off word for word today's, with them on what each outcome does", () => {
  assert.equal(flatNextLine({ until: "1:30 PM CT", last: "2:00 PM CT", sameEnd: false, pauseLists: false }), "Next: after a deploy before 1:30 PM CT I resume on my own under today's limits, unless you send `hold`. Without a deploy, send `go` to resume; from 1:30 PM CT I stay paused unless you send `go` (last entry 2:00 PM CT).");
  assert.equal(flatNextLine({ until: "11:30 AM CT", last: "11:30 AM CT", sameEnd: true, pauseLists: false }), "Next: after a deploy before 11:30 AM CT I resume on my own under today's limits, unless you send `hold`. Without a deploy, send `go` to resume (last entry 11:30 AM CT).");
  assert.equal(flatNextLine({ until: "1:30 PM CT", last: "2:00 PM CT", sameEnd: false, pauseLists: true }), "Next: this pause's own live list is built from the minutes before it; once it is posted in trading, send `go` to resume; from 1:30 PM CT I stay paused unless you send `go` (last entry 2:00 PM CT). A deploy before 1:30 PM CT ends the pause on its own, unless you send `hold` or the list ends empty or cannot be built (then `go` is refused and a deploy keeps the pause on); a deploy before the list is in force ends the pause with no list for this session.");
});

test("item B: the morning line at the first pause in pause-list mode no longer says a deploy resumes whatever the list", async () => {
  const r = await morning({ p1: PENDING });
  await steps(r, ["16:30:00", "16:30:30"]);
  const line = said(r, 0, "commands").find((t) => t.startsWith("Morning (open to 10:30 AM CT)")) ?? "";
  assert.match(line, /Next: this pause's own live list is built from the minutes before it; once it is posted in trading, send `go` to resume/, line);
  assert.doesNotMatch(line, /I resume on my own under today's limits/, line);
});

test("item C: the held list's line names a mid-day deploy only while the automatic-resume time is ahead", () => {
  assert.equal(heldLine("1:30 PM CT"), "The mid-day pause is still on: trading starts on this list when you send `go`, or after a mid-day deploy before 1:30 PM CT (unless `hold` is set or a stop is on).");
  assert.equal(heldLine(null), "The mid-day pause is still on: trading starts on this list only when you send `go`.");
});

test("item E: `status`'s 8:45 note is dropped once a later list replaced the morning's; kept while the morning list is the one in force", () => {
  const openAt = z("14:30:00");
  const base = { tradeDate: D, isTradingDay: true, status: "approved", openAt, closeAt: z("21:00:00") } as unknown as DayRecord;
  const at = (phases: Record<string, string>): DayRecord => ({ ...base, phases }) as DayRecord;
  assert.match(firstEntryStatus(at({ listWritten: `${z("14:45:02").toISOString()}|list_time|1` }), 10, 15), /^Entries from 8:45 AM CT today, once the live list is built/);
  const later: Record<string, string>[] = [
    { listWritten: `${z("14:45:02").toISOString()}|list_time|1`, listHold1: "x", listWritten1: `${z("16:31:05").toISOString()}|rescreen|2` },
    { listWritten: `${z("14:45:02").toISOString()}|list_time|1`, listHold2: "x", listWritten2: `${z("18:31:05").toISOString()}|rescreen|2` },
    { listWritten: `${z("16:31:05").toISOString()}|rescreen|2` },
    { listWritten: `${z("17:00:30").toISOString()}|load_afternoon|2` },
  ];
  for (const phases of later) {
    assert.ok(laterListWritten({ phases }), JSON.stringify(phases));
    assert.equal(firstEntryStatus(at(phases), 10, 15), "", JSON.stringify(phases));
  }
  // With the after-open list off, nothing changes.
  assert.equal(firstEntryStatus(at({ listWritten1: "x|rescreen|1" }), 10), "Entries from 8:40 AM CT today (10 minutes after the open)");
});

test("item F: with no mid-day pause left (both resumed), the hold's words name only the `stop` route for `load afternoon`", async () => {
  const r = await morning({ p1: FULL1, p2: PENDING });
  await steps(r, PAUSE);
  r.ownerSays("go", "16:40:00");
  await steps(r, ["16:40:05"]);
  await steps(r, ["18:30:00", "18:30:30", "18:31:05"]);
  assert.ok((await r.store.getDay(D))!.phases.listHold2);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker, p1: FULL1, p2: PENDING });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["18:35:00", "18:35:05", "18:35:10", "18:35:15"]);
  assert.equal((await readPause2(r.store, D))?.on, false);
  const line = said(r2, n, "commands").find((t) => /^Resumed after release NEWREL/.test(t)) ?? "";
  assert.match(line, /so entries stay refused \(the "list pending" hold\) for the rest of today, unless an afternoon load window writes one \(`load afternoon` after your own `stop` or `flatten`, once the account is flat, until 1:30 PM CT\)\.$/, line);
  assert.doesNotMatch(line, /at a mid-day pause/, line);
});

test("item F: with the second pause still ahead, the pause route is still named", async () => {
  const r = await morning({ p1: PENDING });
  await steps(r, ["16:30:00", "16:30:30", "16:31:05"]);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker, p1: PENDING });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["16:35:00", "16:35:05", "16:35:10", "16:35:15"]);
  const m = r2.bot.posts.length;
  r2.ownerSays("load afternoon stop 99", "16:40:00");
  await steps(r2, ["16:40:05"]);
  // Before 12:30 the second pause's re-screen is named (a pause list still comes), so the pause route is named with it.
  const line = said(r2, n, "commands").find((t) => /^Resumed after release NEWREL/.test(t)) ?? "";
  assert.match(line, /until the second pause's re-screen \(12:30 PM CT\) or an afternoon load window writes one \(`load afternoon` at a mid-day pause, or after your own `stop` once that pause's close-out is flat, until 1:30 PM CT\)/, line);
  assert.ok(m > 0);
});

test("item C: the held line's time: named while 1:30 PM CT is ahead, never at or after it (a restart's later post names only `go`)", () => {
  const until = z("19:30:00");
  assert.equal(heldDeployUntil(z("18:31:00"), until), "1:30 PM CT");
  assert.equal(heldDeployUntil(z("19:30:00"), until), null);
  assert.equal(heldDeployUntil(z("19:35:00"), until), null);
  assert.equal(heldDeployUntil(z("18:31:00"), null), null);
});

test("item F: with the second pause on (its own list empty), status still names `load afternoon` at a mid-day pause", async () => {
  const W2 = z("18:15:00").getTime();
  const times: number[] = [];
  for (let t = W2; t < z("18:29:30").getTime(); t += 15_000) times.push(t);
  times.push(z("18:29:30").getTime());
  const empty2 = () => ({ state: "ready", rounds: times.map((t, i) => ({ at: t, ok: true, reads: new Map(WATCH.map((s) => [s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 })])) })) }) as OpenWatchResult;
  const r = await morning({ p1: FULL1, p2: empty2 });
  await steps(r, PAUSE);
  r.ownerSays("go", "16:40:00");
  await steps(r, ["16:40:05"]);
  await steps(r, ["18:30:00", "18:30:30", "18:31:05", "18:31:10", "18:31:15"]);
  assert.equal((await readPause2(r.store, D))?.on, true, "the second pause is on");
  r.ownerSays("status", "18:33:00");
  await steps(r, ["18:33:05"]);
  const status = r.said("commands").at(-1) ?? "";
  assert.match(status, /\(for the rest of today, unless an afternoon load window writes one \(`load afternoon` at a mid-day pause, or after your own `stop` once that pause's close-out is flat, until 1:30 PM CT\)\)/, status);
});

// Group 1 round 1 notes (m5, m2, w5 and w6): pins for the words only.
const W2T: number[] = [];
for (let t = z("18:15:00").getTime(); t < z("18:29:30").getTime(); t += 15_000) W2T.push(t);
W2T.push(z("18:29:30").getTime());
const EMPTY2 = () => ({ state: "ready", rounds: W2T.map((t, i) => ({ at: t, ok: true, reads: new Map(WATCH.map((s) => [s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 })])) })) }) as OpenWatchResult;

test("item F (group 1 round 1, m5): the first pause still on after an empty 10:30 list and an empty 12:30 list: the pause route is still named", async () => {
  const r = await morning({ p1: EMPTY1, p2: EMPTY2 });
  await steps(r, PAUSE);
  await steps(r, ["18:30:00", "18:30:05", "18:30:10", "18:30:15", "18:30:20", "18:30:40"]);
  assert.equal((await readPause(r.store, D))?.on, true, "the first pause is still on");
  r.ownerSays("status", "18:33:00");
  await steps(r, ["18:33:05"]);
  const status = r.said("commands").at(-1) ?? "";
  assert.match(status, /`load afternoon` at a mid-day pause, or after your own `stop` once that pause's close-out is flat, until 1:30 PM CT/, status);
});

class Pause2ReadFails extends MemoryStore {
  fail = false;
  override async getControl<T>(key: string): Promise<T | null> {
    if (this.fail && key.startsWith("midday_pause2:")) throw new Error("database down");
    return super.getControl<T>(key);
  }
}

test("item F (group 1 round 1, m2): a failed pause read for the new words keeps the old words; status is still answered", async () => {
  const store = new Pause2ReadFails();
  const r = mk({ store, p1: FULL1, p2: PENDING });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  await steps(r, PAUSE);
  r.ownerSays("go", "16:40:00");
  await steps(r, ["16:40:05"]);
  await steps(r, ["18:30:00", "18:30:30", "18:31:05"]);
  const n = r.bot.posts.length;
  const r2 = mk({ store, bot: r.bot, broker: r.broker, p1: FULL1, p2: PENDING });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["18:35:00", "18:35:05", "18:35:10", "18:35:15"]);
  assert.equal((await readPause2(store, D))?.on, false);
  store.fail = true;
  r2.ownerSays("status", "18:40:00");
  await steps(r2, ["18:40:05"]);
  const status = said(r2, n, "commands").find((t) => t.startsWith("**Status**")) ?? "";
  assert.match(status, /`load afternoon` at a mid-day pause, or after your own `stop` once that pause's close-out is flat, until 1:30 PM CT/, status);
});

test("item B (group 1 round 1, w5 and w6): the second pause's flat-mark line in pause-list mode", async () => {
  const r = await morning({ p1: FULL1, p2: PENDING });
  await steps(r, PAUSE);
  r.ownerSays("go", "16:40:00");
  await steps(r, ["16:40:05"]);
  const n = r.bot.posts.length;
  await steps(r, ["18:30:00", "18:30:30", "18:31:05"]);
  const lines = said(r, n, "commands").filter((t) => /Next:/.test(t));
  assert.equal(lines.length, 1, JSON.stringify(said(r, n, "commands")));
  assert.match(lines[0]!, /Next: this pause's own live list is built from the minutes before it; once it is posted in trading, send `go` to resume; from 1:30 PM CT I stay paused unless you send `go` \(last entry 2:00 PM CT\)\. A deploy before 1:30 PM CT ends the pause on its own, unless you send `hold` or the list ends empty or cannot be built/, lines[0]!);
  assert.doesNotMatch(lines[0]!, /I resume on my own under today's limits/);
});

// Group 2 round 1, B1: the daily loss stop during a running afternoon load window whose list could not clear the hold. Adapted from the
// reviewer's probe. With the loss stop on, `load afternoon` is refused whatever Michael sends, so the words name no route.
class WrittenFailsW extends MemoryStore {
  failWritten = false;
  override async updateDay(date: string, patch: Partial<Omit<DayRecord, "tradeDate">>): Promise<DayRecord> {
    if (this.failWritten && (patch?.phases as Record<string, string> | undefined)?.[LIST_WRITTEN_PHASE]) throw new Error("database down");
    return super.updateDay(date, patch);
  }
}
function emptyMorning(): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 15_000) out.push({ at: t, ok: true, reads: new Map([["WAA", read({ p: 50, dayO: 50, tt: t })]]) });
  return out;
}
const WATCH40 = Array.from({ length: 40 }, (_, i) => `W${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

test("item G (group 2 round 1, B1): with the daily loss stop on during a running window, the hold words name no route; before it they name the stop route", async () => {
  const store = new WrittenFailsW();
  const r = rig<FakeBroker, MemoryStore>({
    store, liveListTime: 15, liveList: ["BBB", "CCC"], loadAfternoon: true,
    screen: async (o) => { if (o?.load) return { symbols: ["CHA", "CHB"], names: {} }; throw new Error("daily bars unavailable"); },
    openWatch: fakeWatch(() => ({ state: "ready", rounds: emptyMorning() })),
    watchSet: async () => ({ symbols: WATCH40, names: { WAA: "Wa A" }, passFloor: 1 }),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:45:00");
  await settle();
  await steps(r, ["16:30:00", "16:30:05", "16:30:40", "16:31:10", "16:32:30", "16:35:00"]);
  store.failWritten = true;
  r.ownerSays("load afternoon", "16:40:00");
  await steps(r, ["16:40:05", "16:40:10", "16:40:20", "16:41:00"]);
  store.failWritten = false;
  r.ownerSays("status", "16:41:30");
  await steps(r, ["16:41:35"]);
  const before = r.said("commands").at(-1) ?? "";
  assert.match(before, /\(for the rest of today, unless you end this afternoon load window early with your own `stop` or `flatten`/, before);
  r.broker.account = { ...r.broker.account, equity: 19700, cash: 19700 };
  await steps(r, ["16:42:00", "16:42:05", "16:42:10", "16:42:30"]);
  r.ownerSays("status", "16:43:00");
  await steps(r, ["16:43:05"]);
  const after = r.said("commands").at(-1) ?? "";
  assert.match(after, /Stop flag: ON \(daily loss stop/, after);
  assert.match(after, /List hold: on, entries refused: [^\n]*\(for the rest of today\)/, after);
  assert.doesNotMatch(after, /you end this afternoon load window early/, after);
});

test("status's step words (group 2 round 1 note 1, the sibling of item H): a failed step whose list was built and marked says it could not be put in force", () => {
  const failed = { outcome: "failed" as const, detail: "database timeout" };
  assert.equal(listStepWords(failed, "8:45 AM CT"), "the live list could not be built at 8:45 AM CT (database timeout)");
  assert.equal(listStepWords(failed, "8:45 AM CT", true), "today's live list was built at 8:45 AM CT but could not be put in force (database timeout)");
  assert.equal(listStepWords({ outcome: "none", detail: "" }, "8:45 AM CT", true), "no names qualified for the live list at 8:45 AM CT");
  const day = { phases: { [LIST_HOLD_PHASE]: z("14:00:00").toISOString(), [LIST_TIME_PHASE]: `${z("14:45:30").toISOString()}|failed|database timeout`, [LIST_TIME_MARK_PHASE]: `${z("14:45:01").toISOString()}|WAA` } as Record<string, string> };
  const s = listHoldState(day, { listModeOn: true, listClock: "8:45 AM CT", listAt: z("14:45:00"), now: z("15:00:00"), chances: { list: null, afternoon: null } });
  assert.equal(s?.words, "today's live list was built at 8:45 AM CT but could not be put in force (database timeout)");
  const unmarked = { phases: { [LIST_HOLD_PHASE]: z("14:00:00").toISOString(), [LIST_TIME_PHASE]: `${z("14:45:30").toISOString()}|failed|database timeout` } as Record<string, string> };
  assert.equal(listHoldState(unmarked, { listModeOn: true, listClock: "8:45 AM CT", listAt: z("14:45:00"), now: z("15:00:00"), chances: { list: null, afternoon: null } })?.words, "the live list could not be built at 8:45 AM CT (database timeout)");
});

test("the first entry clause's step words (group 2 round 1 note 1): built and marked, then failed", () => {
  const openAt = z("14:30:00");
  const phases = { [LIST_TIME_PHASE]: `${z("14:45:30").toISOString()}|failed|database timeout`, [LIST_TIME_MARK_PHASE]: `${z("14:45:01").toISOString()}|WAA` } as Record<string, string>;
  assert.equal(firstEntryClause({ openAt, phases }, 10, 15), "today's live list was built at 8:45 AM CT but could not be put in force (database timeout), so no entries until the mid-day pause's re-screen writes a list");
  const unmarked = { [LIST_TIME_PHASE]: `${z("14:45:30").toISOString()}|failed|database timeout` } as Record<string, string>;
  assert.equal(firstEntryClause({ openAt, phases: unmarked }, 10, 15), "the live list could not be built at 8:45 AM CT (database timeout), so no entries until the mid-day pause's re-screen writes a list");
});

// Group 1 round 2 notes (s1 and s3): a failed stop flag read while an afternoon window runs leaves the route out and never throws.
class StopReadFails extends MemoryStore {
  failStop = false;
  override async getControl<T>(key: string): Promise<T | null> {
    if (this.failStop && key === "stop_flag") throw new Error("database down");
    return super.getControl<T>(key);
  }
}

test("item G (group 1 round 2, s1 and s3): a failed stop read during a running window gives no route and no throw; a readable flag that is off gives the route", async () => {
  const store = new StopReadFails();
  const r = rig<FakeBroker, MemoryStore>({ store, liveList: ["BBB"], liveListTime: 15, loadAfternoon: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await settle();
  const day0 = (await r.store.getDay(D))!;
  const day = { ...day0, phases: { ...day0.phases, loadAfternoon: z("16:40:00").toISOString() } };
  const c = r.worker as unknown as { commands: { listChances: (d: DayRecord, now: Date) => Promise<Record<string, unknown>> } };
  assert.deepEqual(await c.commands.listChances(day, z("16:57:00")), { list: null, afternoon: null, afternoonAgain: false, windowRunning: "1:30 PM CT" });
  store.failStop = true;
  assert.deepEqual(await c.commands.listChances(day, z("16:57:00")), { list: null, afternoon: null, afternoonAgain: false });
});
