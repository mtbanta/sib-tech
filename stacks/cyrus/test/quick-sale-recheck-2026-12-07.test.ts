// Michael's item c of 2026-12-07 (group 1): "The quick sale re-checks the held count right before it sells, for every single-position sale
// that waited its turn." On Monday 2026-12-07 at 8:40 a capped entry (NNN-1) filled 2 shares, then 2 more while its 5 second cancel landed;
// Alpaca cancelled the entry and both exits; the fast sale for lost exits had read the entry once at its start, before the second piece, and
// sold only 2; the other 2 waited for the order sync and about 3 s in the one-at-a-time sale queue.
// Here, against the simulator (simulated time, bounded loops, every test ends on its own):
//   - NNN's case: the fast sale's first read shows 2, its re-read at the selling step shows 4: it sells 4 (the gate allowing);
//   - an exit selling during the wait: only what is left is sold, or nothing (a row says why);
//   - the position gone at the selling step: no re-read, no sale, a row says why;
//   - a failed or unclear re-read: the earlier count (still capped by the gate), a row says so;
//   - a re-read above what is held: never more than held;
//   - a sale that did not wait: no extra read (the fast sale always re-checks);
//   - a sale that waited its turn behind another: one re-read, sized from it; a fast sale that also waited: still one read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate } from "../src/sells.ts";
import { SyncMemory, fastLostExitSale, syncOrders } from "../src/risk.ts";
import { MemoryStore } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { Order } from "../src/alpaca-trading.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const MID = Date.UTC(2026, 10, 2, 15, 0); // 9:00 AM Central on the rig's day, in the session

// `blockSym`: the liquidator's pause after a sale of that symbol waits for `release()` (a sale ahead in the queue that stays running).
function world(opts: { blockSym?: string } = {}) {
  const sim = new SimBroker(MID);
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const said: Array<{ ch: string; text: string; mention?: boolean }> = [];
  const say = async (ch: string, text: string, o?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: o?.mentionOwner }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  let release: () => void = () => undefined;
  const held = new Promise<void>((r) => (release = r));
  // (Through the liquidator's own pause, so a test's `atFirstPause` sees these pauses too.)
  const waitEvent = opts.blockSym
    ? async (syms: ReadonlySet<string>, ms: number): Promise<boolean> => {
        if (syms.has(opts.blockSym!)) await held;
        await (liquidator as any).sleep(ms);
        return false;
      }
    : undefined;
  const liquidator: Liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log, ...(waitEvent ? { waitEvent } : {}), ...(opts.blockSym ? { lineRoom: () => false } : {}) }); // (change 1 of 2026-12-21: with a sale ahead, no room at Alpaca for a second sale line)
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const memory = new SyncMemory();
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: () => undefined, onFreshStop: () => undefined };
  // Every flatten asked, with the simulator's lookup count when it was asked and when it ended (reads made inside the sale itself).
  const sales: Array<{ only: string[] | null; findsIn: number }> = [];
  const realFlatten = liquidator.flatten.bind(liquidator);
  (liquidator as any).flatten = (o: any) => {
    const row = { only: o.only ?? null, findsIn: 0 };
    sales.push(row);
    const before = sim.findCalls;
    return realFlatten(o).then((r: any) => {
      row.findsIn = sim.findCalls - before;
      return r;
    });
  };
  return { sim, events, said, gate, liquidator, store, now, risk, memory, sales, release };
}
type World = ReturnType<typeof world>;
const entryOf = (w: World, id: string) => w.sim.orders.find((o) => o.clientOrderId === id)!;
const rechecks = (w: World) => w.events.filter((e) => e.event === "sale_recheck").map((e) => e.data);
const rowOf = async (w: World, id: string) => (await w.store.listOrders(D)).find((r) => r.clientOrderId === id)!;
async function day(w: World) {
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  return (await w.store.getDay(D))!;
}
const settle = () => new Promise<void>((r) => setImmediate(r));

