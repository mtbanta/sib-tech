// Michael's answer 5 of 2026-11-30 (messaging only): "partly filled pair sales leave alerts and are counted in the 5-minute trading line
// instead; alerts keep only the unexpected (refused sales, stops unconfirmed for any other reason, anything that mentions me)."
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MoveWatch } from "../src/moved-take-profit.ts";
import { SyncMemory, forgetEndedBrokenPairs, forgetOldBrokenPairs, notePairBroken, syncOrders } from "../src/risk.ts";
import { MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { TradeDigest } from "../src/digest.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const MID = Date.UTC(2026, 10, 2, 15, 0); // 9:00 AM Central on the rig's day, in the session

function world(startMs = MID, opts: { shape?: SimBroker["pairListShape"]; alpacaShape?: boolean } = {}) {
  const sim = new SimBroker(startMs);
  if (opts.shape) sim.pairListShape = opts.shape;
  if (opts.alpacaShape) sim.openShape20261118 = true;
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const said: Array<{ ch: string; text: string; mention?: boolean }> = [];
  const say = async (ch: string, text: string, o?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: o?.mentionOwner }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const watch = new MoveWatch(() => sim.simMs);
  sim.onOrderEvent = (event, o, atMs) => watch.onUpdate({ event, order: o, positionQty: null, atMs });
  const memory = new SyncMemory();
  // As the worker's stopsForMoves: a bracket's stop from the entry, a pair's from what the stack placed (its memory).
  const moves = {
    quotes: async (symbols: string[]) => new Map(symbols.map((s) => [s, { bid: sim.prices.get(s)!, ask: sim.prices.get(s)! + 0.01, atMs: sim.simMs }])),
    stopsFor: async (legs: Array<{ legId: string; groupId: string; symbol: string }>) => {
      const out = new Map<string, number>();
      for (const l of legs) {
        const pair = [...memory.freshStops.values()].find((f) => f.takeProfitPrice !== undefined && f.orderId === l.legId);
        if (pair) {
          if (!pair.pairBroken) out.set(l.legId, pair.stopPrice);
          continue;
        }
        const stop = sim.orders.find((o) => o.groupId === l.groupId)?.legs.find((x) => x.type === "stop")?.stopPrice;
        if (stop) out.set(l.legId, stop);
      }
      return out;
    },
    watch,
    room: () => true,
  };
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, moves });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const fresh: Array<{ symbol: string; shares: number }> = [];
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: () => undefined, onFreshStop: (x: { symbol: string; shares: number }) => void fresh.push(x) };
  return { sim, events, said, say, gate, liquidator, store, now, risk, memory, fresh };
}
type World = ReturnType<typeof world>;

async function hold(w: World, symbol: string, qty: number, price: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: price, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
  return id;
}
async function day(w: World, pair: "on" | "off" | null) {
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  if (pair) await setPhase(w.store, D, EXIT_PAIR_PHASE, pair);
  return (await w.store.getDay(D))!;
}
const pairOrder = (w: World, symbol: string) => w.sim.orders.find((o) => o.symbol === symbol && o.side === "sell" && o.orderClass === "oco" && o.type === "limit");
const alerts = (w: World) => w.said.filter((m) => m.ch === "alerts");

// A remainder: 10 held, the take-profit fills 3, Alpaca cancels the stop; one sync gives the 7 their protection.
async function remainder(w: World, symbol: string, price: number, n: number, dd: Awaited<ReturnType<typeof day>>) {
  const id = await hold(w, symbol, 10, price, n);
  w.sim.advance(5_000);
  w.sim.partialTakeProfit(id, 3, price + 0.08);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  return id;
}


function hooked(w: World) {
  const sold: Array<[string, number]> = [];
  w.risk.onPairRestSold = (s: string, n: number) => void sold.push([s, n]);
  return sold;
}

