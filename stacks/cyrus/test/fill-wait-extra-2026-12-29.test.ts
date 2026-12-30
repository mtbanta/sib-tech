// Michael's yes of 2026-12-29 (entry 244), word for word: "when the 3-second fill wait ends, keep waiting only while at least one unfinished sale
// has sold a piece in the last 1.6 seconds. Never wait more than 5 seconds after the last move was sent. End at once when everything has sold,
// or when no unfinished sale has sold a piece in the last 1.6 seconds." Only the scheduled close-outs (10:30, 12:30 and the regular one) and
// the afternoon load window's, first tries only. P-all is on, as live: every move is at the stop plus 2 cents (19.94), and the market sits at
// 19.93, so a move fills only by the pieces a test plans. Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FILL_WAIT_EXTRA_LOOK_MS, FILL_WAIT_EXTRA_MAX_MS, FILL_WAIT_EXTRA_PIECE_MS, MOVE_FILL_WAIT_MS, MOVE_PRICE_ALL_AT_FLOOR, moveWaitCap } from "../src/moved-take-profit.ts";
import type { Liquidator } from "../src/sells.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { D, driveSale, holdPosition, R1Sim, r1World, type R1World } from "./r1-sim.ts";
import { FakeBot } from "./helpers.ts";
import { rig, settle, z } from "./rig.ts";

type Piece = [atMs: number, qty: number];
type Row = { reason: string; closeout: string; endedBy: string; extraMs: number; afterLastMoveMs: number; startedAt: string; endedAt: string; heldBy: Array<{ symbol: string; qty: number; soldAtStart: number; soldAtEnd: number; allSold: boolean; lastPieceHeardAt: string | null; lastPieceAt: string | null }>; otherUnsold: Array<{ symbol: string; qty: number; sold: number }>; moves: number; wakeups: number; cap: number };

const rowsOf = (logs: Array<{ e: string; d: unknown }>) => logs.filter((l) => l.e === "fill_wait_extra").map((l) => l.d as Row);
const capRows = (w: R1World) => w.logs.filter((l) => l.e === "move_wait_cap_reached").map((l) => l.d);

// A planned piece sells only from a take-profit still working at Alpaca: once our cancel has been asked for, it is not sold.
function planPiece(sim: R1Sim, symbol: string, entryId: string, at: number, qty: number, missed: Piece[], t0: number): void {
  sim.plan.push({
    at,
    run: () => {
      const leg = sim.orders.find((o) => o.clientOrderId === entryId)?.legs.find((l) => l.type === "limit" && ["new", "accepted", "partially_filled", "held"].includes(l.status));
      if (!leg || sim.cancelAllAt.length > 0) missed.push([at - t0, qty]);
      else sim.partialTakeProfitLive(entryId, qty, 19.94);
    },
  });
}

async function sale(positions: Record<string, { qty: number; pieces: Piece[] }>, o: { extra?: boolean; r1?: boolean; setup?: (w: R1World, t0: number) => void } = {}) {
  const w = r1World({ waitEvent: true });
  const missed: Piece[] = [];
  const t0 = w.sim.simMs;
  for (const [symbol, p] of Object.entries(positions)) {
    const id = await holdPosition(w, symbol, p.qty);
    w.bids.set(symbol, 19.94);
    w.sim.setPrice(symbol, 19.93);
    for (const [at, qty] of p.pieces) planPiece(w.sim, symbol, id, t0 + at, qty, missed, t0);
  }
  o.setup?.(w, t0);
  const requestsAt: number[] = [];
  const spend = (w.sim as any).spend.bind(w.sim);
  (w.sim as any).spend = (...a: unknown[]) => (requestsAt.push(w.sim.simMs - t0), spend(...a));
  const res = await w.liquidator.flatten({ reason: "close-out", tradeDate: D, ...(o.extra === false ? {} : { extraFillWait: { closeout: "regular" } }), ...(o.r1 ? { r1: { key: "k" } } : {}) });
  assert.equal(w.sim.oversellAttempts, 0, "never more than held");
  assert.equal(res.flat, true);
  return { w, t0, missed, requestsAt, cancels: w.sim.cancelAllAt.map((x) => x - t0), rows: rowsOf(w.logs), sold: w.sim.sellLog.map((x) => [x.symbol, x.qty]) };
}

