// Michael's items 2 and 3 of 2026-12-04 (about 7:20 AM CT; builds/build-c2-log.md, "Michael's instructions (Friday 2026-12-04, about 7:20
// AM CT), saved verbatim"):
// 2. "a reported-cancelled or filled order also stops counting when its position is already gone. It must not change how any sale is sized."
// 3. "the sell gate refuses any sell when Alpaca's free count is not a valid number (no fall-through to Alpaca's refusal), with a log row
//    and an alert."
// Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Liquidator, SellGate, endedNotCounted, endedNotCountedForWait } from "../src/sells.ts";
import { EndedReports } from "../src/ended-reports.ts";
import type { Order, Position } from "../src/alpaca-trading.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D, rig, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { CONTROL_STOP, type StopFlag } from "../src/store.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";

const START = Date.UTC(2026, 11, 4, 20, 45);

function world() {
  const sim = new SimBroker(START);
  sim.cancelMs = 200;
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const says: string[] = [];
  const say = async (_channel: string, text: string) => {
    says.push(text);
    return true;
  };
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const ended = new EndedReports(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => ended.note({ event, order: o, positionQty: null, atMs });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, ended });
  return { sim, events, says, gate, ended, liquidator };
}
type World = ReturnType<typeof world>;

async function hold(w: World, symbol: string, qty: number, price: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}

// Alpaca's free count for `symbol` comes back as `value` on every positions read.
function freeCountIs(w: World, symbol: string, value: number | null) {
  const read = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => (await read()).map((p: Position) => (p.symbol === symbol ? { ...p, qtyAvailable: value } : p));
}