// A capped entry as the gate sends it (a limit bracket whose exits stay held until it fills), stored as submitted.
async function cappedEntry(w: World, symbol: string, qty: number, price: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  const sent = await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.2, takeProfitPrice: price + 0.4, limitPrice: price + 0.04, referencePrice: price, clientOrderId: id, capped: true });
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price - 0.2, takeProfitPrice: price + 0.4, status: "submitted", alpacaOrderId: sent.id, filledQty: null, filledAvgPrice: null, note: null, createdAt: new Date(w.sim.simMs).toISOString() });
  return id;
}
// A filled bracket entry with its exits resting, stored as filled.
async function filledEntry(w: World, symbol: string, qty: number, price: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  await w.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: price, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
  return id;
}
// Runs `fn` once, at the sale's first pause (its wait for Alpaca's cancel of the exits).
function atFirstPause(w: World, fn: () => void) {
  let done = false;
  (w.liquidator as any).sleep = async (ms: number) => {
    if (!done) {
      done = true;
      fn();
    }
    return w.sim.sleep(ms);
  };
}
// NNN-1's shape: 6 asked, 2 filled (the exits held, never woken), the fast sale starts; at its first pause 2 more fill and Alpaca cancels
// the entry and both exits.
async function nnn(w: World, n = 1) {
  const id = await cappedEntry(w, "NNN", 6, 20, n);
  w.sim.advance(5_000);
  w.sim.partialFillEntry(id, 2, 20.04);
  const fillAt = w.sim.simMs;
  atFirstPause(w, () => {
    w.sim.partialFillEntry(id, 2, 20.04);
    const o = entryOf(w, id);
    o.status = "canceled";
    for (const l of o.legs) l.status = "canceled";
  });
  return { id, fillAt };
}
const soldOf = (w: World, sym: string) => w.sim.sellLog.filter((x) => x.symbol === sym).reduce((t, x) => t + x.qty, 0);

test("the row is stored in the run log", () => {
  assert.ok(STORED_INFO_EVENTS.has("sale_recheck"));
});

test("NNN's case: the fast sale's first read shows 2 filled, its re-read right before it sells shows 4: it sells 4 in one sale, the gate allowing; the row says so", async () => {
  const w = world();
  const dd = await day(w);
  const { id, fillAt } = await nnn(w);
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["NNN", 4]]);
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("NNN"), 0);
  assert.equal(w.sim.oversellAttempts, 0);
  const rows = rechecks(w);
  assert.equal(rows.length, 1);
  const r = rows[0]!;
  assert.deepEqual([r.symbol, r.entry, r.why, r.queued, r.earlier, r.reread, r.used, r.outcome, r.sold, r.freshStopQty], ["NNN", id, "quick sale", false, 2, 4, 4, "sized from the re-read", 4, 0]);
  assert.equal(typeof r.readAt, "string");
  assert.equal(typeof r.readMs, "number");
  assert.equal(typeof r.queueWaitMs, "number");
  assert.equal(w.sales[0]!.findsIn, 1, "one lookup inside the sale: the re-check");
  assert.equal(w.said.filter((m) => m.mention).length, 0);
});

test("an exit sells part during the fast sale's wait: the re-read counts only what is left, and only that is sold", async () => {
  const w = world();
  const dd = await day(w);
  const id = await filledEntry(w, "IONQ", 4, 50, 2);
  const fillAt = w.sim.simMs;
  atFirstPause(w, () => {
    w.sim.partialTakeProfit(id, 1, 50.08); // 1 of 4 sold at the take-profit
    for (const l of entryOf(w, id).legs) if (l.status !== "filled") l.status = "canceled"; // then Alpaca's cancel of the exits lands
  });
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.equal(soldOf(w, "IONQ"), 3);
  assert.equal(w.sim.oversellAttempts, 0);
  const r = rechecks(w)[0]!;
  assert.deepEqual([r.earlier, r.reread, r.used, r.outcome, r.sold], [4, 3, 3, "sized from the re-read", 3]);
});

test("its exits sold every share during the wait while Alpaca's position read still shows them: the re-read finds nothing left, nothing is sent, the row says why, no alert", async () => {
  const w = world();
  const dd = await day(w);
  const id = await filledEntry(w, "PATH", 4, 12, 3);
  const fillAt = w.sim.simMs;
  atFirstPause(w, () => {
    // The take-profit filled all 4 (the order shows it); the positions read lags and still shows 4 held, free.
    const o = entryOf(w, id);
    const tp = o.legs.find((l) => l.type === "limit")!;
    tp.status = "filled";
    tp.filledQty = tp.qty;
    for (const l of o.legs) if (l !== tp) l.status = "canceled";
  });
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.equal(w.sim.sellLog.length, 0, "nothing sent");
  const r = rechecks(w)[0]!;
  assert.deepEqual([r.reread, r.outcome, r.sold], [0, "nothing left, no sale", 0]);
  assert.equal(w.said.length, 0);
  assert.ok(!w.memory.stuck.has(id), "not stuck");
});