test("the figures: 1.6 s, 5 s, a look at least every 100 ms, the cap 1,000 plus 20 a move for these sales only; the 3 s constant and the old cap unchanged; the row is stored", () => {
  assert.deepEqual([FILL_WAIT_EXTRA_PIECE_MS, FILL_WAIT_EXTRA_MAX_MS, FILL_WAIT_EXTRA_LOOK_MS, MOVE_FILL_WAIT_MS], [1_600, 5_000, 100, 3_000]);
  assert.equal(moveWaitCap(1, false, FILL_WAIT_EXTRA_MAX_MS), 1_020);
  assert.equal(moveWaitCap(30, false, FILL_WAIT_EXTRA_MAX_MS), 1_600);
  assert.equal(moveWaitCap(1, false), 620);
  assert.ok(STORED_INFO_EVENTS.has("fill_wait_extra"));
});

test("a sale that finishes in the extra time: no cancel goes out, no market sale, no request during the wait; without the option the same sale is cancelled at 3 s", async () => {
  const p = { AAA: { qty: 10, pieces: [[500, 4], [1_900, 3], [3_400, 3]] as Piece[] } };
  const x = await sale(p);
  assert.deepEqual(x.cancels, []);
  assert.deepEqual(x.sold, []);
  assert.deepEqual(x.requestsAt.filter((t) => t > 0 && t < 3_400), [], "no request is sent during the wait");
  assert.equal(x.rows.length, 1);
  const r = x.rows[0]!;
  assert.deepEqual([r.reason, r.closeout, r.endedBy, r.extraMs, r.afterLastMoveMs, r.moves, r.cap], ["close-out", "regular", "all sold", 400, 3_400, 1, 1_020]);
  assert.deepEqual([Date.parse(r.startedAt) - x.t0, Date.parse(r.endedAt) - x.t0], [3_000, 3_400]);
  assert.deepEqual(r.heldBy.map((h) => [h.symbol, h.qty, h.soldAtStart, h.soldAtEnd, h.allSold, Date.parse(h.lastPieceHeardAt!) - x.t0]), [["AAA", 10, 7, 10, true, 3_400]]);
  assert.deepEqual(r.otherUnsold, []);
  const today = await sale(p, { extra: false });
  assert.deepEqual([today.cancels, today.sold, today.rows], [[3_000], [["AAA", 3]], []]);
});

test("a sale that sells a piece and then stalls: the wait ends 1.6 s after its last piece, then the usual cancel and market sale", async () => {
  const x = await sale({ AAA: { qty: 10, pieces: [[500, 4], [2_400, 3]] } });
  assert.deepEqual(x.cancels, [4_000]);
  assert.deepEqual(x.sold, [["AAA", 3]]);
  const r = x.rows[0]!;
  assert.deepEqual([r.endedBy, r.extraMs, r.afterLastMoveMs], ["no recent piece", 1_000, 4_000]);
  assert.deepEqual(r.heldBy.map((h) => [h.symbol, h.soldAtStart, h.soldAtEnd, h.allSold, Date.parse(h.lastPieceHeardAt!) - x.t0]), [["AAA", 7, 7, false, 2_400]]);
});

test("one slow sale beside stocks that have not started selling: their stops stay on through the extra time, and they never hold the wait", async () => {
  const stops: Array<[number, string[]]> = [];
  const x = await sale({ AAA: { qty: 5, pieces: [[1_000, 2], [2_000, 1], [3_300, 1]] }, BBB: { qty: 3, pieces: [] }, CCC: { qty: 4, pieces: [] } }, {
    setup: (w, t0) => {
      const working = () => w.sim.orders.flatMap((o) => o.legs.filter((l) => l.type === "stop" && ["new", "accepted", "held"].includes(l.status)).map(() => o.symbol));
      for (const at of [2_990, 3_010, 4_000, 4_890]) w.sim.plan.push({ at: t0 + at, run: () => void stops.push([at, working()]) });
    },
  });
  assert.deepEqual(stops, [2_990, 3_010, 4_000, 4_890].map((at) => [at, ["BBB", "CCC"]]));
  assert.deepEqual(x.cancels, [4_900]);
  const r = x.rows[0]!;
  assert.equal(r.endedBy, "no recent piece");
  assert.deepEqual(r.heldBy.map((h) => h.symbol), ["AAA"]);
  assert.deepEqual(r.otherUnsold, [{ symbol: "BBB", qty: 3, sold: 0 }, { symbol: "CCC", qty: 4, sold: 0 }]);
  const none = await sale({ BBB: { qty: 3, pieces: [] }, CCC: { qty: 4, pieces: [] } });
  assert.deepEqual([none.cancels, none.rows], [[3_000], []], "no piece at all: no extra time, no row");
});