// Item 3.
for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
  test(`the gate refuses every sell of a symbol whose free count from Alpaca is ${String(bad)}, with a row and an alert; nothing is sent`, async () => {
    const w = world();
    await hold(w, "AAA", 10, 20, 1);
    for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id);
    w.sim.advance(300); // both exits cancelled: by the count, all 10 could be sold
    freeCountIs(w, "AAA", bad);
    const asks = [
      { symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-fc-1", reason: "close-out", ended: w.ended },
      { symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-fc-2", reason: "no live protective stop" },
      { symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-fc-3", reason: "fresh stop", stopPrice: 19.5 },
    ];
    for (const req of asks) {
      w.gate.invalidate();
      const r = await w.gate.sell(req);
      assert.equal(r.status, "refused", `${req.reason}: refused`);
      const shown = bad !== bad ? "it is NaN, meaning not a number; only a finite number is valid" : bad > 0 ? "it is Infinity, meaning endlessly large; only a finite number is valid" : "it is minus Infinity, meaning endlessly far below zero; only a finite number is valid";
      assert.ok((r as any).reason.includes(`Alpaca's free count for AAA is not a valid number (${shown}), so no sell of it can be checked`), (r as any).reason);
    }
    assert.equal(w.sim.sellLog.length, 0, "nothing reached Alpaca");
    assert.equal(w.sim.oversellAttempts, 0);
    const rows = w.events.filter((e) => e.event === "sell_refused");
    assert.equal(rows.length, 3, "a row for every refusal");
    for (const row of rows) {
      assert.equal(row.data.invalidFreeCount, String(bad), "the row keeps the value as text (JSON has no NaN)");
      assert.equal(row.data.held, 10);
    }
    assert.deepEqual(rows.map((row) => row.data.alerted), [true, false, false], "one alert per symbol every 10 minutes");
    assert.equal(w.says.filter((s) => s.includes("is not a valid number") && s.includes("Every sell of AAA is refused until Alpaca reports a valid free count. Nothing was sent.")).length, 1);
  });
}

test("a missing free count (not reported) keeps the check by the count, as before: the sell goes", async () => {
  const w = world();
  await hold(w, "AAA", 10, 20, 1);
  for (const l of w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(300);
  freeCountIs(w, "AAA", null);
  w.gate.invalidate();
  const r = await w.gate.sell({ symbol: "AAA", qty: 10, clientOrderId: "cyrus-x-fc-4", reason: "close-out" });
  assert.equal(r.status, "sent");
  assert.ok(!w.events.some((e) => e.event === "sell_refused"));
});

for (const bad of [Number.NaN, Number.NEGATIVE_INFINITY]) {
  test(`an invalid free count (${String(bad)}) stops the selling step before the gate: an invalid_free_count row each round, one alert, the others sold`, async () => {
    const w = world();
    await hold(w, "AAA", 7, 20, 1);
    await hold(w, "BBB", 5, 30, 2);
    freeCountIs(w, "AAA", bad);
    await w.liquidator.flatten({ reason: "close-out", tradeDate: D, maxRounds: 2 });
    assert.equal(w.sim.sellLog.filter((s) => s.symbol === "AAA").length, 0, "nothing of AAA reaches Alpaca");
    assert.equal(w.sim.sellLog.filter((s) => s.symbol === "BBB").reduce((n, s) => n + s.qty, 0), 5, "BBB is sold as before");
    assert.equal(w.sim.oversellAttempts, 0);
    const rows = w.events.filter((e) => e.event === "invalid_free_count");
    assert.ok(rows.length >= 1, "a row where the sale stopped");
    for (const row of rows) assert.deepEqual({ symbol: row.data.symbol, where: row.data.where, reason: row.data.reason, value: row.data.invalidFreeCount }, { symbol: "AAA", where: "selling step", reason: "close-out", value: String(bad) });
    assert.equal(rows.filter((r) => r.data.alerted === true).length, 1, "only the first row's alert went out");
    const blocked = w.events.filter((e) => e.event === "sale_blocked" && e.data.symbol === "AAA");
    assert.ok(blocked.length >= 1 && blocked.every((e) => e.data.invalidFreeCount === String(bad)), "sale_blocked keeps the value as text");
    const alerts = w.says.filter((s) => s.includes("Alpaca's free count for AAA is not a valid number"));
    assert.equal(alerts.length, 1, "one alert for the sale");
    assert.ok(alerts[0]!.includes(`(${bad !== bad ? "it is NaN, meaning not a number; only a finite number is valid" : "it is minus Infinity, meaning endlessly far below zero; only a finite number is valid"}), so I did not sell AAA (close-out).** No sell of AAA goes out until Alpaca reports a valid free count. Check the position at Alpaca.`), String(alerts[0]));
    assert.ok(!w.events.some((e) => e.event === "sell_refused"), "the gate was never asked");
  });
}

test("a sale through the liquidator that reaches the gate with an invalid free count (Infinity) is refused there: nothing of it is sent", async () => {
  const w = world();
  await hold(w, "AAA", 7, 20, 1);
  await hold(w, "BBB", 5, 30, 2);
  freeCountIs(w, "AAA", Number.POSITIVE_INFINITY);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D, maxRounds: 2 });
  assert.equal(w.sim.sellLog.filter((s) => s.symbol === "AAA").length, 0, "nothing of AAA reaches Alpaca");
  assert.equal(w.sim.sellLog.filter((s) => s.symbol === "BBB").reduce((n, s) => n + s.qty, 0), 5);
  const refused = w.events.filter((e) => e.event === "sell_refused");
  assert.ok(refused.length >= 1 && refused.every((e) => e.data.symbol === "AAA" && e.data.invalidFreeCount === "Infinity"), "the gate's own refusal");
  assert.equal(w.says.filter((s) => s.includes("Alpaca's free count for AAA is not a valid number")).length, 1);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.ok(!w.events.some((e) => e.event === "invalid_free_count"), "shares were free by the count, so the step did not stop: no step row");
});

test("invalid_free_count rows are stored in the run log (STORED_INFO_EVENTS)", () => {
  assert.ok(STORED_INFO_EVENTS.has("invalid_free_count"));
});

test("noteInvalidFreeCount never throws into a sale: a log or an alert that throws, at once or later, leaves the close-out selling the others", async () => {
  for (const mode of ["log throws", "say throws at once", "say fails later"] as const) {
    for (const bad of [Number.NaN, Number.NEGATIVE_INFINITY]) {
      const sim = new SimBroker(START);
      sim.cancelMs = 200;
      const log = (event: string) => {
        if (mode === "log throws" && event === "invalid_free_count") throw new Error("log down (test)");
      };
      const say = (_channel: string, _text: string): Promise<boolean> => {
        if (mode === "say throws at once") throw new Error("say down (test)");
        return mode === "say fails later" ? Promise.reject(new Error("say down (test)")) : Promise.resolve(true);
      };
      const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
      const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
      const w = { sim } as unknown as World;
      await hold(w, "AAA", 7, 20, 1);
      await hold(w, "BBB", 5, 30, 2);
      freeCountIs(w, "AAA", bad);
      await liquidator.flatten({ reason: "close-out", tradeDate: D, maxRounds: 2 });
      assert.equal(sim.sellLog.filter((s) => s.symbol === "BBB").reduce((n, s) => n + s.qty, 0), 5, `${mode}, ${String(bad)}: BBB still sold`);
      assert.equal(sim.sellLog.filter((s) => s.symbol === "AAA").length, 0, `${mode}, ${String(bad)}: nothing of AAA`);
      assert.doesNotThrow(() => gate.noteInvalidFreeCount("loss stop retry", "CCC", Number.NaN, "daily loss stop (retry)"));
    }
  }
});

