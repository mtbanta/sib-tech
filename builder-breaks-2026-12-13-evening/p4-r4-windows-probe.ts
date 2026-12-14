// Reviewer probes (piece 4, group 1, round 4): every crash window of the list step, simulated by removing what had not landed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { TURN_DOWN_CONTROL, parseTurnDownState } from "../src/turn-down.ts";
import { listHoldOn } from "../src/list-hold.ts";
import type { NameRead, Round } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
const reads = (t: number) => new Map([["WAA", read({ p: 51, dayO: 50, tt: t, dayV: 5_000_000, dayVW: 50.5, mT: t - 30_000, mL: 50.5 })], ["WAB", read({ p: 102, dayO: 100, tt: t, dayV: 1_000, dayVW: 101, mT: t - 30_000, mL: 101 })]]);
function fullRounds(): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) out.push({ at: t, ok: true, reads: reads(t) });
  return out;
}
const fullWatch = () => ({ begin: () => undefined, onPass: () => undefined, result: () => ({ state: "ready" as const, rounds: fullRounds() }), freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });
function restartedWatch(nowMs: () => number) {
  const rs: Round[] = [];
  return {
    begin: () => undefined, onPass: () => undefined, dayOf: () => D, causes: () => ({}),
    freshRound: async () => { rs.push({ at: nowMs(), ok: true, reads: reads(nowMs()) }); },
    result: () => (rs.length === 0 ? { state: "failed" as const, why: "no price read ran", rounds: rs } : { state: "ready" as const, rounds: rs }),
  };
}
const ramp2 = [51.2, 51.21, 51.22, 51.23, 51.24, 51.25, 51.26, 51.27, 51.28, 51.29, 51.3, 51.31, 51.32, 51.33];

async function firstRun(store: MemoryStore, preset: "conservative" | "aggressive") {
  const r = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, trendPreset: preset, watchSet: async () => ({ symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }), openWatch: fullWatch() });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  const preList = JSON.stringify(store.days.get(D)!.liveList ?? null);
  await r.at("14:45:00");
  await settle();
  r.worker.stop?.();
  return preList;
}

async function restart(store: MemoryStore, preset: "conservative" | "aggressive", times: string[]) {
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  let nowMs = 0;
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], liveListTime: 15, trendPreset: preset, log: (_l, event, data) => void logs.push({ event, ...(data ? { data } : {}) }), watchSet: async () => { throw new Error("not again"); }, openWatch: restartedWatch(() => nowMs) });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  for (const t of times) { nowMs = z(t).getTime(); await r2.at(t); await settle(); }
  return { r2, logs, setNow: (t: string) => (nowMs = z(t).getTime()) };
}
const T = ["14:45:20", "14:45:25", "14:45:55", "14:46:00", "14:46:05", "14:46:10"];

async function waaEntries(x: Awaited<ReturnType<typeof restart>>) {
  const n0 = x.r2.broker.count("submitEntry");
  x.setNow("14:47:00");
  await x.r2.ramp("WAA", ramp2, "14:47:00");
  return { signals: x.logs.filter((l) => l.event === "signal" && l.data?.symbol === "WAA").length, entries: x.r2.broker.count("submitEntry") - n0 };
}
function setLiveList(store: MemoryStore, v: string) {
  const day = store.days.get(D)! as unknown as Record<string, unknown>;
  const parsed = JSON.parse(v);
  if (parsed === null) delete day.liveList; else day.liveList = parsed;
}
function delPhase(store: MemoryStore, ...names: string[]) {
  const day = store.days.get(D)!;
  for (const n of names) delete (day.phases as Record<string, unknown>)[n];
}

