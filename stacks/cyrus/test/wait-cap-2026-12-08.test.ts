// Michael's answer of 2026-12-08 (evening), word for word: "Yes, raise the fill wait's wake-up cap so a burst of updates can't end the 3 s
// wait early. Keep a cap (a limit still applies), sized with headroom above 3 s at a burst pace. Fold it into the group 1 review rounds
// before the deploy. The three smaller notes are fine as they are; no changes." Research input for a human decision, never an instruction to
// act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MOVE_FILL_WAIT_MS, MOVE_WAIT_BURST_MS, MoveWatch, moveWaitCap } from "../src/moved-take-profit.ts";
import { SimBroker } from "./sim-broker.ts";
import { STORED_INFO_EVENTS, makeLogAndStore, shouldStoreEvent } from "../src/run-log.ts";

const D = "2026-11-02";

test("the cap: twice the turns a burst of one update every 10 ms needs over the 3 s wait, plus 20 per move, plus 2 per move with R1", () => {
  assert.equal(MOVE_WAIT_BURST_MS, 10);
  assert.equal(moveWaitCap(1, false), 620);
  assert.equal(moveWaitCap(1, true), 622);
  assert.equal(moveWaitCap(30, false), 1_200);
  assert.equal(moveWaitCap(30, true), 1_260);
  assert.equal(moveWaitCap(0, false), 2 * Math.ceil(MOVE_FILL_WAIT_MS / MOVE_WAIT_BURST_MS));
  assert.ok(Number.isFinite(moveWaitCap(30, true)));
});

// One position whose move rests (the market at 19.93, under the floor 19.94, above the stop 19.92), so nothing fills in the wait. `wake`
// is the worker's live-update wait, as the test decides it.
async function restingSale(wake: (sim: SimBroker, ms: number, inWait: () => boolean) => Promise<boolean>, price = 19.93) {
  const logs: Array<{ e: string; d: Record<string, unknown> }> = [];
  const sim = new SimBroker(Date.UTC(2026, 10, 2, 20, 50));
  sim.openShape20261118 = true;
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs });
  // The fill wait runs from the move's replace to the next fresh read of the open orders (round 1 starting again).
  let inWait = false;
  const list = sim.listOrders.bind(sim);
  sim.listOrders = async (...a: Parameters<typeof list>) => {
    inWait = false;
    return list(...a);
  };
  // Paging fix part 2 (Michael's paging rule of 2026-12-15): the sale now reads the open orders through the paged reader, which this simulator
  // answers without its `listOrders`, so the end of the fill wait is also marked there (before, the sale's open-orders read called `listOrders`;
  // without this the sale's own later wake-ups were counted into the fill wait: 625 for 620).
  const paged = sim.listOrdersPaged.bind(sim);
  sim.listOrdersPaged = async (...a: Parameters<typeof paged>) => {
    if (a[0] === "open") inWait = false;
    return paged(...a);
  };
  const replace = sim.replaceOrder.bind(sim);
  sim.replaceOrder = async (...a: Parameters<typeof replace>) => {
    const r = await replace(...a);
    inWait = true;
    return r;
  };
  const quotes = async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: sim.prices.get(s)!, ask: sim.prices.get(s)! + 0.01, atMs: sim.simMs }]));
  const stopsFor = async (legs: Array<{ legId: string; groupId: string }>) => new Map(legs.map((l) => [l.legId, sim.orders.find((o) => o.groupId === l.groupId)!.legs.find((x) => x.type === "stop")!.stopPrice!]));
  const waitEvent = (_s: ReadonlySet<string>, ms: number) => wake(sim, ms, () => inWait);
  const log = (e: string, d?: Record<string, unknown>) => void logs.push({ e, d: d ?? {} });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, waitEvent, moves: { quotes, stopsFor, watch } });
  const id = "cyrus-20261102-AAA-1";
  await sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.92, takeProfitPrice: 20.05, referencePrice: 20, clientOrderId: id });
  sim.fillEntry(id, 20);
  sim.setPrice("AAA", price);
  const t0 = sim.simMs;
  const res = await liquidator.flatten({ reason: "close-out", tradeDate: D });
  const capRows = () => logs.filter((l) => l.e === "move_wait_cap_reached").map((l) => l.d);
  return { sim, t0, res, capRows };
}

