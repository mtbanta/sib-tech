// Paging fix part 2, option B (Michael's decision 2 of 2026-12-15, about 6:05 PM CT, word for word: "Paging part 2: option B (A1 plus skipping,
// in whole-account sales, the look before the plain half second whose answer is never acted on). This changes close-outs, replacing my
// 2026-11-24 'close-outs unchanged' for that look; the look record marks skipped looks honestly as 'open list not read'. Reservations are set
// to the final build's measured real maximums."). The design is builds/c2-proposal-paging-part2-2026-12-15.md, section 1 (options A1 and B),
// and its test plan (section 5). The 90-run flatten sweep (plan item 1) is the kept test in wake-fix.test.ts ("wake-up limits: a full flatten
// of 1 to 30 positions ..."): 0 of 72 runs up to 20 positions below 10 left, 0 rate-limit answers, 0 oversells, flat in every run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate, wholeAccountFreeCountHolds, openSellQty } from "../src/sells.ts";
import { closeOut } from "../src/closeout.ts";
import { MemoryStore } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { enforceDailyLoss, LossStopMemory, LOSS_STOP_RETRY_PER_CHECK } from "../src/risk.ts";
import { BUDGET_PER_5S } from "../src/request-budget.ts";
import { CLOSEOUT_RETRY_MOST } from "../src/midday.ts";
import { SUGGESTED_LIMITS } from "../src/limits.ts";
import { CONTROL_STOP, type StopFlag } from "../src/store.ts";
import { AlpacaError } from "../src/alpaca-trading.ts";
import type { Order, Position } from "../src/alpaca-trading.ts";
import { SimBroker } from "./sim-broker.ts";
import { FakeBroker, order } from "./helpers.ts";
import { D, z } from "./rig.ts";

const MID = Date.UTC(2026, 11, 16, 20, 30);

// A world of `n` held positions, each with its bracket's exits resting, Alpaca's cancels taking `cancelMs`. Every read is recorded in order.
async function world(n: number, cancelMs: number, opts: { sleepScale?: number } = {}) {
  const sim = new SimBroker(MID);
  sim.cancelMs = cancelMs;
  sim.sellFillDelayMs = 100;
  for (let i = 0; i < n; i++) {
    const id = `cyrus-20261216-S${i}-1`;
    await sim.submitEntry({ symbol: `S${i}`, qty: 5, stopPrice: 9.9, takeProfitPrice: 10.1, referencePrice: 10, clientOrderId: id });
    sim.fillEntry(id, 10);
  }
  const calls: Array<{ fn: "open" | "positions"; at: number }> = [];
  const lo = sim.listOrdersPaged.bind(sim);
  sim.listOrdersPaged = async (s: "open" | "closed" | "all", a: string, m?: number) => (s === "open" && calls.push({ fn: "open", at: sim.simMs }), lo(s, a, m));
  const lp = sim.listPositions.bind(sim);
  sim.listPositions = async () => (calls.push({ fn: "positions", at: sim.simMs }), lp());
  const scale = opts.sleepScale ?? 1;
  const sleep = async (ms: number) => sim.advance(ms * scale);
  const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs });
  const liq = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep });
  return { sim, calls, liq, gate };
}

test("option B: a whole-account sale makes no look before the plain half second: nothing is read between its cancels and the half second", async () => {
  const w = await world(2, 2_000);
  const r = await w.liq.flatten({ reason: "close-out", tradeDate: D, recordCloseoutLooks: true });
  assert.equal(r.flat, true);
  const looks = r.closeoutChecks!.looks as any[];
  const blind = looks.find((l) => l.blind);
  assert.ok(blind, "the skipped look is recorded");
  assert.deepEqual([blind.notRead, blind.positionsNotRead, blind.ok, blind.openSells, blind.openMs, blind.positionsMs, blind.positions, blind.heldBy.openList, blind.heldBy.freeCount, blind.holding], ["open list not read", true, true, null, null, null, null, null, null, null], "marked honestly: open list not read, nothing else read either");
  // (This simulator answers at once, so the round's two reads and the cancels all come at its start.) Round 1 reads positions and the open
  // orders, cancels, and then reads nothing until the half second is over: no look before it.
  const cancelledAt = r.steps!.cancelsAnsweredAt.map((x) => Date.parse(x)).at(-1)!;
  const shown = JSON.stringify(w.calls.map((c) => [c.fn, c.at - MID]));
  assert.deepEqual(w.calls.slice(0, 2).map((c) => c.fn), ["positions", "open"], `the round's own reads before its cancels: ${shown}`);
  assert.ok(w.calls.slice(2).every((c) => c.at >= cancelledAt + 500), `every later read comes after the half second: ${shown}`);
  assert.deepEqual(w.calls.slice(2, 4).map((c) => [c.fn, c.at - cancelledAt]), [["open", 500], ["positions", 500]], `the first acted look, at the half second: ${shown}`);
});