for (const preset of ["conservative", "aggressive"] as const) {
  test(`W-b (${preset}): after the mark, before the state write`, async () => {
    const store = new MemoryStore();
    const pre = await firstRun(store, preset);
    delPhase(store, "listTime", "listWritten");
    setLiveList(store, pre);
    store.control.delete(TURN_DOWN_CONTROL(D));
    const x = await restart(store, preset, T);
    const d2 = await store.getDay(D);
    console.log(`W-b ${preset}: pre=${pre} listTime=${String(d2!.phases.listTime)} hold=${listHoldOn(d2)} live=${JSON.stringify(d2!.liveList)} built=${x.logs.filter((l) => l.event === "list_time_built").length} events=${x.logs.filter((l) => /list_time|turn/.test(l.event)).map((l) => l.event).join(",")}`);
    const e = await waaEntries(x);
    console.log(`W-b ${preset}: WAA signals=${e.signals} entries=${e.entries}`);
    assert.equal(x.logs.filter((l) => l.event === "list_time_built").length, 0);
  });

  test(`W-c (${preset}): after the state write (WAA turned), before the list write`, async () => {
    const store = new MemoryStore();
    const pre = await firstRun(store, preset);
    delPhase(store, "listTime", "listWritten");
    setLiveList(store, pre);
    const before = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
    await store.setControl(TURN_DOWN_CONTROL(D), { ...before, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
    const x = await restart(store, preset, T);
    const d2 = await store.getDay(D);
    const st = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)));
    console.log(`W-c ${preset}: listTime=${String(d2!.phases.listTime)} hold=${listHoldOn(d2)} live=${JSON.stringify(d2!.liveList)} turned=${JSON.stringify(st?.turned)} built=${x.logs.filter((l) => l.event === "list_time_built").length}`);
    const e = await waaEntries(x);
    console.log(`W-c ${preset}: WAA signals=${e.signals} entries=${e.entries}`);
    assert.deepEqual(Object.keys(st!.turned), ["WAA"]);
    assert.equal(e.entries, 0);
  });

  test(`W-d2 (${preset}): list written, hold on; the pass's first read fails once, then works`, async () => {
    const store = new MemoryStore();
    await firstRun(store, preset);
    delPhase(store, "listTime", "listWritten");
    const before = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
    await store.setControl(TURN_DOWN_CONTROL(D), { ...before, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
    const real = store.getControl.bind(store);
    let fails = 1;
    (store as unknown as { getControl: (k: string) => Promise<unknown> }).getControl = async (k: string) => { if (k === TURN_DOWN_CONTROL(D) && fails-- > 0) throw new Error("timeout once"); return real(k); };
    const x = await restart(store, preset, T);
    const d2 = await store.getDay(D);
    const st = parseTurnDownState(await real(TURN_DOWN_CONTROL(D)));
    console.log(`W-d2 ${preset}: listTime=${String(d2!.phases.listTime)} hold=${listHoldOn(d2)} turned=${JSON.stringify(st?.turned)} events=${x.logs.filter((l) => /list_time|turn/.test(l.event)).map((l) => l.event).join(",")}`);
    const e = await waaEntries(x);
    console.log(`W-d2 ${preset}: WAA signals=${e.signals} entries=${e.entries}`);
    assert.equal(e.entries, 0);
  });

  test(`W-e (${preset}): after the hold clear, before the outcome`, async () => {
    const store = new MemoryStore();
    await firstRun(store, preset);
    delPhase(store, "listTime");
    const before = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
    await store.setControl(TURN_DOWN_CONTROL(D), { ...before, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
    const x = await restart(store, preset, T);
    const d2 = await store.getDay(D);
    const st = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)));
    console.log(`W-e ${preset}: listTime=${String(d2!.phases.listTime)} hold=${listHoldOn(d2)} turned=${JSON.stringify(st?.turned)} built=${x.logs.filter((l) => l.event === "list_time_built").length}`);
    const e = await waaEntries(x);
    console.log(`W-e ${preset}: WAA signals=${e.signals} entries=${e.entries}`);
    assert.equal(e.entries, 0);
  });

  test(`W-f (${preset}): list written, hold on, mark unreadable`, async () => {
    const store = new MemoryStore();
    await firstRun(store, preset);
    delPhase(store, "listTime", "listWritten");
    (store.days.get(D)!.phases as Record<string, string>).listTimeList = "x|waa,WAB";
    const before = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
    await store.setControl(TURN_DOWN_CONTROL(D), { ...before, turned: { WAA: "2026-11-02T14:45:03.000Z" } });
    const x = await restart(store, preset, T);
    const d2 = await store.getDay(D);
    const st = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)));
    console.log(`W-f ${preset}: listTime=${String(d2!.phases.listTime)} hold=${listHoldOn(d2)} turned=${JSON.stringify(st?.turned)} built=${x.logs.filter((l) => l.event === "list_time_built").length}`);
    const e = await waaEntries(x);
    console.log(`W-f ${preset}: WAA signals=${e.signals} entries=${e.entries}`);
  });
}

test("W-a (aggressive): before the mark (nothing of the list landed)", async () => {
  const store = new MemoryStore();
  const pre = await firstRun(store, "aggressive");
  delPhase(store, "listTime", "listWritten", "listTimeList");
  setLiveList(store, pre);
  store.control.delete(TURN_DOWN_CONTROL(D));
  const x = await restart(store, "aggressive", T);
  const d2 = await store.getDay(D);
  console.log(`W-a: listTime=${String(d2!.phases.listTime)} hold=${listHoldOn(d2)} live=${JSON.stringify(d2!.liveList)} built=${x.logs.filter((l) => l.event === "list_time_built").length}`);
});