test("a partly sold move that Alpaca cancels during the extra time no longer holds the wait: the leftover's sale starts at once, not 1.6 s after its last piece", async () => {
  const x = await sale({ AAA: { qty: 10, pieces: [[2_500, 4]] } }, {
    setup: (w, t0) => void w.sim.plan.push({ at: t0 + 3_200, run: () => (w.sim as any).setStatus(w.sim.openLimit("AAA")!.id, "canceled") }),
  });
  assert.deepEqual(x.cancels, [3_200]);
  assert.deepEqual([x.rows[0]!.endedBy, x.rows[0]!.extraMs, x.sold], ["no recent piece", 200, [["AAA", 6]]]);
});

test("a log that throws, for the row and for the failure note, does not stop or delay the sale", async () => {
  const x = await sale({ AAA: { qty: 10, pieces: [[2_500, 4]] } }, {
    setup: (w) => {
      const real = (w.liquidator as any).d.log;
      (w.liquidator as any).d.log = (e: string, d: Record<string, unknown>) => {
        if (e === "fill_wait_extra" || (e === "move_phase_failed" && String(d.error).startsWith("extra fill wait"))) throw new Error("the log broke (test)");
        real(e, d);
      };
    },
  });
  assert.deepEqual([x.cancels, x.sold, x.rows], [[4_100], [["AAA", 6]], []]);
});

for (const [at, cancel] of [[1_401, 3_001], [1_400, 3_000], [1_399, 3_000]] as const) {
  test(`at the end of the 3 s the last piece is ${3_000 - at} ms old: ${cancel > 3_000 ? "extra time, until it is 1.6 s old" : "no extra time, no row"}`, async () => {
    const x = await sale({ AAA: { qty: 10, pieces: [[at, 4]] } });
    assert.deepEqual([x.cancels, x.rows.length], [[cancel], cancel > 3_000 ? 1 : 0]);
  });
}

for (const [gap, sells] of [[1_599, true], [1_601, false]] as const) {
  test(`in the extra time a further piece ${gap} ms after the one before ${sells ? "keeps the wait going" : "comes too late: the cancel has gone out"}`, async () => {
    const x = await sale({ AAA: { qty: 10, pieces: [[2_000, 4], [2_000 + gap, 1]] } });
    assert.deepEqual(x.missed.length, sells ? 0 : 1);
    assert.deepEqual(x.cancels, [sells ? 5_000 : 3_600]);
    assert.equal(x.rows[0]!.endedBy, sells ? "the 5-second limit" : "no recent piece");
  });
}

test("the 5-second limit with pieces still arriving: the wait ends exactly 5 s after the last move was sent, and the leftover is sold as usual", async () => {
  const x = await sale({ AAA: { qty: 20, pieces: Array.from({ length: 16 }, (_, i) => [400 * (i + 1), 1] as Piece) } });
  assert.deepEqual(x.cancels, [5_000]);
  assert.deepEqual([x.rows[0]!.endedBy, x.rows[0]!.extraMs, x.rows[0]!.afterLastMoveMs], ["the 5-second limit", 2_000, 5_000]);
  assert.equal(x.w.sim.positionsCount(), 0);
});

for (const [name, at, cancel] of [["before the 3 s end", 2_500, 3_000], ["during the extra time", 3_250, 3_300]] as const) {
  test(`live updates lost ${name}: ${cancel === 3_000 ? "today's rule, no extra time and no row" : "the extra time ends at the next look (within 100 ms), and the row says so"}`, async () => {
    const x = await sale({ AAA: { qty: 10, pieces: [[2_000, 4], [3_900, 6]] } }, {
      setup: (w, t0) => void w.sim.plan.push({ at: t0 + at, run: () => { w.moves.live = () => false; w.sim.onOrderEvent = null; } }),
    });
    assert.equal(x.cancels.length, 1);
    assert.ok(x.cancels[0]! >= Math.max(at, 3_000) && x.cancels[0]! <= (cancel === 3_000 ? 3_000 : at + FILL_WAIT_EXTRA_LOOK_MS), String(x.cancels[0]));
    assert.deepEqual(x.rows.map((r) => r.endedBy), cancel === 3_000 ? [] : ["live updates lost"]);
  });
}

test("live updates never connected, or their status unknown or throwing: today's 3 s", async () => {
  for (const live of [() => false, undefined, () => { throw new Error("test"); }]) {
    const x = await sale({ AAA: { qty: 10, pieces: [[2_000, 4]] } }, { setup: (w) => void ((w.moves as any).live = live) }).catch((e) => e as Error);
    assert.ok(!(x instanceof Error), String(x));
    assert.deepEqual([x.cancels, x.rows], [[3_000], []]);
  }
});

