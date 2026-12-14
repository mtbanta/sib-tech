// Piece 5, round 5 pins (group 2 round 4 B1, also group 1 round 4's note; wording only). Paper trading only.
// A deploy that ends a pause before its list step has an outcome: the step then records "skipped" and no list comes for that session, so
// the deploy line says so (the words `status` gives after the step), never "not built yet ... until it is written and posted".
import { test } from "node:test";
import assert from "node:assert/strict";
import { resumedBeforeListView } from "../src/pause-list.ts";
import { listHoldState } from "../src/list-hold.ts";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { readPause } from "../src/midday.ts";
import { type OpenWatchResult } from "../src/after-open.ts";
import { type Round, type NameRead } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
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
const WATCH = ["WAA", "WAB", "WAC"];
const PENDING = () => ({ state: "pending" }) as OpenWatchResult;
const fakeWatch = (result: () => OpenWatchResult) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
const pw = (p1: () => OpenWatchResult, p2: () => OpenWatchResult) => (n: 1 | 2) => ({ begin: () => undefined, onPass: () => undefined, result: n === 1 ? p1 : p2, dayOf: () => D, causes: () => ({}) });
function mk(o: { store?: MemoryStore; bot?: any; broker?: FakeBroker }) {
  return rig<FakeBroker, MemoryStore>({
    ...(o.store ? { store: o.store } : {}), ...(o.bot ? { bot: o.bot } : {}), ...(o.broker ? { broker: o.broker } : {}),
    liveList: ["BBB", "CCC"], liveListTime: 15, loadAfternoon: true,
    watchSet: async () => ({ symbols: WATCH, names: { WAB: "Wab Inc" }, passFloor: 700 }),
    openWatch: fakeWatch(() => ({ state: "ready", rounds: morningRounds() })),
    pauseWatch: pw(PENDING, PENDING),
    screen: async () => ({ symbols: ["BBB", "CCC"], names: {} }),
  });
}
async function steps(r: { at: (t: string) => Promise<void> }, times: string[]) { for (const t of times) { await r.at(t); await settle(); } }
const said = (r: { bot: { posts: Array<{ channel: string; text: string }> } }, from: number, ch: string) => r.bot.posts.slice(from).filter((p) => p.channel === ch).map((p) => p.text);

test("round 5 (group 2 round 4 B1): a deploy before the pause's list step has an outcome says the session has no list, as `status` does after the step", async () => {
  const r = mk({});
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(new Date(t).toISOString());
  await settle();
  // The pause, flat, its hold written; the window's reads still "pending", so the list step has no outcome yet.
  await steps(r, ["16:30:00", "16:30:30", "16:31:05"]);
  const before = (await r.store.getDay(D))!;
  assert.ok(before.phases.listHold1, "the session's hold is written");
  assert.equal(before.phases.rescreen1, undefined, "no outcome yet");
  const n = r.bot.posts.length;
  const r2 = mk({ store: r.store, bot: r.bot, broker: r.broker });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL" });
  await steps(r2, ["16:35:00", "16:35:05", "16:35:10", "16:35:15"]);
  assert.equal((await readPause(r.store, D))?.on, false, "the deploy resumed (reading (a), unchanged)");
  assert.match(String((await r.store.getDay(D))!.phases.rescreen1), /^skipped\|/, "the list step then skips");
  const lines = said(r2, n, "commands");
  const line = lines.find((t) => /^Resumed after release NEWREL/.test(t)) ?? "";
  assert.match(line, /^Resumed after release NEWREL \(deployed while flat\), but there is no live list for the session after the mid-day pause \(the pause ended before it was built\), so entries stay refused \(the "list pending" hold\) until the second pause's/, line);
  assert.doesNotMatch(line, /not built yet|until it is written/, line);
  // `status` agrees after the step.
  const m = r2.bot.posts.length;
  r2.ownerSays("status", "16:36:00");
  await steps(r2, ["16:36:05"]);
  const st = said(r2, m, "commands").join("\n");
  assert.ok(st.includes("there is no live list for the session after the mid-day pause (the pause ended before it was built)"), st);
});

test("round 5: resumedBeforeListView only stands in for a list step with no outcome and no written list; it writes nothing", () => {
  const now = z("16:35:00");
  const d0: { phases: Record<string, string> } = { phases: { listHold1: "2026-11-02T16:30:10.000Z" } };
  const v = resumedBeforeListView(d0, 1, now);
  assert.match(v.phases.rescreen1 ?? "", /^skipped\|/);
  assert.equal(d0.phases.rescreen1, undefined, "the stored day is not changed");
  assert.equal(listHoldState(v, { listModeOn: true, listClock: "8:45 AM CT", listAt: null, now })?.words, "there is no live list for the session after the mid-day pause (the pause ended before it was built)");
  // A hold whose write failed at the flat mark: the step writes it, so the view has it too.
  const empty: { phases: Record<string, string> } = { phases: {} };
  assert.ok(resumedBeforeListView(empty, 2, now).phases.listHold2);
  // An outcome, or a written list: unchanged.
  const done = { phases: { listHold1: "x", rescreen1: "done|2026-11-02T16:31:00.000Z|1" } };
  assert.equal(resumedBeforeListView(done, 1, now), done);
  const written = { phases: { listHold1: "x", listWritten1: "2026-11-02T16:31:00.000Z|rescreen|1" } };
  assert.equal(resumedBeforeListView(written, 1, now), written);
});
