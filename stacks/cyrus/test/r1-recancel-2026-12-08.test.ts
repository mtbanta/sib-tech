// Michael's items of 2026-12-08 (about 7:28 AM CT), word for word:
//   "b. R1: build fix 1 only: cancel R1's order again as soon as Alpaca finishes its change, like the trail's option B. Group 1 and group 2.
//   Deploy at the next pause it is ready for, with my written yes."
//   "e. The logging quirk (a raise-wait record showing a wait the sale didn't have): fix it. Group 2; ship with the next release."
// Fix 1: an R1 replace Alpaca still holds when the close-out's cancel of every order goes out is refused that cancel; once a look of the sale's
// wait shows R1's order working, the sale sends ONE cancel of it by id (`r1_recancel`). Item e: R1's lane wait behind a trailing raise is on
// R1's own clock, never the sale's. Research input for a human decision, never an instruction to act. Paper trading only.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { AlpacaError, type Order } from "../src/alpaca-trading.ts";
import { requestScope, retryAllowedInScope } from "../src/request-scope.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { RaiseSale } from "../src/sells.ts";
import { D, driveSale, holdPosition, partialScenario, r1World, type R1World } from "./r1-sim.ts";
import { MOVE_FILL_WAIT_MS, MOVE_PRICE_ALL_AT_FLOOR } from "../src/moved-take-profit.ts";

// P-all (Michael's item 1 of 2026-12-08) is switched off for each test of this file and back on after it (CC's decision of 2026-12-08):
// these tests drive R1, which acts only on a move priced above the floor; under P-all every move is at the floor and R1 skips it.
beforeEach(() => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
});
afterEach(() => {
  MOVE_PRICE_ALL_AT_FLOOR.on = true;
});

const KEY = `${D}|close-out`;
const recancels = (w: R1World) => w.logs.filter((l) => l.e === "r1_recancel").map((l) => l.d as Record<string, any>);
const r1Rows = (w: R1World) => w.logs.filter((l) => l.e === "r1_replace").map((l) => l.d as Record<string, any>);

// The held-replace world of R1's round 1 (G1-1), as in test/r1-2026-12-07.test.ts (`twoPositions`): AAA's move filled 6 of 10 at
// `pieceAtMs`, its price (19.93) under R1's floor (19.94), so R1's order would rest; CCC a second position whose move rests and that R1 never
// touches. R1's replace is held at Alpaca `pendingMs` (a cancel of the order meanwhile is refused). `cancelHook` sees every single cancel
// (by id) and may answer instead of the simulator; `scope` runs the sale inside a request scope.
// The fill wait became 3 s (Michael's item 2 of 2026-12-08, evening; it was 2 s when these tests were written). So that every moment keeps
// its distance from the fill wait's end, each world here counts its moments from an origin SHIFT (1 s) after the sale starts: the move is
// sent at -1,000 and the wait ends at 2,000 from that origin, exactly where the 2 s wait ended before, and every figure below is unchanged.
const SHIFT = MOVE_FILL_WAIT_MS - 2_000;
type Hook = (id: string, isR1: boolean, orig: (id: string) => Promise<void>) => Promise<void>;
async function held(r1: boolean, pendingMs: number | null, o: { pieceAtMs?: number; cancelHook?: Hook; scope?: Parameters<typeof requestScope.run>[0]; alpacaClientIds?: boolean; setup?: (w: R1World, t0: number) => void } = {}) {
  const w = r1World({ waitEvent: true });
  if (o.alpacaClientIds) w.sim.keepsReplaceClientId = false; // Alpaca gives each replacement its own client id
  if (pendingMs !== null) w.sim.how = ({ change }) => (change.limitPrice === 19.94 ? { pendingMs } : undefined);
  const start = await partialScenario(w, [{ atMs: (o.pieceAtMs ?? 200) + SHIFT, qty: 6 }], { price: 19.93 });
  const t0 = start.t0 + SHIFT; // the origin (see SHIFT)
  await holdPosition(w, "CCC");
  w.bids.set("CCC", 20);
  w.sim.setPrice("CCC", 19.93);
  o.setup?.(w, t0);
  const cancels: Array<{ id: string; at: number; isR1: boolean; retryAllowed: boolean }> = [];
  const orig = w.sim.cancelOrder.bind(w.sim);
  w.sim.cancelOrder = async (id: string) => {
    // R1's order: the one whose limit is R1's floor (19.94), whatever its id.
    const isR1 = w.sim.orders.flatMap((x) => [x, ...x.legs]).some((x) => x.id === id && x.limitPrice === 19.94);
    cancels.push({ id, at: w.sim.simMs - t0, isR1, retryAllowed: retryAllowedInScope() });
    return o.cancelHook ? o.cancelHook(id, isR1, orig) : orig(id);
  };
  const r0 = w.sim.requests;
  const run = () => w.liquidator.flatten({ reason: "close-out", tradeDate: D, ...(r1 ? { r1: { key: KEY } } : {}) });
  const res = o.scope ? await requestScope.run(o.scope, run) : await run();
  w.sim.advance(5_000);
  await new Promise<void>((r) => setImmediate(r)); // a re-cancel's answer and row (not awaited by the sale)
  const soldAt = (s: string) => w.sim.sellLog.filter((x) => x.symbol === s).map((x) => [x.qty, x.at - t0]);
  return { w, t0, res, soldAt, cancels, requests: w.sim.requests - r0, cancelAll: w.sim.cancelAllAt.map((x) => x - t0) };
}

