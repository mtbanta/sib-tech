// Round 2 of piece A (from Michael's request A of 2026-12-06, word for word in three-sessions-2026-12-06.test.ts): the fixes of the group 1
// and group 2 round 1 reviews (G1-1 to G1-6, G2-1 to G2-5 and the group 2 notes), with the group 1 reviewer's probes turned into tests.
// The simulated day is 2026-11-02: open 14:30 UTC (8:30 CT), pause 1 at 16:30 UTC (10:30 CT), pause 2 at 18:30 UTC (12:30 CT), 1:30 PM CT
// is 19:30 UTC, the last entry 20:00 UTC, the close-out 20:55 UTC, the close 21:00 UTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, z, D } from "./rig.ts";
import { FakeBroker, FakeBot } from "./helpers.ts";
import { FAKE_ENV } from "./fakes.ts";
import { clientOrderIdFor, MIDDAY_PAUSED_2, OrderGate } from "../src/gate.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { ensureDay } from "../src/morning.ts";
import { MemoryStore, type DayRecord, type Store } from "../src/store.ts";
import { CachingStore } from "../src/caching-store.ts";
import type { Signal } from "../src/strategy.ts";
import { loadSettings, parseMiddayPauses } from "../src/config.ts";
import { AFTERNOON_FLAT_PHASE, LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import {
  MIDDAY2_PHASE, MIDDAY2_SKIPPED_PHASE, MIDDAY_NOTE_PHASE, MIDDAY_PHASE, configureMiddayPauses, deployRefusals, deployRoute, emptyPause, lateResumeLine, midday2Key,
  middayKey, readPause, readPause2, secondCloseoutPending, updatePause, type DeployFacts,
} from "../src/midday.ts";
import { RESCREEN_WINDOW_ASKED, rescreenFailedThenResumed, rescreenValue, rescreenWords } from "../src/rescreen.ts";
import { loadAfternoonRefusal } from "../src/commands.ts";

const until = async (cond: () => boolean | Promise<boolean>, n = 400) => {
  for (let i = 0; i < n && !(await cond()); i++) await settle();
};

type Screen = NonNullable<Parameters<typeof rig>[0]>["screen"];

async function armedDay(opts: { early?: boolean; screen?: Screen; pause2?: number | null; loadAfternoon?: boolean; store?: Store } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  if (opts.early) sim.calendar = [{ date: "2026-11-02", open: "09:30", close: "13:00" }];
  const events: Array<{ e: string; d: any }> = [];
  const bot = new FakeBot();
  const r = rig<SimBroker, any>({
    broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (_l, e, d) => void events.push({ e, d }),
    ...(opts.screen ? { screen: opts.screen } : {}),
    ...(opts.pause2 !== undefined ? { middayPause2: opts.pause2 } : {}),
    ...(opts.loadAfternoon ? { loadAfternoon: true } : {}),
    ...(opts.store ? { store: opts.store } : {}),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  return { sim, r, events, bot };
}
type W = Awaited<ReturnType<typeof armedDay>>;

async function hold(sim: SimBroker, store: Store, symbol: string, qty: number, price: number, n = 1) {
  const id = clientOrderIdFor(D, symbol, n);
  await sim.submitEntry({ symbol, qty, stopPrice: price * 0.9, takeProfitPrice: price * 1.1, referencePrice: price, clientOrderId: id });
  sim.fillEntry(id, price);
  await store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price * 0.9, takeProfitPrice: price * 1.1, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: price, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
  return id;
}

const rowsOf = (w: W) => w.events.map((x) => ({ event: x.e, data: x.d as Record<string, unknown> }));
const phase = async (w: W, name: string) => (await w.r.store.getDay(D))!.phases[name];

async function firstPauseThenGo(w: W, goAt = "16:35:00") {
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  w.r.ownerSays("go", goAt);
  await w.r.at(new Date(z(goAt).getTime() + 5_000).toISOString());
}

// Michael closes a position by hand in Alpaca (as the not-flat alert offers): no position, no open order.
function closeByHand(sim: SimBroker, symbol: string) {
  (sim as any).positionsMap.delete(symbol);
  for (const o of sim.orders) {
    for (const l of o.legs ?? []) if (["new", "accepted", "held"].includes(l.status)) l.status = "canceled";
    if (["new", "accepted", "held"].includes(o.status)) o.status = "canceled";
  }
}

function summaryOf(r: { said: (ch: string) => string[] }): string {
  const posts = r.said("trading");
  const i = posts.findIndex((t) => t.includes("Daily summary"));
  return i < 0 ? "" : posts.slice(i).join("\n");
}

// ---------------- G1-6: the first pause from 9:00 to 10:30 only ----------------

test("G1-6: MIDDAY_PAUSE_1 accepts 9:00 to 10:30 only; a later first pause falls back to the defaults with the warning; fly.toml says so", () => {
  assert.deepEqual(parseMiddayPauses("10:30", "off"), { first: 630, second: null, warnings: [] });
  assert.deepEqual(parseMiddayPauses("9:00", "off"), { first: 540, second: null, warnings: [] });
  for (const [a, b] of [["10:31", "off"], ["11:00", "13:00"], ["13:30", "off"], ["12:00", "13:30"]] as const) {
    const p = parseMiddayPauses(a, b);
    assert.deepEqual([p.first, p.second], [630, 750], `${a} / ${b}`);
    assert.equal(p.warnings.length, 1, `${a} / ${b}`);
    assert.match(p.warnings[0]!, /the first must be from 9:00 AM CT to 10:30 AM CT, and the second "off" or at least 30 minutes after the first and no later than 1:30 PM CT: using both defaults, 10:30 AM CT and 12:30 PM CT$/);
  }
  const s = loadSettings({ ...FAKE_ENV, MIDDAY_PAUSE_1: "11:00", MIDDAY_PAUSE_2: "13:00" });
  assert.deepEqual([s.middayPause1Minutes, s.middayPause2Minutes], [630, 750]);
  assert.equal(s.warnings.filter((x) => x.includes("MIDDAY_PAUSE")).length, 1);
  const fly = readFileSync(new URL("../fly.toml", import.meta.url), "utf8");
  assert.match(fly, /the first from 9:00 to 10:30 only/);
  assert.match(fly, /The bounds are CC's design, for Michael to/);
  assert.ok(!/9:00 to 13:30/.test(fly));
});

// ---------------- G1-1: `load afternoon` at the second pause ----------------

const baseDay = (phases: Record<string, string>): DayRecord => ({
  tradeDate: D, isTradingDay: true, status: "approved", openAt: z("14:30:00"), closeAt: z("21:00:00"), dayStartEquity: 20000,
  limits: { dailyLossStopUsd: 500, maxPositionUsd: 300, maxTradesPerMinute: 10, borrowCapUsd: 2 }, phases: { armed: "x", ...phases }, liveList: ["AAA"],
} as any);
const resumedGo = { ...emptyPause(), on: false, since: z("16:30:00").toISOString(), resumedAt: z("16:35:00").toISOString(), resumedBy: "go" };
const ownStop = { on: true, reason: "owner command (stop)", at: z("18:00:00").toISOString() } as any;

test("G1-1 and R18: `load afternoon` at the second pause is refused until the second close-out has written flat, by either route, with Alpaca flat", () => {
  const day = baseDay({ [MIDDAY_PHASE]: z("16:31:00").toISOString(), middayFlat: "yes" });
  const p2 = { ...emptyPause(), on: true, since: z("18:30:00").toISOString(), reason: "second mid-day cycle" };
  const now = z("18:30:20");
  const base = { day, now, pause: p2, pauseNo: 2 as const, notFlat: null, positions: 0, openOrders: 0 };
  assert.equal(loadAfternoonRefusal({ ...base, stop: null }), "the second mid-day close-out has not finished flat yet", "the pause route");
  assert.equal(loadAfternoonRefusal({ ...base, stop: ownStop, equity: 20000 }), "the second mid-day close-out has not finished flat yet", "the stop route (G1-1: it read the first pause's mark)");
  const flat = baseDay({ ...day.phases, [MIDDAY2_PHASE]: z("18:30:10").toISOString(), midday2Flat: "yes" });
  assert.equal(loadAfternoonRefusal({ ...base, day: flat, stop: null }), null);
  assert.equal(loadAfternoonRefusal({ ...base, day: flat, stop: ownStop, equity: 20000 }), null);
  // the first pause's words unchanged
  const p1 = { ...emptyPause(), on: true, since: z("16:30:00").toISOString() };
  assert.equal(loadAfternoonRefusal({ day: baseDay({}), now: z("16:30:20"), pause: p1, stop: ownStop, notFlat: null, positions: 0, openOrders: 0, equity: 20000 }), "the mid-day close-out has not finished flat yet");
});

test("G1-1: `load afternoon` is refused while the second close-out is due but its record is not written yet (either route); not before its time, not when it will not run", () => {
  const day = baseDay({ [MIDDAY_PHASE]: z("16:31:00").toISOString(), middayFlat: "yes" });
  const base = { day, pause: resumedGo, pauseNo: 1 as const, notFlat: null, positions: 0, openOrders: 0 };
  const due = z("18:30:00.500");
  assert.equal(loadAfternoonRefusal({ ...base, now: due, stop: ownStop, equity: 20000 }), "the second mid-day close-out has not finished flat yet");
  assert.equal(loadAfternoonRefusal({ ...base, now: due, stop: null }), "the second mid-day close-out has not finished flat yet");
  assert.equal(loadAfternoonRefusal({ ...base, now: z("18:29:59"), stop: ownStop, equity: 20000 }), null, "before the second pause's time");
  // the first pause still on at 12:30: the second will not run, so the pause route stays open
  const p1on = { ...emptyPause(), on: true, since: z("16:30:00").toISOString() };
  assert.equal(loadAfternoonRefusal({ ...base, pause: p1on, now: due, stop: null }), null);
  // recorded as skipped, or after flat: open
  assert.equal(loadAfternoonRefusal({ ...base, day: baseDay({ ...day.phases, [MIDDAY2_SKIPPED_PHASE]: "x" }), now: due, stop: ownStop, equity: 20000 }), null);
  // the pure rule
  assert.equal(secondCloseoutPending(day, due, resumedGo, null, false), true);
  assert.equal(secondCloseoutPending(day, due, resumedGo, null, true), false, "after an afternoon window it never runs");
  assert.equal(secondCloseoutPending(day, due, { ...resumedGo, resumedBy: "load afternoon" }, null, false), false);
  assert.equal(secondCloseoutPending(day, due, resumedGo, { ...emptyPause(), on: true, since: due.toISOString() }, false), true);
  assert.equal(secondCloseoutPending(baseDay({ ...day.phases, [MIDDAY2_PHASE]: "x", midday2Flat: "yes" }), due, resumedGo, null, false), false);
});

test("G1-1 (the reviewer's P-C2 and P-C3): own stop, the second close-out not flat, the position closed by hand: `load afternoon` refused until flat, then accepted, and no false 5-minute alert", async () => {
  const w = await armedDay({ loadAfternoon: true });
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 1, 10);
  r.ownerSays("stop", "18:10:00");
  await r.at("18:10:05");
  sim.refuseSellIf = () => true;
  await r.at("18:30:00");
  await until(() => r.said("alerts").some((t) => t.includes("the second mid-day close-out is NOT FLAT yet")));
  await until(() => !r.worker["inflight"].has("midday"));
  closeByHand(sim, "AAA");
  sim.refuseSellIf = null;
  r.ownerSays("load afternoon", "18:30:05");
  await r.at("18:30:06");
  assert.ok(r.said("commands").includes("Not started: the second mid-day close-out has not finished flat yet."), r.said("commands").slice(-1).join(""));
  assert.equal(await phase(w, LOAD_AFTERNOON_PHASE), undefined);
  // the next try finds the account flat
  for (let k = 0; k < 10 && !(await phase(w, MIDDAY2_PHASE)); k++) {
    await r.at(new Date(Math.max(z("18:30:30").getTime(), sim.simMs) + 20_000 * k).toISOString());
    await until(() => !r.worker["inflight"].has("midday"));
  }
  assert.equal((await r.store.getDay(D))!.phases.midday2Flat, "yes");
  const t0 = sim.simMs;
  r.ownerSays("load afternoon", new Date(t0 + 1_000).toISOString());
  await r.at(new Date(t0 + 2_000).toISOString());
  await r.at(new Date(t0 + 6_000).toISOString());
  await until(async () => Boolean(await phase(w, LOAD_AFTERNOON_PHASE)));
  assert.ok(await phase(w, LOAD_AFTERNOON_PHASE), "accepted once the second close-out is flat");
  for (const t of ["18:33:00", "18:34:00", "18:35:00", "18:36:00", "18:37:00"]) await r.at(t);
  assert.equal(r.said("alerts").filter((t) => t.includes("second mid-day close-out is still NOT FLAT after 5 minutes")).length, 0);
});

// ---------------- G1-2: no stop raise near or during the second close-out ----------------

test("G1-2: no stop raise from 10 s before the second pause until its close-out has finished flat; raises allowed again after flat and on a day it is skipped", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  const id = await hold(sim, r.store, "AAA", 10, 50);
  await r.at("18:29:40");
  const k: any = r.worker;
  const NEAR = "a close-out is near or running";
  r.setNow("18:29:45");
  assert.notEqual(k.trailBlocked("AAA", id), NEAR, "15 s before: not yet");
  r.setNow("18:29:51");
  assert.equal(k.trailBlocked("AAA", id), NEAR, "within 10 s of the second pause");
  r.setNow("18:30:00");
  assert.equal(k.trailBlocked("AAA", id), NEAR, "while the second close-out runs");
  await r.worker.tick();
  await until(async () => Boolean(await phase(w, MIDDAY2_PHASE)) && !r.worker["inflight"].has("midday"));
  await r.at("18:31:00");
  assert.notEqual(k.trailBlocked("AAA", id), NEAR, "after flat");

  // a day the second pause is skipped (the first pause never ended)
  const s = await armedDay();
  await s.r.at("16:30:00");
  await until(async () => Boolean(await phase(s, MIDDAY_PHASE)));
  s.sim.advanceTo(z("18:00:00").getTime());
  const id2 = await hold(s.sim, s.r.store, "BBB", 1, 10);
  await s.r.at("18:30:00");
  await until(async () => Boolean(await phase(s, MIDDAY2_SKIPPED_PHASE)));
  await s.r.at("18:30:10");
  assert.notEqual((s.r.worker as any).trailBlocked("BBB", id2), NEAR, "skipped: not held back");
});

// ---------------- G1-3: the guards whose breaks survived ----------------

test("R22 (the reviewer's P-B): after the second pause is skipped, the second close-out no longer owns selling for the rest of the day", async () => {
  const w = await armedDay();
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await r.at("18:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY2_SKIPPED_PHASE)));
  r.ownerSays("go", "18:35:00");
  await r.at("18:35:05");
  await r.at("18:35:10");
  assert.equal(r.worker["middayOwnsSelling"], false);
  assert.equal(r.worker["middayOwnsSellingAt"]((await r.store.getDay(D))!, z("19:00:00")), false);
});

test("R28 (the reviewer's P-A): a restart with a new release while the second close-out is not flat: not-flat-yet, the new process finishes the close-out, no resume on its own", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50);
  sim.refuseSellIf = () => true;
  await r.at("18:30:00");
  await until(() => r.said("alerts").some((t) => t.includes("the second mid-day close-out is NOT FLAT yet")));
  await until(() => !r.worker["inflight"].has("midday"));
  const r2 = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, store: r.store, bot: w.bot, log: (_l, e, d) => void w.events.push({ e, d }) });
  r2.worker.setStartInfo({ deploy: true, release: "NEWREL99" });
  await r2.at("18:31:00");
  await r2.at("18:31:05");
  assert.equal((await readPause2(r.store, D))!.on, true, "still paused after the restart");
  assert.ok(rowsOf(w).some((e) => e.event === "midday_startup" && e.data.action === "not-flat-yet" && e.data.pause === 2));
  sim.refuseSellIf = null;
  for (let k = 0; k < 20 && !(await phase(w, MIDDAY2_PHASE)); k++) {
    await r2.at(new Date(Math.max(z("18:31:30").getTime(), sim.simMs) + 20_000 * k).toISOString());
    await until(() => !r2.worker["inflight"].has("midday"));
  }
  assert.equal((await r.store.getDay(D))!.phases.midday2Flat, "yes", "the new process finished the second close-out");
  await r2.at("18:35:00");
  await r2.at("18:35:05");
  assert.equal((await readPause2(r.store, D))!.on, true, "no automatic resume (the start came before flat)");
  assert.ok(!r2.said("commands").some((t) => t.startsWith("Resumed after release")));
  assert.equal(sim.oversellAttempts, 0);
});

