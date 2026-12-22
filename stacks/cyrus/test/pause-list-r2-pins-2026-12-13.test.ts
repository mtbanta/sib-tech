// Piece 5, round 2 pins (group 1 and group 2 findings of round 1), on group 2 round 1's probe harness (adopted). Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pauseGoRefusal, pauseNoListRefusal } from "../src/pause-list.ts";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { listHoldOn } from "../src/list-hold.ts";
import { firstEntryClause } from "../src/first-entry.ts";
import { readPause, readPause2, updatePause } from "../src/midday.ts";
import { type OpenWatchResult } from "../src/after-open.ts";
import { type Round, type NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const W1 = z("16:15:00").getTime();
const L1 = z("16:29:30").getTime();
const W2 = z("18:15:00").getTime();
const L2 = z("18:29:30").getTime();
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
function windowRounds(up: Record<string, number>, flat: string[] = [], o: { start?: number; last?: number } = {}): Round[] {
  const times: number[] = [];
  const last = o.last ?? L1;
  for (let t = o.start ?? W1; t < last; t += 15_000) times.push(t);
  times.push(last);
  return times.map((t, i) => {
    const reads = new Map<string, NameRead>();
    for (const [s, p0] of Object.entries(up)) reads.set(s, read({ p: i === 0 ? p0 : Math.round(p0 * 1.02 * 100) / 100, dayO: 40, tt: t, dayV: 100_000 + i * 1_000, dayVW: p0, mT: t - 30_000, mL: p0 * 1.005 }));
    for (const s of flat) reads.set(s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 }));
    return { at: t, ok: true, reads };
  });
}
const WATCH = ["WAA", "WAB", "WAC"];
const EMPTY1 = () => ({ state: "ready", rounds: windowRounds({}, WATCH) }) as OpenWatchResult;
const EMPTY2 = () => ({ state: "ready", rounds: windowRounds({}, WATCH, { start: W2, last: L2 }) }) as OpenWatchResult;
const FULL2 = () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"], { start: W2, last: L2 }) }) as OpenWatchResult;
const fakeWatch = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const pw = (p1: () => OpenWatchResult, p2: () => OpenWatchResult) => (n: 1 | 2) => ({ begin: () => undefined, onPass: () => undefined, result: n === 1 ? p1 : p2, dayOf: () => D, causes: () => ({}) });