test("option A1: a poll look that finds Alpaca's free count holding reads no open list (recorded 'open list not read'), the wait goes on; the look that ends the wait reads the open list, then positions", async () => {
  const w = await world(3, 3_000);
  const r = await w.liq.flatten({ reason: "close-out", tradeDate: D, recordCloseoutLooks: true });
  assert.equal(r.flat, true);
  const looks = (r.closeoutChecks!.looks as any[]).filter((l) => l.by === "wait" && !l.blind);
  const skipped = looks.filter((l) => l.notRead === "open list not read");
  assert.ok(skipped.length >= 1, `some poll looks skipped the open list (${skipped.length} of ${looks.length})`);
  for (const l of skipped) {
    assert.deepEqual([l.openSells, l.openMs, l.heldBy.openList, l.heldBy.freeCount, l.holding, l.timedOut, l.ok], [null, null, null, true, true, false, true], "never an older list: open list null, held by the free count");
    assert.ok(l.positions !== null && l.positionsMs !== null, "its positions were read");
  }
  const last = looks.at(-1);
  assert.equal(last.holding, false);
  assert.equal(last.notRead, undefined, "the look that ended the wait read the open list");
  assert.ok(last.openSells !== null && last.openMs !== null);
  // Every look that read the open list read it before its positions (A1 keeps today's order), and the first acted look is a full one.
  assert.equal(looks[0].notRead, undefined, "the first acted look (after the half second) is a full look");
});

test("option B: step 3 never acts on a skipped look's list: when the wait ends on the clock check after a skipped look, the open list is read again before the step's positions read", async () => {
  // The clock moves 10 times faster than the loop's own pauses, so the loop's `waitMs * 3` clock check ends the wait right after a skipped
  // look; Alpaca's cancel never lands meanwhile (the free count holds), so only the clock check can end it.
  const w = await world(1, 600_000, { sleepScale: 10 });
  const r = await w.liq.flatten({ reason: "close-out", tradeDate: D, maxRounds: 1, recordCloseoutLooks: true });
  const looks = r.closeoutChecks!.looks as any[];
  const waits = looks.filter((l) => l.by === "wait" && !l.blind);
  assert.equal(waits.at(-1).notRead, "open list not read", "the wait's last look skipped the open list");
  const step = looks.find((l) => l.by === "step");
  assert.ok(step);
  const stepAt = Date.parse(step.at);
  const lastWaitAt = Date.parse(waits.at(-1).at);
  const between = w.calls.filter((c) => c.at > lastWaitAt && c.at <= stepAt);
  assert.deepEqual(between.map((c) => c.fn), ["open", "positions"], "the open list read again, then the step's positions");
  assert.equal(w.sim.oversellAttempts, 0);
});

test("one entry's own sale is unchanged: every look of its wait reads the open list, then positions (no look skipped)", async () => {
  const w = await world(1, 3_000);
  const legs = w.sim.orders[0]!.legs.map((l) => l.id);
  const before = w.calls.length;
  await w.liq.flatten({ reason: "own", tradeDate: D, only: ["S0"], ownEntryOnly: { maxQty: { S0: 5 } }, cancelIds: legs, maxRounds: 1 });
  const fns = w.calls.slice(before).map((c) => c.fn);
  // Before the gate's own read for the sell (open, positions), every wait look is a pair "open, positions", and the step adds "positions".
  const opens = fns.filter((f) => f === "open").length;
  assert.ok(opens >= 3, `the wait read the open list on every look (${opens})`);
  assert.equal(fns.filter((f) => f === "positions").length >= opens, true, `${JSON.stringify(w.calls.slice(before).map((c) => [c.fn, c.at - MID]))}`);
  // (The round's own reads before its cancels are positions, then open orders, as before; the wait's looks start after them.)
  for (let i = 2; i < fns.length; i++) if (fns[i] === "open") assert.equal(fns[i + 1], "positions", `open list, then positions: ${JSON.stringify(w.calls.slice(before).map((c) => [c.fn, c.at - MID]))}`);
  // No look reads positions alone (option A1's skipped look): after the round's own two reads, a positions read not right after an open-orders
  // read is only the step's own and the one after the sell (2 measured; with option B wrongly applied to this sale, 7). Added after the deliberate break "option B in every sale" passed the checks above.
  const lone = fns.filter((f, i) => i >= 2 && f === "positions" && fns[i - 1] !== "open").length;
  assert.ok(lone <= 2, `no positions-only look in a one-entry sale (${lone}): ${JSON.stringify(w.calls.slice(before).map((c) => [c.fn, c.at - MID]))}`);
});