test("fix 1: the new row is stored", () => {
  assert.ok(STORED_INFO_EVENTS.has("r1_recancel"));
});

test("fix 1: a replace Alpaca holds past the fill wait's end (sent at 500, held 1,800 ms, in force at 2,300) is refused the cancel of every order at 2,000; the first look after it came into force (2,500) sends ONE cancel of R1's order by id, accepted; AAA's leftover and CCC (untouched by R1) are sold at 2,750, against 10,050 and 8,550 before the fix and 2,500 with R1 off; flat, nothing open, nothing oversold", async () => {
  const on = await held(true, 1_800);
  const off = await held(false, null);
  assert.deepEqual(r1Rows(on.w).map((x) => x.result), ["unclear"]);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 1, "the cancel of every order met R1's change still in progress");
  assert.deepEqual(on.cancelAll[0], 2_000);
  const r1Order = on.w.sim.orders.flatMap((x) => x.legs).find((l) => l.limitPrice === 19.94)!;
  assert.deepEqual(on.cancels.map((c) => [c.id, c.at, c.isR1]), [[r1Order.id, 2_500, true]], "exactly one single cancel in the sale: R1's order, by id");
  const rows = recancels(on.w);
  assert.equal(rows.length, 1);
  const row = rows[0]!;
  assert.deepEqual(
    [row.reason, row.key, row.symbol, row.orderId, row.moveId, row.orderStatus, row.r1Result, row.cancelAllNamed, row.msAfterCancelAll, row.accepted, row.result, row.httpStatus, row.alpacaText, row.error],
    ["close-out", KEY, "AAA", r1Order.id, r1Order.replaces, "new", "unclear", false, 500, true, "accepted", null, null, null],
  );
  assert.equal(Date.parse(row.sentAt) - on.t0, 2_500);
  assert.equal(Date.parse(row.cancelAllAt) - on.t0, 2_000);
  assert.equal(Date.parse(row.r1RequestSentAt) - on.t0, 500);
  assert.ok(row.answeredAt !== null);
  assert.deepEqual(on.soldAt("AAA"), [[4, 2_750]]);
  assert.deepEqual(on.soldAt("CCC"), [[10, 2_750]]);
  assert.deepEqual(off.soldAt("AAA"), [[4, 2_500]]);
  assert.deepEqual(off.soldAt("CCC"), [[10, 2_500]]);
  assert.equal(on.res.flat, true);
  assert.equal((await on.w.sim.listOrders("open")).length, 0);
  assert.equal(on.w.sim.positionsCount(), 0);
  assert.equal(on.w.sim.oversellAttempts, 0);
  assert.equal(off.cancels.length, 0, "R1 off: no single cancel at all");
  assert.equal(recancels(off.w).length, 0);
});

test("fix 1: R1's order found as the order that replaced the one R1 changed, when Alpaca did not keep R1's client id and no answer named it: the same one cancel at 2,500 and both leftovers at 2,750", async () => {
  const on = await held(true, 1_800, { alpacaClientIds: true });
  const r1Order = on.w.sim.orders.flatMap((x) => x.legs).find((l) => l.limitPrice === 19.94)!;
  assert.ok(!r1Order.clientOrderId.endsWith("r"), "Alpaca's own client id, not R1's");
  assert.deepEqual(on.cancels.map((c) => [c.id, c.at]), [[r1Order.id, 2_500]]);
  assert.deepEqual(recancels(on.w).map((r) => [r.orderId, r.result]), [[r1Order.id, "accepted"]]);
  assert.deepEqual([on.soldAt("AAA"), on.soldAt("CCC")], [[[4, 2_750]], [[10, 2_750]]]);
});