test("a partly filled pair's rest sold at market: counted, nothing in alerts; the same orders as without the hook", async () => {
  const run = async (hook: boolean) => {
    const w = world();
    const sold = hook ? hooked(w) : [];
    const dd = await day(w, "on");
    await remainder(w, "QXO", 13.5, 11, dd);
    w.sim.advance(2_000);
    w.sim.fillPairTakeProfit("QXO", 2);
    w.sim.advance(300);
    await syncOrders(w.risk, dd, { protect: true });
    w.sim.advance(3_000);
    await syncOrders(w.risk, dd, { protect: true });
    assert.equal(w.sim.heldQty("QXO"), 0);
    return { w, sold };
  };
  const a = await run(true);
  assert.deepEqual(a.sold, [["QXO", 5]]);
  assert.deepEqual(alerts(a.w), []);
  const b = await run(false);
  assert.equal(alerts(b.w).length, 1, "without the hook: posted as before");
  assert.match(alerts(b.w)[0]!.text, /could not confirm a live protective stop, so I sold it/);
  assert.deepEqual(a.w.sim.sellLog.map((x) => [x.symbol, x.qty]), b.w.sim.sellLog.map((x) => [x.symbol, x.qty]));
  assert.equal(a.w.sim.simMs, b.w.sim.simMs, "the same time");
  assert.equal(a.w.sim.requests, b.w.sim.requests, "the same number of requests");
  const ev = (w: World) => w.events.map((e) => e.event).filter((e) => e !== "exit_pair_rest_sold");
  assert.deepEqual(ev(a.w), ev(b.w), "the same events, in order");
});

test("the live update first (the list never shows it): counted, no alert", async () => {
  const w = world();
  const sold = hooked(w);
  const dd = await day(w, "on");
  const id = await remainder(w, "SOFI", 9, 4, dd);
  const f = w.memory.freshStops.get(id)!;
  f.pairBroken = true;
  notePairBroken(w.memory, f.stopClientOrderId, { orderId: f.orderId, symbol: f.symbol, entry: id, partFilled: true });
  w.sim.advance(500);
  await syncOrders(w.risk, dd, { protect: true, streamLive: true });
  assert.deepEqual(sold, [["SOFI", 7]]);
  assert.deepEqual(alerts(w), []);
});

test("a pair whose stop ended with nothing filled, or another entry's partly filled pair: the alert stays", async () => {
  for (const other of [false, true]) {
    const w = world();
    const sold = hooked(w);
    const dd = await day(w, "on");
    const id = await remainder(w, "SOFI", 9, 4, dd);
    const f = w.memory.freshStops.get(id)!;
    f.pairBroken = true;
    notePairBroken(w.memory, f.stopClientOrderId, { orderId: f.orderId, symbol: f.symbol, entry: id, partFilled: false });
    if (other) notePairBroken(w.memory, "cyrus-p-other", { orderId: null, symbol: "SOFI", entry: "cyrus-x-entry", partFilled: true });
    w.sim.advance(500);
    await syncOrders(w.risk, dd, { protect: true, streamLive: true });
    assert.deepEqual(sold, []);
    assert.equal(alerts(w).length, 1);
    assert.match(alerts(w)[0]!.text, /SOFI: I could not confirm a live protective stop, so I sold it/);
  }
});

test("the mark is kept apart from the broken pair's record: kept when that is noted again or forgotten, cleared at a new trading day", () => {
  const m = new SyncMemory();
  forgetOldBrokenPairs(m, "2026-11-02");
  notePairBroken(m, "p", { orderId: "o", symbol: "A", entry: "e", partFilled: true });
  notePairBroken(m, "p", { orderId: "o", symbol: "A", entry: "e", partFilled: false });
  notePairBroken(m, "q", { orderId: "o2", symbol: "A", entry: "e2" });
  forgetEndedBrokenPairs(m, [{ clientOrderId: "p", status: "canceled" } as any]);
  assert.deepEqual([...m.pairPartFilled], ["e"]);
  assert.equal(m.brokenPairIds.has("p"), false);
  forgetOldBrokenPairs(m, "2026-11-03");
  assert.equal(m.pairPartFilled.size, 0);
});

// Group 2, round 1: the sale cancels the pair's rest, and a sync or a protection look during the sale sees it ended and forgets its record.
for (const delay of [0, 1_000, 9_000])
  test(`an order sync forgets the pair's record during the sale (fill after ${delay} ms): still counted once, no alert`, async () => {
    const w = world();
    const sold = hooked(w);
    const dd = await day(w, "on");
    await remainder(w, "QXO", 13.5, 11, dd);
    w.sim.sellFillDelayMs = delay;
    let forgot = 0;
    const orig = w.sim.cancelOrder.bind(w.sim);
    w.sim.cancelOrder = async (oid: string) => {
      await orig(oid);
      const p = pairOrder(w, "QXO");
      if (p && p.id === oid) forgot += forgetEndedBrokenPairs(w.memory, [{ clientOrderId: p.clientOrderId, status: "canceled" } as any]).length;
    };
    w.sim.advance(2_000);
    w.sim.fillPairTakeProfit("QXO", 2);
    w.sim.advance(300);
    await syncOrders(w.risk, dd, { protect: true });
    assert.equal(forgot, 1, "the record was forgotten mid-sale");
    w.sim.advance(10_000);
    await syncOrders(w.risk, dd, { protect: true });
    assert.deepEqual(sold, [["QXO", 5]]);
    assert.deepEqual(alerts(w), []);
    assert.equal(w.events.filter((e) => e.event === "exit_pair_rest_sold").length, 1);
  });

