// Reviewer's pins (piece 5 group 1 round 1): the two rescreenBlocked checks of pauseListPhase. Each fails with its break (b16, b11).
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { readPause, updatePause } from "../src/midday.ts";
import { listHoldOn, writtenPhase } from "../src/list-hold.ts";
import { rescreenPhase } from "../src/rescreen.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: any) => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function morningRounds() {
  const out: any[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) {
    const reads = new Map();
    reads.set("WAA", read({ p: 51, dayO: 50, tt: t, dayV: 100_000, dayVW: 50, mT: t - 30_000, mL: 50.5 }));
    for (const s of ["WAB", "WAC"]) reads.set(s, read({ p: 50, dayO: 50, tt: t }));
    out.push({ at: t, ok: true, reads });
  }
  return out;
}
function windowRounds() {
  const times: number[] = [];
  for (let t = z("16:15:00").getTime(); t < z("16:29:45").getTime(); t += 30_000) times.push(t);
  times.push(z("16:29:45").getTime());
  return times.map((t, i) => {
    const reads = new Map();
    reads.set("WAB", read({ p: i === 0 ? 50 : 51, dayO: 40, tt: t, dayV: 100_000 + i * 1_000, dayVW: 50, mT: t - 30_000, mL: 50.25 }));
    for (const s of ["WAA", "WAC"]) reads.set(s, read({ p: 50, tt: t, dayV: 100_000 + i * 1_000 }));
    return { at: t, ok: true, reads };
  });
}
const fw = (result: () => any) => ({ begin: () => undefined, onPass: () => undefined, result, freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
class PauseEndsAtWrite extends MemoryStore {
  armed = false;
  override async updateDay(date: string, patch: Partial<Omit<DayRecord, "tradeDate">>): Promise<DayRecord> {
    const out = await super.updateDay(date, patch);
    if (this.armed && Array.isArray(patch?.liveList) && patch!.liveList!.join(",") === "WAB") {
      this.armed = false;
      await updatePause(this, D, { on: false, resumedAt: z("16:30:01").toISOString(), resumedBy: "deploy" }, 1);
    }
    return out;
  }
}
const parts = (store: MemoryStore, pauseResult: () => any) => ({
  store, liveList: ["BBB"], liveListTime: 15,
  watchSet: async () => ({ symbols: ["WAA", "WAB", "WAC"], names: {}, passFloor: 3 }),
  openWatch: fw(() => ({ state: "ready", rounds: morningRounds() })),
  pauseWatch: () => fw(pauseResult),
});
async function morning(store: MemoryStore) {
  const r = rig<FakeBroker, MemoryStore>(parts(store, () => ({ state: "ready", rounds: windowRounds() })) as any);
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  for (let t = Date.parse("2026-11-02T14:25:00Z"); t <= Date.parse("2026-11-02T14:48:00Z"); t += 5_000) await r.at(new Date(t).toISOString());
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return r;
}

test("pin (b16): the pause ends while the pause list is written: no switch, no clear; the session has no list and the hold stays", async () => {
  const store = new PauseEndsAtWrite();
  const r = await morning(store);
  store.armed = true;
  for (const t of ["16:30:00", "16:30:05", "16:30:10", "16:30:40"]) { await r.at(t); await settle(); }
  const d = (await store.getDay(D))!;
  assert.equal((await readPause(store, D))?.on, false, "the pause ended at the list write");
  assert.match(String(d.phases[rescreenPhase(1)]), /^nolist\|.*the pause ended meanwhile/, String(d.phases[rescreenPhase(1)]));
  assert.equal(d.phases[writtenPhase(1)], undefined, "never cleared");
  assert.ok(listHoldOn(d));
  assert.deepEqual(d.liveList, []);
  assert.ok(!r.said("trading").some((t) => /^Live list for session 2/.test(t)));
});

test("pin (b11): a marked pause list finished after a restart is not switched in while Alpaca shows a position", async () => {
  const store = new MemoryStore();
  const r = await morning(store);
  for (const t of ["16:30:00", "16:30:05", "16:30:10", "16:30:40"]) { await r.at(t); await settle(); }
  const d0 = (await store.getDay(D))!;
  assert.match(String(d0.phases[rescreenPhase(1)]), /^done\|/);
  const ph = { ...d0.phases };
  delete ph[writtenPhase(1)];
  delete ph[rescreenPhase(1)];
  await store.updateDay(D, { phases: ph, liveList: ["WAA"] });
  const r2 = rig<FakeBroker, MemoryStore>({ ...parts(store, () => ({ state: "pending" })), bot: (r as any).bot } as any);
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  r2.broker.positions = [{ symbol: "ZZZ", qty: 4, marketValue: 404, avgEntryPrice: 101, unrealizedPl: 0 }] as any;
  for (const t of ["16:31:30", "16:31:35", "16:31:40", "16:32:10"]) { await r2.at(t); await settle(); }
  const d = (await store.getDay(D))!;
  assert.match(String(d.phases[rescreenPhase(1)] ?? ""), /^nolist\|.*not flat/, String(d.phases[rescreenPhase(1)]));
  assert.ok(listHoldOn(d), "the hold stays");
  assert.ok(!r2.said("trading").some((t) => /its switch was interrupted/.test(t)));
});