function mk(o: { p1?: () => OpenWatchResult; p2?: () => OpenWatchResult; store?: MemoryStore; bot?: any; broker?: FakeBroker; middayPause2?: number | null }) {
  return rig<FakeBroker, MemoryStore>({
    ...(o.store ? { store: o.store } : {}), ...(o.bot ? { bot: o.bot } : {}), ...(o.broker ? { broker: o.broker } : {}),
    liveList: ["BBB", "CCC"], liveListTime: 15, loadAfternoon: true,
    ...(o.middayPause2 !== undefined ? { middayPause2: o.middayPause2 } : {}),
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: fakeWatch(() => ({ state: "ready", rounds: morningRounds() })),
    pauseWatch: pw(o.p1 ?? EMPTY1, o.p2 ?? (() => ({ state: "pending" }) as OpenWatchResult)),
    screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }),
  });
}
async function day(o: { p1?: () => OpenWatchResult; p2?: () => OpenWatchResult; middayPause2?: number | null } = {}) {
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
async function steps(r: { at: (t: string) => Promise<void> }, times: string[]) { for (const t of times) { await r.at(t); await settle(); } }
const PAUSE = ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15"];
const AT2 = ["18:30:00", "18:30:05", "18:30:10", "18:30:15", "18:30:20", "18:30:40"];
async function cmd(r: any, text: string, t: string, t2: string) { r.ownerSays(text, t); await r.at(t2); await settle(); }

const said = (r: { bot: { posts: Array<{ channel: string; text: string }> } }, from: number, ch: string) => r.bot.posts.slice(from).filter((p) => p.channel === ch).map((p) => p.text);
const AFTERNOON_WAY = "Or send `load afternoon` before 1:30 PM CT: an afternoon load window builds its own list.";

test("B1 (both groups): after an empty 10:30 list, an afternoon load window's list clears the hold; `go` after the window resumes, no 12:30 list promised", async () => {
  const r = await day({ p2: FULL2 });
  await steps(r, PAUSE);
  await cmd(r, "load afternoon", "17:00:00", "17:00:05");
  await steps(r, ["17:00:10", "17:00:20", "17:00:40", "17:01:00", "17:30:00", "17:30:05", "17:31:00", "17:31:30"]);
  const n = r.bot.posts.length;
  await cmd(r, "go", "17:35:00", "17:35:05");
  const replies = said(r, n, "commands");
  assert.ok(replies.some((t) => /^Resumed: the mid-day pause is over\./.test(t)), JSON.stringify(replies));
  assert.ok(!replies.some((t) => /Not resumed|12:30/.test(t)), JSON.stringify(replies));
  assert.equal((await readPause(r.store, D))?.on, false);
});

test("B2 (group 2): a `go` refused after an empty 10:30 list names `load afternoon` while it is accepted", async () => {
  const r = await day();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  await cmd(r, "go", "17:00:00", "17:00:05");
  assert.deepEqual(said(r, n, "commands"), [`**Refused** \`go\`: Not resumed: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on. A new list is tried at 12:30 PM CT from the minutes before it and posted in trading; send \`go\` once it is posted. ${AFTERNOON_WAY}`]);
});

test("B2 (group 2): with the second pause off, the refusal still names `load afternoon`", async () => {
  const r = await day({ middayPause2: null });
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  await cmd(r, "go", "17:00:00", "17:00:05");
  assert.deepEqual(said(r, n, "commands"), [`**Refused** \`go\`: Not resumed: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on. ${AFTERNOON_WAY}`]);
});

test("B3 (group 2): a plain restart after an empty 10:30 list never offers `go`; it says why a `go` would be refused", async () => {
  const r = await day();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  r2.worker.setStartInfo({ deploy: false, release: "SAME" });
  await steps(r2, ["17:00:00", "17:00:05", "17:00:10", "17:00:15"]);
  const alert = said(r2, n, "alerts").find((t) => /without a new release, so I stay paused/.test(t)) ?? "";
  assert.match(alert, /so I stay paused\.\*\* A `go` now would be refused: no names qualified for this session's live list/, alert);
  assert.doesNotMatch(alert, /Send `go` to trade/);
});

// Michael's decision 2 of 2026-12-13 (night) changes this pin: a deploy after an empty 10:30 list no longer ends the pause (round 2's
// "Resumed after release ..., but ..." line was for a deploy that did); it stays paused and says why, in `go`'s words, never "same limits".
test("decision 2 (night): a deploy restart after an empty 10:30 list keeps the pause on and says why, never 'Resumed' or 'same limits'", async () => {
  const r = await day();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["17:00:00", "17:00:05", "17:00:10", "17:00:15"]);
  const lines = said(r2, n, "commands");
  assert.ok(!lines.some((t) => /^Resumed after release/.test(t)), JSON.stringify(lines));
  const line = lines.find((t) => /^Release NEWREL started while flat and paused/.test(t)) ?? "";
  assert.equal(line, `Release NEWREL started while flat and paused. I stay paused, since a \`go\` now would be refused: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on. A new list is tried at 12:30 PM CT from the minutes before it and posted in trading; send \`go\` once it is posted. ${AFTERNOON_WAY}`);
  const p1 = await readPause(r.store, D);
  assert.equal(p1?.on, true, "the pause stays on");
  assert.ok(p1?.deployedAt, "the deploy is recorded, as the other stay actions");
  assert.ok(listHoldOn(await r.store.getDay(D)));
  // And `go` agrees: refused in the same words.
  const m = r2.bot.posts.length;
  await cmd(r2, "go", "17:05:00", "17:05:05");
  assert.ok(said(r2, m, "commands").some((t) => t.includes("no names qualified for this session's live list")), JSON.stringify(said(r2, m, "commands")));
  assert.equal((await readPause(r.store, D))?.on, true);
});

test("B3 (group 2): the 1:30 note after empty 10:30 and 12:30 lists never offers `go`", async () => {
  const r = await day({ p2: EMPTY2 });
  await steps(r, PAUSE);
  await steps(r, AT2);
  const n = r.bot.posts.length;
  await steps(r, ["19:30:00", "19:30:05", "19:30:10"]);
  const note = said(r, n, "commands").find((t) => /^1:30 PM CT: nothing was deployed/.test(t)) ?? "";
  assert.match(note, /^1:30 PM CT: nothing was deployed, so I stay paused\. A `go` now would be refused: no names qualified for this session's live list, so there is no list and nothing can be entered\. The pause stays on\.$/, note);
});

test("B2 (group 1): the morning list's late hold clear never counts as a pause list for `go`; each writer clears its own session", () => {
  const at = "2026-11-02T15:00:30.000Z";
  const d = { phases: { listHold1: "2026-11-02T15:00:00.000Z", listWritten1: `${at}|list_time|1` } };
  const refusal = pauseGoRefusal(d, { n: 1, now: z("15:00:40"), at2: z("18:30:00"), lastAt: z("20:00:00"), afternoonStarted: false, afternoon: null });
  assert.match(refusal ?? "", /isn't ready yet/);
  assert.equal(pauseGoRefusal({ phases: { listHold1: at, listWritten1: `${at}|rescreen|1` } }, { n: 1, now: z("15:00:40"), at2: z("18:30:00"), lastAt: z("20:00:00"), afternoonStarted: false, afternoon: null }), null);
  const src = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.match(src, /this\.clearListHold\(date, "list_time", b\.list\.length, true, 0\)/);
  assert.equal(src.split('this.clearListHold(date, "rescreen", marked.length, false, n)').length, 2);
  assert.equal(src.split('await this.gate.queueDrained();\n      await this.clearListHold(date, "rescreen", list.length, false, n);').length, 2);
});

test("the held check, each condition alone: an afternoon window started, or a written session 1 list, ends answer 4's held case", () => {
  const none = "none|2026-11-02T16:31:00.000Z|0";
  const base = { rescreen1: none };
  const o = { n: 1 as const, now: z("17:00:00"), at2: z("18:30:00"), lastAt: z("20:00:00"), afternoon: null };
  assert.match(pauseGoRefusal({ phases: base }, { ...o, afternoonStarted: false }) ?? "", /A new list is tried at 12:30 PM CT/);
  // A window started whose list could not clear the hold: refused for the first list's outcome, but no 12:30 list is promised.
  const a = pauseGoRefusal({ phases: base }, { ...o, afternoonStarted: true });
  assert.match(a ?? "", /^no names qualified/);
  assert.doesNotMatch(a ?? "", /12:30/);
  // A written session 1 list (here the window's): accepted.
  assert.equal(pauseGoRefusal({ phases: { ...base, listWritten1: "2026-11-02T17:00:30.000Z|load_afternoon|2" } }, { ...o, afternoonStarted: false }), null);
});

test("the held 12:30 list written but its hold clear failed: `go` counts its outcome (accepted; the hold words then say why entries stay refused)", () => {
  const d = { phases: { rescreen1: "none|2026-11-02T16:31:00.000Z|0", rescreen2: "done|2026-11-02T18:30:20.000Z|1", midday2Skipped: "x" } };
  assert.equal(pauseGoRefusal(d, { n: 1, now: z("18:35:00"), at2: z("18:30:00"), lastAt: z("20:00:00"), afternoonStarted: false, afternoon: null }), null);
});

// Michael's decision 2 of 2026-12-13 (night) changes this pin: a deploy after the 12:30 hold but before the held list no longer ends the
// pause (round 3's state, group 2 finding 1 of round 2); it stays paused, so the held list can still come. Round 3's "ended before it was
// built" words are kept for the pause ending some other way; they are pinned below on that state, written directly.
test("decision 2 (night): a deploy after the 12:30 hold but before the held list keeps the pause on; the `go` words say the list isn't ready yet", async () => {
  const r = await day();
  await steps(r, PAUSE);
  await steps(r, ["18:30:00", "18:30:05", "18:30:10", "18:30:15"]);
  assert.ok((await r.store.getDay(D))!.phases.listHold2, "the held list's hold is written");
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["18:30:20", "18:30:25", "18:30:30", "18:30:35"]);
  const lines = said(r2, n, "commands");
  assert.ok(!lines.some((t) => /^Resumed after release/.test(t)), JSON.stringify(lines));
  const line = lines.find((t) => /^Release NEWREL started while flat and paused/.test(t)) ?? "";
  assert.equal(line, "Release NEWREL started while flat and paused. I stay paused, since a `go` now would be refused: the live list built at the second pause's time isn't ready yet (it is built from the minutes before that time, and posted in trading). The pause stays on; send `go` once the list is posted.");
  assert.equal((await readPause(r.store, D))?.on, true, "the pause stays on");
});

test("round 3's words (group 2 finding 1 of round 2), on the state written directly: the held list's hold on, its list not written, the mid-day pause ended", async () => {
  const r = await day();
  await steps(r, PAUSE);
  await steps(r, ["18:30:00", "18:30:05", "18:30:10", "18:30:15"]);
  await updatePause(r.store, D, { on: false, resumedAt: z("18:30:16").toISOString(), resumedBy: "deploy" }, 1);
  const m = r.bot.posts.length;
  await cmd(r, "status", "18:34:00", "18:34:05");
  const status = said(r, m, "commands").find((t) => t.startsWith("**Status**")) ?? "";
  assert.match(status, /List hold: on, entries refused: there is no live list for the session after the second pause's time \(the mid-day pause ended before it was built\) \(for the rest of today, unless an afternoon load window writes one/, status);
});

test("decision 2 (night): a deploy during the second pause after its own empty list keeps the pause on", async () => {
  const FULL1 = () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) as OpenWatchResult;
  const r = await day({ p1: FULL1, p2: EMPTY2 });
  await steps(r, PAUSE);
  await cmd(r, "go", "16:40:00", "16:40:05");
  assert.equal((await readPause(r.store, D))?.on, false, "trading resumed on the good 10:30 list");
  await steps(r, AT2);
  await steps(r, ["18:31:00", "18:31:05", "18:31:10", "18:31:15"]);
  assert.match(String((await r.store.getDay(D))!.phases.rescreen2 ?? ""), /^none\|/, "the second pause's own list is empty");
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker, p1: FULL1, p2: EMPTY2 });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["18:40:00", "18:40:05", "18:40:10", "18:40:15"]);
  const lines = said(r2, n, "commands");
  assert.ok(!lines.some((t) => /^Resumed after release/.test(t)), JSON.stringify(lines));
  assert.ok(lines.some((t) => /^Release NEWREL started while flat and paused during the second mid-day pause\. I stay paused, since a `go` now would be refused: no names qualified/.test(t)), JSON.stringify(lines));
  assert.equal((await readPause2(r.store, D))?.on, true, "the second pause stays on");
});

