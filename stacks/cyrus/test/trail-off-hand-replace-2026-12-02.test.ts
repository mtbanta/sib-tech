// Trailing OFF all day, a stop replaced by hand (as from Alpaca's dashboard) with the order list hiding the replacement (group 1, round 14):
// v45's path exactly. No lookup of the stop by id, no trail row or event, `bare_remainder` without the trail's fields, and v45's outcome: the
// take-profit cancelled and one fresh stop at the next look (measured on v45 by group 1's tMR: 16 of 16 rows).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig } from "./trail-rig.ts";
import { settle } from "./rig.ts";
import { hangLookups } from "./hang.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 300_000 }, fn);
const TRAIL_EVENTS = /^(stop_raise|stop_unanswered_wait|hidden_stop|trail_|told_later|fresh_stop_price|stop_raise_checked)/;

for (const up of [true, false])
  for (const look of ["answered", "hanging"] as const)
    for (const after of ["healthy", "both exits lost", "part fill", "stop lost alone"] as const)
      test(`trailing off, a stop replaced by hand and its replacement hidden, updates ${up ? "up" : "down"}, lookups ${look}, ${after}: v45's path`, async () => {
        const w = await trailRig({ midday: false, trail: false });
        for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
        await w.go(12_000, 100);
        const lookups: string[] = [];
        if (look === "hanging") hangLookups(w.sim, Infinity);
        const real = w.sim.getOrderById.bind(w.sim);
        (w.sim as any).getOrderById = (x: string) => (lookups.push(x), real(x));
        w.sim.hideSuccessors = true;
        if (!up) await w.setLive(false);
        const e = w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!;
        const stop = e.legs.find((l) => l.type === "stop")!;
        await w.sim.replaceOrder(stop.id, { stopPrice: 99.5 } as any);
        await w.go(40_000, 100);
        const sim: any = w.sim;
        const take = e.legs.find((l) => l.type === "limit")!;
        const now = new Date(sim.simMs).toISOString();
        if (after === "part fill") {
          // (As group 1's tMR: the take-profit fills 3 and the stop in force ends.)
          Object.assign(take, { filledQty: 3, filledAvgPrice: 120, status: "partially_filled" });
          sim.removeShares("AAA", 3, 101);
          if (up) sim.onOrderEvent?.("partial_fill", structuredClone(take), sim.simMs);
        }
        if (after !== "healthy") {
          for (const l of e.legs.filter((l) => l.type === "stop" || (after === "both exits lost" && l === take))) {
            if (l.status === "replaced") continue;
            Object.assign(l, { status: "canceled", canceledAt: now, updatedAt: now });
            if (up) sim.onOrderEvent?.("canceled", structuredClone(l), sim.simMs);
          }
        }
        await settle();
        await w.go(60_000, 100);
        assert.deepEqual(lookups, [], "no lookup of a stop by id");
        const trailRows = w.events.filter((x) => TRAIL_EVENTS.test(x.event)).map((x) => x.event);
        assert.deepEqual(trailRows, [], "no trail row or event");
        for (const r of w.rows("bare_remainder")) assert.ok(!("stopToCheck" in r) && !("waiting" in r), JSON.stringify(r));
        assert.equal(w.sim.stopLog.filter((x) => x.symbol === "AAA").length, 1, "one fresh stop, as v45");
        assert.equal(w.sim.heldQty("AAA"), after === "part fill" ? 7 : 10);
        assert.equal(w.sim.sellLog.length, 0);
      });