test("a try refused after its cancel, then a later try sells: the stuck alert and its closing line, not an ordinary alert", async () => {
  const w = world();
  const sold = hooked(w);
  const dd = await day(w, "on");
  await remainder(w, "QXO", 13.5, 11, dd);
  w.sim.refuseSellIf = () => true;
  w.sim.advance(2_000);
  w.sim.fillPairTakeProfit("QXO", 2);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  forgetEndedBrokenPairs(w.memory, w.sim.orders as any);
  w.sim.refuseSellIf = null;
  for (let i = 0; i < 8; i++) {
    w.sim.advance(10_000);
    await syncOrders(w.risk, dd, { protect: true });
  }
  assert.equal(w.sim.heldQty("QXO"), 0);
  assert.ok(!alerts(w).some((m) => /I could not confirm a live protective stop/.test(m.text)), JSON.stringify(alerts(w)));
  assert.ok(alerts(w).some((m) => m.mention));
  assert.deepEqual(sold, [], "a sale reported stuck gets its resolution line instead");
});

async function slowSale() {
  const w = world();
  const sold = hooked(w);
  const dd = await day(w, "on");
  await remainder(w, "QXO", 13.5, 11, dd);
  w.sim.sellFillDelayMs = 9_000;
  w.sim.advance(2_000);
  w.sim.fillPairTakeProfit("QXO", 2);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  return { w, sold, dd };
}

test("a slow fill: no 'not filled yet' alert, counted once when it fills", async () => {
  const { w, sold, dd } = await slowSale();
  assert.deepEqual(alerts(w), []);
  assert.deepEqual(sold, []);
  w.sim.advance(10_000);
  await syncOrders(w.risk, dd, { protect: true });
  await syncOrders(w.risk, dd, { protect: true });
  assert.deepEqual(sold, [["QXO", 5]]);
  assert.deepEqual(alerts(w), []);
});

test("unexpected: the sale ends without filling: said in alerts, once, never counted as sold by that sale", async () => {
  const { w, sold, dd } = await slowSale();
  const sale = w.sim.orders.find((o) => o.clientOrderId.startsWith("cyrus-x-"))!;
  sale.status = "canceled";
  (w.sim as any).sellFills = [];
  w.sim.advance(1_000);
  await syncOrders(w.risk, dd, { protect: () => false });
  await syncOrders(w.risk, dd, { protect: () => false });
  const said = alerts(w).filter((m) => /left by a partly filled exit pair ended without filling/.test(m.text));
  assert.equal(said.length, 1, JSON.stringify(alerts(w)));
  assert.deepEqual(sold, []);
});

test("unexpected: not seen filled after 2 minutes: said in alerts", async () => {
  const { w, dd } = await slowSale();
  (w.sim as any).sellFills = [];
  w.sim.advance(125_000);
  await syncOrders(w.risk, dd, { protect: () => false });
  assert.equal(alerts(w).filter((m) => /is not seen filled after 2 minutes/.test(m.text)).length, 1);
});

test("unexpected: a refused sale still mentions Michael in alerts", async () => {
  const w = world();
  const sold = hooked(w);
  const dd = await day(w, "on");
  await remainder(w, "QXO", 13.5, 11, dd);
  w.sim.refuseSellIf = () => true;
  w.sim.advance(2_000);
  w.sim.fillPairTakeProfit("QXO", 2);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  assert.ok(alerts(w).some((m) => m.mention && /can't confirm a protective stop for QXO/.test(m.text)), JSON.stringify(alerts(w)));
  assert.deepEqual(sold, []);
});

test("the 5-minute line counts them, and the worker passes the hook", () => {
  const d = new TradeDigest();
  d.count("pair_sale");
  assert.deepEqual(d.take("9:00 to 9:05 AM"), ["**9:00 to 9:05 AM**\n- Exits: 1 partly filled pair (rest sold at market)"]);
  d.sent("e1");
  d.count("pair_sale");
  d.count("pair_sale");
  assert.deepEqual(d.take(), ["- 1 entry sent: 1 still working\n- Exits: 2 partly filled pairs (rest sold at market)"]);
  const w = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.ok(w.includes('onPairRestSold: () => this.digest.count("pair_sale")'));
  assert.ok(/entry: f\.entryClientOrderId, partFilled: true \}\);\n\s+this\.d\.log/.test(w), "the live partial fill is noted as such");
});

