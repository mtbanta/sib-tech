// Tests only (Tuesday 2026-12-08): two more gaps the reviewers named, each pinned as behaviour against the simulators. No source file changes.
//   1. Piece A's E2 and E3 (builds/build-c2-log.md, "Group 1 round 3 (`bc058b1..f1f3dd8`): PASS"): the window-asked and pause-off branches
//      of `rescreenStep` (worker.ts) must end the step. Unpinned, a break that drops either `return` still wrote the skip, then ran the screen
//      needlessly, and `rescreenBlocked` refused its switch (the stored value then became "notswitched"). Ported from the unreviewed draft on
//      branch pauses-2026-12-06-r4-wip (3df199c).
//   2. Piece c's B8 (the C2 log's "Group 1 round 1 rerun (`3694adb`): PASS"): after the re-read in `Liquidator.run` (sells.ts), `free` is
//      worked out again as the smallest of three (held less open sells, Alpaca's free count, the entry's own count). A break that sets `free`
//      to `cap` survived; here the re-read lifts `cap` above what is free (another entry's exits hold shares), so the sale must be sized to
//      the recomputed free, not refused by the sell gate, and never oversold.
// Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, z, D } from "./rig.ts";
import { FakeBot } from "./helpers.ts";
import { MIDDAY_PHASE, updatePause } from "../src/midday.ts";
import { RESCREEN_WINDOW_ASKED } from "../src/rescreen.ts";
import { MemoryStore, type Store } from "../src/store.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { SyncMemory, fastLostExitSale } from "../src/risk.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import type { Order } from "../src/alpaca-trading.ts";

const until = async (cond: () => boolean | Promise<boolean>, n = 400) => {
  for (let i = 0; i < n && !(await cond()); i++) await settle();
};

// ------------------------------------------------------------------ 1. E2 and E3: each early skip in rescreenStep ends the step ------------------------------------------------------------------
// The simulated day is 2026-11-02: open 14:30 UTC (8:30 CT), pause 1 at 16:30 UTC (10:30 CT). As in three-sessions-r2-2026-12-06.test.ts.
type Screen = NonNullable<Parameters<typeof rig>[0]>["screen"];
async function armedDay(opts: { screen?: Screen } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const events: Array<{ e: string; d: any }> = [];
  const bot = new FakeBot();
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (_l, e, d) => void events.push({ e, d }), ...(opts.screen ? { screen: opts.screen } : {}) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  return { sim, r, events, bot };
}
type W = Awaited<ReturnType<typeof armedDay>>;
const rowsOf = (w: W) => w.events.map((x) => ({ event: x.e, data: x.d as Record<string, unknown> }));
const phase = async (w: W, name: string) => (await w.r.store.getDay(D))!.phases[name];

test("E3: the pause ends before the re-screen's first try: the step ends at the skip (the screen is not called again, no `rescreenBlocked` refusal row), and the stored value stays the skip's words", async () => {
  let calls = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: ++calls === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }) });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  const base = calls;
  assert.equal(await phase(w, "rescreen1"), undefined, "the re-screen has not started yet");
  await updatePause(w.r.store as Store, D, { on: false, resumedAt: z("16:30:02").toISOString(), resumedBy: "go" });
  for (const t of ["16:30:05", "16:30:10", "16:30:40", "16:31:20"]) await w.r.at(t);
  await until(async () => Boolean(await phase(w, "rescreen1")));
  for (let i = 0; i < 50; i++) await settle(); // room for any background screen a missing return would start
  assert.equal(calls, base, "the screen was not called again");
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("skipped|") && v.endsWith("|trading resumed before it could run"), v);
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done" || e.event === "rescreen_failed"));
  const skips = rowsOf(w).filter((e) => e.event === "rescreen_skipped");
  assert.equal(skips.length, 1, "one skip row");
  assert.ok(!skips.some((e) => e.data.ran === true), "no row of a screen that ran and was refused");
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["AAA", "BBB"]);
});