test("R15: the gate reads the second pause's record from the caching store's memory, so it adds no database read per entry", async () => {
  const inner = new MemoryStore();
  let t = z("18:35:00").getTime();
  const store = new CachingStore(inner, () => t);
  const broker = new FakeBroker();
  const now = () => new Date(t);
  const governor = new Governor(() => t);
  const view = new BrokerView(broker, () => t);
  const say = async () => true;
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now, sleep: async () => undefined });
  await ensureDay({ broker, store, now, say: say as any, liquidator } as any, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" } });
  await updatePause(store, D, { ...resumedGo }, 1);
  await updatePause(store, D, { on: true, since: z("18:30:00").toISOString(), reason: "second mid-day cycle" }, 2);
  const gate = new OrderGate({ broker, store, view, governor, now, say: say as any, note: () => undefined });
  const signal = (symbol: string): Signal => ({ symbol, price: 50, tradeTime: new Date(t - 5000), stopPrice: 49.25, takeProfitPrice: 50.12 });
  const orig = inner.getControl.bind(inner);
  let reads = 0;
  inner.getControl = (async (key: string) => { if (key === midday2Key(D)) reads++; return orig(key); }) as Store["getControl"];
  for (const s of ["AAA", "BBB", "CCC", "DDD"]) assert.deepEqual(await gate.enter(signal(s)), { status: "refused", reason: MIDDAY_PAUSED_2 });
  assert.equal(reads, 0, "served from memory (the write above filled it)");
  t += 2_000; // past the short cache
  for (const s of ["EEE", "FFF", "GGG"]) assert.deepEqual(await gate.enter(signal(s)), { status: "refused", reason: MIDDAY_PAUSED_2 });
  assert.equal(reads, 1, "one database read for several entries");
});