for (const stepMs of [5, 4]) {
  test(`a burst of updates every ${stepMs} ms against the new cap: ${stepMs === 5 ? "the whole 5 s are waited, no cap row" : "the cap (1,020) ends the extra time, with both rows"}`, async () => {
    const x = await sale({ AAA: { qty: 10, pieces: [[1_000, 1], [2_000, 1], [3_000, 1], [4_000, 1]] } }, {
      setup: (w) => void ((w.liquidator as any).d.waitEvent = async (_s: unknown, ms: number) => (w.sim.advance(Math.min(ms, stepMs)), ms > stepMs)),
    });
    const r = x.rows[0]!;
    if (stepMs === 5) {
      assert.deepEqual([r.endedBy, r.afterLastMoveMs, r.wakeups, x.cancels[0], capRows(x.w).length], ["the 5-second limit", 5_000, 1_000, 5_000, 0]);
    } else {
      assert.deepEqual([r.endedBy, r.afterLastMoveMs, r.wakeups, r.cap, x.cancels[0]], ["the wake-up cap", 4_080, 1_020, 1_020, 4_080]);
      assert.deepEqual(capRows(x.w), [{ reason: "close-out", wakeups: 1_020, cap: 1_020, moves: 1, waitedMs: 4_080, fillWaitMs: 3_000 }]);
    }
  });
}

test("a hot loop in the first 3 s (the clock stands still) ends by the new cap for these sales and by the old one for every other; no extra time after it", async () => {
  for (const [extra, cap] of [[true, 1_020], [false, 620]] as const) {
    let hot = 0;
    const x = await sale({ AAA: { qty: 10, pieces: [] } }, {
      extra,
      setup: (w) => {
        const real = (w.liquidator as any).d.waitEvent;
        (w.liquidator as any).d.waitEvent = async (s: ReadonlySet<string>, ms: number) => (w.sim.cancelAllAt.length === 0 ? (hot++, true) : real(s, ms));
      },
    });
    assert.deepEqual([hot, x.rows.length, capRows(x.w).map((r) => r.cap)], [cap, 0, [cap]]);
  }
});

test("a sale that goes first (the loss stop's) asked in the extra time ends it within 100 ms; asked in the first 3 s it changes nothing there (as before) and there is no extra time", async () => {
  for (const at of [3_250, 1_000]) {
    let loss: Promise<unknown> | null = null;
    const w0: { w?: R1World } = {};
    const p = sale({ AAA: { qty: 10, pieces: [[2_000, 4], [3_900, 6]] } }, {
      setup: (w, t0) => {
        w0.w = w;
        w.sim.plan.push({ at: t0 + at, run: () => void (loss = w.liquidator.flatten({ reason: "daily loss stop", tradeDate: D, priority: true, maxRounds: 1 })) });
      },
    });
    const x = await p;
    await driveSale(loss!, w0.w!.sim);
    if (at === 1_000) assert.deepEqual([x.cancels[0], x.rows], [3_000, []]);
    else {
      assert.ok(x.cancels[0]! >= at && x.cancels[0]! <= at + FILL_WAIT_EXTRA_LOOK_MS, String(x.cancels[0]));
      assert.equal(x.rows[0]!.endedBy, "a sale that goes first");
    }
    assert.equal(x.w.sim.oversellAttempts, 0);
  }
});

test("R1 is not asked in the extra time: a move that would be due after 3 s is not replaced, its summary is written once, and its limits stay those of the 3 s wait", async () => {
  MOVE_PRICE_ALL_AT_FLOOR.on = false;
  try {
    const x = await sale({ AAA: { qty: 10, pieces: [[2_900, 6]] } }, { r1: true, setup: (w) => (w.bids.set("AAA", 20), w.sim.setPrice("AAA", 19.96)) });
    assert.equal(x.w.sim.replaceCalls.length, 1, "the move only");
    assert.equal(x.w.logs.filter((l) => l.e === "r1_summary").length, 1);
    assert.deepEqual([x.rows[0]!.endedBy, x.cancels, x.rows[0]!.cap], ["no recent piece", [4_500], 1_022]);
  } finally {
    MOVE_PRICE_ALL_AT_FLOOR.on = true;
  }
});

