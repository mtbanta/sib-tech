// Piece 1 (the shadow watch): the group 1 round 3 reviewer's pinning tests, its fix for its finding B1 (test only), adopted as written,
// pending Michael's answer on the round 3 verdict. Each passes on f108f09 and fails with one of the reviewer's surviving breaks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SimBroker } from "./sim-broker.ts";
import { rig } from "./rig.ts";
import { FakeBot, settings as testSettings } from "./helpers.ts";
import { AlpacaTrading } from "../src/alpaca-trading.ts";
import { LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import { MIDDAY_PHASE } from "../src/midday.ts";
import { CLOSEOUT_QUIET_MS } from "../src/trail.ts";
import { ShadowWatch, WATCH_REQUEST_TIMEOUT_MS, type ShadowDeps } from "../src/shadow-watch.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("pin 1 (main wiring): the shadow's busy is the worker's shadowBusy, wired before the worker starts; the snapshot limit is passed through", () => {
  const m = src("src/main.ts");
  assert.match(m, /\n  busy: \(\) => shadowBusy\(\),\n/);
  const wire = m.indexOf("\nshadowBusy = () => worker.shadowBusy();\n");
  assert.ok(wire > 0, "shadowBusy wired to the worker");
  assert.ok(wire < m.indexOf("\nworker.start();\n"), "wired before the worker starts");
  assert.match(m, /snapshots: \(symbols, timeoutMs\) => data\.snapshotsRaw\(symbols, timeoutMs\),/);
  assert.match(m, /let shadowBusy: \(\) => boolean = \(\) => true;/, "busy until wired (fails closed)");
});

test("pin 2 (b's invariant): a request's limit is never longer than the close-out's quiet period, so one sent before it ends by the pause", () => {
  assert.ok(WATCH_REQUEST_TIMEOUT_MS <= CLOSEOUT_QUIET_MS, `${WATCH_REQUEST_TIMEOUT_MS} <= ${CLOSEOUT_QUIET_MS}`);
});

test("pin 3 (d): the bulk asset read is counted in the request budget and the rate reports", async () => {
  const sent: string[] = [];
  const rates: string[] = [];
  const t = new AlpacaTrading(testSettings, { retryDelayMs: 0, onSend: (p) => void sent.push(p), onRate: (i) => void rates.push(i.path), fetchImpl: (async () => new Response(JSON.stringify([{ symbol: "AAA", tradable: true, status: "active" }]), { status: 200, headers: { "x-ratelimit-remaining": "190" } })) as any });
  await t.activeTradableSymbols();
  assert.deepEqual(sent, ["/v2/assets"]);
  assert.deepEqual(rates, ["/v2/assets"]);
});

test("pin 4 (e): the pre-filter's tries wait 30 s, then 60 s (a growing wait)", async () => {
  const OPEN = Date.parse("2026-12-14T14:30:00Z");
  let now = OPEN - 14 * 60_000;
  const at: number[] = [];
  const deps: ShadowDeps = {
    enabled: true, watchSetSize: 300, minDollarVolume: 1e8, now: () => new Date(now), log: () => undefined,
    universe: async () => { at.push(now); throw new Error("down"); },
    dailyBars: async () => new Map(), tradableSymbols: async () => new Set(), snapshots: async () => ({ body: {}, rateRemaining: null }), busy: () => false,
  };
  const sw = new ShadowWatch(deps);
  while (now <= OPEN) {
    sw.onPass({ date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [], ceilingUsd: 200, cushionFraction: null, liveList: ["AAA"] });
    for (let i = 0; i < 20; i++) await Promise.resolve();
    now += 5_000;
  }
  assert.deepEqual(at.map((t) => (t - at[0]!) / 1000), [0, 30, 90]);
});

test("pin 5 (a): the quiet period before the afternoon load window's close-out makes the shadow busy, until that close-out finished flat", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot: new FakeBot(), middayPause2: 750 });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  const k: any = r.worker;
  // A window started at 17:50 UTC (11:50 CT) ends at 18:20 UTC, inside pause 2's watch window (18:15 to 18:29:50 UTC).
  const start = new Date(Date.UTC(2026, 10, 2, 17, 50));
  const end = start.getTime() + 30 * 60_000;
  k.lastDay = { ...k.lastDay, phases: { ...k.lastDay.phases, [MIDDAY_PHASE]: new Date(Date.UTC(2026, 10, 2, 16, 31)).toISOString(), [LOAD_AFTERNOON_PHASE]: start.toISOString() } };
  r.setNow(new Date(end - 15_000).toISOString());
  assert.equal(k.shadowBusy(), false, "15 s before the window's end");
  r.setNow(new Date(end - 9_000).toISOString());
  assert.equal(k.shadowBusy(), true, "within 10 s of the window's end");
  r.setNow(new Date(end + 60_000).toISOString());
  assert.equal(k.shadowBusy(), true, "its close-out has not finished flat");
  k.lastDay = { ...k.lastDay, phases: { ...k.lastDay.phases, afternoonFlat: new Date(end + 30_000).toISOString() } };
  assert.equal(k.shadowBusy(), false, "after it finished flat");
});

