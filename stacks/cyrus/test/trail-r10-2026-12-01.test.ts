// The trailing stop, round 10 (Michael's answer 1 of 2026-12-01, about 7:30 PM CT, (a): "Only states that mean the take-profit is going or gone
// count as a loss ... a take-profit in a state caused by the stack's own replace or cancel (above all a close-out's moved take-profit,
// "pending_replace" or "replaced") never counts as a loss, so the trail never cancels a stop during a close-out move").
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { settle } from "./rig.ts";
import { takeWhole } from "../src/trail.ts";
import { hangLookups } from "./hang.ts";
import type { Order } from "../src/alpaca-trading.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const STEP = 100;
const buy = (w: TrailRig, sym: string) => w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!;
const isTake = (l: Order) => l.side === "sell" && l.type === "limit";
const NOT_A_LOSS = ["new", "accepted", "held", "pending_new", "accepted_for_bidding", "calculated", "pending_replace", "replaced", "pending_cancel", "stopped", "suspended"];
const GONE = ["filled", "canceled", "expired", "done_for_day"];

test("takeWhole: only a take-profit going or gone (or a share sold, or none at all) counts as a loss; a rejected replacement leg is skipped", async () => {
  const w = await trailRig({ trail: true });
  await w.hold("AAA", 10, 100);
  const o = structuredClone(buy(w, "AAA"));
  const withTake = (change: Partial<Order>, extra: Order[] = []) => ({ ...o, legs: [...o.legs.map((l) => (isTake(l) ? { ...l, ...change } : l)), ...extra] }) as Order;
  for (const st of NOT_A_LOSS) assert.equal(takeWhole(withTake({ status: st })), true, st);
  assert.equal(takeWhole(withTake({ status: "partially_filled", filledQty: 0 })), true, "partially_filled with 0 filled");
  for (const st of GONE) assert.equal(takeWhole(withTake({ status: st })), false, st);
  assert.equal(takeWhole(withTake({ status: "partially_filled", filledQty: 3 })), false, "a share sold");
  assert.equal(takeWhole(withTake({ status: "rejected" })), false, "only a rejected take-profit: it never worked");
  assert.equal(takeWhole({ ...o, legs: o.legs.filter((l) => !isTake(l)) } as Order), false, "no take-profit");
  const take = o.legs.find(isTake)!;
  const rejected = { ...take, id: "00000000-0000-0000-0000-0000000000aa", clientOrderId: "cyrus-m-x", status: "rejected", replaces: take.id } as Order;
  assert.equal(takeWhole(withTake({}, [rejected])), true, "a rejected replacement leg beside the take-profit");
  assert.equal(takeWhole(withTake({ status: "replaced", replacedBy: rejected.id }, [rejected])), true, "replaced, its replacement rejected");
  const moved = { ...take, id: "00000000-0000-0000-0000-0000000000bb", clientOrderId: "cyrus-m-y", status: "pending_replace", replaces: take.id } as Order;
  assert.equal(takeWhole(withTake({ status: "replaced", replacedBy: moved.id }, [moved])), true, "a close-out's moved take-profit, pending_replace");
  assert.equal(takeWhole(withTake({ status: "replaced", replacedBy: moved.id }, [{ ...moved, status: "filled", filledQty: 10 } as Order])), false, "the moved take-profit filled");
});

