// Michael's yes of 2026-12-22 (entry 233), word for word: "build both record-only additions (each read's time during a protective sale, and each wait
// between sales) on their own branch, group 2, with the reviewer confirming no trading behavior changes." On the simulator. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fastLostExitSale, SyncMemory, syncOrders } from "../src/risk.ts";
import { MemoryStore, setPhase } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { D, lineWorld, type Req } from "./sale-lines-rig.ts";

const NEW = ["protective_sale_checks", "sale_turn_waited", "sale_line_waited"];
const rows = (w: ReturnType<typeof lineWorld>, event: string) => w.events.filter((e) => e.event === event).map((e) => e.data);
// A log that throws at each of the new rows: the sale must go exactly as with it.
const breakLog = (w: ReturnType<typeof lineWorld>) => {
  const real = w.deps.log;
  w.deps.log = (event: string, data: any) => {
    if (NEW.includes(event)) throw new Error("log failed (test)");
    real(event, data);
  };
};

test("the new rows are stored in the database", () => {
  for (const n of NEW) assert.ok(STORED_INFO_EVENTS.has(n), n);
});

test("each wait between sales has its row: behind the stock's own sale, behind a whole-account sale, a close-out behind single-stock sales; none for a sale that did not wait; a log that throws changes nothing", async () => {
  const go = async (broken: boolean) => {
    const w = lineWorld();
    if (broken) breakLog(w);
    for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 5, "gone");
    let n = 0;
    void w.own("AAA", 5, "missing", 500).then(() => n++);
    void w.own("BBB", 5, "missing", 700).then(() => n++);
    void w.after(600).then(() => {
      void w.own("AAA", 5, "missing", 500).then(() => n++); // behind AAA's own sale
      void w.whole("close-out", 100).then(() => n++); // behind both stocks' sales
      void w.own("CCC", 5, "missing", 500).then(() => n++); // behind the close-out
    });
    await w.run(() => n === 5);
    return w;
  };
  const w = await go(false);
  const t0 = Date.parse("2026-11-02T15:00:00.000Z");
  const got = rows(w, "sale_turn_waited");
  assert.deepEqual(got.map((r) => [r.symbol, r.reason, r.behind, Date.parse(r.from) - t0]), [
    ["AAA", "protective stop not confirmed", { wholeAccount: false, symbols: ["AAA"] }, 600],
    [null, "close-out", { wholeAccount: false, symbols: ["AAA", "BBB"] }, 600],
    ["CCC", "protective stop not confirmed", { wholeAccount: true, symbols: [] }, 600],
  ]);
  const firstReq = (sym: string) => Math.min(...w.reqs.filter((r) => r.sym === sym).map((r) => r.from));
  assert.equal(got[1]!.waitedMs, firstReq("(all)") - 600, "the close-out's first request comes when its wait ends");
  assert.ok(got.every((r) => r.waitedMs > 0));
  const b = await go(true);
  assert.deepEqual(b.reqs, w.reqs, "every request the same, at the same time");
  assert.equal(rows(b, "sale_turn_waited").length, 0);
});

test("a close-out behind 12 stocks names 10 and counts the rest; a whole-account kind of sale of one named stock carries its symbol", async () => {
  const w = lineWorld();
  const syms = [..."ABCDEFGHIJKL"].map((c) => c.repeat(3));
  for (const s of syms) await w.hold(s, 5, "gone");
  let n = 0;
  for (const s of syms) void w.own(s, 5, "missing", 200).then(() => n++);
  void w.whole("close-out", 100).then(() => n++);
  void w.whole("carried position", 100, { only: ["AAA"] }).then(() => n++);
  await w.run(() => n === 14);
  const [all, one] = rows(w, "sale_turn_waited").filter((r) => r.reason === "close-out" || r.reason === "carried position");
  assert.deepEqual([all.symbol, all.behind], [null, { wholeAccount: false, symbols: syms.slice(0, 10), more: 2 }]);
  assert.deepEqual([one.symbol, one.behind.wholeAccount], ["AAA", true]);
});

test("the wait for Alpaca's room: its row, with when it began; a log that throws does not stop the sale", async () => {
  const go = async (broken: boolean) => {
    const w = lineWorld({ room: () => false });
    if (broken) breakLog(w);
    for (const s of ["AAA", "BBB"]) await w.hold(s, 5, "gone");
    let n = 0;
    for (const s of ["AAA", "BBB"]) void w.own(s, 5, "missing", 300).then(() => n++);
    await w.run(() => n === 2);
    return w;
  };
  const w = await go(false);
  const got = rows(w, "sale_line_waited");
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].symbol, got[0].from], ["BBB", "2026-11-02T15:00:00.000Z"]);
  assert.equal(got[0].waitedMs, Math.min(...w.reqs.filter((r) => r.sym === "BBB").map((r) => r.from)));
  assert.equal(rows(w, "sale_turn_waited").length, 0, "another stock's sale is not in its line");
  assert.deepEqual((await go(true)).reqs, w.reqs);
});