test("R31: neither mid-day close-out starts beside an emergency, regular or carried close-out (the `closingOut` flag), and each starts once it clears", async () => {
  for (const n of [1, 2] as const) {
    const w = await armedDay();
    const { sim, r } = w;
    if (n === 2) await firstPauseThenGo(w);
    sim.advanceTo(z(n === 1 ? "16:00:00" : "18:00:00").getTime());
    await hold(sim, r.store, "AAA", 1, 10);
    const at = n === 1 ? "16:30:00" : "18:30:00";
    r.worker["closingOut"] = true;
    await r.at(at);
    await settle();
    assert.equal(r.worker["inflight"].has("midday"), false, `pause ${n}: no start while another close-out sells`);
    assert.equal(sim.sellLog.length, 0, `pause ${n}: nothing sold`);
    assert.equal(n === 1 ? await readPause(r.store, D).then((p) => p?.on ?? false) : await readPause2(r.store, D).then((p) => p?.on ?? false), false);
    r.worker["closingOut"] = false;
    await r.at(new Date(z(at).getTime() + 5_000).toISOString());
    await until(async () => Boolean(await phase(w, n === 1 ? MIDDAY_PHASE : MIDDAY2_PHASE)));
    assert.ok(await phase(w, n === 1 ? MIDDAY_PHASE : MIDDAY2_PHASE), `pause ${n}: runs once the flag clears`);
  }
});