test("an error in the extra time ends only the extra time: the usual cancel and sale follow", async () => {
  const x = await sale({ AAA: { qty: 10, pieces: [[2_000, 4]] } }, {
    setup: (w, t0) => {
      const real = (w.liquidator as any).d.waitEvent;
      (w.liquidator as any).d.waitEvent = async (s: ReadonlySet<string>, ms: number) => {
        if (w.sim.simMs - t0 >= 3_000 && w.sim.cancelAllAt.length === 0) throw new Error("the wait broke (test)");
        return real(s, ms);
      };
    },
  });
  assert.deepEqual([x.cancels, x.rows], [[3_000], []]);
  assert.match(String(x.w.logs.find((l) => l.e === "move_phase_failed")?.d.error), /extra fill wait: the wait broke/);
});

// ------------------------------------------------------------------ Tuesday 2026-12-29, rebuilt ------------------------------------------------------------------
// Alpaca's fill times in milliseconds after the last move was sent (Alpaca's clock; the worker hears each a little later). Shares and pieces are
// the real ones, prices the simulator's. DVN and WULF were cut off with 1 and 5 shares left. What they would have sold after our cancel cannot
// be known: "best" is the leftover selling just when the cancel took effect that day, "worst" is no further piece at all.
const DVN_1030: Record<string, { qty: number; pieces: Piece[] }> = {
  AKAM: { qty: 2, pieces: [[1_100, 1], [2_193, 1]] }, BE: { qty: 1, pieces: [[897, 1]] }, COP: { qty: 1, pieces: [[1_040, 1]] }, CSCO: { qty: 1, pieces: [[983, 1]] },
  CVX: { qty: 1, pieces: [[362, 1]] }, DASH: { qty: 1, pieces: [[334, 1]] }, DIS: { qty: 1, pieces: [[1_060, 1]] }, FTNT: { qty: 1, pieces: [[557, 1]] },
  DVN: { qty: 5, pieces: [[1_139, 2], [1_326, 1], [2_455, 1]] }, INTC: { qty: 4, pieces: [[1_036, 2], [2_116, 1], [3_278, 1]] }, MMM: { qty: 1, pieces: [[876, 1]] },
  IONQ: { qty: 7, pieces: [[393, 4], [1_511, 2], [2_625, 1]] }, MRNA: { qty: 1, pieces: [[534, 1]] }, OKTA: { qty: 1, pieces: [[405, 1]] }, NKE: { qty: 7, pieces: [[1_160, 6], [1_373, 1]] },
  RBLX: { qty: 3, pieces: [[985, 2], [2_029, 1]] }, TPR: { qty: 1, pieces: [[1_072, 1]] }, SHOP: { qty: 1, pieces: [[1_163, 1]] }, WMT: { qty: 2, pieces: [[656, 2]] }, XOM: { qty: 1, pieces: [[670, 1]] },
};
const WULF_1230: Record<string, { qty: number; pieces: Piece[] }> = {
  DINO: { qty: 2, pieces: [[247, 1], [1_763, 1]] }, APLD: { qty: 21, pieces: [[561, 21]] }, BE: { qty: 1, pieces: [[814, 1]] }, EQT: { qty: 5, pieces: [[353, 4], [1_073, 1]] },
  IREN: { qty: 17, pieces: [[649, 13], [1_460, 3], [2_454, 1]] }, KLAC: { qty: 1, pieces: [[322, 1]] }, NTSK: { qty: 6, pieces: [[582, 4], [1_371, 1], [2_384, 1]] },
  SNDK: { qty: 2, pieces: [[227, 1], [1_734, 1]] }, TEVA: { qty: 6, pieces: [[744, 5], [1_558, 1]] }, WULF: { qty: 23, pieces: [[569, 9], [1_359, 7], [2_374, 2]] },
};
for (const c of [
  { name: "DVN, 10:30", symbol: "DVN", left: 1, day: DVN_1030, stopGone: 1_140, cancelTook: 3_517, soldAt: 6_192, worstEnd: 4_055, best: 2.38, worst: 6.11, heldBy: ["DVN", "INTC"] },
  { name: "WULF, 12:30", symbol: "WULF", left: 5, day: WULF_1230, stopGone: 571, cancelTook: 3_282, soldAt: 6_041, worstEnd: 3_974, best: 2.71, worst: 6.45, heldBy: ["WULF"] },
]) {
  test(`${c.name}: with 3 s the cancel cuts it off with ${c.left} left; with the new rule the best case needs no cancel (${c.best} s without a stop), the worst waits to ${c.worstEnd} ms (about ${c.worst} s)`, async () => {
    const old = await sale(c.day, { extra: false });
    assert.equal(old.cancels[0], 3_000);
    assert.ok(old.sold.some(([s, q]) => s === c.symbol && q === c.left));
    const best = await sale({ ...c.day, [c.symbol]: { qty: c.day[c.symbol]!.qty, pieces: [...c.day[c.symbol]!.pieces, [c.cancelTook, c.left]] } });
    assert.deepEqual([best.cancels, best.sold, best.rows[0]!.endedBy, best.rows[0]!.afterLastMoveMs], [[], [], "all sold", c.cancelTook]);
    assert.ok(Math.abs((c.cancelTook - c.stopGone) / 1_000 - c.best) < 0.01);
    const worst = await sale(c.day);
    assert.deepEqual([worst.cancels, worst.sold, worst.rows[0]!.endedBy], [[c.worstEnd], [[c.symbol, c.left]], "no recent piece"]);
    assert.deepEqual(worst.rows[0]!.heldBy.map((h) => h.symbol).sort(), c.heldBy);
    // That day's own time from the end of the wait to the market sale, moved later by the extra time.
    assert.ok(Math.abs((c.soldAt - c.stopGone + (c.worstEnd - 3_000)) / 1_000 - c.worst) < 0.011);
  });
}