test("the position is gone at the selling step (its take-profit filled every share during the wait): no re-read, no sale, the row says why", async () => {
  const w = world();
  const dd = await day(w);
  const id = await filledEntry(w, "GWRE", 3, 30, 4);
  const fillAt = w.sim.simMs;
  atFirstPause(w, () => w.sim.fillExit(id, "take_profit", 30.08));
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.equal(w.sim.sellLog.length, 0);
  const r = rechecks(w)[0]!;
  assert.deepEqual([r.outcome, r.notReadWhy, r.reread, r.readAt, r.sold], ["not re-read", "not held at the selling step", null, null, 0]);
  assert.equal(w.sales[0]!.findsIn, 0, "no lookup inside the sale");
  assert.equal(w.sim.oversellAttempts, 0);
});

for (const how of ["throws", "null"] as const) {
  test(`a re-read that ${how === "throws" ? "fails" : "finds no order (unclear)"}: the sale keeps its earlier count (2 of NNN's 4), still capped by the gate, and the row says so`, async () => {
    const w = world();
    const dd = await day(w);
    const { id, fillAt } = await nnn(w, 5);
    const real = w.sim.findOrderByClientId.bind(w.sim);
    let calls = 0;
    w.sim.findOrderByClientId = async (cid: string) => {
      calls++;
      if (calls === 2) {
        if (how === "throws") throw new Error("lookup failed (test)");
        return null;
      }
      return real(cid);
    };
    await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
    assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["NNN", 2]]);
    assert.equal(w.sim.oversellAttempts, 0);
    const r = rechecks(w)[0]!;
    assert.deepEqual([r.earlier, r.reread, r.used, r.sold], [2, null, 2, 2]);
    assert.equal(r.outcome, how === "throws" ? "re-read failed, earlier count kept" : "re-read unclear, earlier count kept");
    if (how === "throws") assert.match(r.error, /lookup failed/);
  });
}

test("a re-read above what is held (a wrong answer of 10): never more than held is sold", async () => {
  const w = world();
  const dd = await day(w);
  const { id, fillAt } = await nnn(w, 6);
  const real = w.sim.findOrderByClientId.bind(w.sim);
  let calls = 0;
  w.sim.findOrderByClientId = async (cid: string) => {
    calls++;
    const o = await real(cid);
    if (calls === 2 && o) return { ...o, filledQty: 10 } as Order;
    return o;
  };
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  assert.equal(soldOf(w, "NNN"), 4, "the 4 held, not 10");
  assert.ok(w.sim.maxSellQtyEver <= 4);
  assert.equal(w.sim.oversellAttempts, 0);
  assert.equal(rechecks(w)[0]!.reread, 10);
});

test("a missing-exit sale that did not wait its turn makes no extra read and leaves no row", async () => {
  const w = world();
  const dd = await day(w);
  const id = await filledEntry(w, "ORCL", 4, 40, 7);
  w.sim.cancelExitsAtFill(id);
  w.sim.advance(300);
  await syncOrders(w.risk, dd, { protect: true });
  assert.equal(soldOf(w, "ORCL"), 4);
  assert.equal(rechecks(w).length, 0);
  const sale = w.sales.find((x) => x.only?.includes("ORCL"))!;
  assert.equal(sale.findsIn, 0, "no lookup inside the sale");
  assert.equal(w.sim.oversellAttempts, 0);
});

// A one-position sale of ZZZ (1 share, no exits) that stays running after its sell until `release()`, so the next sale waits its turn.
async function saleAhead(w: World) {
  (w.sim as any).positionsMap.set("ZZZ", { qty: 1, avg: 10 });
  w.sim.prices.set("ZZZ", 10);
  const p = w.liquidator.flatten({ reason: "test: a sale ahead", tradeDate: D, only: ["ZZZ"], maxRounds: 1, ownEntryOnly: { maxQty: { ZZZ: 1 } } });
  for (let i = 0; i < 200 && soldOf(w, "ZZZ") === 0; i++) await settle();
  assert.equal(soldOf(w, "ZZZ"), 1, "the sale ahead sold and is now waiting");
  return { done: p }; // (wrapped: an async function returning the promise itself would make the caller wait for the blocked sale)
}