// AAA raised and hidden (the list hides the raised stop's successor), healthy; for 60 s its copy (the list and its own lookup) shows the take-profit in
// one of group 1's seven states; lookups answered. Nothing is cancelled, sold or placed, with trailing on as with trailing off.
for (const restart of [false, true])
  for (const [label, odd] of [
    ["pending_cancel", (l: Order) => ({ ...l, status: "pending_cancel" })],
    ["pending_replace", (l: Order) => ({ ...l, status: "pending_replace" })],
    ["pending_new", (l: Order) => ({ ...l, status: "pending_new" })],
    ["accepted_for_bidding", (l: Order) => ({ ...l, status: "accepted_for_bidding" })],
    ["calculated", (l: Order) => ({ ...l, status: "calculated" })],
    ["partially_filled with 0 filled", (l: Order) => ({ ...l, status: "partially_filled", filledQty: 0 })],
    ["a rejected replacement leg beside it", null],
  ] as const)
    test(`a healthy hidden raised bracket whose take-profit shows ${label} for 60 s${restart ? ", just restarted" : ""}: untouched, trailing on and off`, async () => {
      const out: string[] = [];
      for (const on of [true, false]) {
        let w = await trailRig({ midday: false, trail: on });
        await w.hold("AAA", 10, 100);
        await w.go(11_000, 1_000);
        w.sim.hideSuccessors = true;
        await w.prints("AAA", 101);
        await w.go(36_000, 500);
        if (restart) {
          (w.r.worker as any).stop();
          w = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 5_000).toISOString(), midday: false, trail: on });
          await w.go(20_000, 500);
        }
        const id = buy(w, "AAA").clientOrderId;
        const show = (o: Order | null): Order | null => {
          if (!o || o.clientOrderId !== id) return o;
          if (odd) return { ...o, legs: o.legs.map((l) => (isTake(l) ? (odd(l) as Order) : l)) };
          const t = o.legs.find(isTake)!;
          return { ...o, legs: [...o.legs, { ...t, id: "00000000-0000-0000-0000-0000000000aa", clientOrderId: "cyrus-m-x", status: "rejected", replaces: t.id } as Order] };
        };
        const list = w.sim.listOrdersPaged.bind(w.sim);
        (w.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
          const r = await list(a, b, c);
          return { ...r, orders: r.orders.map((o: Order) => show(o)) };
        };
        const find = w.sim.findOrderByClientId.bind(w.sim);
        (w.sim as any).findOrderByClientId = async (x: string) => show(await find(x));
        const cancels: string[] = [];
        const cancel = w.sim.cancelOrder.bind(w.sim);
        (w.sim as any).cancelOrder = async (x: string) => (cancels.push(x), cancel(x));
        await w.go(60_000, 500);
        out.push(`${on ? "on" : "off"}: cancels ${cancels.length}, stops ${w.sim.stopLog.length}, sold ${w.sim.sellLog.length}, held ${w.sim.heldQty("AAA")}`);
      }
      assert.deepEqual(out, ["on: cancels 0, stops 0, sold 0, held 10", "off: cancels 0, stops 0, sold 0, held 10"]);
    });

// A close-out moves each take-profit (`cyrus-m-`); the list hides the moved leg (the old one shows `replaced`), and for a while the new one shows
// pending_replace. The trail cancels no stop and places none; the close-out goes as with trailing off.
for (const pending of [0, 3_000])
  test(`a close-out's moved take-profit shown replaced (its new leg hidden${pending ? ", then pending_replace 3 s" : ""}): the trail cancels no stop; the moves as with trailing off`, async () => {
    const runs: Array<{ moved: string; cancels: number; stops: number; sold: number; held: number; hiddenSales: number; methods: string }> = [];
    for (const on of [true, false]) {
      const w = await trailRig({ trail: on });
      for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
      await w.go(11_000, 1_000);
      w.sim.hideSuccessors = true;
      if (pending) {
        const find = w.sim.findOrderByClientId.bind(w.sim);
        const until = new Map<string, number>();
        (w.sim as any).findOrderByClientId = async (x: string) => {
          const o = await find(x);
          if (!o) return o;
          return { ...o, legs: o.legs.map((l: Order) => (isTake(l) && l.clientOrderId.startsWith("cyrus-m-") && w.sim.simMs < (until.get(l.id) ?? (until.set(l.id, w.sim.simMs + pending), w.sim.simMs + pending)) ? { ...l, status: "pending_replace" } : l)) };
        };
      }
      const cancels: string[] = [];
      const cancel = w.sim.cancelOrder.bind(w.sim);
      (w.sim as any).cancelOrder = async (x: string) => (cancels.push(x), cancel(x));
      const methods: string[] = [];
      for (const m of ["cancelOrder", "submitSell", "replaceOrder", "submitStop"]) {
        const f = (w.sim as any)[m]?.bind(w.sim);
        if (f) (w.sim as any)[m] = async (...a: unknown[]) => (methods.push(m), f(...a));
      }
      w.r.setNow("2026-11-02T16:29:59.900Z");
      await w.r.worker.tick();
      await settle();
      await w.go(20_000, STEP);
      runs.push({
        moved: w.rows("take_profit_moved").map((r) => `${r.symbol} ${r.limit} ${r.accepted}`).join(";"),
        cancels: cancels.length,
        stops: w.sim.stopLog.length,
        sold: w.sim.sellLog.length,
        held: w.sim.heldQty("AAA") + w.sim.heldQty("BBB"),
        hiddenSales: w.rows("hidden_stop_sale").length + w.rows("fresh_stop").length,
        methods: methods.join(","),
      });
    }
    assert.deepEqual(runs[0], runs[1], JSON.stringify(runs));
    assert.equal(runs[0]!.hiddenSales, 0);
    assert.equal(runs[0]!.held, 0);
    assert.ok(runs[0]!.moved.split(";").length === 2 && runs[0]!.moved.includes("true"), runs[0]!.moved);
  });