test("E2: an afternoon screen asked for before the re-screen's first try: the step ends at the skip (the screen is not called again, no `rescreenBlocked` refusal row), and the stored value stays the skip's words", async () => {
  let calls = 0;
  const w: W = await armedDay({ screen: async () => ({ symbols: ++calls === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }) });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  const base = calls;
  assert.equal(await phase(w, "rescreen1"), undefined, "the re-screen has not started yet");
  // The afternoon window's screen marked as asked for (its in-memory mark), held only while the re-screen's step runs. The background
  // screen a missing return would start runs inside this hold too, so `rescreenBlocked` would refuse it with the same words.
  w.r.worker["afternoonScreenState"] = { date: D, route: "pause", state: "running", readyAt: 0 };
  try {
    for (const t of ["16:30:05", "16:30:10", "16:30:40", "16:31:20"]) await w.r.at(t);
    await until(async () => Boolean(await phase(w, "rescreen1")));
    for (let i = 0; i < 50; i++) await settle();
  } finally {
    w.r.worker["afternoonScreenState"] = null;
  }
  assert.equal(calls, base, "the screen was not called again");
  const v = (await phase(w, "rescreen1"))!;
  assert.ok(v.startsWith("skipped|") && v.endsWith(`|${RESCREEN_WINDOW_ASKED}`), v);
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done" || e.event === "rescreen_failed"));
  const skips = rowsOf(w).filter((e) => e.event === "rescreen_skipped");
  assert.equal(skips.length, 1, "one skip row");
  assert.ok(!skips.some((e) => e.data.ran === true), "no row of a screen that ran and was refused");
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["AAA", "BBB"]);
});

// ------------------------------------------------------------------ 2. Piece c's B8: the sale sized to the recomputed free ------------------------------------------------------------------
// As in quick-sale-recheck-2026-12-07.test.ts: the simulator, simulated time, bounded loops.
const MID = Date.UTC(2026, 10, 2, 15, 0); // 9:00 AM Central on the rig's day, in the session

function world() {
  const sim = new SimBroker(MID);
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const said: Array<{ ch: string; text: string; mention?: boolean }> = [];
  const say = async (ch: string, text: string, o?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: o?.mentionOwner }), true);
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const liquidator: Liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  const memory = new SyncMemory();
  const risk: any = { broker: sim as any, store, now, say, liquidator, syncMemory: memory, log, onRemainderSold: () => undefined, onFreshStop: () => undefined };
  return { sim, events, said, gate, liquidator, store, now, risk, memory };
}
type World = ReturnType<typeof world>;
const entryOf = (w: World, id: string) => w.sim.orders.find((o) => o.clientOrderId === id)!;
const rowOf = async (w: World, id: string) => (await w.store.listOrders(D)).find((r) => r.clientOrderId === id)!;
const soldOf = (w: World, sym: string) => w.sim.sellLog.filter((x) => x.symbol === sym).reduce((t, x) => t + x.qty, 0);