test("a missing-exit sale that waited its turn behind another sale: one re-read right before it sells, sized from it (its take-profit had sold 1 of 4 during the wait); the row has the queue wait", async () => {
  const w = world({ blockSym: "ZZZ" });
  const dd = await day(w);
  const id = await filledEntry(w, "BAH", 4, 90, 8);
  w.sim.cancelExitsAtFill(id);
  w.sim.advance(300);
  const ahead = await saleAhead(w);
  const sync = syncOrders(w.risk, dd, { protect: true });
  for (let i = 0; i < 400 && !w.sales.some((x) => x.only?.includes("BAH")); i++) await settle();
  assert.ok(w.sales.some((x) => x.only?.includes("BAH")), "the missing-exit sale was asked while the sale ahead ran");
  // During the wait: Alpaca shows 1 of the 4 sold at its take-profit after all (its cancel had not landed).
  const tp = entryOf(w, id).legs.find((l) => l.type === "limit")!;
  tp.filledQty = 1;
  tp.status = "canceled";
  (w.sim as any).removeShares("BAH", 1, 90.08);
  w.sim.advance(3_000);
  w.release();
  await ahead.done;
  await sync;
  assert.equal(soldOf(w, "BAH"), 3);
  assert.equal(w.sim.oversellAttempts, 0);
  const r = rechecks(w).find((x) => x.symbol === "BAH")!;
  assert.deepEqual([r.why, r.queued, r.earlier, r.reread, r.used, r.outcome, r.sold], ["waited its turn", true, 4, 3, 3, "sized from the re-read", 3]);
  assert.ok(r.queueWaitMs >= 3_000, `queue wait ${r.queueWaitMs} ms`);
  assert.equal(w.sales.find((x) => x.only?.includes("BAH"))!.findsIn, 1, "one lookup inside the sale: the re-check");
  assert.ok(!rechecks(w).some((x) => x.symbol === "ZZZ"), "the sale ahead had no re-check asked of it");
});

test("a remainder sale that waited its turn, its take-profit filling more after the sale's first look: the re-read lowers the count and the remainder still gets one fresh stop for what is left, no market sale", async () => {
  const w = world({ blockSym: "ZZZ" });
  const dd = await day(w);
  const id = await filledEntry(w, "RRC", 9, 51.27, 10);
  w.sim.advance(5_000);
  w.sim.partialTakeProfit(id, 1, 51.35); // 8 left, its stop cancelled by Alpaca
  w.sim.advance(300);
  // While the take-profit's rest is being cancelled by this sale, 5 more fill (3 left): after the sale's first look at the holding (8).
  const orig = w.sim.cancelOrder.bind(w.sim);
  let done = false;
  w.sim.cancelOrder = async (oid: string) => {
    await orig(oid);
    if (!done && oid === entryOf(w, id).legs.find((l) => l.type === "limit")!.id) {
      done = true;
      w.sim.partialTakeProfit(id, 5, 51.35);
    }
  };
  const ahead = await saleAhead(w);
  const sync = syncOrders(w.risk, dd, { protect: true });
  for (let i = 0; i < 400 && !w.sales.some((x) => x.only?.includes("RRC")); i++) await settle();
  assert.ok(w.sales.some((x) => x.only?.includes("RRC")), "the remainder's sale was asked while the sale ahead ran");
  w.release();
  await ahead.done;
  await sync;
  assert.deepEqual(w.sim.stopLog.map((x) => [x.symbol, x.qty]), [["RRC", 3]], "one fresh stop, for the 3 left");
  assert.equal(soldOf(w, "RRC"), 0, "no market sale");
  assert.equal(w.sim.oversellAttempts, 0);
  const r = rechecks(w).find((x) => x.symbol === "RRC")!;
  assert.deepEqual([r.why, r.queued, r.earlier, r.reread, r.used, r.outcome, r.sold, r.freshStopQty], ["waited its turn", true, 8, 3, 3, "sized from the re-read", 0, 3]);
});

test("a fast sale that also waited its turn: still one re-read, and the row says both", async () => {
  const w = world({ blockSym: "ZZZ" });
  const dd = await day(w);
  const { id, fillAt } = await nnn(w, 9);
  const ahead = await saleAhead(w);
  const fast = fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id), fillAt);
  for (let i = 0; i < 400 && !w.sales.some((x) => x.only?.includes("NNN")); i++) await settle();
  w.release();
  await ahead.done;
  await fast;
  assert.equal(soldOf(w, "NNN"), 4);
  assert.equal(w.sim.oversellAttempts, 0);
  const r = rechecks(w).find((x) => x.symbol === "NNN")!;
  assert.deepEqual([r.why, r.queued, r.reread, r.sold], ["quick sale, waited its turn", true, 4, 4]);
  assert.equal(w.sales.find((x) => x.only?.includes("NNN"))!.findsIn, 1);
});