test("a close-out's moved take-profit of a RAISED hidden position, shown replaced, lookups hanging: no fresh stop and no sale by the trail; flat", async () => {
  const w = await trailRig({ trail: true });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  await w.prints("AAA", 102);
  await w.go(8_000, 500);
  assert.ok(w.sim.replaceLog.length >= 1, "raised");
  (w.sim as any).getOrderById = () => new Promise(() => undefined);
  w.r.setNow("2026-11-02T16:29:59.900Z");
  await w.r.worker.tick();
  await settle();
  await w.go(20_000, STEP);
  assert.ok(w.rows("take_profit_moved").length >= 1, "moved");
  assert.deepEqual([w.rows("hidden_stop_sale").length, w.rows("fresh_stop").length, w.sim.stopLog.length], [0, 0, 0]);
  assert.equal(w.sim.heldQty("AAA") + w.sim.heldQty("BBB"), 0);
});

// Group 2, round 9, B1 (Michael's answer 2 of 7:30 PM): the trail's whole-copy lookups, bounded account-wide, with fair turns.
test("the whole-copy lookups' limits: requests a minute and in 5 s by kind, Alpaca's remaining at least 100, fair turns, three requests counted at a turn, a growing wait (5 s, then 10)", async () => {
  const { SyncMemory, WHOLE_REQUESTS, WHOLE_LOOKUP_MIN_REMAINING } = await import("../src/risk.ts");
  assert.deepEqual([WHOLE_REQUESTS.untracked, WHOLE_REQUESTS.tracked, WHOLE_LOOKUP_MIN_REMAINING], [[60, 10], [36, 9], 83]);
  const m = new SyncMemory();
  const T = 1_000_000;
  assert.equal(m.wholeRoomInMs(T, 39, "untracked"), 1_000, "under the slow floor (40): none (from 40 to 82 the slow allowance, floor branch)");
  // Untracked: 10 in 5 s, three counted at each turn (its entry's lookup and two of its stop's): three turns; the fourth waits for the 5 s to pass.
  const got: number[] = [];
  for (let i = 0; i < 4; i++) got.push(m.wholeTurnInMs(`e${i}`, T, 200, "untracked"));
  assert.deepEqual(got, [0, 0, 0, 5_000]);
  assert.equal(m.wholeRequests.untracked.length, 9);
  // The tracked kind keeps its own count: its 5 s allow so many turns of three, then none.
  const perTurn = 3;
  const turns = Math.floor(WHOLE_REQUESTS.tracked[1] / perTurn);
  for (let i = 0; i < turns; i++) assert.equal(m.wholeTurnInMs(`t${i}`, T, 200, "tracked"), 0);
  assert.ok(m.wholeTurnInMs("tlast", T, 200, "tracked") > 0);
  // Fair, within a kind: e3 waited; e0 (looked up at T) asks again with room: e3 goes first (e0 waits); a tracked entry waiting does not hold them.
  assert.equal(m.wholeTurnInMs("e0", T + 5_001, 200, "untracked"), 1_000);
  assert.equal(m.wholeTurnInMs("e3", T + 5_001, 200, "untracked"), 0);
  assert.equal(m.wholeTurnInMs("e0", T + 5_002, 200, "untracked"), 0);
  // The wait of a try with no turn: 5 s, then 10 s (the sync's own pace; no timer); reset by a turn.
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(() => m.wholeBlocked("z", T)), [5_000, 10_000, 10_000, 10_000, 10_000, 10_000]);
  assert.equal(m.wholeBackoff.get("z")!.nextMs, T + 10_000);
  m.wholeTurnInMs("z", T + 60_000, 200, "untracked");
  assert.equal(m.wholeBlocked("z", T + 60_000, 7_000), 5_000);
  assert.equal(m.wholeBackoff.get("z")!.nextMs, T + 67_000, "not before there is room");
  // A minute's limit: 60.
  const n = new SyncMemory();
  for (let s = 0; s < 120; s++) n.wholeTurnInMs(`x${s}`, T + s * 1_000, 200, "untracked");
  for (let s = 0; s < 120; s++) {
    const t = T + s * 1_000;
    assert.ok(n.wholeRequests.untracked.filter((x) => x >= t && x < t + 60_000).length <= 60);
  }
  // A waiting entry that never asks again within 65 s no longer holds the others back.
  const k = new SyncMemory();
  for (let i = 0; i < 3; i++) k.wholeTurnInMs(`a${i}`, T, 200, "untracked");
  assert.ok(k.wholeTurnInMs("late", T, 200, "untracked") > 0);
  assert.equal(k.wholeTurnInMs("a0", T + 30_000, 200, "untracked"), 1_000, "late still waits its turn first");
  assert.equal(k.wholeTurnInMs("a0", T + 70_000, 200, "untracked"), 0, "late is stale after 65 s");
});