test("a valid free count writes no invalid_free_count row and no alert (the same close-out as above)", async () => {
  const w = world();
  await hold(w, "AAA", 7, 20, 1);
  await w.liquidator.flatten({ reason: "close-out", tradeDate: D, maxRounds: 2 });
  assert.ok(!w.events.some((e) => e.event === "invalid_free_count"));
  assert.ok(!w.says.some((s) => s.includes("not a valid number")));
});

test("the alerts about an invalid free count: one per symbol every 10 minutes across the gate and the stopped sales; every row is written", async () => {
  const w = world();
  await hold(w, "AAA", 10, 20, 1);
  await hold(w, "BBB", 10, 30, 2);
  for (const o of w.sim.orders.filter((x) => x.side === "buy")) for (const l of o.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(300);
  freeCountIs(w, "AAA", Number.POSITIVE_INFINITY);
  w.gate.invalidate();
  assert.equal((await w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-fc-5", reason: "close-out" })).status, "refused");
  w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
  w.gate.noteInvalidFreeCount("selling step", "BBB", Number.NaN, "close-out", 1); // another symbol: its own alert
  w.sim.advance(10 * 60_000 - 1);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 2); // still inside the 10 minutes
  w.sim.advance(1);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 3); // 10 minutes after the first: alerts again
  const refused = w.events.find((e) => e.event === "sell_refused")!.data;
  assert.equal(refused.alerted, true);
  assert.equal("open" in refused, false, "no count was made");
  assert.deepEqual(w.events.filter((e) => e.event === "invalid_free_count").map((e) => [e.data.symbol, e.data.where, e.data.alerted]), [
    ["AAA", "loss stop retry", false],
    ["BBB", "selling step", true],
    ["AAA", "selling step", false],
    ["AAA", "selling step", true],
  ]);
  assert.equal(w.says.filter((s) => s.includes("not a valid number")).length, 3);
});

test("the loss stop's retry, through the worker: an invalid free count stops its sale with an invalid_free_count row and one alert; nothing is sent", async () => {
  const broker = new FakeBroker();
  const events: Array<{ event: string; data: any }> = [];
  let sells = 0;
  const log = (_l: string, e: string, d?: Record<string, unknown>) => void events.push({ event: e, data: d });
  const r = rig({ broker, midday: false, log });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  await r.at("14:30:05");
  await r.store.setControl(CONTROL_STOP, { on: true, at: z("20:00:00").toISOString(), reason: "daily loss stop reached (500.00 dollars)" } satisfies StopFlag);
  broker.positions = [{ symbol: "AAA", qty: 10, qtyAvailable: Number.NaN, marketValue: 1000, avgEntryPrice: 100, unrealizedPl: 0 }];
  broker.onSell = async () => {
    sells++;
    throw new Error("no sell should be sent (test)");
  };
  for (let t = z("20:01:00").getTime(); t < z("20:03:00").getTime(); t += 5_000) await r.at(new Date(t).toISOString());
  const rows = events.filter((e) => e.event === "invalid_free_count" && e.data?.where === "loss stop retry");
  assert.ok(rows.length >= 2, `the retry came round and wrote its row each time (${rows.length})`);
  assert.ok(rows.every((e) => e.data.symbol === "AAA" && e.data.invalidFreeCount === "NaN" && e.data.reason === "daily loss stop (retry)"));
  assert.equal(r.said("alerts").filter((s) => s.includes("Alpaca's free count for AAA is not a valid number")).length, 1, "one alert in the 10 minutes");
  assert.equal(sells, 0, "nothing was sent");
});

// Item 2.
test("endedNotCountedForWait: the same as endedNotCounted wherever the position is in the read; a position gone (read ok) leaves reported orders out", () => {
  const e = new EndedReports(() => 1_000);
  e.note({ event: "canceled", order: { id: "X" } as Order, positionQty: null, atMs: null });
  const pos = { symbol: "AAA", qty: 5, qtyAvailable: 5, marketValue: 0, avgEntryPrice: 0, unrealizedPl: 0 } as Position;
  for (const p of [pos, { ...pos, qtyAvailable: null }, { ...pos, qtyAvailable: undefined }, { ...pos, qtyAvailable: Number.NaN }] as Position[]) {
    const a = endedNotCountedForWait(e, p, 2_000, true);
    const b = endedNotCounted(e, p, 2_000);
    assert.equal(a === undefined, b === undefined);
    if (a && b) assert.equal(a("X"), b("X"));
  }
  assert.equal(endedNotCountedForWait(e, undefined, 2_000, true)!("X"), true, "position gone: the reported order is left out");
  assert.equal(endedNotCountedForWait(e, undefined, 2_000, true)!("Y"), false, "an order with no report still counts");
  assert.equal(endedNotCountedForWait(e, undefined, 999, true)!("X"), false, "a report after the cutoff is not used");
  assert.equal(endedNotCountedForWait(e, undefined, 2_000, false), undefined, "a failed positions read is never taken as a position gone");
  assert.equal(endedNotCountedForWait(null, undefined, 2_000, true), undefined, "without the reports nothing is left out");
  assert.equal(endedNotCountedForWait({ endedBefore: () => { throw new Error("x"); } }, undefined, 2_000, true)!("X"), false, "in doubt the order counts");
});

test("sizing is untouched: the wait-only form is used by the wait's test and the close-out looks, never by a selling step or the sell gate", () => {
  const src = readFileSync(new URL("../src/sells.ts", import.meta.url), "utf8");
  assert.equal(src.split("endedNotCountedForWait(").length - 1, 3, "its definition, the wait's test and the close-out look record");
  const gate = src.slice(src.indexOf("export class SellGate"), src.indexOf("\n}\n", src.indexOf("export class SellGate")));
  assert.ok(gate.length > 1000 && !gate.includes("endedNotCountedForWait"), "the sell gate does not use it");
  assert.ok(src.includes("const notCounted = endedNotCounted(ended, p, stepAt);"), "the selling step keeps the close-out fix's own form");
  assert.ok(src.includes("const notCounted = endedNotCounted(req.ended, pos, v.at);"), "the gate keeps the close-out fix's own form");
});

test("group 1's A2 case: the list stays stale for the whole sale; once the shares are sold and gone, round 2's wait ends instead of running out", async () => {
  const w = world();
  await hold(w, "AAA", 7, 20, 1);
  await hold(w, "BBB", 17, 30, 2);
  // Alpaca's open-orders list stops moving at the first cancel-all and never moves again in this sale.
  const cancelAll = w.sim.cancelAllOrders.bind(w.sim);
  let cancelAt = Infinity;
  w.sim.cancelAllOrders = async () => {
    const r = await cancelAll();
    if (cancelAt === Infinity) {
      cancelAt = w.sim.simMs;
      w.sim.freeze();
    }
    return r;
  };
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, recordCloseoutLooks: true, returnWhenOnlyOwnSells: true });
  const doneAt = w.sim.simMs;
  assert.equal(w.sim.positionsCount(), 0, "really flat");
  assert.equal(w.sim.oversellAttempts, 0);
  assert.deepEqual(new Map(w.sim.sellLog.map((s) => [s.symbol, s.qty])), new Map([["AAA", 7], ["BBB", 17]]), "each position sold once, in full");
  const looks = [...(res.closeoutChecks?.looks ?? []), ...(res.closeoutChecks?.lastLooks ?? [])].filter((l) => l.by === "wait" && !l.blind);
  assert.ok(!looks.some((l) => l.positions === 0 && l.heldBy.openList === true), "no wait look with nothing held is still held by the stale list");
  assert.ok(!looks.some((l) => l.positions === 0 && l.timedOut === true), "no wait ran out its time with nothing held");
  assert.ok(doneAt - cancelAt < 4_000, `the sale returned ${doneAt - cancelAt} ms after the cancel-all (it ran out a 6 s wait before)`);
});