// ---------------------------------------------- group 1, round 2 ----------------------------------------------

test("new protection clears the mark: a later stop lost for another reason keeps its alert (group 1, round 2's case)", async () => {
  const w = world();
  const sold = hooked(w);
  const dd = await day(w, "on");
  const id = await hold(w, "QXO", 10, 13.5, 11);
  w.sim.advance(5_000);
  w.sim.partialTakeProfit(id, 3, 13.58);
  w.memory.pairPartFilled.add(id); // an earlier pair of this entry filled part (a lagging list then sends the entry down the remainder path again)
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  assert.ok(w.memory.freshStops.has(id), "protected again");
  assert.equal(w.memory.pairPartFilled.has(id), false, "cleared");
  const p = pairOrder(w, "QXO")!;
  for (const l of p.legs) l.status = "canceled"; // the new pair ends with nothing filled
  p.status = "canceled";
  w.sim.advance(20_000);
  await syncOrders(w.risk, dd, { protect: true });
  assert.equal(w.sim.heldQty("QXO") === 0 || w.sim.sellLog.length > 0, true, "sold");
  assert.deepEqual(sold, []);
  assert.ok(alerts(w).some((m) => /QXO: I could not confirm a live protective stop/.test(m.text)), JSON.stringify(alerts(w)));
});

test("a pair noted broken by its ended stop leg, then filled part (seen in the order list): counted, no alert", async () => {
  const w = world();
  const sold = hooked(w);
  const dd = await day(w, "on");
  const id = await remainder(w, "SOFI", 9, 4, dd);
  const f = w.memory.freshStops.get(id)!;
  f.pairBroken = true;
  notePairBroken(w.memory, f.stopClientOrderId, { orderId: f.orderId, symbol: f.symbol, entry: id, partFilled: false });
  w.sim.fillPairTakeProfit("SOFI", 2);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  assert.deepEqual(sold, [["SOFI", 5]]);
  assert.deepEqual(alerts(w), []);
});

test("a remainder's market sale (its fresh stop refused) of a marked entry keeps its own message", async () => {
  const w = world();
  const sold = hooked(w);
  const batch: Array<[string, number]> = [];
  w.risk.onRemainderSold = (s: string, n: number) => void batch.push([s, n]);
  const dd = await day(w, "off");
  const id = await hold(w, "QXO", 10, 13.5, 12);
  w.memory.pairPartFilled.add(id);
  w.sim.refuseSellIf = (s) => s.stopPrice !== undefined;
  w.sim.advance(5_000);
  w.sim.partialTakeProfit(id, 3, 13.58);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  assert.deepEqual(sold, []);
  assert.deepEqual(batch, [["QXO", 7]]);
});

test("the worker's live partial fill marks the entry, also when the pair was already noted broken; a plain fresh stop never does", async () => {
  const { rig } = await import("./rig.ts");
  const r = rig({ orderStream: true });
  const wk: any = r.worker;
  wk.startOrderStream(D);
  const mk = (entry: string, stop: string, pair: boolean, broken: boolean) => wk.syncMemory.freshStops.set(entry, { symbol: "UMC", entryClientOrderId: entry, stopClientOrderId: stop, orderId: "o", qty: 7, stopPrice: 13, placedAt: 0, status: "new", lookedAt: 0, ...(pair ? { takeProfitPrice: 14 } : {}), ...(broken ? { pairBroken: true } : {}) });
  mk("e1", "cyrus-p-1", true, true);
  mk("e2", "cyrus-p-2", true, false);
  mk("e3", "cyrus-p-3", false, false);
  for (const n of [1, 2, 3]) wk.orderHandler.d.onFreshStopUpdate({ clientOrderId: `cyrus-p-${n}`, symbol: "UMC", event: "partial_fill", status: "partially_filled", atMs: 1 });
  assert.deepEqual([...wk.syncMemory.pairPartFilled].sort(), ["e1", "e2"]);
});