test("B8: a re-read that lifts the entry's own count above what is free (another entry's exits hold 3 of the 7 held): the sale is sized to the 4 free, in one sell, not refused by the gate, nothing oversold", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  const dd = (await w.store.getDay(D))!;
  // NNN-2: a filled bracket of 3 with both exits resting (they hold its 3 shares at Alpaca).
  const id2 = clientOrderIdFor(D, "NNN", 2);
  await w.sim.submitEntry({ symbol: "NNN", qty: 3, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id2 });
  w.sim.fillEntry(id2, 20);
  await w.store.insertOrder({ clientOrderId: id2, tradeDate: D, symbol: "NNN", qty: 3, referencePrice: 20, stopPrice: 19.87, takeProfitPrice: 20.08, status: "filled", alpacaOrderId: null, filledQty: 3, filledAvgPrice: 20, note: null, createdAt: new Date(w.sim.simMs - 1000).toISOString() });
  // NNN-1: NNN's shape (a capped entry of 6, 2 filled, its exits held); at the fast sale's first pause 2 more fill and Alpaca cancels the
  // entry and both exits: 7 held, 3 of them held by NNN-2's exits, so 4 free.
  const id1 = clientOrderIdFor(D, "NNN", 1);
  const sent = await w.sim.submitEntry({ symbol: "NNN", qty: 6, stopPrice: 19.8, takeProfitPrice: 20.4, limitPrice: 20.04, referencePrice: 20, clientOrderId: id1, capped: true });
  await w.store.insertOrder({ clientOrderId: id1, tradeDate: D, symbol: "NNN", qty: 6, referencePrice: 20, stopPrice: 19.8, takeProfitPrice: 20.4, status: "submitted", alpacaOrderId: sent.id, filledQty: null, filledAvgPrice: null, note: null, createdAt: new Date(w.sim.simMs).toISOString() });
  w.sim.advance(5_000);
  w.sim.partialFillEntry(id1, 2, 20.04);
  const fillAt = w.sim.simMs;
  let paused = false;
  (w.liquidator as any).sleep = async (ms: number) => {
    if (!paused) {
      paused = true;
      w.sim.partialFillEntry(id1, 2, 20.04);
      const o = entryOf(w, id1);
      o.status = "canceled";
      for (const l of o.legs) l.status = "canceled";
    }
    return w.sim.sleep(ms);
  };
  // The re-read (the first lookup of NNN-1 after that pause, made before any sell) answers a wrong high 10: the entry's own count, and so
  // `cap`, rises to the 7 held. Later lookups (after the sell, outside the selling step) get the true answer.
  const real = w.sim.findOrderByClientId.bind(w.sim);
  const lookupsAt: number[] = []; // sells sent before each lookup of NNN-1 after the pause
  w.sim.findOrderByClientId = async (cid: string) => {
    const o = await real(cid);
    if (paused && cid === id1 && o) {
      lookupsAt.push(w.sim.sellLog.length);
      if (lookupsAt.length === 1) return { ...o, filledQty: 10 } as Order;
    }
    return o;
  };
  const before = (await w.sim.listPositions()).find((p) => p.symbol === "NNN")!;
  assert.equal(before.qty, 5, "before the sale: 5 held (NNN-1's 2 and NNN-2's 3)");
  await fastLostExitSale(w.risk, dd, w.memory, await rowOf(w, id1), fillAt);
  assert.equal(lookupsAt.filter((n) => n === 0).length, 1, "one lookup before the sell: the re-read");
  const rc = w.events.filter((e) => e.event === "sale_recheck").map((e) => e.data);
  assert.equal(rc.length, 1);
  assert.deepEqual([rc[0].earlier, rc[0].reread, rc[0].outcome], [2, 10, "sized from the re-read"]);
  assert.ok(!w.events.some((e) => e.event === "sell_refused"), "the sell gate refused nothing");
  assert.deepEqual(w.sim.sellLog.map((x) => [x.symbol, x.qty]), [["NNN", 4]], "one sell, of the 4 free");
  assert.equal(soldOf(w, "NNN"), 4);
  assert.ok(w.sim.maxSellQtyEver <= 4);
  assert.equal(w.sim.oversellAttempts, 0);
  w.sim.advance(3_000);
  assert.equal(w.sim.heldQty("NNN"), 3, "NNN-2's 3 shares stay");
  const legs2 = entryOf(w, id2).legs.map((l) => l.status);
  assert.equal(w.memory.stuck.size, 0, "not stuck");
  assert.equal(w.said.filter((m) => m.mention).length, 0, "no mention of Michael");
  assert.ok(legs2.length === 2 && legs2.every((s) => s !== "filled" && s !== "canceled"), `NNN-2's exits still open: ${legs2.join(", ")}`);
});