test("the wait's verdict: whenever the free count holds, the full test (open list OR free count) holds too, whatever the open list shows", () => {
  let seed = 17;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 2_000; k++) {
    const held: Position[] = [];
    const open: Order[] = [];
    for (let i = 0; i < 1 + Math.floor(rnd() * 5); i++) {
      const qty = 1 + Math.floor(rnd() * 9);
      const avail = rnd() < 0.2 ? undefined : Math.floor(rnd() * (qty + 1));
      held.push({ symbol: `S${i}`, qty, qtyAvailable: avail, marketValue: qty * 10, avgEntryPrice: 10, unrealizedPl: 0 } as Position);
      if (rnd() < 0.5) open.push(order({ id: `00000000-0000-0000-0000-${String(k * 10 + i).padStart(12, "0")}`, side: "sell", type: "limit", status: "new", symbol: `S${i}`, qty: 1 + Math.floor(rnd() * qty), clientOrderId: `x${k}-${i}` }));
    }
    const full = held.some((p) => openSellQty(open, p.symbol) > 1e-9) || wholeAccountFreeCountHolds(held);
    if (wholeAccountFreeCountHolds(held)) assert.equal(full, true);
    // and the free count's half is exactly a position whose free count is below its shares
    assert.equal(wholeAccountFreeCountHolds(held), held.some((p) => p.qtyAvailable != null && p.qtyAvailable < p.qty - 1e-9));
  }
});

// ---------- the loss stop's re-sell: its real most, driven to its worst case ----------

// The loss stop has fired and these positions are held; every Alpaca read takes `readMs` (so the sell gate's 1 s view is stale at every sell,
// each sell after the gate's look re-reads: the most open-orders reads one check can make), and every sell is refused (403).
async function lossStopWorst(symbols: string[], readMs: number) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const clock = { t: z("16:00:00") };
  const say = async () => true;
  const gate = new SellGate({ broker, say: say as any, nowMs: () => clock.t.getTime() });
  const liquidator = new Liquidator({ broker, gate, now: () => clock.t, sleep: async () => undefined });
  const deps = { broker, store, now: () => clock.t, say: say as any, lossMemory: new LossStopMemory(), liquidator };
  await ensureDay(deps, D);
  await store.updateDay(D, { status: "approved", dayStartEquity: 20000, limits: { ...SUGGESTED_LIMITS, dailyLossStopUsd: 200 }, decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "x", armed: "x" } });
  await store.setControl(CONTROL_STOP, { on: true, at: clock.t.toISOString(), reason: "daily loss stop reached (500.00 dollars)" } satisfies StopFlag);
  broker.positions = symbols.map((symbol) => ({ symbol, qty: 10, qtyAvailable: 10, marketValue: 1000, avgEntryPrice: 100, unrealizedPl: 0 }));
  broker.onSell = async () => { throw new AlpacaError("sell refused (test)", 403); };
  const slow = <T extends (...a: any[]) => Promise<any>>(f: T) => (async (...a: any[]) => { clock.t = new Date(clock.t.getTime() + readMs); return f(...a); }) as unknown as T;
  broker.listPositions = slow(broker.listPositions.bind(broker));
  broker.listOrders = slow(broker.listOrders.bind(broker));
  const reqs = () => broker.calls.filter((c) => ["listPositions", "listOrdersPaged", "listOrders", "submitSell", "cancelOrder"].includes(c.fn)).length;
  return { broker, reqs, check: async () => enforceDailyLoss(deps, (await store.getDay(D))!), step: (s: number) => void (clock.t = new Date(clock.t.getTime() + s * 1000)) };
}

