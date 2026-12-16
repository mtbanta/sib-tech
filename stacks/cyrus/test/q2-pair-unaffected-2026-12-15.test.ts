// Option Q, piece 2 (Michael's decision 3 of 2026-12-15): the guard that keeps the lost-exit sale away from an entry the fast sale (A5) has
// taken applies to that route ONLY. Piece 1's pair route (reviewed at 62a5eef, group 1 PASS) behaves exactly as there: a try already
// started for a part bought still gives the 4 their fresh stop after `dropCappedPartial`, because the pair route never reads the guard (rule of
// 2026-11-03: no change to reviewed money code without Michael's yes). The rig is piece 1's: a capped entry bought 4 of 9 shares, Alpaca
// cancelled the rest and both exits. Ends on its own (simulated time, bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle } from "./rig.ts";
import { order } from "./helpers.ts";

test("the pair route ignores the lost-exit route's A5 guard: after dropCappedPartial, a try started directly still places the one fresh stop for the 4, from Alpaca's copy, as at 62a5eef", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  sim.cancelHeldExitsWithEntry = true;
  const logged: Array<{ level: string; event: string; data: any }> = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((x) => x.side === "buy" && x.symbol === "AAA")!;
  assert.ok(e && e.qty === 9);
  const sentAt = sim.simMs;
  const at = (ms: number) => new Date(sentAt + ms).toISOString().slice(11, 23);
  const fill = async (n: number) => {
    const was = e.status;
    sim.partialFillEntry(e.clientOrderId, n, 100.05);
    if (was === "pending_cancel" && e.filledQty < e.qty) e.status = "pending_cancel";
    await r.orderUpdate({ event: "partial_fill", order: order({ id: e.id, clientOrderId: e.clientOrderId, symbol: "AAA", side: "buy", status: "partially_filled", qty: 9, filledQty: e.filledQty, filledAvgPrice: 100.05, groupId: e.groupId }), positionQty: e.filledQty, atMs: sim.simMs, price: 100.05, fillQty: null } as any);
  };
  const w = r.worker as any;
  sim.advance(1_000);
  await fill(2);
  r.setNow(at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  await fill(2);
  w.inflight.add("risk");
  sim.advance(1_500);
  for (let i = 0; i < 5; i++) await settle();
  assert.equal(e.status, "canceled");
  w.entryExpiry.dropCappedPartial(e.clientOrderId); // the lost-exit route's guard now says no
  assert.equal(w.entryExpiry.cappedCancelSent(e.clientOrderId), false);
  await w.liveCancelPair(e.clientOrderId, "AAA", sim.simMs);
  for (let i = 0; i < 30; i++) await settle();
  const q = logged.filter((x) => x.event === "q_start");
  assert.equal(q.length, 1, JSON.stringify(q.map((x) => x.data)));
  assert.deepEqual([q[0]!.data.piece, q[0]!.data.route, q[0]!.data.attempted], ["exit pair", "fresh stop", true]);
  assert.deepEqual(sim.stopLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "the one fresh stop, placed while the slot is held");
  assert.equal(sim.oversellAttempts, 0);
  assert.equal(sim.sellLog.length, 0, "nothing sold");
});