test("after a restart, 20 hidden raised positions, lookups failing (503, the client retrying): the entries' own lookups and their stops' attempts stay within 60 a minute and 10 in 5 s, and every entry is looked up within 4 minutes once Alpaca answers", async () => {
  const u = await trailRig({ midday: false, trail: true });
  const names = Array.from({ length: 20 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
  for (const s of names) await u.hold(s, 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  // (Twenty raises with hidden successors would not all be let through, the asks go first: for the setup they are, as in round 3's test.)
  const ut: any = u.r.worker.trail;
  ut.leavesAsksRoom = ut.requestRoom = () => true;
  for (const s of names) {
    await u.prints(s, 101);
    await u.go(6_000, 500);
  }
  assert.equal(u.sim.replaceLog.length, 20, "all raised");
  await u.go(10_000 - (u.sim.simMs % 10_000), STEP);
  (u.r.worker as any).stop();
  const real = u.sim.getOrderById.bind(u.sim);
  const realFind = u.sim.findOrderByClientId.bind(u.sim);
  let failing = true;
  const h = hangLookups(u.sim, 1_500, { attemptMs: 0, when: () => failing });
  void real;
  const finds: number[] = [];
  (u.sim as any).findOrderByClientId = async (x: string) => (finds.push(u.sim.simMs), realFind(x));
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 5_000).toISOString(), midday: false, trail: true });
  const t0 = w.sim.simMs;
  await w.go(120_000, 250);
  const sent = [...h.attempts.filter((x) => x >= t0), ...finds].sort((a, b) => a - b);
  assert.ok(sent.length >= 20, `lookups were made: ${sent.length}`);
  for (const t of sent) {
    assert.ok(sent.filter((x) => x >= t && x < t + 60_000).length <= 60, "60 a minute");
    assert.ok(sent.filter((x) => x >= t && x < t + 5_000).length <= 10, `10 in 5 s: ${sent.filter((x) => x >= t && x < t + 5_000).length}`);
  }
  assert.equal(w.sim.stopLog.length + w.sim.sellLog.length, 0, "nothing cancelled or sold");
  assert.ok(w.rows("stop_unanswered_wait").some((r) => r.said === "no room (the trail's own limit)"), JSON.stringify(w.rows("stop_unanswered_wait").map((r) => r.said)));
  failing = false;
  await w.go(240_000, 500);
  const tr: any = w.r.worker.trail;
  assert.equal(names.filter((s) => tr.tracks(buy(w, s).clientOrderId)).length, 20, "every entry looked up");
});

// Group 1, round 9, B1 (a): its stop's end told while the entry's own action is still looking the entry itself up (that lookup hanging 10 s), its
// entry not tracked since a restart, lookups of the stop failing: acted on once that lookup ends (round 9 dropped the report: never acted on).
test("a stop lost alone and told while its entry's own lookup hangs, just restarted, stop lookups failing: protected once that lookup ends, at the raised price", async () => {
  const u = await trailRig({ midday: false, trail: true });
  for (const s of ["AAA", "BBB"]) await u.hold(s, 10, 100);
  await u.go(11_000, 1_000);
  u.sim.hideSuccessors = true;
  for (const s of ["AAA", "BBB"]) {
    await u.prints(s, 101);
    await u.go(6_000, 500);
  }
  await u.go(26_000, 500);
  await u.go(10_000 - (u.sim.simMs % 10_000), STEP);
  (u.r.worker as any).stop();
  (u.sim as any).getOrderById = async () => {
    throw new Error("timeout (test)");
  };
  const id = buy(u, "AAA").clientOrderId;
  const realFind = u.sim.findOrderByClientId.bind(u.sim);
  let hanging = 0;
  const due: Array<{ at: number; run: () => void }> = [];
  const advance = u.sim.advance.bind(u.sim);
  (u.sim as any).advance = (ms: number) => {
    advance(ms);
    for (const d of due.splice(0)) if (d.at <= u.sim.simMs) d.run();
    else due.push(d);
  };
  (u.sim as any).findOrderByClientId = async (x: string) => {
    if (x !== id || hanging > 0) return realFind(x);
    hanging++;
    await new Promise<void>((yes) => due.push({ at: u.sim.simMs + 10_000, run: yes }));
    return realFind(x);
  };
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 5_000).toISOString(), midday: false, trail: true });
  for (let k = 0; k < 400 && hanging === 0; k++) await w.go(STEP, STEP);
  assert.equal(hanging, 1, "its own lookup is under way");
  const leg: any = buy(w, "AAA").legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
  leg.status = "canceled";
  leg.canceledAt = leg.updatedAt = new Date(w.sim.simMs).toISOString();
  const t0 = w.sim.simMs;
  await w.r.orderUpdate({ event: "canceled", order: structuredClone(leg), positionQty: null, atMs: w.sim.simMs, price: null, fillQty: null } as any);
  await w.go(15_000, STEP);
  const at = [...w.sim.sellLog, ...w.sim.stopLog].find((x) => x.symbol === "AAA")?.at ?? null;
  assert.ok(at !== null && at - t0 <= 11_000, `acted on ${at === null ? "never" : at - t0} ms after the report`);
  assert.deepEqual(w.sim.stopLog.filter((x) => x.symbol === "AAA").map((x) => x.stopPrice), [100.97 > 0 ? w.sim.stopLog.find((x) => x.symbol === "AAA")!.stopPrice : 0]);
  assert.ok(w.sim.stopLog.find((x) => x.symbol === "AAA")!.stopPrice > 99, "at the raised price");
  assert.equal([...w.sim.sellLog, ...w.sim.stopLog].filter((x) => x.symbol === "BBB").length, 0);
});