// The order sync's own protective sales, every request taking 100 ms.
async function synced(pair: boolean, broken = false) {
  const w = lineWorld();
  if (broken) breakLog(w);
  const store = new MemoryStore();
  const now = () => new Date(w.sim.simMs);
  const id = clientOrderIdFor(D, "BP", 1);
  await w.sim.submitEntry({ symbol: "BP", qty: 7, stopPrice: 99, takeProfitPrice: 120, referencePrice: 100, clientOrderId: id });
  w.sim.fillEntry(id, 100);
  await store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "BP", qty: 7, referencePrice: 100, stopPrice: 99, takeProfitPrice: 120, status: "filled", alpacaOrderId: null, filledQty: 7, filledAvgPrice: 100, note: null, createdAt: new Date(w.sim.simMs - 1_000).toISOString() });
  await ensureDay({ store, broker: w.sim, now }, D);
  if (pair) await setPhase(store, D, EXIT_PAIR_PHASE, "on");
  const day = (await store.getDay(D))!;
  const risk: any = { broker: w.broker, store, now, say: async () => true, liquidator: w.liquidator, syncMemory: new SyncMemory(), log: w.deps.log, onRemainderSold: () => undefined, onFreshStop: () => undefined };
  return { w, id, store, day, risk };
}
const readsOf = (rs: Req[]) => rs.filter((r) => ["getClock", "listPositions", "listOrdersPaged", "findOrderByClientId", "getOrderById"].includes(r.call));

for (const pair of [true, false]) {
  test(`a remainder that gets a fresh ${pair ? "exit pair" : "stop"} (BP's kind of sale): one row, with every read the sale made, when each began and how long it took; a log that throws changes no request`, async () => {
    const go = async (broken: boolean) => {
      const x = await synced(pair, broken);
      x.w.sim.advance(5_000);
      x.w.sim.partialTakeProfit(x.id, 4, 120); // 3 left; Alpaca cancels the bracket's stop
      x.w.sim.advance(300);
      let done = false;
      void x.w.inLine("BP", 100, () => syncOrders(x.risk, x.day, { protect: true })).then(() => (done = true));
      await x.w.run(() => done);
      return x;
    };
    const { w } = await go(false);
    const got = rows(w, "protective_sale_checks");
    assert.equal(got.length, 1);
    assert.equal(rows(w, "missing_exit_sale_checks").length, 0, "the missing-exit row keeps its meaning");
    const r = got[0];
    assert.deepEqual([r.sale, r.symbol, r.sold], ["remainder", "BP", 0]);
    assert.equal(rows(w, "fresh_stop").length, 1);
    const t0 = Date.parse("2026-11-02T15:00:00.000Z");
    const from = Date.parse(r.startedAt) - t0, to = Date.parse(r.endedAt) - t0;
    const made = readsOf(w.reqs).filter((q) => q.from >= from && q.from < to).map((q) => [q.from, q.to - q.from]);
    assert.ok(made.length >= 5, JSON.stringify(made));
    assert.deepEqual(r.reads.map((x: any) => [Date.parse(x.at) - t0, x.ms]), made, "every read of the sale, none missing");
    assert.ok(r.reads.some((x: any) => x.by === "gate") && r.reads.every((x: any) => x.ok));
    assert.deepEqual((await go(true)).w.reqs, w.reqs);
  });
}

test("the entry's own recount by its id (asked when another order holds the stock's shares) is timed too", async () => {
  const w = lineWorld();
  await w.hold("AAA", 5, "gone");
  await w.sim.submitEntry({ symbol: "AAA", qty: 4, stopPrice: 99, takeProfitPrice: 120, referencePrice: 100, clientOrderId: "cyrus-20261102-AAA-2" });
  w.sim.fillEntry("cyrus-20261102-AAA-2", 100); // another entry of the stock, its exits working
  let asked = 0;
  let r: any = null;
  void w.own("AAA", 9, "missing", 100, { ownRecount: async () => (asked++, (await w.broker.findOrderByClientId("cyrus-20261102-AAA-1"))!.filledQty) }).then((x) => (r = x));
  await w.run(() => r !== null);
  assert.equal(asked, 1);
  const lookups = w.reqs.filter((q) => q.call === "findOrderByClientId");
  assert.equal(r.reads.filter((x: any) => x.what === "orderLookup").length, lookups.length);
  assert.equal(r.reads.find((x: any) => x.what === "orderLookup").ms, 100);
});

test("the quick sale for lost exits: its own row, sold or not", async () => {
  for (const gone of [true, false]) {
    const x = await synced(false);
    x.w.sim.advance(1_000);
    if (gone) x.w.sim.cancelExitsAtFill(x.id);
    let done = false;
    const rec = (await x.store.listOrders(D)).find((r) => r.clientOrderId === x.id)!;
    void x.w.inLine("BP", 100, () => fastLostExitSale(x.risk, x.day, x.risk.syncMemory, rec, x.w.sim.simMs)).then(() => (done = true));
    await x.w.run(() => done);
    const got = rows(x.w, "protective_sale_checks");
    assert.deepEqual(got.map((r) => [r.sale, r.sold]), [["fast", gone ? 7 : 0]]);
    assert.ok(got[0].reads.length > 0);
  }
});