test("decision 2 (night): a failed check keeps the pause on (fails closed) and says so", async () => {
  const r = await day();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  (r2.worker as unknown as { commands: { pauseNoListRefusal: () => Promise<string | null> } }).commands.pauseNoListRefusal = async () => {
    throw new Error("read failed");
  };
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["17:00:00", "17:00:05", "17:00:10", "17:00:15"]);
  const lines = said(r2, n, "commands");
  assert.ok(!lines.some((t) => /^Resumed after release/.test(t)), JSON.stringify(lines));
  assert.ok(lines.some((t) => t.startsWith("Release NEWREL started while flat and paused. I stay paused: I could not check whether this session has a live list, so I do not resume on my own.")), JSON.stringify(lines));
  assert.equal((await readPause(r.store, D))?.on, true);
});

test("decision 2 (night), the check alone: only an empty or failed list, never a list simply not written yet (that deploy resumes as before)", () => {
  const o = { n: 1 as const, now: z("16:35:00"), at2: z("18:30:00"), lastAt: z("20:00:00"), afternoonStarted: false, afternoon: null };
  // A normal first pause whose list is not written yet: `go` is refused "isn't ready yet", but that is not an empty or failed list.
  assert.match(pauseGoRefusal({ phases: { listHold1: "x" } }, o) ?? "", /isn't ready yet/);
  assert.equal(pauseNoListRefusal({ phases: { listHold1: "x" } }, o), null);
  // An empty first list (answer 4's held wait, before 12:30): the same words as `go`.
  const none = { phases: { rescreen1: "none|2026-11-02T16:31:00.000Z|0" } };
  assert.equal(pauseNoListRefusal(none, o), pauseGoRefusal(none, o));
  assert.ok(pauseNoListRefusal(none, o));
  // A failed first list ("nolist"), after the held list's time while it is not written yet, and after the last entry.
  const failed = { phases: { rescreen1: "nolist|2026-11-02T16:31:00.000Z|0|no read" } };
  for (const now of [z("16:35:00"), z("18:31:00"), z("20:01:00")]) {
    assert.ok(pauseNoListRefusal(failed, { ...o, now }), now.toISOString());
    assert.equal(pauseNoListRefusal(failed, { ...o, now }), pauseGoRefusal(failed, { ...o, now }));
  }
  // A good list (written, hold cleared): neither refuses.
  const good = { phases: { rescreen1: "done|2026-11-02T16:31:00.000Z|1", listWritten1: "2026-11-02T16:31:01.000Z|rescreen|1" } };
  assert.equal(pauseGoRefusal(good, o), null);
  assert.equal(pauseNoListRefusal(good, o), null);
  // The second pause's own empty list.
  const p2none = { phases: { rescreen1: "done|2026-11-02T16:31:00.000Z|1", listWritten1: "2026-11-02T16:31:01.000Z|rescreen|1", rescreen2: "none|2026-11-02T18:31:00.000Z|0" } };
  assert.ok(pauseNoListRefusal(p2none, { ...o, n: 2, now: z("18:40:00") }));
  // Not yet written at the second pause: not refused by the new check.
  assert.equal(pauseNoListRefusal({ phases: { ...good.phases, listHold2: "x" } }, { ...o, n: 2, now: z("18:30:20") }), null);
});

test("decision 2 (night): with the after-open list off, a deploy at the pause resumes as before and the new check is never read", async () => {
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB", "CCC"], screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  await steps(r, ["14:30:00", "14:45:00", ...PAUSE]);
  const n = r.bot.posts.length;
  const r2 = rig<FakeBroker, MemoryStore>({ store: r.store, bot: r.bot, broker: r.broker, liveList: ["BBB", "CCC"], screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }) });
  let reads = 0;
  (r2.worker as unknown as { commands: { pauseNoListRefusal: () => Promise<string | null> } }).commands.pauseNoListRefusal = async () => {
    reads++;
    return "x";
  };
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["17:00:00", "17:00:05", "17:00:10", "17:00:15"]);
  assert.equal(reads, 0);
  assert.ok(said(r2, n, "commands").some((t) => t === "Resumed after release NEWREL (deployed while flat): same limits as this morning; the loss stop counts from the open."), JSON.stringify(said(r2, n, "commands")));
});