// ------------------------------------------------------------------ through the worker ------------------------------------------------------------------
// The real callers on a simulated day (2026-11-02; the pauses at 16:30 and 18:30 UTC, the regular close-out at 20:55, the close at 21:00), with
// live updates and quotes. Each time AAA's take-profit is moved, 6 of its 10 shares sell 200 ms later and 2 more at 2 s, then it stalls: with extra
// time the cancel goes out at 3.6 s, without it at 3 s.
async function workerDay(o: { afternoon?: boolean; midday?: boolean } = {}) {
  const sim = new R1Sim(Date.UTC(2026, 10, 1, 22, 0));
  sim.openShape20261118 = true;
  const logs: Array<{ e: string; d: any; at: number }> = [];
  const r = rig<R1Sim>({
    broker: sim, simClock: sim, bot: new FakeBot(), orderStream: true, closeoutMinutes: 5, ...(o.midday === false ? { midday: false } : {}), ...(o.afternoon ? { loadAfternoon: true } : {}),
    // Real turns before the clock moves, so a loss check started in the wait can run beside the sale as it does live.
    sleep: async (ms) => { for (let i = 0; i < 12; i++) await new Promise((res) => setImmediate(res)); sim.advance(ms); },
    log: (_l, e, d) => void logs.push({ e, d: d ?? {}, at: sim.simMs }),
    latestQuotes: async (symbols) => new Map(symbols.map((s) => [s, { bid: 19.94, ask: 19.95, atMs: sim.simMs }])),
  });
  sim.onOrderEvent = (event, ord, atMs) => void r.orderUpdate({ event, order: ord, positionQty: null, atMs });
  const given: Array<Record<string, any>> = [];
  const liq = (r.worker as any).liquidator as Liquidator;
  const real = liq.flatten.bind(liq);
  liq.flatten = ((opts: any) => (given.push(opts), real(opts))) as Liquidator["flatten"];
  let armed: { id: string; onMove?: (t: number) => void } | null = null;
  const moves: number[] = [];
  const replace = sim.replaceOrder.bind(sim);
  sim.replaceOrder = async (id, change, timeoutMs) => {
    const out = await replace(id, change, timeoutMs);
    if (armed && change.limitPrice === 19.94) {
      const a = armed;
      armed = null;
      const t = sim.simMs;
      moves.push(t);
      for (const [at, qty] of [[200, 6], [2_000, 2]] as Piece[]) sim.plan.push({ at: t + at, run: () => sim.partialTakeProfitLive(a.id, qty, 19.94) });
      a.onMove?.(t);
    }
    return out;
  };
  let n = 0;
  const buy = async (onMove?: (t: number) => void) => {
    const id = clientOrderIdFor(D, "AAA", ++n);
    await sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.92, takeProfitPrice: 20.05, referencePrice: 20, clientOrderId: id });
    sim.fillEntry(id, 20);
    sim.setPrice("AAA", 19.93);
    await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "AAA", qty: 10, referencePrice: 20, stopPrice: 19.92, takeProfitPrice: 20.05, status: "filled", alpacaOrderId: sim.orders.find((x) => x.clientOrderId === id)!.id, filledQty: 10, filledAvgPrice: 20, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
    armed = { id, ...(onMove ? { onMove } : {}) };
  };
  const until = async (cond: () => boolean | Promise<boolean>) => { for (let i = 0; i < 3_000 && !(await cond()); i++) await settle(); assert.ok(await cond(), "it happened"); };
  const phase = async (name: string) => (await r.store.getDay(D))!.phases[name];
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("cap 2\nposition 300\nloss 500\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:30:05");
  // The last sale's cancel, after its move.
  const cancelAfterMove = () => sim.cancelAllAt.filter((x) => x >= moves.at(-1)!).map((x) => x - moves.at(-1)!)[0];
  return { sim, r, logs, given, moves, buy, until, phase, cancelAfterMove, rows: () => rowsOf(logs), idle: () => !(r.worker as any).inflight.has("midday") && !(r.worker as any).inflight.has("closeout") && !(r.worker as any).inflight.has("carried") };
}

