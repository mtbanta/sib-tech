// Two gaps named by the group 1 reviews of 2026-12-21 in the tests of the short-position fixes (short-position-2026-12-17.test.ts,
// short-position-lines-2026-12-21.test.ts): the close-out's wait when a long, uncovered position turns short between that look's two positions
// reads, and the worker's own wiring of the short-position watch (its sales, its account view, the live updates). Tests only. The simulator's
// negative counts are made up: how Alpaca reports a real short has not been measured. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Position } from "../src/alpaca-trading.ts";
import { closeOut } from "../src/closeout.ts";
import { makeLogAndStore } from "../src/run-log.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { MemoryStore } from "../src/store.ts";
import { FakeBroker, order } from "./helpers.ts";
import { D, rig, settle } from "./rig.ts";
import { SimBroker } from "./sim-broker.ts";

const short = (symbol: string, qty: number): Position => ({ symbol, qty, marketValue: qty * 10, avgEntryPrice: 10, unrealizedPl: 0 });
const ALERT = "**Michael: XYZ reads -5 shares (a short).** The stack is long only and cannot buy to cover; close it by hand in Alpaca.";

// ---- 1. the close-out's wait for its own sales ----
test("the close-out's wait: a position long and uncovered at the look that reads the open orders, short in the read that follows, ends the wait on that look, with no extra sale", async () => {
  const start = Date.UTC(2026, 10, 2, 20, 45);
  const sim = new SimBroker(start - 60_000);
  await sim.submitEntry({ symbol: "XYZ", qty: 5, stopPrice: 9, takeProfitPrice: 11, referencePrice: 10, clientOrderId: "e1" });
  sim.fillEntry("e1", 10);
  sim.advanceTo(start);
  sim.sellFillDelayMs = 30 * 60_000; // the close-out's own sell never fills
  const reads: Array<{ at: number; qty: number }> = [];
  let waitFrom = 0;
  let ordersAt = 0;
  let shortAt = 0;
  const broker = new Proxy(sim, {
    get(t, p) {
      if (p === "listPositions") return async () => {
        // Between the open orders and the positions read after them, both exits turn out to have filled: the account reads minus 5.
        if (ordersAt > 0) shortAt ||= t.simMs;
        const ps = ordersAt > 0 ? [short("XYZ", -5)] : await t.listPositions();
        if (waitFrom > 0) reads.push({ at: t.simMs - waitFrom, qty: ps[0]!.qty });
        return ps;
      };
      if (p === "listOrdersPaged") return async (...a: Parameters<SimBroker["listOrdersPaged"]>) => {
        const r = await t.listOrdersPaged(...a);
        if (waitFrom === 0) return r;
        ordersAt ||= t.simMs;
        return { ...r, orders: r.orders.filter((o) => !o.clientOrderId.startsWith("cyrus-x-")) }; // our own sell is gone: long, uncovered
      };
      const v = Reflect.get(t, p, t);
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
  const said: Array<{ ch: string; text: string }> = [];
  const say = async (ch: string, text: string) => (said.push({ ch, text }), true);
  const seen: string[] = [];
  const now = () => new Date(sim.simMs);
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say, nowMs: () => sim.simMs }), now, sleep: sim.sleep });
  const flatten = liquidator.flatten.bind(liquidator);
  liquidator.flatten = async (o) => {
    const r = await flatten(o);
    waitFrom = sim.simMs; // the sale is over; what follows is the close-out's own wait
    return r;
  };
  const res = await closeOut({ broker, liquidator, store: new MemoryStore(), now, say, sleep: sim.sleep, onShort: (s, q, where) => void seen.push(`${s} ${q} ${where}`) }, D, { closeAt: new Date(start + 15 * 60_000) });
  assert.deepEqual(reads, [2, 4, 6, 8, 10].map((s) => ({ at: s * 1_000, qty: 5 })).concat({ at: 10_000, qty: -5 }), "five looks 2 s apart, the fifth reads the orders and the positions again, and no look after it");
  assert.equal(sim.simMs - waitFrom, 10_000, "the wait ended on that look");
  assert.equal(shortAt, ordersAt);
  assert.deepEqual(res, { flat: false, remaining: ["XYZ"] });
  assert.deepEqual(sim.sellLog.map((s) => s.qty), [5], "the close-out's one sell, none for the short");
  assert.equal(sim.oversellAttempts, 0);
  assert.deepEqual(seen, ["XYZ -5 close-out"]);
  const alerts = said.filter((m) => m.ch === "alerts");
  assert.equal(alerts.length, 1);
  assert.ok(alerts[0]!.text.startsWith("**Michael: NOT FLAT after the close-out: XYZ.** XYZ reads -5 shares (a short)."), alerts[0]!.text);
});

// ---- 2. the worker's wiring ----
// The whole worker in its session, its log stored as main.ts stores it (makeLogAndStore). The short is shown to ONE place only, so the row and the
// alert can come only through that place's wiring.
async function session() {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const r = rig({ store, broker, orderStream: true, log: makeLogAndStore(() => undefined, store, (s) => s) as any });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("trades 20\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  for (const t of ["14:15:00", "14:25:00", "14:30:05"]) await r.at(t);
  const rows = () => store.events.filter((e) => e.event === "short_position_seen").map((e) => ({ level: e.level, symbol: e.data!.symbol, qty: e.data!.qty, where: e.data!.where }));
  const alerts = () => r.bot.posts.filter((p) => p.channel === "alerts" && p.text.includes("(a short)"));
  assert.deepEqual([rows(), alerts()], [[], []], "nothing before the short");
  const oneOfEach = (where: string) => {
    assert.deepEqual(rows(), [{ level: "warn", symbol: "XYZ", qty: -5, where }], "one row in the store");
    assert.equal(alerts().length, 1, "one alert in the alerts channel");
    assert.ok(alerts()[0]!.text.startsWith(ALERT) && alerts()[0]!.mention, alerts()[0]!.text);
    assert.equal(broker.count("submitSell") + broker.count("submitEntry"), 0, "nothing is sent for it");
  };
  return { r, w: r.worker as any, broker, oneOfEach };
}

test("the worker's sales tell the short-position watch: a short its sale reads leaves one row in the store and one alert", async () => {
  const s = await session();
  s.broker.positions = [short("XYZ", -5)];
  await s.w.liquidator.flatten({ reason: "test", tradeDate: D, only: ["XYZ"], maxRounds: 2 });
  await settle();
  s.oneOfEach("sale");
});

test("the worker's account view tells the short-position watch: a short its read shows leaves one row in the store and one alert, however many reads", async () => {
  const s = await session();
  s.broker.positions = [short("XYZ", -5)];
  await s.w.view.refreshFast();
  await s.w.view.refreshFast();
  await settle();
  s.oneOfEach("positions read");
});

test("the worker's live updates tell the short-position watch: a fill that leaves the account at minus 5 leaves one row in the store and one alert", async () => {
  const s = await session();
  const atMs = Date.parse(`${D}T14:30:06Z`);
  const fill = (id: string) => s.r.orderUpdate({ event: "fill", order: order({ id, clientOrderId: id, symbol: "XYZ", side: "sell", type: "limit", status: "filled", qty: 5, filledQty: 5, filledAvgPrice: 10, groupId: "g1" }), positionQty: -5, atMs });
  await fill("leg-1");
  await fill("leg-2");
  s.oneOfEach("live update");
});