// A MEASUREMENT FOR MICHAEL, NOT A SETTING (2026-12-15, night): his decision sets each reservation to the measured real most, but the re-sell
// reserves in the shared budget's 15-in-5-seconds window (BUDGET_PER_5S), so a reservation above 15 could never be granted and the re-sell would
// never run. Reaching 20 needs a design change (rule of 2026-11-03: asked, not built). Until he answers, the reservation stays 15 and this test
// pins the measured most, so any change to it is seen.
test("the loss stop's re-sell, measured: its real most is 20 requests a check (its own count stops at 15 counting one page per open-orders read; each of its up to 5 open-orders reads costs one more page), above its reservation of 15, which cannot exceed the 15 in 5 seconds", async () => {
  assert.equal(LOSS_STOP_RETRY_PER_CHECK, 15, "the reservation and the check's own count (unchanged, for Michael)");
  assert.equal(BUDGET_PER_5S, 15, "the window a P1 reservation must fit in");
  let most = 0;
  for (const n of [1, 3, 5, 8, 12, 30]) {
    for (const readMs of [0, 400, 600, 1_100]) {
      const p = await lossStopWorst(Array.from({ length: n }, (_, i) => `S${i}`), readMs);
      for (let k = 0; k < 6; k++) {
        const before = p.reqs();
        await p.check();
        most = Math.max(most, p.reqs() - before);
        p.step(40);
      }
    }
  }
  assert.equal(most, 20, `the worst check sends 20 (measured ${most})`);
});

// ---------- the close-out retry: measured at 20, 25 and 30 positions ----------

// A MEASUREMENT FOR MICHAEL, NOT A SETTING (2026-12-15, night): a close-out retry that finds every position still held with its exits (its worst
// case; the first try did nothing) sends up to 74 requests at 30 positions (64 at 20, 69 at 25) in this simulator, when Alpaca's cancels take
// 7 s and the sells 16 s to fill (the close-out waits for its own sells). CLOSEOUT_RETRY_MOST stays 60: a close-out retry's reservation is
// held to the close-out ceiling of 60 a minute (RULED_MINUTE_CAP), so a size above 60 could only be granted when forced (from 2:58 PM).
// Reaching 74 needs a design change (rule of 2026-11-03: asked, not built). This test pins the measured most.
test("the close-out retry, measured: a retry that finds every position still held with its exits (its worst case) sends up to 74 requests at 30 positions, above CLOSEOUT_RETRY_MOST (60)", { timeout: 300_000 }, async () => {
  let most = 0;
  const rows: string[] = [];
  for (const n of [20, 25, 30]) {
    for (const cancelMs of [200, 2_000, 7_000]) {
      for (const fillMs of [100, 4_000, 16_000]) {
        const sim = new SimBroker(MID);
        sim.cancelMs = cancelMs;
        sim.sellFillDelayMs = fillMs;
        for (let i = 0; i < n; i++) {
          const id = `cyrus-20261216-S${i}-1`;
          await sim.submitEntry({ symbol: `S${i}`, qty: 2, stopPrice: 9.9, takeProfitPrice: 10.1, referencePrice: 10, clientOrderId: id });
          sim.fillEntry(id, 10);
        }
        const gate = new SellGate({ broker: sim, say: async () => true, nowMs: () => sim.simMs });
        const liq = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep });
        const before = sim.requests;
        await closeOut({ broker: sim, liquidator: liq, store: new MemoryStore(), now: () => new Date(sim.simMs), say: async () => true, sleep: sim.sleep }, D, { closeAt: new Date(MID + 15 * 60_000), path: "retry" });
        const used = sim.requests - before;
        rows.push(`${n} positions, cancels ${cancelMs} ms, fills ${fillMs} ms: ${used}`);
        most = Math.max(most, used);
      }
    }
  }
  if (process.env.SHOW) console.log(rows.join("\n"));
  assert.equal(CLOSEOUT_RETRY_MOST, 60, "unchanged, for Michael");
  assert.equal(most, 74, `the measured most (${most})\n${rows.join("\n")}`);
});