test("round 3 (group 2 finding 2 of round 2): `hold` during a pause after an empty list never offers `go`", async () => {
  const r = await day();
  await steps(r, PAUSE);
  const n = r.bot.posts.length;
  await cmd(r, "hold", "16:45:00", "16:45:05");
  assert.deepEqual(said(r, n, "commands"), [`Hold: after a mid-day deploy today I stay paused (the first pause; the second needs its own \`hold\`). A \`go\` now would be refused: no names qualified for this session's live list, so there is no list and nothing can be entered. The pause stays on. A new list is tried at 12:30 PM CT from the minutes before it and posted in trading; send \`go\` once it is posted. ${AFTERNOON_WAY}`]);
});

test("round 3 (group 1 R2-B1 of round 2): after answer 4's 12:30 list and then an afternoon window, or a window's list written before it starts, `go` resumes", () => {
  const o = { n: 1 as const, now: z("19:10:00"), at2: z("18:30:00"), lastAt: z("20:00:00"), afternoon: null };
  const base = { rescreen1: "none|2026-11-02T16:31:00.000Z|0", listHold1: "2026-11-02T16:30:10.000Z", listHold2: "2026-11-02T18:30:00.000Z" };
  // P1: the 12:30 list empty, the window's list cleared session 2.
  assert.equal(pauseGoRefusal({ phases: { ...base, rescreen2: "none|2026-11-02T18:30:40.000Z|0", listWritten2: "2026-11-02T18:36:00.000Z|load_afternoon|2" } }, { ...o, afternoonStarted: true }), null);
  // P1b: the 12:30 list written and posted (no `go`), then the window.
  assert.equal(pauseGoRefusal({ phases: { ...base, rescreen2: "done|2026-11-02T18:30:40.000Z|1", listWritten2: "2026-11-02T18:30:40.000Z|rescreen|1" } }, { ...o, afternoonStarted: true }), null);
  // P1b with the window's clear failed: session 2's own outcome counts (done), never session 1's "none".
  assert.equal(pauseGoRefusal({ phases: { ...base, rescreen2: "done|2026-11-02T18:30:40.000Z|1" } }, { ...o, afternoonStarted: true }), null);
  // P1 with the window's clear failed: refused for session 2's empty list.
  assert.match(pauseGoRefusal({ phases: { ...base, rescreen2: "none|2026-11-02T18:30:40.000Z|0" } }, { ...o, afternoonStarted: true }) ?? "", /^no names qualified/);
  // P4: empty 10:30 and 12:30 lists, `load afternoon` wrote session 2's list, `go` before the window starts.
  assert.equal(pauseGoRefusal({ phases: { ...base, rescreen2: "none|2026-11-02T18:30:40.000Z|0", listWritten2: "2026-11-02T18:36:00.000Z|load_afternoon|2" } }, { ...o, now: z("18:37:00"), afternoonStarted: false }), null);
});

