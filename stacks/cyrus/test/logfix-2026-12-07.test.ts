// Group 2 of 2026-12-07 (messages and logging only; Michael's item e that night, from the Monday 2026-12-07 reviews in builds/build-c2-log.md):
//   E1. NNN's missing closing line: two "I will say when it has" alerts for one entry (the fast sale's 2 shares, then the order sync's sale of
//       the 2 filled after the fast sale's read), and only one closing line all day, with no `awaiting_fill_dropped` row. The second record
//       replaced the first under the entry's id. Each reported sale now keeps its own record: each gets its closing line, or its own drop.
//   E2. `stop_raise_ended.withoutStopMs`: one stop that sold every share in several pieces stores 0 (its measured time), not null.
//   E3. `capped_entry`: `limitMinusSignal`, the limit price less the signal price, beside `cushion` (the same value, kept for earlier rows).
// E1's tests (first built on Monday's exact order of events, rebuilt in round 2 on a shape piece c leaves in place, see nnn() below) were run
// against the code before this change and failed there: two alerts and one closing line (Monday's pattern), and in the 2 minute variant one
// drop for two sales.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { SyncMemory, fastLostExitSale, syncOrders } from "../src/risk.ts";
import { MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { CAPPED_PHASE, cappedLimitPrice } from "../src/capped.ts";
import { EntryExpiry } from "../src/entry-expiry.ts";
import { SimBroker } from "./sim-broker.ts";
import { D, settle } from "./rig.ts";
import { trailRig } from "./trail-rig.ts";

const MID = Date.UTC(2026, 10, 2, 15, 0); // 9:00 AM Central on the rig's day, in the session

function world() {
  const sim = new SimBroker(MID);
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const said: Array<{ ch: string; text: string; mention?: boolean }> = [];
  const say = async (ch: string, text: string, opts?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: opts?.mentionOwner }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const memory = new SyncMemory();
  const batch: Array<{ symbol: string; shares: number }> = [];
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: (symbol: string, shares: number) => void batch.push({ symbol, shares }) };
  return { sim, events, said, store, now, risk, memory, batch };
}
type World = ReturnType<typeof world>;
const entryOf = (w: World, id: string) => w.sim.orders.find((o) => o.clientOrderId === id)!;
const rowOf = async (w: World, id: string) => (await w.store.listOrders(D)).find((r) => r.clientOrderId === id)!;
async function cappedDay(w: World) {
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  await setPhase(w.store, D, "bracket", "stop 1.00 take 2.00");
  await setPhase(w.store, D, CAPPED_PHASE, "on 0.20");
  return (await w.store.getDay(D))!;
}