// ---------------- G1-4: a malformed stored start of the second pause ----------------

test("G1-4: the deploy check's second-pause route fails closed when the second pause's stored start is not a readable time", () => {
  const day = { isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00"), phases: { [MIDDAY_PHASE]: "x", middayFlat: "yes", [MIDDAY2_PHASE]: "y", midday2Flat: "yes" } };
  const ok: DeployFacts = { now: z("18:40:00"), day, pause: resumedGo, pause2: { ...emptyPause(), on: true, since: z("18:30:00").toISOString() }, positions: 0, openOrders: 0, afterOneThirtyAllowed: false, michaelYes: "Michael in the session, 12:39 PM: yes, deploy it", reviewedCommit: "abc1234", checkedOutCommit: "abc1234def", gitStatus: "" };
  assert.deepEqual(deployRefusals(ok), []);
  const bad = { ...ok, pause2: { ...emptyPause(), on: true, since: "not a time" } };
  assert.ok(deployRefusals(bad).includes("mid-day pause route (second pause): the second mid-day pause's stored start is not a readable time"), deployRefusals(bad).join("; "));
  assert.equal(deployRoute(bad), null);
  assert.ok(deployRefusals({ ...ok, pause2: { ...emptyPause(), on: true } }).length > 0, "no stored start: refused");
});

// ---------------- G1-5: the re-screen reads the pause last ----------------

test("G1-5: the pause ending during the second check's day read is seen (the pause is read last): the old list is written back, no switch", async () => {
  const lists = [["AAA", "BBB"], ["ZZZ"]];
  let calls = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: lists[Math.min(calls++, 1)]!, names: {} }) });
  const store = w.r.store as Store;
  const origSet = store.setControl.bind(store);
  const origGet = store.getDay.bind(store);
  let armedTrap = false;
  store.setControl = (async (key: string, value: unknown) => {
    const out = await origSet(key, value);
    if (key === `live_names:${D}` && calls === 2) armedTrap = true;
    return out;
  }) as Store["setControl"];
  let fired = false;
  store.getDay = (async (date: string) => {
    const out = await origGet(date);
    if (armedTrap && !fired) {
      fired = true;
      await updatePause(store, D, { on: false, resumedAt: z("16:30:06").toISOString(), resumedBy: "go" });
    }
    return out;
  }) as Store["getDay"];
  const before = w.r.counts();
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(fired, true);
  assert.deepEqual((await store.getDay(D))!.liveList, ["AAA", "BBB"], "the old list written back");
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_list_restored" && e.data.why === "the pause ended meanwhile"));
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done"));
  assert.ok((await phase(w, "rescreen1"))!.startsWith("notswitched|"));
  assert.equal(w.r.counts().streamStops, before.streamStops, "the feed was not switched");
});

// ---------------- G2-2: the re-screen's outcomes ----------------

test("G2-2: a re-screen that ran but did not switch, and one that failed before trading resumed, are worded apart from a true skip", async () => {
  const at = z("16:31:00");
  assert.equal(rescreenWords(rescreenValue("notswitched", at, "the pause ended meanwhile")), "ran but did not switch the list (the pause ended meanwhile), so the earlier list stayed");
  assert.equal(rescreenWords(rescreenValue("skipped", at, rescreenFailedThenResumed(1, "timeout"))), "failed once, then trading resumed before the next try (last error: timeout), so the earlier list stayed");
  assert.equal(rescreenFailedThenResumed(2, ""), "failed 2 times, then trading resumed before the next try");
  assert.equal(rescreenWords(rescreenValue("skipped", at, "a load day keeps its 30-name list all day")), "did not run (a load day keeps its 30-name list all day)");

  // a failed try, then `go` before the retry
  let n = 0;
  const w = await armedDay({ screen: async () => { n++; if (n === 2) throw new Error("bars timed out"); return { symbols: ["AAA", "BBB"], names: {} }; } });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(() => n === 2);
  w.r.ownerSays("go", "16:30:20");
  await w.r.at("16:30:25");
  await w.r.at("16:31:00");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("skipped|") && v.endsWith("|failed once, then trading resumed before the next try (last error: bars timed out)"), v);
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data.afterFailedTries === 1));

  // a position held when the screen comes back: ran, not switched
  let m = 0;
  const p: W = await armedDay({ screen: async () => { m++; if (m === 2) await hold(p.sim, p.r.store, "QQQ", 1, 10); return { symbols: m === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }; } });
  await p.r.at("16:30:00");
  await until(async () => Boolean(await phase(p, MIDDAY_PHASE)));
  await p.r.at("16:30:05");
  await until(async () => Boolean(await phase(p, "rescreen1")));
  assert.ok((await phase(p, "rescreen1"))!.startsWith("notswitched|"));
  assert.ok(rowsOf(p).some((e) => e.event === "rescreen_skipped" && e.data.ran === true));
  p.r.ownerSays("go", "16:35:00");
  await p.r.at("16:35:05");
  await p.r.at("20:55:00");
  await until(async () => Boolean(await phase(p, "closeout")));
  await p.r.at("21:05:00");
  await until(async () => Boolean(await phase(p, "summary")));
  assert.match(summaryOf(p.r), /Re-screen at the mid-day pause: ran but did not switch the list \(Alpaca shows 1 position\(s\) and \d+ open order\(s\), so the account is not flat\), so the earlier list stayed\./);
});