// A small watch on a fake clock: one name that passes the pre-filter; snapshot calls recorded; a round fails when failAt says so.
function miniWatch(failAt: (now: number) => boolean) {
  const OPEN = Date.parse("2026-12-14T14:30:00Z");
  const pause = OPEN + 120 * 60_000;
  let now = OPEN - 14 * 60_000;
  const snaps: number[] = [];
  const universe: number[] = [];
  const sw = new ShadowWatch({
    enabled: true, watchSetSize: 300, minDollarVolume: 1e8, now: () => new Date(now), log: () => undefined,
    universe: async () => (universe.push(now), ["AAA"]),
    dailyBars: async () => new Map([["AAA", Array.from({ length: 5 }, (_, i) => ({ t: `2026-12-0${i + 1}T05:00:00Z`, o: 50, h: 50, l: 50, c: 50, v: 5_000_000 }))]]),
    tradableSymbols: async () => new Set(["AAA"]),
    snapshots: async () => { snaps.push(now); if (failAt(now)) throw new Error("down"); return { body: { AAA: { latestTrade: { p: 51, t: new Date(now).toISOString() } } }, rateRemaining: 190 }; },
    busy: () => false, // the deadline alone (the worker's busy is pinned apart)
  });
  const ctx = { date: "2026-12-14", openAt: new Date(OPEN), closeAt: new Date(OPEN + 390 * 60_000), loadDay: false, approved: true, pauses: [new Date(pause)], ceilingUsd: 200, cushionFraction: null, liveList: ["AAA"] };
  const pass = async (at: number) => { now = at; sw.onPass(ctx); for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const passes = async (from: number, to: number) => { for (let x = from; x <= to; x += 5_000) await pass(x); };
  return { OPEN, pause, snaps, universe, pass, passes };
}

test("pin 6 (b): with busy never on, the window's deadline alone stops a round later than 10 s before the pause (a late pass, then a failure's wait)", async () => {
  const w = miniWatch((now) => now === Date.parse("2026-12-14T16:30:00Z") - 65_000);
  await w.passes(w.OPEN - 14 * 60_000, w.OPEN + 16 * 60_000);
  await w.passes(w.pause - 15 * 60_000, w.pause - 95_000);
  await w.pass(w.pause - 65_000); // a pass 25 s late: the round due at pause - 90 s starts now and fails (next due at pause - 5 s)
  await w.passes(w.pause - 5_000, w.pause + 30_000);
  const late = w.snaps.filter((s) => s > w.pause - 10_000);
  assert.deepEqual(late.map((s) => (w.pause - s) / 1000), [], "no request later than 10 s before the pause");
  assert.ok(w.snaps.includes(w.pause - 65_000), "the failed round ran");
});

test("pin 7 (a): each close-out and sale flag alone makes the shadow busy (the mid-day selling owner, the close-out, carried and mid-day steps)", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot: new FakeBot(), middayPause2: 750 });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  const k: any = r.worker;
  r.setNow("14:35:00");
  assert.equal(k.shadowBusy(), false, "an ordinary morning moment");
  k.middayOwnsSelling = true;
  assert.equal(k.shadowBusy(), true, "the mid-day cycle owns selling");
  k.middayOwnsSelling = false;
  for (const name of ["closeout", "carried", "midday"]) {
    k.inflight.add(name);
    assert.equal(k.shadowBusy(), true, name);
    k.inflight.delete(name);
  }
  assert.equal(k.shadowBusy(), false);
});

test("pin 8 (e): the pre-filter never starts earlier than 14 minutes before the open, even with today's list stored", async () => {
  const w = miniWatch(() => false);
  await w.passes(w.OPEN - 30 * 60_000, w.OPEN - 14 * 60_000 - 5_000);
  assert.equal(w.universe.length, 0);
  await w.passes(w.OPEN - 14 * 60_000, w.OPEN - 13 * 60_000);
  assert.equal(w.universe.length, 1);
});