// The observed origin is Monday's NNN-1 (2026-12-07): a capped entry of 6 shares filled 2, the stack's 5 second cancel was sent, the fast
// sale read the entry (2 filled), 2 more filled, Alpaca cancelled the entry and both exits; the fast sale sold 2 and the order sync sold the
// other 2, both reported "not filled yet". Piece c (the quick sale re-reads the entry right before it sells) makes the fast sale sell all 4 in
// that exact order of events, so these tests use a shape piece c does not remove: the 2 more shares fill just AFTER the fast sale's sell was
// sent (no re-read can see them), then Alpaca cancels the entry. The fast sale sells 2; the order sync finds the other 2 and sells them.
// Both sales are slow to fill (Alpaca held them), so each gets "Alpaca has not filled it yet. I will say when it has."
async function nnn(w: World, fillDelayMs: number) {
  const dd = await cappedDay(w);
  w.sim.sellFillDelayMs = fillDelayMs;
  const id = clientOrderIdFor(D, "NNN", 1);
  const signal = 40;
  const limitPrice = cappedLimitPrice(signal, 0.2)!;
  const stopPrice = Math.floor(signal * 0.99 * 100) / 100;
  const takeProfitPrice = Math.ceil(signal * 1.02 * 100) / 100;
  const sent = await w.sim.submitEntry({ symbol: "NNN", qty: 6, stopPrice, takeProfitPrice, limitPrice, referencePrice: signal, clientOrderId: id, capped: true });
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "NNN", qty: 6, referencePrice: signal, stopPrice, takeProfitPrice, status: "submitted", alpacaOrderId: sent.id, filledQty: null, filledAvgPrice: null, note: null, createdAt: new Date(w.sim.simMs).toISOString() });
  await syncOrders(w.risk, dd, { protect: true }); // the order sync has been running all morning (its start-up check done)
  w.sim.advance(5_000);
  await w.sim.cancelOrder(entryOf(w, id).id); // the stack's 5 second cancel, sent
  w.sim.partialFillEntry(id, 2, limitPrice); // the first piece crosses it
  const fillAt = w.sim.simMs;
  for (const l of entryOf(w, id).legs) l.status = "canceled"; // Alpaca cancels both exits; the entry is still working
  // Just after the fast sale's sell of 2 is sent, the second piece fills and Alpaca cancels the rest of the entry.
  const realSell = w.sim.submitSell.bind(w.sim);
  let first = true;
  w.sim.submitSell = async (s: Parameters<SimBroker["submitSell"]>[0]) => {
    const got = await realSell(s);
    if (first && s.symbol === "NNN") {
      first = false;
      w.sim.partialFillEntry(id, 2, limitPrice);
      entryOf(w, id).status = "canceled";
    }
    return got;
  };
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  w.sim.submitSell = realSell;
  return { dd, id };
}
// Inferred, not measured: on Monday the order sync's list (25 ms old at 16.378) did not yet show the fast sale's order (Alpaca created it at
// 16.300, on Alpaca's clock), since the walk leaves a symbol alone while its list shows an open sell of ours, yet the sync sold the 2 the
// fast sale had not covered. Here the sync's own order list leaves the fast sale's order out; the sale's later reads of open orders show it.
async function syncAfterFastSale(w: World, dd: Awaited<ReturnType<typeof cappedDay>>) {
  const firstSale = w.sim.orders.find((o) => o.side === "sell" && o.symbol === "NNN" && o.clientOrderId.startsWith("cyrus-x-"));
  assert.ok(firstSale, "the fast sale's order");
  const realPaged = w.sim.listOrdersPaged.bind(w.sim);
  let once = true;
  w.sim.listOrdersPaged = async (status, afterIso, maxPages) => {
    if (!once) return realPaged(status, afterIso, maxPages);
    once = false;
    w.sim.hiddenFromListing.add(firstSale.clientOrderId);
    try {
      return await realPaged(status, afterIso, maxPages);
    } finally {
      w.sim.hiddenFromListing.delete(firstSale.clientOrderId);
    }
  };
  w.sim.advance(500);
  await syncOrders(w.risk, dd, { protect: true });
  w.sim.listOrdersPaged = realPaged;
}
const awaitingAlerts = (w: World) => w.said.filter((m) => m.ch === "alerts" && /NNN: .*Alpaca has not filled it yet\. I will say when it has\./.test(m.text));
const closingLines = (w: World) => w.said.filter((m) => m.ch === "alerts" && m.text === "**NNN: the sale of its 2 shares has filled.**");

test("E1, Monday's NNN case: two 'I will say when it has' alerts for one entry (the fast sale's 2 shares, then the order sync's 2), each gets its own closing line, once", async () => {
  const w = world();
  const { dd } = await nnn(w, 9_000);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["NNN", 2]], "the fast sale sold the 2 filled when it sold");
  await syncAfterFastSale(w, dd);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["NNN", 2], ["NNN", 2]], "the order sync sold the other 2");
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(awaitingAlerts(w).length, 2, w.said.map((m) => m.text).join(" | "));
  const recordsAfterBoth = w.memory.awaitingFill.size;
  w.sim.advance(10_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.equal(w.sim.heldQty("NNN"), 0);
  assert.equal(closingLines(w).length, 2, `two closing lines: ${w.said.map((m) => m.text).join(" | ")}`);
  assert.equal(recordsAfterBoth, 2, "one record each, the second does not replace the first");
  assert.equal(w.memory.awaitingFill.size, 0);
  for (let i = 0; i < 3; i++) {
    w.sim.advance(10_000);
    await syncOrders(w.risk, dd, { protect: true });
  }
  assert.equal(closingLines(w).length, 2, "each once");
  assert.equal(w.events.filter((e) => e.event === "awaiting_fill_dropped").length, 0);
});