// ---------------- G2-5 and the post's change line ----------------

test("G2-5: `rescreen_done` carries the names skipped for price; the post says how many names came in and went out, or that they are the same", async () => {
  let n = 0;
  const w = await armedDay({ screen: async () => {
    n++;
    if (n === 1) return { symbols: ["AAA", "BBB", "CCC"], names: {} };
    if (n === 2) return { symbols: ["BBB", "CCC", "DDD", "EEE"], names: {}, skippedForPrice: [{ symbol: "PRC", lastClose: 412.5 }] };
    return { symbols: ["BBB", "CCC", "DDD", "EEE"], names: {} };
  } });
  const { r } = w;
  await firstPauseThenGo(w);
  const row = rowsOf(w).find((e) => e.event === "rescreen_done")!;
  assert.deepEqual(row.data.skipped, [{ symbol: "PRC", lastClose: 412.5 }]);
  const post1 = r.said("trading").find((t) => t.startsWith("Live list for session 2"))!;
  assert.ok(post1.includes("\n2 in, 1 out.\n"), post1);
  await r.at("18:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY2_PHASE)));
  await r.at("18:30:05");
  await until(async () => Boolean(await phase(w, "rescreen2")));
  const post2 = r.said("trading").find((t) => t.startsWith("Live list for session 3"))!;
  assert.ok(post2.includes("\nThe same names as before.\n") && post2.endsWith("Paper trading only."), post2);
  assert.deepEqual(rowsOf(w).filter((e) => e.event === "rescreen_done")[1]!.data.skipped, []);
});

// ---------------- G2-3: the session 2 line and the 1:30 note ----------------

test("G2-3: the session 2 line's figures say what they cover; written late, it says `go` resumes, and the 1:30 note waits while the second close-out is not flat and is not repeated", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50);
  sim.refuseSellIf = () => true;
  await r.at("18:30:00");
  await until(() => r.said("alerts").some((t) => t.includes("the second mid-day close-out is NOT FLAT yet")));
  await until(() => !r.worker["inflight"].has("midday"));
  await r.at("19:30:05");
  await until(() => !r.worker["inflight"].has("midday"));
  assert.equal(await phase(w, MIDDAY_NOTE_PHASE), undefined, "no 1:30 note handled while the second close-out is not flat");
  assert.ok(!r.said("commands").some((t) => t.startsWith("1:30 PM CT")));
  sim.refuseSellIf = null;
  for (let k = 0; k < 10 && !(await phase(w, MIDDAY2_PHASE)); k++) {
    await r.at(new Date(Math.max(z("19:31:00").getTime(), sim.simMs) + 20_000 * k).toISOString());
    await until(() => !r.worker["inflight"].has("midday"));
  }
  const line = r.said("commands").find((t) => t.startsWith("Session 2 ("))!;
  // Round 3 (G2-3a): a worker that started before the open has no qualifier, as the morning line.
  assert.ok(line.includes("; rate-limit answers from Alpaca: 0. ") && !line.includes("since the worker started"), line);
  assert.ok(line.includes(" at day start, "), line);
  assert.ok(line.endsWith(lateResumeLine("1:30 PM CT", "2:00 PM CT")), line);
  assert.equal(lateResumeLine("1:30 PM CT", "2:00 PM CT"), "It is 1:30 PM CT or later, so a deploy no longer resumes trading on its own: send `go` to trade until 2:00 PM CT (the last entry).");
  assert.ok(await phase(w, MIDDAY_NOTE_PHASE), "the late line stands for the 1:30 note");
  await r.at("19:40:00");
  await r.at("19:40:05");
  assert.ok(!r.said("commands").some((t) => t.startsWith("1:30 PM CT")), "the note is not repeated");

  // the same for the morning line, when the first close-out finishes flat only after 1:30 PM
  const m = await armedDay();
  m.sim.advanceTo(z("16:00:00").getTime());
  await hold(m.sim, m.r.store, "AAA", 10, 50);
  m.sim.refuseSellIf = () => true;
  await m.r.at("16:30:00");
  await until(() => m.r.said("alerts").some((t) => t.includes("NOT FLAT yet")));
  await until(() => !m.r.worker["inflight"].has("midday"));
  m.sim.refuseSellIf = null;
  for (let k = 0; k < 10 && !(await phase(m, MIDDAY_PHASE)); k++) {
    await m.r.at(new Date(Math.max(z("19:31:00").getTime(), m.sim.simMs) + 20_000 * k).toISOString());
    await until(() => !m.r.worker["inflight"].has("midday"));
  }
  const morning = m.r.said("commands").find((t) => t.startsWith("Morning (open to"))!;
  assert.ok(morning.endsWith(lateResumeLine("1:30 PM CT", "2:00 PM CT")), morning);
  await m.r.at("19:40:00");
  await m.r.at("19:40:05");
  assert.ok(!m.r.said("commands").some((t) => t.startsWith("1:30 PM CT")));
});

// ---------------- G2-4 and the `status` notes ----------------

test("G2-4: `status` after `load afternoon` at the first pause says the second pause will not run; an early-close day says there is none; the second off reads plainly", async () => {
  const w = await armedDay({ loadAfternoon: true });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  r.ownerSays("load afternoon", "16:40:00");
  await r.at("16:40:05");
  await r.at("16:40:10");
  assert.ok(await phase(w, LOAD_AFTERNOON_PHASE));
  r.ownerSays("status", "16:41:00");
  await r.at("16:41:05");
  assert.ok(r.said("commands").some((t) => t.includes("\nSecond mid-day pause: will not run today (an afternoon load window was started)")), r.said("commands").slice(-1).join(""));

  const e = await armedDay({ early: true });
  e.r.ownerSays("status", "15:00:00");
  await e.r.at("15:00:05");
  assert.ok(e.r.said("commands").some((t) => t.includes("\nNo second mid-day pause today (its time is at or after today's last entry)")), e.r.said("commands").slice(-1).join(""));

  const off = await armedDay({ pause2: null });
  off.r.ownerSays("status", "15:00:00");
  await off.r.at("15:00:05");
  const st = off.r.said("commands").slice(-1).join("");
  assert.ok(st.includes("Settings: mid-day pause 10:30 AM CT (no second pause); live list size on a normal day 25 (a load day 30)"), st);
  assert.ok(!st.includes("No second mid-day pause today"), "with the setting off, the Settings line says it");
});

