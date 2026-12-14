// Test-only pins for two gaps the reviewers found at the end of the 2026-12-13 night rounds (no source change). Paper trading only.
//  - Piece 3, groups 1 and 2 round 8 (breaks k and c2): a re-arm after an afternoon load window's list cleared the hold names no first entry.
//  - Piece 5, group 1 round 5 (break r4): a deploy during the second pause before its list step has an outcome says that session has no list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { firstEntryClause } from "../src/first-entry.ts";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { readPause2 } from "../src/midday.ts";
import { type OpenWatchResult } from "../src/after-open.ts";
import { type Round, type NameRead } from "../src/shadow-watch.ts";

test("piece 3 (breaks k and c2): the 8:45 list never in force, then an afternoon load window's list cleared the hold: a re-arm names no first entry", () => {
  const openAt = z("14:30:00");
  const mark = `${z("14:45:01").toISOString()}|WAA`;
  const base = { listTimeList: mark, listHold: z("14:00:00").toISOString() };
  assert.equal(firstEntryClause({ openAt, phases: { ...base, listWritten: `${z("17:00:30").toISOString()}|load_afternoon|2` } }, 10, 15), null);
  // Its sibling (a pause re-screen) and the control (the 8:45 list's own clear): unchanged.
  assert.equal(firstEntryClause({ openAt, phases: { ...base, listWritten: `${z("16:31:05").toISOString()}|rescreen|2` } }, 10, 15), null);
  assert.equal(firstEntryClause({ openAt, phases: { ...base, listWritten: `${z("14:45:02").toISOString()}|list_time|1` } }, 10, 15), "first entry 8:45 AM CT, after the live list");
});

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const W1 = z("16:15:00").getTime();
const L1 = z("16:29:45").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function morningRounds(): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) {
    const reads = new Map<string, NameRead>();
    reads.set("WAA", read({ p: 51, dayO: 50, tt: t, dayV: 100_000, dayVW: 50, mT: t - 30_000, mL: 50.5 }));
    for (const s of ["WAB", "WAC"]) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
function windowRounds(up: Record<string, number>, flat: string[]): Round[] {
  const times: number[] = [];
  for (let t = W1; t < L1; t += 30_000) times.push(t);
  times.push(L1);
  return times.map((t, i) => {
    const reads = new Map<string, NameRead>();
    for (const [s, p0] of Object.entries(up)) reads.set(s, read({ p: i === 0 ? p0 : Math.round(p0 * 1.02 * 100) / 100, dayO: 40, tt: t, dayV: 100_000 + i * 1_000, dayVW: p0, mT: t - 30_000, mL: p0 * 1.005 }));
    for (const s of flat) reads.set(s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 }));
    return { at: t, ok: true, reads };
  });
}
const WATCH = ["WAA", "WAB", "WAC"];
const FULL1 = () => ({ state: "ready", rounds: windowRounds({ WAB: 50 }, ["WAA", "WAC"]) }) as OpenWatchResult;
const PENDING = () => ({ state: "pending" }) as OpenWatchResult;
const fakeWatch = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const pw = (p1: () => OpenWatchResult, p2: () => OpenWatchResult) => (n: 1 | 2) => ({ begin: () => undefined, onPass: () => undefined, result: n === 1 ? p1 : p2, dayOf: () => D, causes: () => ({}) });
function mk(o: { store?: MemoryStore; bot?: any; broker?: FakeBroker }) {
  return rig<FakeBroker, MemoryStore>({
    ...(o.store ? { store: o.store } : {}), ...(o.bot ? { bot: o.bot } : {}), ...(o.broker ? { broker: o.broker } : {}),
    liveList: ["BBB", "CCC"], liveListTime: 15, loadAfternoon: true,
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: fakeWatch(() => ({ state: "ready", rounds: morningRounds() })),
    pauseWatch: pw(FULL1, PENDING),
    screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }),
  });
}
async function steps(r: { at: (t: string) => Promise<void> }, times: string[]) { for (const t of times) { await r.at(t); await settle(); } }
const said = (r: { bot: { posts: Array<{ channel: string; text: string }> } }, from: number, ch: string) => r.bot.posts.slice(from).filter((p) => p.channel === ch).map((p) => p.text);

test("piece 5 (break r4): a deploy during the second pause, before its list step has an outcome, says the session after the second pause has no list", async () => {
  const r = mk({});
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  // A good 10:30 list, then `go`.
  await steps(r, ["16:30:00", "16:30:30", "16:31:05", "16:31:10", "16:31:15"]);
  assert.ok((await r.store.getDay(D))!.phases.listWritten1, "the 10:30 list cleared its session's hold");
  r.ownerSays("go", "16:40:00");
  await steps(r, ["16:40:05"]);
  // The second pause, flat, its hold written; its window reads still pending, so its list step has no outcome.
  await steps(r, ["18:30:00", "18:30:30", "18:31:05"]);
  const before = (await r.store.getDay(D))!;
  assert.ok(before.phases.midday2, "the second pause's close-out is flat");
  assert.ok(before.phases.listHold2, "session 2's hold is written");
  assert.equal(before.phases.rescreen2, undefined, "no outcome yet");
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["18:35:00", "18:35:05", "18:35:10", "18:35:15"]);
  assert.equal((await readPause2(r.store, D))?.on, false, "the deploy resumed (reading (a))");
  assert.match(String((await r.store.getDay(D))!.phases.rescreen2), /^skipped\|/, "the list step then skips");
  const line = said(r2, n, "commands").find((t) => /^Resumed after release NEWREL/.test(t)) ?? "";
  assert.match(line, /^Resumed after release NEWREL \(deployed while flat during the second mid-day pause\), but there is no live list for the session after the second mid-day pause \(the pause ended before it was built\)/, line);
  assert.doesNotMatch(line, /not built yet|until it is written/, line);
});