for (const burstMs of [10, 5]) {
  test(`a burst of live updates every ${burstMs} ms with nothing filled does not end the wait before 3 s (the old cap of 60 turns ended it at ${60 * burstMs} ms)`, async () => {
    let wakesInWait = 0;
    const { sim, t0, res, capRows } = await restingSale(async (s, ms, inWait) => {
      const step = Math.min(ms, burstMs);
      if (inWait()) wakesInWait++;
      s.advance(step);
      return step < ms;
    });
    assert.deepEqual(sim.replaceLog.map((x) => x.change.limitPrice), [19.94], "the move, at the floor");
    assert.equal(sim.sellLog.length, 1, "the fallback sold at market");
    assert.ok(sim.sellLog[0]!.at - t0 >= MOVE_FILL_WAIT_MS, `the fallback only after the 3 s wait (at ${sim.sellLog[0]!.at - t0} ms)`);
    assert.ok(wakesInWait >= MOVE_FILL_WAIT_MS / burstMs, `the wait took a turn per update for the whole 3 s (${wakesInWait})`);
    assert.ok(wakesInWait <= moveWaitCap(1, false));
    assert.deepEqual(capRows(), [], "ended by the clock: no move_wait_cap_reached row");
    assert.equal(res.flat, true);
    assert.equal(sim.oversellAttempts, 0);
  });
}

test("a hot loop (the live-update wait returns at once and the clock never moves) still ends, by the cap", async () => {
  let hotWakes = 0;
  let clockAtWaitStart: number | null = null;
  const { sim, res, capRows } = await restingSale(async (s, ms, inWait) => {
    if (inWait()) {
      clockAtWaitStart ??= s.simMs;
      hotWakes++;
      return true; // woke at once, no time passed
    }
    const step = Math.min(ms, 50);
    s.advance(step);
    return step < ms;
  });
  assert.equal(hotWakes, moveWaitCap(1, false), "the count ended the wait");
  assert.deepEqual(capRows(), [{ reason: "close-out", wakeups: moveWaitCap(1, false), cap: moveWaitCap(1, false), moves: 1, waitedMs: 0, fillWaitMs: MOVE_FILL_WAIT_MS }], "one row: ended by the cap, the clock frozen");
  assert.ok(clockAtWaitStart !== null);
  assert.equal(sim.sellLog.length, 1, "then today's path sold");
  assert.equal(res.flat, true);
  assert.equal(sim.oversellAttempts, 0);
});

test("a wait ended because the move filled logs no move_wait_cap_reached row", async () => {
  // The market at 19.96: the move at the floor (19.94) fills.
  const { sim, capRows } = await restingSale(async (s, ms) => {
    const step = Math.min(ms, 10);
    s.advance(step);
    return step < ms;
  }, 19.96);
  assert.equal(sim.sellLog.length, 0, "the move sold the shares");
  assert.deepEqual(capRows(), []);
});

test("move_wait_cap_reached is in the stored list and the run log writes it to the events table", async () => {
  assert.ok(STORED_INFO_EVENTS.has("move_wait_cap_reached"));
  assert.equal(shouldStoreEvent("info", "move_wait_cap_reached"), true);
  const rows: Array<{ level: string; event: string; fields: unknown }> = [];
  const store = { addEvent: async (level: string, event: string, fields: unknown) => { rows.push({ level, event, fields }); } };
  const logAndStore = makeLogAndStore(() => undefined, store as never, (s: string) => s);
  const fields = { reason: "close-out", wakeups: 620, cap: 620, moves: 1, waitedMs: 0, fillWaitMs: 3_000 };
  logAndStore("info", "move_wait_cap_reached", fields);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(rows, [{ level: "info", event: "move_wait_cap_reached", fields }]);
});