// ---------------- the `hold` wording on a two-pause day (CC's yes, round 2) ----------------

test("`hold` before the first pause on a two-pause day says it is for the first pause only; a one-pause day keeps the words exactly", async () => {
  const two = await armedDay();
  two.r.ownerSays("hold", "16:00:00");
  await two.r.at("16:00:05");
  assert.ok(two.r.said("commands").includes("Hold: after today's mid-day deploy I will stay paused until you send `go` (the first pause; the second needs its own `hold`)."), two.r.said("commands").slice(-1).join(""));
  const stop = await armedDay();
  stop.r.ownerSays("stop", "16:00:00");
  await stop.r.at("16:00:05");
  stop.r.ownerSays("hold", "16:00:10");
  await stop.r.at("16:00:15");
  assert.ok(stop.r.said("commands").includes("Hold noted (the first pause; the second needs its own `hold`). The stop flag is on: send `resume` to trade again before the 10:30 AM CT pause; after the mid-day close-out, `go` resumes trading."), stop.r.said("commands").slice(-1).join(""));
  const one = await armedDay({ pause2: null });
  one.r.ownerSays("hold", "16:00:00");
  await one.r.at("16:00:05");
  assert.ok(one.r.said("commands").includes("Hold: after today's mid-day deploy I will stay paused until you send `go`."), one.r.said("commands").slice(-1).join(""));
});

// ---------------- G2-1: the briefs ----------------

test("G2-1: both briefs name the second close-out's real records, the skip rule and the settings as CC's design, the refusal reason and where each list is read", () => {
  for (const name of ["daily-review-brief.md", "midday-review-brief.md"]) {
    const text = readFileSync(new URL(`../../../builds/${name}`, import.meta.url), "utf8");
    const p = text.split("\n").find((l) => l.startsWith("**Three sessions a day"))!;
    assert.ok(p, name);
    assert.ok(!p.includes("`midday_closeout`"), `${name}: no row of that name exists`);
    for (const must of ["`midday2_closeout` row per try (`date`, `step`", "path \"midday\"", "`timing.dueAt`", "`governor_stats`", "paused for the second mid-day pause", "CC's design point 4, for Michael to confirm, not part of his request A", "before the second pause's time", "no `midday2_skipped` row", "\"Live list for session 2\"", "`rescreen2`", "the first pause from 9:00 to 10:30 only", "the setting \"off\""]) {
      assert.ok(p.includes(must), `${name}: ${must}`);
    }
    assert.ok(!/[\u2013\u2014]/.test(p), `${name}: no dashes`);
  }
  const daily = readFileSync(new URL("../../../builds/daily-review-brief.md", import.meta.url), "utf8");
  assert.ok(daily.split("\n").find((l) => l.startsWith("**Names skipped for price at the screen"))!.includes("check its `rescreen_done` row's `ceilingUsd` and `skipped` the same way"));
  const midday = readFileSync(new URL("../../../builds/midday-review-brief.md", import.meta.url), "utf8");
  assert.ok(midday.includes("by about 12:35 with the default 12:30"));
});

// ---------------- round 2, second part: the guards whose deliberate breaks survived the first round 2 tests ----------------

test("G1-1: the pure rule counts a second pause that has started, whatever the first pause's record alone would say", () => {
  configureMiddayPauses({ first: 630, second: 750 }); // the defaults (a rig above may have switched the second off)
  const day = baseDay({ [MIDDAY_PHASE]: z("16:31:00").toISOString(), middayFlat: "yes" });
  const due = z("18:30:00.500");
  const started = { ...emptyPause(), on: true, since: due.toISOString(), reason: "second mid-day cycle" };
  assert.equal(secondCloseoutPending(day, due, null, started, false), true, "the first pause's record not given");
  assert.equal(secondCloseoutPending(day, due, { ...resumedGo, resumedBy: "load afternoon" }, started, false), true, "a first record that alone gives a skip reason");
  assert.equal(secondCloseoutPending(day, due, null, null, false), false, "neither record: it will not run");
});

test("G1-2: a day the second pause is skipped and writing `midday2Skipped` fails: the worker's own mark ends the quiet time", async () => {
  const s = await armedDay();
  const store = s.r.store as Store;
  const orig = store.updateDay.bind(store);
  let refused = 0;
  store.updateDay = (async (date: string, patch: any) => {
    if (patch?.phases?.[MIDDAY2_SKIPPED_PHASE]) {
      refused++;
      throw new Error("the database did not answer (test)");
    }
    return orig(date, patch);
  }) as Store["updateDay"];
  await s.r.at("16:30:00");
  await until(async () => Boolean(await phase(s, MIDDAY_PHASE)));
  s.sim.advanceTo(z("18:00:00").getTime());
  const id = await hold(s.sim, s.r.store, "BBB", 1, 10);
  await s.r.at("18:30:00");
  await until(() => refused > 0 && !s.r.worker["inflight"].has("midday"));
  await s.r.at("18:30:10");
  assert.ok(refused > 0, "the skip write was tried and failed");
  assert.equal(await phase(s, MIDDAY2_SKIPPED_PHASE), undefined);
  assert.equal(s.r.worker["midday2SkippedDate"], D, "held in memory");
  assert.notEqual((s.r.worker as any).trailBlocked("BBB", id), "a close-out is near or running");
});

test("G1-2: on a day an afternoon load window was started, the seconds before the second pause's time are not held back (it will not run)", async () => {
  const w = await armedDay({ loadAfternoon: true });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  r.ownerSays("load afternoon", "16:40:00");
  await r.at("16:40:05");
  await r.at("16:40:10");
  assert.ok(await phase(w, LOAD_AFTERNOON_PHASE));
  for (const t of ["17:10:00", "17:10:05", "17:10:30"]) await r.at(t);
  await until(async () => Boolean(await phase(w, AFTERNOON_FLAT_PHASE)));
  assert.ok(await phase(w, AFTERNOON_FLAT_PHASE), "the window's close-out finished flat");
  await r.at("18:29:40");
  r.setNow("18:29:55");
  assert.equal(await phase(w, MIDDAY2_SKIPPED_PHASE), undefined, "not recorded yet (that happens at the second pause's time)");
  assert.notEqual((r.worker as any).trailBlocked("AAA", "any"), "a close-out is near or running");
});