test("unreviewed fix (group 2 round 3): a normal second pause between its hold write and its `midday2` write never reads as answer 4's ended held list", async () => {
  const FULL1 = () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) as OpenWatchResult;
  const r = await day({ p1: FULL1 });
  await steps(r, PAUSE);
  await cmd(r, "go", "16:45:00", "16:45:05");
  const d0 = (await r.store.getDay(D))!;
  await r.store.updateDay(D, { phases: { ...d0.phases, listHold2: "2026-11-02T18:30:00.500Z" } });
  const n = r.bot.posts.length;
  await cmd(r, "status", "18:30:01", "18:30:02");
  const status = said(r, n, "commands").find((t) => t.startsWith("**Status**")) ?? "";
  assert.match(status, /List hold: on/, status);
  assert.doesNotMatch(status, /ended before it was built/, status);
});

test("merge of piece 3 round 8: a re-arm after a pause's own list (session 1 or 2) cleared its hold names no first entry, as after the 8:45 list's failed clear", () => {
  const openAt = z("14:30:00");
  const mark = `${z("14:45:01").toISOString()}|WAA`;
  const base = { listTimeList: mark, listHold: z("14:00:00").toISOString(), listHold1: z("16:31:00").toISOString() };
  assert.equal(firstEntryClause({ openAt, phases: { ...base, listWritten1: `${z("16:31:05").toISOString()}|rescreen|2` } }, 10, 15), null);
  // The 8:45 list in force, then the second pause's own list: a later writer too (round 6's P5 rule), so no first entry is named.
  assert.equal(firstEntryClause({ openAt, phases: { listTimeList: mark, listHold: z("14:00:00").toISOString(), listWritten: `${z("14:45:02").toISOString()}|list_time|1`, listHold2: z("18:31:00").toISOString(), listWritten2: `${z("18:31:05").toISOString()}|rescreen|2` } }, 10, 15), null);
  // The 8:45 list in force (its own clear landed): the morning words are kept.
  assert.equal(firstEntryClause({ openAt, phases: { listTimeList: mark, listHold: z("14:00:00").toISOString(), listWritten: `${z("14:45:02").toISOString()}|list_time|1` } }, 10, 15), "first entry 8:45 AM CT, after the live list");
});