test("fix 1, at most one: Alpaca refuses the re-cancel (403, its text kept word for word); later looks still show R1's order working, but the fix sends no second cancel; the sale then goes exactly today's way (AAA 10,050 ms, CCC 8,550: the wait's 6 s bound, then today's own cancel of the order in the next round)", async () => {
  const text = '{"code":40310000,"message":"cancel refused (test)"}';
  const on = await held(true, 1_800, {
    cancelHook: async (id, isR1, orig) => {
      if (!isR1 || retryAllowedInScope()) return orig(id); // only the fix's own cancel (no client retry) is answered so; today's later cancel as usual
      const e = new AlpacaError(`Alpaca DELETE /v2/orders/${id} answered 403: cancel refused (test)`, 403);
      e.body = text;
      throw e;
    },
  });
  // The fix's one cancel (at 2,500, no client retry), then, much later, today's own single cancel of the order in the next round (at 9,550,
  // with CCC's market sale open: the path that sold AAA at 10,050 before the fix).
  assert.deepEqual(on.cancels.map((c) => [c.at, c.isR1, c.retryAllowed]), [[2_500, true, false], [9_550, true, true]], "one cancel of R1's order by the fix, never sent again by it");
  const row = recancels(on.w)[0]!;
  assert.equal(recancels(on.w).length, 1);
  assert.deepEqual([row.accepted, row.result, row.httpStatus, row.alpacaText], [false, "refused", 403, text]);
  assert.match(row.error, /answered 403/);
  assert.deepEqual(on.soldAt("AAA"), [[4, 10_050]]);
  assert.deepEqual(on.soldAt("CCC"), [[10, 8_550]]);
  assert.equal(on.res.flat, true);
  assert.equal((await on.w.sim.listOrders("open")).length, 0);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

test("fix 1: an unclear re-cancel (the request timed out, no answer) is recorded as unclear and sent once only; the sale goes exactly today's way (AAA 10,050 ms, CCC 8,550)", async () => {
  const on = await held(true, 1_800, {
    cancelHook: async (id, isR1, orig) => {
      if (!isR1 || retryAllowedInScope()) return orig(id); // only the fix's own cancel (no client retry) is answered so; today's later cancel as usual
      throw new Error("The operation was aborted due to timeout");
    },
  });
  assert.deepEqual(on.cancels.map((c) => [c.at, c.isR1, c.retryAllowed]), [[2_500, true, false], [9_550, true, true]], "the fix's one cancel, then today's own in the next round");
  const row = recancels(on.w)[0]!;
  assert.equal(recancels(on.w).length, 1);
  assert.deepEqual([row.accepted, row.result, row.httpStatus, row.alpacaText], [false, "unclear", null, null]);
  assert.deepEqual(on.soldAt("AAA"), [[4, 10_050]]);
  assert.deepEqual(on.soldAt("CCC"), [[10, 8_550]]);
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

// Its own time limit (group 1's review of fix 1): were the sale ever to await the re-cancel's answer, this test fails at the limit instead of
// holding up the suite (the builder showed it with a temporary awaited version, restored byte for byte).
test("fix 1: a re-cancel whose answer never comes holds nothing up (not awaited): the leftovers are sold at 2,750 as with an accepted one, the order's cancel having been made at Alpaca; its row is written when the answer comes", { timeout: 20_000 }, async () => {
  const answer: { release: (() => void) | null } = { release: null };
  const on = await held(true, 1_800, {
    cancelHook: async (id, isR1, orig) => {
      await orig(id); // Alpaca makes the cancel; the answer is held
      if (isR1 && !retryAllowedInScope()) await new Promise<void>((r) => (answer.release = r)); // only the fix's own cancel (no client retry)
    },
  });
  assert.deepEqual(on.soldAt("AAA"), [[4, 2_750]]);
  assert.deepEqual(on.soldAt("CCC"), [[10, 2_750]]);
  assert.equal(recancels(on.w).length, 0, "no answer yet, no row yet");
  assert.ok(answer.release);
  answer.release();
  await new Promise<void>((r) => setImmediate(r));
  assert.deepEqual(recancels(on.w).map((r) => r.result), ["accepted"]);
});

test("fix 1: the re-cancel is one request (the client's own retry is switched off for it), charged to the sale's own request scope; the sale's other requests keep their retry", async () => {
  let charges = 0;
  let r1Charges = -1;
  const scope = { tag: "P1" as const, reservation: { charge: () => void charges++, retryRoomLeft: () => Infinity } };
  const on = await held(true, 1_800, {
    scope,
    cancelHook: async (id, isR1, orig) => {
      const before = charges;
      await orig(id);
      if (isR1) r1Charges = charges - before;
    },
  });
  const c = on.cancels.find((x) => x.isR1)!;
  assert.equal(c.retryAllowed, false, "no client retry for the re-cancel");
  assert.equal(r1Charges, 1, "its one request charged to the sale's reservation");
  assert.equal(retryAllowedInScope(), true);
  assert.deepEqual(on.soldAt("AAA"), [[4, 2_750]]);
});

test("fix 1 not met: an R1 answered before the fill wait ends (held 1,000 ms) is reached by the cancel of every order: no re-cancel, no single cancel, AAA and CCC at 2,500 exactly as R1 off", async () => {
  const on = await held(true, 1_000);
  const off = await held(false, null);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 0);
  assert.equal(on.cancels.length, 0);
  assert.equal(recancels(on.w).length, 0);
  assert.deepEqual([on.soldAt("AAA"), on.soldAt("CCC")], [off.soldAt("AAA"), off.soldAt("CCC")]);
  assert.equal(on.requests, off.requests + 1, "one request more: R1's replace only");
});

test("fix 1 not armed: R1's order in force (answered at 1,500) when the cancel of every order goes out, and Alpaca's open list slow to show that cancel (the list frozen from 1,999 ms to 3,000): the looks after the cancel still show R1's order working, but nothing is re-cancelled (the round's read before the cancel showed R1's change finished)", async () => {
  const on = await held(true, 1_000, {
    setup: (w, t0) => {
      w.sim.plan.push({ at: t0 + 1_999, run: () => w.sim.freeze() });
      w.sim.plan.push({ at: t0 + 3_000, run: () => w.sim.thaw() });
    },
  });
  assert.deepEqual(r1Rows(on.w).map((x) => x.result), ["accepted"]);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 0);
  assert.equal(recancels(on.w).length, 0);
  assert.equal(on.cancels.filter((c) => !c.retryAllowed).length, 0, "no cancel by the fix");
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

test("fix 1 with R1 off: the held-replace world gives no R1 request, no re-cancel and no single cancel; the sale's moments and request count are those of R1 off in every world tried (pieces at 200 and 800 ms)", async () => {
  for (const pieceAtMs of [200, 800]) {
    const a = await held(false, 1_800, { pieceAtMs });
    const b = await held(false, null, { pieceAtMs });
    assert.equal(a.w.sim.replaceCalls.filter((x) => x.change.limitPrice === 19.94).length, 0);
    assert.equal(recancels(a.w).length, 0);
    assert.equal(a.cancels.length, 0);
    assert.deepEqual([a.soldAt("AAA"), a.soldAt("CCC"), a.cancelAll, a.requests], [b.soldAt("AAA"), b.soldAt("CCC"), b.cancelAll, b.requests]);
  }
});

test("fix 1: an R1 replace that never settles (Alpaca never finishes the change in the sale) gets no re-cancel: nothing working is ever shown", async () => {
  const w = r1World({ waitEvent: true });
  w.sim.how = ({ n }) => (n === 1 ? { hold: true, pendingAtAlpaca: true } : undefined);
  await partialScenario(w, [{ atMs: 200, qty: 6 }]);
  let singles = 0;
  const orig = w.sim.cancelOrder.bind(w.sim);
  w.sim.cancelOrder = async (id: string) => (singles++, orig(id));
  const p = w.liquidator.flatten({ reason: "close-out", tradeDate: D, r1: { key: KEY }, maxRounds: 1 });
  await driveSale(p, w.sim, () => "wait");
  assert.equal(recancels(w).length, 0);
  assert.equal(singles, 0);
  for (const x of w.sim.pending.splice(0)) x.release(undefined);
});

// Group 1's review of fix 1, T2: R1's new order listed but not yet working (pending new) at the first look the sale acts on (2,500), in force
// only at 2,800. The one cancel is not spent on the pending order; it goes out at the first look that shows it working.
test("fix 1: R1's new order listed as pending new at the first acted-on look (2,500) and working only from 2,800: the one cancel is not spent early; it is sent once, at 2,800, by id, and the leftovers are sold after it", async () => {
  const statusAt: Array<[number, string]> = [];
  const r1Leg = (w: R1World) => w.sim.orders.flatMap((x) => x.legs).find((l) => l.limitPrice === 19.94);
  const on = await held(true, 1_800, {
    setup: (w, t0) => {
      w.sim.plan.push({ at: t0 + 2_301, run: () => void (r1Leg(w)!.status = "pending_new") });
      w.sim.plan.push({ at: t0 + 2_800, run: () => void (r1Leg(w)!.status = "new") });
      const list = w.sim.listOrders.bind(w.sim);
      w.sim.listOrders = async (...a: Parameters<typeof list>) => {
        const l = r1Leg(w);
        if (l) statusAt.push([w.sim.simMs - t0, l.status]);
        return list(...a);
      };
      // Paging fix part 2 (Michael's paging rule of 2026-12-15): the sale's open-orders reads now go through the paged reader, which the
      // simulator answers without `listOrders`; each is recorded here too.
      const paged = w.sim.listOrdersPaged.bind(w.sim);
      w.sim.listOrdersPaged = async (...a: Parameters<typeof paged>) => {
        const l = r1Leg(w);
        if (l && a[0] === "open") statusAt.push([w.sim.simMs - t0, l.status]);
        return paged(...a);
      };
    },
  });
  assert.ok(statusAt.some(([at, s]) => at === 2_500 && s === "pending_new"), "the look at 2,500 saw R1's order pending new");
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 1);
  const r1Order = r1Leg(on.w)!;
  assert.deepEqual(on.cancels.map((c) => [c.id, c.at, c.isR1, c.retryAllowed]), [[r1Order.id, 2_800, true, false]], "one cancel, by the fix, once the order was working");
  assert.deepEqual(recancels(on.w).map((r) => [r.orderId, r.orderStatus, r.result, r.msAfterCancelAll]), [[r1Order.id, "new", "accepted", 800]]);
  const [aaa, ccc] = [on.soldAt("AAA"), on.soldAt("CCC")];
  assert.equal(aaa.length, 1);
  assert.ok(aaa[0]![1]! > 2_800 && aaa[0]![1]! < 4_000 && ccc[0]![1]! > 2_800 && ccc[0]![1]! < 4_000, `sold after the cancel, well before the 6 s bound: ${JSON.stringify([aaa, ccc])}`);
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

// T3: the "R1 still unanswered" leg of the arming alone. Alpaca's open list lags (from 1,500 to 2,100 ms it shows the order R1 changed as
// "new", not pending replace), while R1's request (sent at 500, held at Alpaca with no answer and no client timeout until 2,300, when the
// change takes effect and the answer comes) has no answer when the cancel of every order goes out at 2,000.
test("fix 1 armed by an unanswered R1 alone: the list shows the order R1 changed as new (not pending replace) at the round's read before the cancel of every order, R1's request still unanswered; the re-cancel is armed and sent once at 2,500", async () => {
  const seen: string[] = [];
  const on = await held(true, null, {
    setup: (w, t0) => {
      w.sim.how = ({ change }) => (change.limitPrice === 19.94 ? { hold: true, pendingAtAlpaca: true } : undefined);
      w.sim.plan.push({ at: t0 + 2_300, run: () => w.sim.pending.splice(0).forEach((p) => p.release(undefined)) });
      const lag = (rows: Order[]) => {
        const at = w.sim.simMs - t0;
        if (at < 1_500 || at > 2_100) return rows;
        for (const x of rows.flatMap((y) => [y, ...y.legs])) {
          if (x.status === "pending_replace") {
            x.status = "new";
            seen.push(`${at}`);
          }
        }
        return rows;
      };
      const list = w.sim.listOrders.bind(w.sim);
      w.sim.listOrders = async (...a: Parameters<typeof list>) => lag(await list(...a));
      // Paging fix part 2 (Michael's paging rule of 2026-12-15): the open-orders reads now go through the paged reader (the simulator answers
      // it without `listOrders`), so the list lags there too.
      const paged = w.sim.listOrdersPaged.bind(w.sim);
      w.sim.listOrdersPaged = async (...a: Parameters<typeof paged>) => {
        const r = await paged(...a);
        return a[0] === "open" ? { ...r, orders: lag(r.orders) } : r;
      };
    },
  });
  assert.ok(seen.length > 0, "the lagging list hid the pending replace at least once");
  assert.deepEqual(r1Rows(on.w).map((r) => [r.result, r.requestSentAtMs - on.t0, r.answeredAtMs - on.t0]), [["accepted", 500, 2_500]], "R1's request unanswered at the cancel of every order (2,000)");
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 1, "the cancel of every order met R1's change still in progress");
  const r1Order = on.w.sim.orders.flatMap((x) => x.legs).find((l) => l.limitPrice === 19.94)!;
  assert.deepEqual(on.cancels.map((c) => [c.id, c.at, c.retryAllowed]), [[r1Order.id, 2_500, false]], "armed and sent once");
  const rows = recancels(on.w);
  assert.deepEqual(rows.map((r) => [r.orderId, r.result, r.msAfterCancelAll]), [[r1Order.id, "accepted", 500]]);
  assert.deepEqual([on.soldAt("AAA"), on.soldAt("CCC")], [[[4, 2_750]], [[10, 2_750]]]);
  assert.equal(on.res.flat, true);
});

// T4: the wait's 6 s bound with the fix active. R1's replace is held at Alpaca 3,900 ms (sent at 500, the client's answer unclear at 2,000,
// the change in force at 4,400, well into the wait, so that a reset of the wait's clock would show); the re-cancel goes out at the look made
// then (the change taking effect wakes the wait, as a live update does in the worker) but never answers and cancels nothing (R1's order stays
// working). The wait must still end on its own clock, counted from the cancel of every order at 2,000, at its 6 s bound; the re-cancel never
// resets or extends it. Its own time limit, like the "answer never comes" test above.
test("fix 1 never extends the wait: a re-cancel sent mid-wait (4,400) that never answers and leaves R1's order working; the wait still ends on its 6 s bound counted from the cancel of every order at 2,000 (last look 8,400; CCC sold at 8,400, AAA at 9,900 after today's own cancel in the next round)", { timeout: 20_000 }, async () => {
  const looks: number[] = [];
  const on = await held(true, 3_900, {
    setup: (w, t0) => {
      const list = w.sim.listOrders.bind(w.sim);
      w.sim.listOrders = async (...a: Parameters<typeof list>) => (looks.push(w.sim.simMs - t0), list(...a));
      // Paging fix part 2: the open-orders reads now go through the paged reader (answered without `listOrders`); recorded here too.
      const paged = w.sim.listOrdersPaged.bind(w.sim);
      w.sim.listOrdersPaged = async (...a: Parameters<typeof paged>) => (a[0] === "open" && looks.push(w.sim.simMs - t0), paged(...a));
    },
    cancelHook: async (id, isR1, orig) => {
      if (!isR1 || retryAllowedInScope()) return orig(id); // today's later cancel as usual
      await new Promise<void>(() => {}); // the fix's own cancel: no answer, nothing cancelled
    },
  });
  assert.deepEqual(r1Rows(on.w).map((r) => r.result), ["unclear"]);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 1);
  assert.deepEqual(on.cancels.map((c) => [c.at, c.isR1, c.retryAllowed]), [[4_400, true, false], [9_400, true, true]], "the fix's one cancel, then today's own in the next round");
  assert.equal(recancels(on.w).length, 0, "never answered, no row");
  // The first round's wait: the look before the plain half second (2,000), 2,500, polls of 250, 400 and 600 ms (3,750), the look woken at
  // 4,400 (650 ms counted; the re-cancel goes out: 2,400 counted so far), then polls of 800 ms; at 8,400 it has counted 6,400 ms, past its
  // 6,000 bound, and ends. Reset at the re-cancel, it would run to about 10,800.
  const firstRound = [...new Set(looks.filter((t) => t >= 2_000 && t < 9_000))];
  assert.deepEqual(firstRound, [2_000, 2_500, 2_750, 3_150, 3_750, 4_400, 5_200, 6_000, 6_800, 7_600, 8_400], "the wait's looks, never reset or extended by the re-cancel");
  assert.deepEqual(on.soldAt("CCC"), [[10, 8_400]]);
  assert.deepEqual(on.soldAt("AAA"), [[4, 9_900]]);
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

// ------------------------------------------------------------------ item e: R1's raise clock ------------------------------------------------------------------
// The world of test/gaps-2026-12-08.test.ts, C7: AAA's move filled 6 of 10 at 200 ms (R1 due at 500 ms); BBB's stop gets a trailing raise
// from 400 ms, held at Alpaca until `releaseAt`. R1's lane send waits for the raise's answer. The sale is given its own raise clock
// (`raiseSale`) so the test can read it, and the gate's raise-wait records are caught (in the worker each becomes a `stop_raise_wait` row).
// Its moments are counted from the same origin as `held` (SHIFT after the sale starts).
async function raiseWorld(r1: boolean, releaseAt: number) {
  const w = r1World({ waitEvent: true });
  const start = await partialScenario(w, [{ atMs: 200 + SHIFT, qty: 6 }]);
  const t0 = start.t0 + SHIFT;
  const bEntry = await holdPosition(w, "BBB", 10, 30, 29.88, 30.08);
  w.bids.set("BBB", 30);
  w.sim.setPrice("BBB", 29.95);
  const bStop = w.sim.orders.find((o) => o.clientOrderId === bEntry)!.legs.find((l) => l.type === "stop")!;
  w.sim.how = ({ change }) => (change.stopPrice === 29.9 ? { hold: true } : undefined);
  w.sim.plan.push({ at: t0 + 400, run: () => void w.gate.raise({ orderId: bStop.id, symbol: "BBB", qty: 10, clientOrderId: "cyrus-t-20261102-BBB-x", reason: "trailing stop", timeoutMs: 1_000, decide: () => ({ stopPrice: 29.9 }) }) });
  w.sim.plan.push({
    at: t0 + releaseAt,
    run: () => {
      const i = w.sim.pending.findIndex((p) => p.id === bStop.id);
      if (i >= 0) w.sim.pending.splice(i, 1)[0]!.release(undefined);
    },
  });
  const waits: Array<{ reason: string; saleSymbol: string; waitedMs: number; totalMs: number }> = [];
  (w.gate as unknown as { d: { onRaiseWait: unknown } }).d.onRaiseWait = (x: { reason: string; saleSymbol: string }) => (y: { waitedMs: number; totalMs: number }) => void waits.push({ reason: x.reason, saleSymbol: x.saleSymbol, ...y });
  const sale: RaiseSale = { waitedMs: 0 };
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, raiseSale: sale, ...(r1 ? { r1: { key: KEY } } : {}) });
  w.sim.advance(5_000);
  for (const p of w.sim.pending.splice(0)) p.release(undefined);
  return { w, res, sale, waits, sells: w.sim.sellLog.map((x) => [x.symbol, x.qty, x.at - t0]), cancels: w.sim.cancelAllAt.map((x) => x - t0), r1Sends: w.sim.replaceCalls.filter((x) => x.change.limitPrice === 19.94).map((x) => x.at - t0) };
}

test("item e: R1 waiting 400 ms behind a raise (answered at 900 ms; R1 then skipped for time) no longer adds to the sale's raise-wait total (0, was 400 before the fix); the wait is recorded on R1's own clock with R1's reason; the sale's decisions and moments are unchanged (exactly R1 off's)", async () => {
  const on = await raiseWorld(true, 900);
  const off = await raiseWorld(false, 900);
  assert.equal(on.sale.waitedMs, 0, "the sale waited for nothing");
  assert.deepEqual(on.waits, [{ reason: "close-out, R1 leftover at the floor", saleSymbol: "AAA", waitedMs: 400, totalMs: 400 }]);
  assert.deepEqual(on.r1Sends, []);
  assert.equal(off.sale.waitedMs, 0);
  assert.deepEqual(off.waits, []);
  assert.deepEqual([on.sells, on.cancels], [off.sells, off.cancels]);
  assert.equal(on.res.flat, true);
});

test("item e: R1 sent after waiting 150 ms behind a raise (answered at 650 ms): the sale's total stays 0, R1's own record says 150; R1 still goes out at 650 ms (its decision unchanged)", async () => {
  const on = await raiseWorld(true, 650);
  assert.equal(on.sale.waitedMs, 0);
  assert.deepEqual(on.waits, [{ reason: "close-out, R1 leftover at the floor", saleSymbol: "AAA", waitedMs: 150, totalMs: 150 }]);
  assert.deepEqual(on.r1Sends, [650]);
  assert.equal(on.w.sim.positionsCount(), 0);
});

// ------------------------------------------------------------------ the one-line R1 change: fix 1 also arms on "unclear" ------------------------------------------------------------------
// Michael's words (2026-12-08), word for word: "The one-line R1 change: fix 1 also switches on when R1's answer was "unclear". Group 1 and
// group 2." The finding it closes (group 1, 2026-12-08): the client's time limit on R1's request ends with the fill wait, so by the arming R1
// is normally answered "unclear"; if Alpaca's list then lags and shows the changed order as "new" instead of pending replace, fix 1 was not
// armed. The lagging list: from 1,500 to 2,100 ms every pending replace it would show is shown as "new".
const lagging = (w: R1World, t0: number, seen: number[]) => {
  const lag = (rows: Order[]) => {
    const at = w.sim.simMs - t0;
    if (at < 1_500 || at > 2_100) return rows;
    for (const x of rows.flatMap((y) => [y, ...y.legs])) {
      if (x.status === "pending_replace") {
        x.status = "new";
        seen.push(at);
      }
    }
    return rows;
  };
  const list = w.sim.listOrders.bind(w.sim);
  w.sim.listOrders = async (...a: Parameters<typeof list>) => lag(await list(...a));
  // Paging fix part 2 (Michael's paging rule of 2026-12-15): the open-orders reads now go through the paged reader (the simulator answers it
  // without `listOrders`), so the list lags there too.
  const paged = w.sim.listOrdersPaged.bind(w.sim);
  w.sim.listOrdersPaged = async (...a: Parameters<typeof paged>) => {
    const r = await paged(...a);
    return a[0] === "open" ? { ...r, orders: lag(r.orders) } : r;
  };
};

test("fix 1 armed by an unclear R1 alone: R1's replace held at Alpaca (sent at 500, in force at 2,300) is answered unclear by the client's own time limit; the lagging list shows the order R1 changed as new (not pending replace) at the round's read before the cancel of every order (2,000); R1's new order shows working at the look at 2,500; exactly one r1_recancel by id, and both leftovers sold at 2,750", async () => {
  const seen: number[] = [];
  const on = await held(true, 1_800, { setup: (w, t0) => lagging(w, t0, seen) });
  assert.ok(seen.length > 0, "the lagging list hid the pending replace at least once");
  const r1 = r1Rows(on.w);
  assert.deepEqual(r1.map((r) => r.result), ["unclear"]);
  assert.ok(r1[0]!.answeredAtMs !== null && r1[0]!.answeredAtMs - on.t0 <= 2_000, "R1 answered (unclear) by the cancel of every order: the no-answer-yet leg does not arm it");
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 1, "the cancel of every order met R1's change still in progress");
  const r1Order = on.w.sim.orders.flatMap((x) => x.legs).find((l) => l.limitPrice === 19.94)!;
  assert.deepEqual(on.cancels.map((c) => [c.id, c.at, c.isR1, c.retryAllowed]), [[r1Order.id, 2_500, true, false]], "exactly one cancel, by the fix, by id");
  const rows = recancels(on.w);
  assert.deepEqual(rows.map((r) => [r.orderId, r.orderStatus, r.r1Result, r.result, r.msAfterCancelAll]), [[r1Order.id, "new", "unclear", "accepted", 500]]);
  assert.deepEqual([on.soldAt("AAA"), on.soldAt("CCC")], [[[4, 2_750]], [[10, 2_750]]]);
  assert.equal(on.res.flat, true);
  assert.equal((await on.w.sim.listOrders("open")).length, 0);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

test("fix 1 armed by an unclear R1 that never happened at Alpaca (the client timed out, no change made, no new order ever appears): r1Working finds nothing, so no re-cancel and no single cancel is sent", async () => {
  const on = await held(true, null, {
    setup: (w) => {
      w.sim.how = ({ change }) => (change.limitPrice === 19.94 ? { unclear: true, happened: false } : undefined);
    },
  });
  assert.deepEqual(r1Rows(on.w).map((r) => r.result), ["unclear"]);
  assert.equal(on.w.sim.orders.flatMap((x) => x.legs).filter((l) => l.limitPrice === 19.94).length, 0, "no R1 order at Alpaca");
  assert.equal(recancels(on.w).length, 0);
  assert.equal(on.cancels.length, 0);
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.oversellAttempts, 0);
});

// The known cost of the new leg (for Michael): an unclear R1 whose change in fact happened before the cancel of every order (so that cancel
// reached R1's order), seen with Alpaca's open list slow to show that cancel (frozen from 1,999 to 3,000 ms), can now cost one cancel by id
// more; the order is already being cancelled, the sale is otherwise unchanged. The accepted twin above ("not armed": answered accepted at
// 1,500) still sends nothing.
test("fix 1, the unclear twin of \"not armed\": R1's change made at once but answered unclear, the list frozen from 1,999 to 3,000 ms; exactly one extra cancel of R1's order by id (the known cost), the sale still flat with nothing oversold", async () => {
  const on = await held(true, null, {
    setup: (w, t0) => {
      w.sim.how = ({ change }) => (change.limitPrice === 19.94 ? { unclear: true, happened: true } : undefined);
      w.sim.plan.push({ at: t0 + 1_999, run: () => w.sim.freeze() });
      w.sim.plan.push({ at: t0 + 3_000, run: () => w.sim.thaw() });
    },
  });
  assert.deepEqual(r1Rows(on.w).map((r) => r.result), ["unclear"]);
  assert.equal(on.w.sim.cancelsRefusedPendingReplace, 0);
  const byFix = on.cancels.filter((c) => !c.retryAllowed);
  assert.equal(byFix.length, 1, "exactly one cancel by the fix (the known cost)");
  assert.equal(recancels(on.w).length, byFix.length);
  assert.equal(on.res.flat, true);
  assert.equal(on.w.sim.oversellAttempts, 0);
});