test("E1: NNN's two sales never seen filled within 2 minutes: each is dropped with its own stored row naming its sale (no closing line, no late line)", async () => {
  const w = world();
  const { dd, id } = await nnn(w, 400_000);
  await syncAfterFastSale(w, dd);
  assert.equal(awaitingAlerts(w).length, 2, w.said.map((m) => m.text).join(" | "));
  for (let i = 0; i < 14; i++) {
    w.sim.advance(10_000);
    await syncOrders(w.risk, dd, { protect: true });
  }
  const drops = w.events.filter((e) => e.event === "awaiting_fill_dropped");
  assert.equal(drops.length, 2, JSON.stringify(drops));
  assert.ok(drops.every((x) => x.data.clientOrderId === id && x.data.qty === 2 && x.data.ended === false && x.data.saleClientOrderIds.length === 1));
  assert.notEqual(drops[0]!.data.saleClientOrderIds[0], drops[1]!.data.saleClientOrderIds[0], "each row names its own sale");
  w.sim.advance(400_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.equal(closingLines(w).length, 0, "no late closing line after the drops");
});

test("E1: a sale reported alone keeps its record under the entry's id, as before (one sale's closing line: the fix C tests of release-2026-11-10.test.ts)", async () => {
  const w = world();
  const { id } = await nnn(w, 9_000);
  assert.equal(awaitingAlerts(w).length, 1);
  assert.equal(w.memory.awaitingFill.size, 1);
  const [key, rec] = [...w.memory.awaitingFill][0]!;
  assert.equal(key, id, "the first record is kept under the entry's id");
  assert.equal(rec.entryClientOrderId, id);
  assert.deepEqual([rec.qty, rec.saleIds.length], [2, 1]);
});

// ------------------------------------------------------------- E2 -------------------------------------------------------------------

test("E2: one stop that sells every share in several pieces stores `withoutStopMs` 0 (its first stop, never raised); a stop in one piece stays 0", async () => {
  for (const pieces of [5, 1]) {
    const w = await trailRig();
    const id = await w.hold("AAA", 10, 100);
    await w.go(11_000);
    const st = w.stopOf(id);
    for (let i = 1; i <= pieces; i++) {
      st.filledQty = (i * 10) / pieces;
      st.filledAvgPrice = 98.9;
      st.status = i === pieces ? "filled" : "partially_filled";
      (w.sim as any).removeShares("AAA", 10 / pieces, 98.9);
      w.sim.onOrderEvent!(i === pieces ? "fill" : "partial_fill", structuredClone(st), w.sim.simMs + i);
    }
    for (const l of w.entry(id).legs) if (l.type === "limit") l.status = "canceled";
    await settle();
    await w.go(12_000);
    const e = w.rows("stop_raise_ended")[0];
    assert.deepEqual([e.exitedBy, e.soldSeen, e.exitOrders, e.exits[0].pieces, e.withoutStopMs], ["its first stop", 10, 1, pieces, 0], JSON.stringify(e));
  }
});

test("E3: a capped entry's row stores `limitMinusSignal` (the limit price less the signal price, in dollars) beside `cushion` (the same value) and `cushionPct` (the setting); on a signal price with a fraction of a cent they differ from the cushion setting", () => {
  const rows: Array<{ event: string; data: any }> = [];
  let now = 1_000;
  const ex = new EntryExpiry({ cancelOrder: async () => undefined, wasFilled: () => false, setTimer: () => undefined, log: (event, data) => void rows.push({ event, data }), nowMs: () => now });
  const signalPrice = 50.005; // a half-cent print
  const limitPrice = cappedLimitPrice(signalPrice, 0.2)!; // the cushion 0.11 (0.10001 rounded up), the sum rounded down: 50.11
  ex.schedule({ clientOrderId: "c-1", alpacaOrderId: "a-1", symbol: "HALF", qty: 3, capped: { limitPrice, signalPrice, pct: 0.2 } }, 5_000);
  now += 7_000;
  ex.noteBoughtAfterCancel("c-1", 2, "canceled");
  const row = rows.find((r) => r.event === "capped_entry")!;
  assert.ok(row, rows.map((r) => r.event).join(","));
  assert.equal(row.data.limitMinusSignal, Math.round((limitPrice - signalPrice) * 10_000) / 10_000);
  assert.equal(row.data.cushion, row.data.limitMinusSignal, "`cushion` kept, the same value");
  assert.equal(row.data.cushionPct, 0.2, "the setting");
  assert.equal(row.data.limitMinusSignal, 0.105);
});