test("G1-5: an afternoon screen asked for while the pause is read last is seen: the old list is written back, recorded as not switched (round 3)", async () => {
  const lists = [["AAA", "BBB"], ["ZZZ"]];
  let calls = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: lists[Math.min(calls++, 1)]!, names: {} }) });
  const store = w.r.store as Store;
  const origSet = store.setControl.bind(store);
  const origGetDay = store.getDay.bind(store);
  const origGet = store.getControl.bind(store);
  let armedTrap = false;
  let dayReadAfterWrite = false;
  store.setControl = (async (key: string, value: unknown) => {
    const out = await origSet(key, value);
    if (key === `live_names:${D}` && calls === 2) armedTrap = true;
    return out;
  }) as Store["setControl"];
  store.getDay = (async (date: string) => {
    const out = await origGetDay(date);
    if (armedTrap) dayReadAfterWrite = true;
    return out;
  }) as Store["getDay"];
  let fired = false;
  store.getControl = (async (key: string) => {
    const out = await origGet(key);
    if (dayReadAfterWrite && !fired && key === middayKey(D)) {
      fired = true;
      w.r.worker["afternoonScreenState"] = { date: D, route: "pause", state: "running", readyAt: 0 };
    }
    return out;
  }) as Store["getControl"];
  const before = w.r.counts();
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  w.r.worker["afternoonScreenState"] = null;
  assert.equal(fired, true);
  assert.deepEqual((await store.getDay(D))!.liveList, ["AAA", "BBB"], "the old list written back");
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_list_restored" && e.data.why === RESCREEN_WINDOW_ASKED));
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done"));
  const v = (await phase(w, "rescreen1"))!;
  // Round 3 (G2-2a): the screen had run, so "notswitched", with `ran: true`.
  assert.ok(v.startsWith("notswitched|") && v.endsWith(`|${RESCREEN_WINDOW_ASKED}`), v);
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data.why === RESCREEN_WINDOW_ASKED && e.data.ran === true));
  assert.equal(w.r.counts().streamStops, before.streamStops, "the feed was not switched");
});

test("G2-3a: the session 2 line names the worker's start time when it started after the open", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  const r2 = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, store: r.store, bot: w.bot, log: (_l, e, d) => void w.events.push({ e, d }) });
  await r2.at("17:00:00");
  await r2.at("17:00:05");
  await r2.at("18:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY2_PHASE)));
  await r2.at("18:30:05");
  const line = r2.said("commands").find((t) => t.startsWith("Session 2 ("))!;
  assert.ok(line, r2.said("commands").slice(-2).join(" | "));
  assert.ok(line.includes("; rate-limit answers from Alpaca since the worker started at 11:00 AM CT: 0. "), line);
});

test("`hold` during the first pause on a two-pause day says it is for the first pause only", async () => {
  const w = await armedDay();
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  w.r.ownerSays("hold", "16:31:00");
  await w.r.at("16:31:05");
  assert.ok(w.r.said("commands").includes("Hold: after a mid-day deploy today I stay paused (the first pause; the second needs its own `hold`). Send `go` to trade until 2:00 PM CT (the last entry)."), w.r.said("commands").slice(-1).join(""));
});

// ---------------- round 3 (group 2 round 2): wording and records ----------------

test("G2-3a (round 3): a worker running since before the previous day's summary: the session 2 line has no \"since the worker started\", as the morning line", async () => {
  const D2 = "2026-11-03";
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.calendar = [{ date: "2026-11-02", open: "09:30", close: "16:00" }, { date: D2, open: "09:30", close: "16:00" }];
  const events: Array<{ e: string; d: any }> = [];
  const bot = new FakeBot();
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (_l, e, d) => void events.push({ e, d }) });
  const day2 = async (name: string) => (await r.store.getDay(D2))?.phases[name];
  // Day 1 (Monday 2026-11-02): the worker runs from the evening before, through the day and its daily summary.
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  for (const t of ["14:15:00", "14:25:00", "14:30:05", "16:30:00", "16:30:05", "20:45:00", "20:55:00"]) await r.at(t);
  await r.at("21:05:00");
  await until(async () => Boolean((await r.store.getDay(D))!.phases.summary));
  assert.ok((await r.store.getDay(D))!.phases.summary, "day 1's summary ran (the governor's day figures reset)");
  // Day 2 (Tuesday 2026-11-03), the same process: limits approved that evening, then two pauses.
  await r.at("2026-11-02T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-02T22:20:00Z");
  await r.at("2026-11-02T22:20:10Z");
  for (const t of ["2026-11-03T14:15:00Z", "2026-11-03T14:25:00Z", "2026-11-03T14:30:05Z", "2026-11-03T16:30:00Z"]) await r.at(t);
  await until(async () => Boolean(await day2(MIDDAY_PHASE)));
  await r.at("2026-11-03T16:30:05Z");
  await until(async () => Boolean(await day2("rescreen1")));
  r.ownerSays("go", "2026-11-03T16:35:00Z");
  await r.at("2026-11-03T16:35:05Z");
  await r.at("2026-11-03T18:30:00Z");
  await until(async () => Boolean(await day2(MIDDAY2_PHASE)));
  await r.at("2026-11-03T18:30:05Z");
  const line = r.said("commands").find((t) => t.startsWith("Session 2 ("))!;
  assert.ok(line, r.said("commands").slice(-3).join(" | "));
  assert.ok(line.includes("; rate-limit answers from Alpaca: 0. "), line);
  assert.ok(!line.includes("since the worker started"), line);
});

test("G2-2 (round 3): `load afternoon` asked for while the re-screen's screen runs: stored \"notswitched\" with `ran: true`, worded \"ran but did not switch the list\"", async () => {
  let n = 0;
  const w: W = await armedDay({ screen: async () => {
    n++;
    if (n === 2) w.r.worker["afternoonScreenState"] = { date: D, route: "pause", state: "running", readyAt: 0 };
    return { symbols: n === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} };
  } });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  w.r.worker["afternoonScreenState"] = null;
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("notswitched|") && v.endsWith(`|${RESCREEN_WINDOW_ASKED}`), v);
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data.why === RESCREEN_WINDOW_ASKED && e.data.ran === true));
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done"));
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["AAA", "BBB"], "the list was not switched");
  assert.equal(rescreenWords(v), `ran but did not switch the list (${RESCREEN_WINDOW_ASKED}), so the earlier list stayed`);
});