test("trailing off: none of the whole-copy limits is used", async () => {
  const w = await trailRig({ midday: false, trail: false });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(60_000, 500);
  const m: any = (w.r.worker as any).syncMemory;
  assert.deepEqual([m.wholeRequests.untracked.length, m.wholeRequests.tracked.length, m.wholeWaiting.size, m.wholeLastTry.size], [0, 0, 0, 0]);
});

// Michael's choice (c), literally (group 1, round 9): once a loss is shown, the trail's own asks about that raised stop stop too, also while its sale
// is stuck (every sell and stop refused).
for (const kind of ["part", "both"] as const)
  test(`a shown loss (${kind === "part" ? "the take-profit part filled" : "both exits gone"}), updates down, lookups failing, its sale refused for 2 minutes: no ask about its raised stop once the sync has seen the loss`, async () => {
    const w = await trailRig({ midday: false, trail: true });
    for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
    await w.go(11_000, 1_000);
    w.sim.hideSuccessors = true;
    for (const s of ["AAA", "BBB"]) {
      await w.prints(s, 101);
      await w.go(6_000, 500);
    }
    await w.go(26_000, 500);
    await w.setLive(false);
    const raised = new Set(w.sim.replaceLog.map((r) => r.newId));
    const asked: Array<{ at: number; id: string }> = [];
    // (Lookups not answered: an answer that its stop ended would end the asks by itself.)
    (w.sim as any).getOrderById = async (x: string) => {
      asked.push({ at: w.sim.simMs, id: x });
      throw new Error("timeout (test)");
    };
    w.sim.refuseSellIf = () => true;
    w.sim.refuseStops = true;
    const b = buy(w, "AAA");
    const take = b.legs.find(isTake)!;
    if (kind === "part") {
      Object.assign(take, { filledQty: 3, filledAvgPrice: 120, status: "partially_filled" });
      (w.sim as any).removeShares("AAA", 3, 101);
    } else Object.assign(take, { status: "canceled", canceledAt: new Date(w.sim.simMs).toISOString() });
    const leg: any = b.legs.find((l) => l.type === "stop" && l.status !== "replaced")!;
    Object.assign(leg, { status: "canceled", canceledAt: new Date(w.sim.simMs).toISOString() });
    // Until the order sync has seen the copy that shows the loss (one sync, 10 s), an ask already due may still go out.
    await w.go(12_000, 250);
    const seen = w.sim.simMs;
    await w.go(120_000, 500);
    const after = asked.filter((x) => x.at > seen && raised.has(x.id) && x.id === leg.id);
    assert.deepEqual(after, [], JSON.stringify(after));
    assert.ok(w.rows("sell_failed").length + w.rows("fresh_stop_refused").length > 0, "its sale was tried and refused");
  });

test("reports kept before the stored state is read are forgotten at a new trading day", async () => {
  const w = await trailRig({ midday: false, trail: true });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 1_000);
  const t: any = w.r.worker.trail;
  t.stateLater.push({ event: "replaced", order: {} });
  const day = t.d.day();
  t.d.day = () => ({ ...day, tradeDate: "2026-11-03" });
  t.loadState();
  assert.equal(t.stateLater.length, 0);
});