test("the worker: the 10:30, 12:30 and regular close-outs each get the extra time at their first try, and each row names its close-out", async () => {
  const d = await workerDay();
  for (const [buyAt, before, at, done, go] of [["16:00:00", "16:15:00", "16:30:00", "middayFlat", "16:35:00"], ["18:00:00", "18:15:00", "18:30:00", "midday2Flat", null], [null, null, "20:55:00", "flat", null]] as const) {
    if (buyAt) {
      d.sim.advanceTo(z(buyAt).getTime());
      await d.buy();
      await d.r.at(before);
    } else {
      d.sim.advanceTo(z("20:50:00").getTime());
      await d.buy();
      await d.r.at("20:52:00");
    }
    await d.r.at(at);
    await d.until(async () => (await d.phase(done)) === "yes" && d.idle());
    assert.equal(d.cancelAfterMove(), 3_600, `${at}`);
    if (go) {
      await d.r.at("16:32:00");
      d.r.ownerSays("go", go);
      await d.r.at("16:35:05");
    }
  }
  assert.deepEqual(d.rows().map((x) => [x.closeout, x.endedBy, x.extraMs]), [["first mid-day", "no recent piece", 600], ["second mid-day", "no recent piece", 600], ["regular", "no recent piece", 600]]);
  assert.equal(d.sim.oversellAttempts, 0);
});

test("the worker: the afternoon load window's close-out gets the extra time at its first try", async () => {
  const d = await workerDay({ afternoon: true });
  await d.r.at("16:30:00");
  await d.until(async () => (await d.phase("middayFlat")) === "yes" && d.idle());
  d.r.ownerSays("load afternoon", "16:40:00");
  await d.r.at("16:40:05");
  await d.r.at("16:40:10");
  assert.ok(await d.phase("loadAfternoon"), "the window is on");
  await d.buy();
  await d.r.at("17:00:00");
  await d.r.at("17:10:11");
  await d.until(() => d.sim.positionsCount() === 0 && d.idle());
  assert.equal(d.cancelAfterMove(), 3_600);
  assert.deepEqual(d.rows().map((x) => x.closeout), ["afternoon load window"]);
});

for (const [name, reason, run] of [
  ["`flatten`", /flatten/, async (d) => { d.r.ownerSays("flatten", "15:30:00"); await d.r.at("15:30:05"); }],
  ["the daily loss stop", /daily loss stop/, async (d) => { (d.sim as any).cash -= 1_000; await d.r.at("15:30:05"); await d.until(() => d.sim.sellLog.length > 0); d.sim.advance(5_000); }], // one round: its market sale fills just after
  ["the carried-position sale", /./, async (d) => { (d.r.worker as any).notFlat = true; await d.r.at("15:30:05"); }],
  ["the emergency close-out", /./, async (d) => { (d.r.worker as any).pass = async () => { throw new Error("the database is unreachable (test)"); }; await d.r.at("20:55:00"); }],
] as Array<[string, RegExp, (d: Awaited<ReturnType<typeof workerDay>>) => Promise<void>]>) {
  test(`the worker: ${name} keeps today's 3 seconds and the old cap`, async () => {
    const d = await workerDay({ midday: false });
    d.sim.advanceTo(z("15:00:00").getTime());
    await d.buy();
    await d.r.at("15:15:00");
    const from = d.given.length;
    await run(d);
    await d.until(() => d.sim.positionsCount() === 0);
    const mine = d.given.slice(from);
    assert.ok(mine.length > 0 && reason.test(String(mine[0]!.reason)), JSON.stringify(mine.map((x) => x.reason)));
    for (const o of mine) assert.equal(o.extraFillWait, undefined);
    if (name.includes("emergency")) assert.ok(d.logs.some((l) => l.e === "emergency_closeout"));
    if (name.includes("carried")) assert.equal((d.r.worker as any).carriedAttempts > 0, true);
    assert.equal(d.cancelAfterMove(), 3_000);
    assert.deepEqual(d.rows(), []);
  });
}