test("G2-2 (round 3): a failed try, then `load afternoon` before the next try: \"failed once, then the afternoon load window was asked for before the next try\", never \"did not run\"", async () => {
  let n = 0;
  const w: W = await armedDay({ loadAfternoon: true, screen: async (o) => {
    n++;
    if (o?.load) return { symbols: ["CHP1", "CHP2"], names: {} };
    if (n === 2) throw new Error("bars timed out");
    return { symbols: ["AAA", "BBB"], names: {} };
  } });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(() => rowsOf(w).some((e) => e.event === "rescreen_failed"));
  w.r.ownerSays("load afternoon", "16:30:10");
  for (const t of ["16:30:15", "16:30:20", "16:30:25"]) await w.r.at(t);
  await until(async () => Boolean(await phase(w, "rescreen1")));
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("skipped|") && v.endsWith("|failed once, then the afternoon load window was asked for before the next try (last error: bars timed out)"), v);
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data.afterFailedTries === 1));
  assert.equal(rescreenWords(v), "failed once, then the afternoon load window was asked for before the next try (last error: bars timed out), so the earlier list stayed");
});

test("G2-2 (round 3): a failed try, then no entries left before the next try: worded as failed, not \"did not run\"", async () => {
  let n = 0;
  const w: W = await armedDay({ screen: async () => {
    n++;
    if (n === 2) throw new Error("bars timed out");
    return { symbols: ["AAA", "BBB"], names: {} };
  } });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(() => rowsOf(w).some((e) => e.event === "rescreen_failed"));
  await w.r.at("20:00:05"); // the pause still on, past the last entry (2:00 PM CT), before the next try's pass
  await until(async () => Boolean(await phase(w, "rescreen1")));
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.endsWith("|failed once, then no entries were left today before the next try (last error: bars timed out)"), v);
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data.afterFailedTries === 1));
  assert.equal(rowsOf(w).filter((e) => e.event === "rescreen_failed").length, 1, "no further try");
});

test("round 3 notes: `rescreen_done` says why when there is no price ceiling; the briefs and fly.toml name the bad first pause with the second \"off\"", async () => {
  let n = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: ++n === 1 ? ["AAA", "BBB"] : ["CCC"], names: {} }) });
  // the stored largest position made unreadable before the pause: no ceiling at the re-screen
  const day = (await w.r.store.getDay(D))!;
  await w.r.store.updateDay(D, { limits: { ...day.limits, maxPositionUsd: Number.NaN } } as any);
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  const row = rowsOf(w).find((e) => e.event === "rescreen_done")!;
  assert.ok(row, "the re-screen switched the list");
  assert.equal(row.data.ceilingUsd, null);
  assert.ok(typeof row.data.why === "string" && (row.data.why as string).length > 0, String(row.data.why));
  // with a ceiling (the other tests' days), no `why`
  const w2: W = await armedDay({ screen: async () => ({ symbols: ["AAA"], names: {} }) });
  await w2.r.at("16:30:00");
  await until(async () => Boolean(await phase(w2, MIDDAY_PHASE)));
  await w2.r.at("16:30:05");
  await until(async () => Boolean(await phase(w2, "rescreen1")));
  const row2 = rowsOf(w2).find((e) => e.event === "rescreen_done")!;
  assert.equal(row2.data.ceilingUsd, 300);
  assert.equal("why" in row2.data, false);
  for (const name of ["daily-review-brief.md", "midday-review-brief.md"]) {
    const p = readFileSync(new URL(`../../../builds/${name}`, import.meta.url), "utf8").split("\n").find((l) => l.startsWith("**Three sessions a day"))!;
    assert.ok(p.includes("so a bad first pause with the second set \"off\" turns the second pause on at 12:30"), name);
    assert.ok(p.includes("\"about 12:35\"") && p.includes("CC's reading of \"run exactly like the 10:30 one\", for Michael to confirm"), name);
    assert.ok(p.includes("a window asked for before the screen ran"), name);
    assert.ok(p.includes("`why` (only when `ceilingUsd` is null"), name);
  }
  assert.ok(readFileSync(new URL("../../../builds/midday-review-brief.md", import.meta.url), "utf8").includes("the list in force for session 2 (the list re-screened at the first pause, or the morning list if `rescreen1` did not switch)"));
  assert.match(readFileSync(new URL("../fly.toml", import.meta.url), "utf8"), /a bad first pause with the second set "off" turns the second pause ON at 12:30/);
});

// ---------------- round 4 (group 1 round 3, breaks E2 and E3): each skip in rescreenStep ends the step ----------------

test("E3: the pause ends before the re-screen's first try (no failed try): the screen is not called again and the stored value stays the skip's words", async () => {
  let calls = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: ++calls === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }) });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  const base = calls;
  assert.equal(await phase(w, "rescreen1"), undefined, "the re-screen has not started yet");
  await updatePause(w.r.store as Store, D, { on: false, resumedAt: z("16:30:02").toISOString(), resumedBy: "go" });
  for (const t of ["16:30:05", "16:30:10", "16:30:40", "16:31:20"]) await w.r.at(t);
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(calls, base, "the screen was not called again");
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("skipped|") && v.endsWith("|trading resumed before it could run"), v);
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done" || e.event === "rescreen_failed"));
  assert.equal(rowsOf(w).filter((e) => e.event === "rescreen_skipped").length, 1, "one skip row");
});

test("E2: an afternoon screen asked for before the re-screen's first try: the screen is not called again and the stored value stays the skip's words", async () => {
  let calls = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: ++calls === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }) });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  const base = calls;
  assert.equal(await phase(w, "rescreen1"), undefined, "the re-screen has not started yet");
  w.r.worker["afternoonScreenState"] = { date: D, route: "pause", state: "running", readyAt: 0 };
  try {
    for (const t of ["16:30:05", "16:30:10", "16:30:40", "16:31:20"]) await w.r.at(t);
    await until(async () => Boolean(await phase(w, "rescreen1")));
  } finally {
    w.r.worker["afternoonScreenState"] = null;
  }
  assert.equal(calls, base, "the screen was not called again");
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("skipped|") && v.endsWith(`|${RESCREEN_WINDOW_ASKED}`), v);
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done" || e.event === "rescreen_failed"));
  assert.equal(rowsOf(w).filter((e) => e.event === "rescreen_skipped").length, 1, "one skip row");
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["AAA", "BBB"]);
});
