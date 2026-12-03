// The trail trials' fuzz: one trial against the fake Alpaca with no made-up fault, only slow answers, late lists, late replaces, partial fills, triggers and
// sales in the measured spread, and any price walk, all from one seed. Alpaca works correctly in every one, so none may read FAIL. No network. Paper only.
import { rig, START } from "./trail-trials-rig.ts";

function randomRig(seed: number) {
  let x = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => ((x = (Math.imul(x ^ (x >>> 15), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909)) >>> 0), (x = (x + 0x6d2b79f5) >>> 0), x / 2 ** 32);
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const one = <V,>(...v: V[]): V => v[Math.floor(rnd() * v.length)]!;
  const r = rig();
  r.a.latencyMs = between(20, 350);
  r.a.fillMs = between(100, 1_500);
  r.a.limitFillMs = between(100, 4_000);
  r.a.stopFillMs = one(between(300, 2_500), between(2_000, 6_000), between(5_000, 20_000));
  r.a.triggerSubmitMs = one(between(4, 70), between(4, 70), between(500, 7_671));
  r.a.cancelMs = between(50, 3_000);
  r.a.openLagMs = one(0, 0, between(0, 6_000));
  r.a.posLagMs = one(0, 0, between(0, 6_000));
  r.a.listLagMs = one(0, between(0, 4_000));
  r.a.pendingReplaceMs = one(0, 0, between(50, 1_500));
  r.a.siblingCancelMs = one(0, between(1, 5));
  r.a.partialQty = one(0, 1, 2);
  r.a.restMs = between(200, 12_000);
  r.a.tradeAgeMs = one(null, between(0, 9_000));
  const walk: number[] = [50];
  const step = one(0.002, 0.01, 0.03, 0.08);
  for (let i = 1; i < 1_500; i++) walk.push(Math.max(45, walk[i - 1]! + (rnd() - 0.5) * 2 * step));
  r.a.price = (_s, t) => Math.round(walk[Math.min(walk.length - 1, Math.max(0, Math.floor((t - START) / 100)))]! * 100) / 100;
  r.runner.symbols = ["AAA"];
  return { r, delayMs: one(0, 25, 50), run: one(1, 2) };
}
export async function fuzzTrial(seed: number, kind: string) {
  const { r, delayMs, run } = randomRig(seed * 8 + kind.charCodeAt(1));
  const row = await r.runner.trial(kind, run, { triggerToo: true, delayMs });
  return { r, row };
}
