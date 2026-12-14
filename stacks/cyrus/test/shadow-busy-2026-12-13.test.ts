// Piece 1, group 1 round 1 (B2 part 1): the reviewer's probe, adopted as written. Worker.shadowBusy at each quiet period and close-out, and the
// pass's shadow hook (both pause times handed over; a shadow that throws never breaks the pass).
// Simulated day 2026-11-02: open 14:30 UTC, pause 1 16:30 UTC, pause 2 18:30 UTC, close 21:00 UTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, z, D } from "./rig.ts";
import { FakeBot } from "./helpers.ts";
import { MIDDAY2_PHASE, MIDDAY_PHASE } from "../src/midday.ts";

const until = async (cond: () => boolean | Promise<boolean>, n = 400) => {
  for (let i = 0; i < n && !(await cond()); i++) await settle();
};

async function armedDay() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const bot = new FakeBot();
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, middayPause2: 750 });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  return { sim, r };
}
const phase = async (r: any, name: string) => (await r.store.getDay(D))!.phases[name];

test("probe: shadowBusy at each quiet period, while a close-out runs, with a sale running, and false otherwise", async () => {
  const { r } = await armedDay();
  const k: any = r.worker;
  r.setNow("14:35:00");
  assert.equal(k.shadowBusy(), false, "an ordinary morning moment");
  // the first pause
  r.setNow("16:29:45");
  assert.equal(k.shadowBusy(), false, "15 s before pause 1");
  r.setNow("16:29:51");
  assert.equal(k.shadowBusy(), true, "within 10 s of pause 1");
  await r.at("16:30:00");
  assert.equal(k.shadowBusy(), true, "while the mid-day close-out is due or runs");
  await until(async () => Boolean(await phase(r, MIDDAY_PHASE)) && !k.inflight.has("midday"));
  r.ownerSays("go", "16:35:00");
  await r.at("16:35:05");
  await until(() => !k.inflight.has("midday"));
  await r.at("16:40:00");
  assert.equal(k.shadowBusy(), false, "after pause 1 finished flat");
  // the second pause
  r.setNow("18:29:45");
  assert.equal(k.shadowBusy(), false, "15 s before pause 2");
  r.setNow("18:29:51");
  assert.equal(k.shadowBusy(), true, "within 10 s of pause 2");
  await r.at("18:30:00");
  await until(async () => Boolean(await phase(r, MIDDAY2_PHASE)) && !k.inflight.has("midday"));
  await r.at("18:31:00");
  assert.equal(k.shadowBusy(), false, "after pause 2 finished");
  // a sale running (flatten, the loss stop's first sale, an entry's own sale, a carried sale)
  const orig = k.liquidator.isLiquidating.bind(k.liquidator);
  k.liquidator.isLiquidating = () => true;
  assert.equal(k.shadowBusy(), true, "a liquidation runs or waits");
  k.liquidator.isLiquidating = orig;
  k.closingOut = true;
  assert.equal(k.shadowBusy(), true, "the close-out flag");
  k.closingOut = false;
  // the regular close-out
  const day = k.lastDay;
  const co = k.closeoutAt(day.closeAt).getTime();
  r.setNow(new Date(co - 15_000).toISOString());
  assert.equal(k.shadowBusy(), false, "15 s before the regular close-out");
  r.setNow(new Date(co - 9_000).toISOString());
  assert.equal(k.shadowBusy(), true, "within 10 s of the regular close-out");
  // another day's record held: busy (fails closed)
  r.setNow("2026-11-03T14:35:00Z");
  assert.equal(k.shadowBusy(), true, "a different date fails closed");
});

test("probe: the pass gives the shadow today's facts, and a shadow that throws does not break the pass", async () => {
  const { r } = await armedDay();
  const k: any = r.worker;
  const seen: any[] = [];
  k.d.shadow = { onPass: (c: any) => void seen.push(c), onTrade: () => undefined };
  await r.at("14:36:00");
  assert.ok(seen.length > 0);
  const c = seen[seen.length - 1];
  assert.deepEqual(c.pauses.map((d: Date) => d.toISOString()), [z("16:30:00").toISOString(), z("18:30:00").toISOString()]);
  assert.equal(c.approved, true);
  assert.equal(c.loadDay, false);
  k.d.shadow = { onPass: () => { throw new Error("shadow boom"); }, onTrade: () => { throw new Error("print boom"); } };
  const before = k.lastTickError ?? null;
  const ok = await k.tick();
  assert.equal(ok, true, "the pass ran on");
  assert.equal(k.lastTickError ?? null, before, "no pass error from the shadow");
});
