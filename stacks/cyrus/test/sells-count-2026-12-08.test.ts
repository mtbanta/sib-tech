// The daily summary's sells count (Michael's item of 2026-12-08, word for word: "Trace and fix the daily summary's sells count (180 against
// Alpaca's 181 sell orders on 2026-12-08; money matched). Group 2."). Traced: at the 10:30 CT close-out EQH's moved take-profit sold 1 share
// (10:30:02.039 CT), then R1 replaced it and R1's order sold 1 more (10:30:03.835 CT); the close-out's market sale sold the last 2. Alpaca
// shows three sell orders with fills; the summary folded the replaced move into R1's order (whose filled count includes the move's share), so
// it counted two. The fixture below is that chain, with made-up ids and no account data.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Order } from "../src/alpaca-trading.ts";
import type { DayRecord, OrderRecord } from "../src/store.ts";
import { computeDay, formatSummary, sellFillIds, sellOrdersFilled } from "../src/summary.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { order } from "./helpers.ts";
import { SimBroker } from "./sim-broker.ts";
import { D, rig, z } from "./rig.ts";

const T = (s: string) => `2026-12-08T${s}Z`;
// The bracket entry (4 shares), its stop leg cancelled, and its take-profit leg as the listing showed it: R1's order (it replaced the moved
// take-profit "move-1", which is not in the listing), 2 of 4 filled at 52.12, then cancelled by the close-out.
const entry = order({ id: "entry-1", clientOrderId: "cyrus-20261208-EQH-1", symbol: "EQH", side: "buy", qty: 4, filledQty: 4, filledAvgPrice: 52.0, status: "filled", orderClass: "bracket", type: "market", createdAt: T("16:00:00"), filledAt: T("16:00:00.5"), legs: [
  order({ id: "r1-1", clientOrderId: "cyrus-m-20261208-EQH-abcr", symbol: "EQH", side: "sell", qty: 4, filledQty: 2, filledAvgPrice: 52.12, status: "canceled", orderClass: "bracket", type: "limit", limitPrice: 51.62, createdAt: T("16:30:02.517"), filledAt: T("16:30:03.835"), replaces: "move-1" }),
  order({ id: "stop-1", clientOrderId: "stop", symbol: "EQH", side: "sell", qty: 4, status: "canceled", orderClass: "bracket", type: "stop", stopPrice: 51.6, createdAt: T("16:00:00.5") }),
] });
const market = order({ id: "mkt-1", clientOrderId: "cyrus-x-20261208-EQH-abc-1", symbol: "EQH", side: "sell", qty: 2, filledQty: 2, filledAvgPrice: 52.12, status: "filled", orderClass: "simple", type: "market", createdAt: T("16:30:06.336"), filledAt: T("16:30:08.411") });
const orders: Order[] = [entry, market];
// Alpaca's list of the day's fills for this chain (each fill names its own order).
const fills = [
  { id: "f1", orderId: "entry-1", symbol: "EQH", side: "buy", qty: 4, price: 52.0, at: T("16:00:00.5") },
  { id: "f2", orderId: "move-1", symbol: "EQH", side: "sell", qty: 1, price: 52.12, at: T("16:30:02.039") },
  { id: "f3", orderId: "r1-1", symbol: "EQH", side: "sell", qty: 1, price: 52.12, at: T("16:30:03.835") },
  { id: "f4", orderId: "mkt-1", symbol: "EQH", side: "sell", qty: 1, price: 52.12, at: T("16:30:07.183") },
  { id: "f5", orderId: "mkt-1", symbol: "EQH", side: "sell", qty: 1, price: 52.12, at: T("16:30:08.411") },
];

const day = { tradeDate: "2026-12-08", isTradingDay: true, openAt: new Date(T("14:30:00")), closeAt: new Date(T("21:00:00")), status: "approved", dayStartEquity: 20000, suggested: {}, limits: { maxPositionUsd: 500, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, decided: {}, liveList: [], phases: {} } as unknown as DayRecord;
const input = { day, stored: [] as OrderRecord[], refusals: [], alpacaOrders: orders, account: { equity: 20000.48 } as never, peak: null, stop: null, flat: true };

test("the traced case (EQH, 2026-12-08): three sell orders filled, as Alpaca counts them; the old count folded the replaced move into R1's order", () => {
  const result = computeDay(orders);
  assert.equal(result.sells, 2, "the listing's own count: R1's order (with the move's share inside it) and the market sale");
  assert.deepEqual(result.sellOrderIds.sort(), ["mkt-1", "r1-1"]);
  assert.deepEqual(sellFillIds(fills).sort(), ["mkt-1", "move-1", "r1-1"], "a sell order filled in two pieces counts once; the buy is not a sell");
  assert.equal(sellOrdersFilled(result, sellFillIds(fills)), 3);
  assert.equal(sellOrdersFilled(result, null), 2, "without the fills list: today's count");
  assert.equal(sellOrdersFilled(result, []), 2, "never below the listing's own count");
});

test("the summary line says 3 sells filled with the day's fills; every money line is exactly as before", () => {
  const before = formatSummary(input);
  const after = formatSummary({ ...input, sellFillOrderIds: sellFillIds(fills) });
  assert.ok(before.includes(", 2 sells filled\n"), before);
  assert.ok(after.includes(", 3 sells filled\n"), after);
  assert.equal(after.replace(", 3 sells filled\n", ", 2 sells filled\n"), before, "nothing else in the summary changes");
  assert.ok(after.includes("+0.48 from closed trades"), "4 shares bought at 52.00, sold at 52.12: the money is unchanged");
  assert.ok(after.includes("\n- Largest results: EQH +0.48\n"), after);
});

// The worker passes the fills' sell orders to the summary (a worker day on the simulated broker, as release-11's summary test).
test("the worker: the summary's sells count includes a sell order only Alpaca's list of fills names (a replaced order with its own fill)", async () => {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  sim.advanceTo(z("15:00:00").getTime());
  const id = clientOrderIdFor(D, "AAA", 1);
  await sim.submitEntry({ symbol: "AAA", qty: 2, stopPrice: 9.9, takeProfitPrice: 10.1, referencePrice: 10, clientOrderId: id });
  sim.fillEntry(id, 10);
  sim.fillExit(id, "take_profit", 10.1);
  await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "AAA", qty: 2, referencePrice: 10, stopPrice: 9.9, takeProfitPrice: 10.1, status: "filled", alpacaOrderId: "x", filledQty: 2, filledAvgPrice: 10, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
  const own = sim.listFillsForDay.bind(sim);
  // Alpaca's fills also name an order the listing never shows (a replaced take-profit that sold a share before it was replaced).
  sim.listFillsForDay = async (date, maxPages, beforePage) => {
    const f = await own(date, maxPages, beforePage);
    return { ...f, fills: [...f.fills, { id: "fill-replaced", orderId: "replaced-tp-1", symbol: "AAA", side: "sell", qty: 1, price: 10.1, at: new Date(sim.simMs).toISOString() }] };
  };
  await (r.worker as unknown as { summaryPhase(d: string): Promise<void> }).summaryPhase(D);
  const text = r.said("trading").join("\n");
  assert.match(text, /\n- 1 entry sent \(1 filled\), 2 sells filled\n/, text.slice(0, 600));
  assert.match(text, /\+0\.20 from closed trades/, "the money from the listing, unchanged");
});