test("the worker: a scheduled close-out's retries keep today's 3 seconds (10:30, 12:30 and the regular one: the first try only has the option)", async () => {
  const d = await workerDay();
  for (const [buyAt, before, at, done] of [["16:00:00", "16:15:00", "16:30:00", "middayFlat"], ["18:00:00", "18:15:00", "18:30:00", "midday2Flat"], ["20:50:00", "20:52:00", "20:55:00", "flat"]] as const) {
    d.sim.advanceTo(z(buyAt).getTime());
    await d.buy();
    await d.r.at(before);
    const from = d.given.length;
    d.sim.refuseSellIf = () => true;
    await d.r.at(at);
    await d.until(() => d.given.length > from && d.idle());
    const t = z(at).getTime();
    for (let i = 1; i <= 8 && d.given.length < from + 2; i++) {
      await d.r.at(new Date(Math.max(d.sim.simMs + 1_000, t + i * 20_000)).toISOString());
      await d.until(d.idle);
    }
    d.sim.refuseSellIf = null;
    for (let i = 1; i <= 8 && (await d.phase(done)) !== "yes"; i++) {
      await d.r.at(new Date(d.sim.simMs + 25_000).toISOString());
      await d.until(d.idle);
    }
    assert.equal(await d.phase(done), "yes", at);
    const mine = d.given.slice(from);
    assert.ok(mine.length >= 2, `${at}: a retry ran`);
    assert.deepEqual(mine.map((x) => x.extraFillWait !== undefined), mine.map((_x, i) => i === 0), at);
    if (at === "16:30:00") {
      d.r.ownerSays("go", new Date(d.sim.simMs + 60_000).toISOString());
      await d.r.at(new Date(d.sim.simMs + 65_000).toISOString());
    }
  }
});

test("the worker: the afternoon load window's close-out: the first try only has the option, its retries keep today's 3 seconds", async () => {
  const d = await workerDay({ afternoon: true });
  await d.r.at("16:30:00");
  await d.until(async () => (await d.phase("middayFlat")) === "yes" && d.idle());
  d.r.ownerSays("load afternoon", "16:40:00");
  await d.r.at("16:40:05");
  await d.r.at("16:40:10");
  await d.buy();
  await d.r.at("17:00:00");
  const from = d.given.length;
  d.sim.refuseSellIf = () => true;
  await d.r.at("17:10:11");
  await d.until(() => d.given.length > from && d.idle());
  for (let i = 0; i < 8 && d.given.length < from + 2; i++) {
    await d.r.at(new Date(d.sim.simMs + 25_000).toISOString());
    await d.until(d.idle);
  }
  d.sim.refuseSellIf = null;
  for (let i = 0; i < 8 && d.sim.positionsCount() > 0; i++) {
    await d.r.at(new Date(d.sim.simMs + 25_000).toISOString());
    await d.until(d.idle);
  }
  assert.equal(d.sim.positionsCount(), 0);
  const mine = d.given.slice(from);
  assert.ok(mine.length >= 2, "a retry ran");
  assert.deepEqual(mine.map((x) => x.extraFillWait?.closeout), mine.map((_x, i) => (i === 0 ? "afternoon load window" : undefined)));
});

test("the worker: the daily loss stop's own check, firing during the regular close-out's extra time, ends it at once", async () => {
  const d = await workerDay({ midday: false });
  d.sim.advanceTo(z("20:50:00").getTime());
  await d.buy((t) => {
    // A last piece at 3.1 s, so the extra time would otherwise run to 4.7 s; the account's equity falls and the worker's next pass comes at 3.2 s.
    d.sim.plan.push({ at: t + 3_100, run: () => d.sim.partialTakeProfitLive(clientOrderIdFor(D, "AAA", 1), 1, 19.94) });
    d.sim.plan.push({ at: t + 3_200, run: () => { (d.sim as any).cash -= 1_000; (d.r.worker as any).lastLossStop = 0; void d.r.worker.tick(); } });
  });
  await d.r.at("20:52:00");
  await d.r.at("20:55:00");
  await d.until(() => d.sim.positionsCount() === 0 && d.idle());
  await d.until(() => d.given.some((o) => o.priority === true));
  const row = d.rows()[0]!;
  assert.equal(row.endedBy, "a sale that goes first");
  assert.ok(row.afterLastMoveMs >= 3_200 && row.afterLastMoveMs <= 3_600, String(row.afterLastMoveMs));
  assert.equal(d.cancelAfterMove(), row.afterLastMoveMs);
  assert.equal(d.sim.oversellAttempts, 0);
});
