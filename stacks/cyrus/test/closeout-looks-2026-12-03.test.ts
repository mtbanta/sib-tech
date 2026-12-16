// Michael's decision 2 of 2026-12-03 (about 12:30 PM CT; builds/build-c2-log.md, "Michael's decisions on close-out scoring and the close-out's
// checks"): "the close-out stores what each of its checks saw (open orders, free shares, positions, with times), logging only, like
// missing-exit sales." The close-out's sale keeps one account-wide entry per look of its wait for the shares (CloseoutChecks in sells.ts),
// stored in `closeout_result.checks`. Logging only: the requests the sale sends, their order and their simulated times, and what it
// returns, are the same with the record on and off (pinned below), and no other sale records it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate, CLOSEOUT_LOOKS_FIRST, CLOSEOUT_LOOKS_LAST, CLOSEOUT_POLLS_STORED, CLOSEOUT_LOOK_ITEMS_STORED, type LiquidateOptions } from "../src/sells.ts";
import { closeOut } from "../src/closeout.ts";
import { MemoryStore } from "../src/store.ts";
import { ensureDay } from "../src/morning.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const CLOSE = new Date(Date.UTC(2026, 10, 2, 21, 0));
const READ_MS = 70;

function world() {
  const sim = new SimBroker(CLOSE.getTime() - 15 * 60_000);
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const say = async () => true;
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const liquidator = new Liquidator({ broker: sim, gate, now: () => new Date(sim.simMs), sleep: sim.sleep, log });
  const store = new MemoryStore();
  const now = () => new Date(sim.simMs);
  // Every broker call, with its simulated time from the start of the recording; reads take READ_MS.
  const calls: string[] = [];
  let t0 = 0;
  let recording = false;
  const wrap = (name: string, readMs: number, detail?: (...a: any[]) => string) => {
    const f = (sim as any)[name].bind(sim);
    (sim as any)[name] = async (...a: any[]) => {
      if (recording) calls.push(`${name}${detail ? `(${detail(...a)})` : ""}@${sim.simMs - t0}`);
      if (readMs > 0) sim.advance(readMs);
      return f(...a);
    };
  };
  wrap("listOrdersPaged", READ_MS, (s: string) => s);
  wrap("listPositions", READ_MS);
  wrap("getClock", READ_MS);
  wrap("getOrderById", READ_MS);
  wrap("cancelOrder", 0);
  wrap("cancelAllOrders", 0);
  wrap("submitSell", 0, (s: { symbol: string; qty: number }) => `${s.symbol} ${s.qty}`);
  const start = () => {
    t0 = sim.simMs;
    recording = true;
  };
  return { sim, events, say, liquidator, store, now, calls, start };
}
type World = ReturnType<typeof world>;

async function hold(w: World, symbol: string, qty: number, price: number, n: number) {
  const id = clientOrderIdFor(D, symbol, n);
  await w.sim.submitEntry({ symbol, qty, stopPrice: price - 0.13, takeProfitPrice: price + 0.08, referencePrice: price, clientOrderId: id });
  w.sim.fillEntry(id, price);
  return id;
}
const result = (w: World) => w.store.events.filter((e) => e.event === "closeout_result").at(-1)!.data as any;
const deps = (w: World) => ({ broker: w.sim, liquidator: w.liquidator, store: w.store, now: w.now, say: w.say as any, sleep: w.sim.sleep });

// Thursday 2026-12-03's shape: cancels that Alpaca's open list keeps showing past the blind half second (here 1.6 s of simulated time),
// and one symbol whose free count lags after its orders are gone (cleared 2.5 s into the sale).
async function lagging(w: World, n = 3) {
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  for (let i = 0; i < n; i++) await hold(w, `S${String.fromCharCode(65 + (i % 26))}${i >= 26 ? i : ""}`, 5 + i, 20 + i, i + 1);
  w.sim.cancelMs = 1_600;
  const first = [...w.sim.prices.keys()][0]!;
  w.sim.staleHeld.set(first, 2);
  // Cleared by simulated time, checked at each positions read (the liquidator was built with the simulator's own sleep).
  const clearAt = w.sim.simMs + 2_500;
  const positions = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => {
    if (w.sim.simMs >= clearAt) w.sim.staleHeld.delete(first);
    return positions();
  };
  return first;
}

async function run(record: boolean) {
  const w = world();
  await lagging(w);
  w.start();
  const o: LiquidateOptions = { reason: "close-out", tradeDate: D, ...(record ? { recordCloseoutLooks: true } : {}) };
  const res = await w.liquidator.flatten(o);
  return { w, res };
}

test("logging only: the same lagging close-out sends the same requests, in the same order, at the same simulated times, with the record on and off, and returns the same result", async () => {
  const off = await run(false);
  const on = await run(true);
  assert.ok(off.w.calls.length > 8, `a real sale was made: ${off.w.calls.length} calls`);
  assert.deepEqual(on.w.calls, off.w.calls);
  const { closeoutChecks, ...rest } = on.res;
  assert.ok(closeoutChecks, "the record is there with the option");
  assert.equal(off.res.closeoutChecks, undefined, "and absent without it");
  assert.deepEqual(rest, off.res);
  assert.equal(on.w.sim.simMs, off.w.sim.simMs, "the sale ends at the same simulated time");
  assert.deepEqual(on.w.events, off.w.events, "the same run-log rows");
});

test("the close-out stores closeout_result.checks: a blind look, looks that saw the open sells (pending_cancel) then the free-count lag, then a look that found the shares free, the step read, and the polls, in order, with times", async () => {
  const w = world();
  const first = await lagging(w);
  const res = await closeOut(deps(w), D, { closeAt: CLOSE, path: "close-out", timing: { dueAt: null, triggeredAt: w.now().toISOString() } });
  assert.equal(res.flat, true);
  const c = result(w).checks;
  assert.ok(c, "closeout_result carries checks");
  assert.deepEqual(Object.keys(c), ["rounds", "looks", "lastLooks", "looksMore", "polls", "pollsMore"]);
  assert.deepEqual(c.lastLooks, [], "a short close-out fits in the first looks");
  assert.ok(c.rounds >= 1);
  assert.equal(c.looksMore, 0);
  const looks = c.looks as any[];
  // Paging fix part 2, option B (Michael's decision 2 of 2026-12-15): a look that did not read the open list carries `notRead` ("open list not
  // read"), and the skipped look before the plain half second `positionsNotRead` too, after `blind`; the other keys are as before.
  for (const l of looks) assert.deepEqual(Object.keys(l).filter((k) => !["blind", "notRead", "positionsNotRead"].includes(k)), ["round", "by", "at", "openMs", "positionsMs", "ok", "positions", "shares", "openSells", "openSellsMore", "notFree", "notFreeMore", "heldBy", "timedOut", "holding"]);
  for (let i = 1; i < looks.length; i++) assert.ok(Date.parse(looks[i - 1].at) <= Date.parse(looks[i].at), "looks in the order they were made");
  const blind = looks.find((l) => l.blind);
  assert.ok(blind && blind.by === "wait" && blind.holding === null && blind.ok, "the look before the plain half second is kept in the record, not acted on");
  // Option B (decision 2 of 2026-12-15): that look is no longer made; the record says so honestly and shows no list (before: it read the open
  // list, which showed the cancels pending, and the positions, each READ_MS).
  assert.deepEqual([blind.notRead, blind.positionsNotRead, blind.openSells, blind.openMs, blind.positionsMs, blind.positions, blind.notFree], ["open list not read", true, null, null, null, null, null], "the skipped look: open list not read, nothing read");
  const waits = looks.filter((l) => l.by === "wait" && !l.blind);
  assert.ok(waits.length >= 3, `several looks: ${waits.length}`);
  const sawOpen = waits.filter((l) => l.holding && l.openSells !== null && l.openSells.length > 0);
  // Option A1 (the same decision): a poll look whose positions read shows the free count below the shares held does not read the open list
  // (before: it read it and stored it empty, `heldBy.openList` false). It is recorded "open list not read", `openSells` and `heldBy.openList` null.
  const sawFreeOnly = waits.filter((l) => l.holding && l.notRead === "open list not read" && l.notFree.length > 0);
  assert.ok(sawOpen.length >= 1, "a look held by the open list");
  assert.ok(sawFreeOnly.length >= 1, "a look held only by the free count (the open list not read)");
  assert.deepEqual(sawOpen[0].heldBy.openList, true);
  assert.deepEqual(sawFreeOnly[0].heldBy, { openList: null, freeCount: true });
  assert.deepEqual([sawFreeOnly[0].openSells, sawFreeOnly[0].openMs], [null, null]);
  for (const l of waits) assert.equal(l.holding, (l.heldBy.openList ?? false) || l.heldBy.freeCount, "holding is the two halves' or, before the time runs out");
  // Option A1: the free count also holds while the exits are still pending cancel, so the skipped looks start then (every free count 0); the
  // free-count lag (only the first symbol, 3 of 5 free) is the last skipped look (before: the first look held only by the free count).
  assert.deepEqual(sawFreeOnly.at(-1).notFree, [{ symbol: first, qty: 5, qtyAvailable: 3 }]);
  const lastWait = waits.at(-1);
  assert.equal(lastWait.holding, false, "the wait ended on a look that found the shares free");
  assert.deepEqual([lastWait.openSells, lastWait.notFree, lastWait.heldBy, lastWait.timedOut], [[], [], { openList: false, freeCount: false }, false], "found the shares free: both halves false, not timed out");
  assert.ok(waits.every((l) => l.timedOut === false), "no look reached the limit");
  assert.equal(blind.timedOut, null);
  assert.equal(lastWait.positions, 3);
  assert.equal(lastWait.shares, 5 + 6 + 7);
  for (const x of sawOpen[0].openSells) {
    assert.equal(x.id.length, 8, "the first 8 characters of the id");
    assert.deepEqual(Object.keys(x), ["id", "symbol", "type", "status", "qty", "filledQty"]);
  }
  const step = looks.find((l) => l.by === "step");
  assert.ok(step && step.openMs === null && step.positionsMs === READ_MS && step.holding === null, "the step's positions read, beside the wait's last open orders");
  assert.ok(Date.parse(step.at) > Date.parse(lastWait.at));
  assert.ok(c.polls.length >= 2 && c.polls.every((p: any) => p.askedMs > 0 && p.ms >= 0 && p.round >= 1));
  assert.deepEqual(c.polls.slice(0, 3).map((p: any) => p.askedMs), [250, 400, 600].slice(0, Math.min(3, c.polls.length)));
  // The other fields of the row are as before (the record is one key more).
  const r = result(w);
  assert.deepEqual(Object.keys(r), ["path", "flat", "remaining", "sold", "goneWithoutOwnSale", "errors", "waitedMs", "steps", "timing", "checks"]);
});

test("a look whose reads fail is kept (ok false, holding null, timedOut null), and the close-out still ends flat", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  await hold(w, "AAA", 10, 20, 1);
  const positions = w.sim.listPositions.bind(w.sim);
  let n = 0;
  w.sim.listPositions = async () => {
    n++;
    if (n === 2) throw new Error("positions read failed (test)");
    return positions();
  };
  await closeOut(deps(w), D, { closeAt: CLOSE, path: "close-out", timing: { dueAt: null, triggeredAt: w.now().toISOString() } });
  const looks = result(w).checks.looks as any[];
  assert.equal(result(w).flat, true, "the close-out still ends flat");
  const failed = looks.find((l) => !l.ok);
  assert.equal(failed?.timedOut, null);
  assert.ok(failed, `a failed look: ${JSON.stringify(looks)}`);
  assert.deepEqual([failed.by, failed.holding, failed.positions, failed.shares, failed.notFree, failed.positionsMs, failed.heldBy.freeCount], ["wait", null, null, null, null, null, null]);
});

test("bounded: the first CLOSEOUT_LOOKS_FIRST looks and the last CLOSEOUT_LOOKS_LAST, those between counted; at most CLOSEOUT_POLLS_STORED polls and CLOSEOUT_LOOK_ITEMS_STORED open sells and positions per look, the rest counted; the stored row stays under 100 KB", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  for (let i = 0; i < 30; i++) await hold(w, `Q${String(i).padStart(2, "0")}`, 10, 20 + i, i + 1);
  for (let i = 0; i < 30; i++) w.sim.staleHeld.set(`Q${String(i).padStart(2, "0")}`, 10); // never free: every round waits its full time
  w.sim.cancelMs = 1_600;
  await closeOut(deps(w), D, { closeAt: CLOSE, path: "midday", alert: false, maxRounds: 4, waitForOwnSells: false });
  const r = result(w);
  const c = r.checks;
  assert.equal(c.looks.length, CLOSEOUT_LOOKS_FIRST);
  assert.equal(c.lastLooks.length, CLOSEOUT_LOOKS_LAST);
  assert.ok(c.looksMore > 0, `looksMore ${c.looksMore}`);
  assert.equal(c.looks[0].round, 1, "the start is kept");
  assert.equal(c.lastLooks.at(-1).round, c.rounds, "and the last round's end");
  assert.equal(c.lastLooks.at(-1).by, "step");
  assert.ok(c.polls.length <= CLOSEOUT_POLLS_STORED);
  for (const l of [...c.looks, ...c.lastLooks]) {
    assert.ok((l.openSells?.length ?? 0) <= CLOSEOUT_LOOK_ITEMS_STORED && (l.notFree?.length ?? 0) <= CLOSEOUT_LOOK_ITEMS_STORED);
  }
  assert.ok(c.looks.some((l: any) => l.notFreeMore === 30 - CLOSEOUT_LOOK_ITEMS_STORED), "the positions beyond the cap are counted");
  assert.ok(c.looks.some((l: any) => l.openSellsMore > 0), "the open sells beyond the cap are counted");
  const timedOut = [...c.looks, ...c.lastLooks].filter((l: any) => l.by === "wait" && !l.blind && l.holding === false);
  assert.ok(timedOut.length >= 1 && timedOut.every((l: any) => l.heldBy.freeCount === true && l.timedOut === true), "a wait that ran out its time ends on holding false, timedOut true, with a half still true");
  const bytes = Buffer.byteLength(JSON.stringify(r));
  assert.ok(bytes < 100_000, `stored row ${bytes} bytes`);
});

test("only the close-out records it: a sale without the option (flatten, the loss stop) and one position's own sale carry no closeoutChecks", async () => {
  const w = world();
  await lagging(w, 2);
  const res = await w.liquidator.flatten({ reason: "flatten", tradeDate: D });
  assert.equal(res.closeoutChecks, undefined);
  const w2 = world();
  await ensureDay({ store: w2.store, broker: w2.sim, now: w2.now }, D);
  await hold(w2, "AAA", 10, 20, 1);
  const own = await w2.liquidator.flatten({ reason: "missing exits", tradeDate: D, only: ["AAA"], ownEntryOnly: { maxQty: { AAA: 10 } }, recordCloseoutLooks: true });
  assert.equal(own.closeoutChecks, undefined, "never in one position's own sale, even if asked");
});

test("group 2, round 1: openSells and heldBy follow the wait's own symbols: a retry for some symbols does not list another symbol's resting exits, and an unfilled entry's pending cancel (no position) is not listed", async () => {
  // (a) A retry for AAA only (the mid-day close-out's retries pass onlySymbols): BBB's exits rest on, untouched.
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  await hold(w, "AAA", 10, 20, 1);
  await hold(w, "BBB", 5, 30, 2);
  w.sim.staleHeld.set("AAA", 3);
  const clearAt = w.sim.simMs + 2_000;
  const positions = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => {
    if (w.sim.simMs >= clearAt) w.sim.staleHeld.delete("AAA");
    return positions();
  };
  await closeOut(deps(w), D, { closeAt: CLOSE, path: "retry", onlySymbols: ["AAA"], maxRounds: 1, waitForOwnSells: false, alert: false });
  const looks = [...result(w).checks.looks, ...result(w).checks.lastLooks] as any[];
  const waits = looks.filter((l) => l.by === "wait" && l.ok);
  assert.ok(waits.length >= 2);
  for (const l of looks) if (l.openSells) assert.ok(l.openSells.every((x: any) => x.symbol === "AAA"), `only AAA listed: ${JSON.stringify(l.openSells)}`);
  const held = waits.filter((l) => l.holding);
  // Option A1 (Michael's decision 2 of 2026-12-15): a poll look held by the free count no longer reads the open list; it is recorded "open list
  // not read" with `heldBy.openList` null (before: read, and false). A look that read it still shows false.
  assert.ok(held.length >= 1 && held.every((l) => l.heldBy.freeCount === true && (l.heldBy.openList === false || (l.heldBy.openList === null && l.notRead === "open list not read"))), "held by AAA's free count only");
  assert.ok(w.sim.orders.some((o) => o.symbol === "BBB" && o.legs.some((x) => x.status === "new" || x.status === "held")), "BBB's exits still rest at Alpaca");

  // (b) The whole account: an unfilled entry (ZZZ, no position) whose cancel stays pending; AAA held only by its free count.
  const w2 = world();
  await ensureDay({ store: w2.store, broker: w2.sim, now: w2.now }, D);
  await hold(w2, "AAA", 10, 20, 1);
  await w2.sim.submitEntry({ symbol: "ZZZ", qty: 1, stopPrice: 9.87, takeProfitPrice: 10.08, referencePrice: 10, clientOrderId: clientOrderIdFor(D, "ZZZ", 9) });
  w2.sim.cancelMs = 3_000;
  w2.sim.staleHeld.set("AAA", 3);
  const clear2 = w2.sim.simMs + 2_000;
  const positions2 = w2.sim.listPositions.bind(w2.sim);
  w2.sim.listPositions = async () => {
    if (w2.sim.simMs >= clear2) w2.sim.staleHeld.delete("AAA");
    return positions2();
  };
  await closeOut(deps(w2), D, { closeAt: CLOSE, path: "close-out", waitForOwnSells: false, alert: false });
  const looks2 = [...result(w2).checks.looks, ...result(w2).checks.lastLooks] as any[];
  for (const l of looks2) if (l.openSells) assert.ok(!l.openSells.some((x: any) => x.symbol === "ZZZ"), `ZZZ not listed: ${JSON.stringify(l.openSells)}`);
  const held2 = looks2.filter((l) => l.by === "wait" && l.holding === true);
  assert.ok(held2.length >= 1);
  assert.ok(held2.at(-1).heldBy.freeCount === true, "the last holding look was held by the free count");
});

test("group 2, round 2: the shares can come free on the look that reaches the time limit: that look stores holding false, both halves false and timedOut true, and reads as found free", async () => {
  // First pass: never free, to find when the look that reaches the limit is asked (simulated reads take time, so it is not 6 s in).
  const probe = async (clearAtMs: number | null) => {
    const w = world();
    await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
    await hold(w, "AAA", 10, 20, 1);
    w.sim.staleHeld.set("AAA", 3);
    const start = w.sim.simMs;
    const positions = w.sim.listPositions.bind(w.sim);
    w.sim.listPositions = async () => {
      if (clearAtMs !== null && w.sim.simMs - start >= clearAtMs) w.sim.staleHeld.delete("AAA");
      return positions();
    };
    await closeOut(deps(w), D, { closeAt: CLOSE, path: "close-out", maxRounds: 1, waitForOwnSells: false, alert: false });
    return { w, start, looks: [...result(w).checks.looks, ...result(w).checks.lastLooks] as any[] };
  };
  const first = await probe(null);
  const limitLook = first.looks.find((l) => l.by === "wait" && l.timedOut === true);
  assert.ok(limitLook && limitLook.holding === false && limitLook.heldBy.freeCount === true, "never free: the wait ran out its time");
  // The open orders are read first, then the positions: clear just before that look's positions read.
  const clearAt = Date.parse(limitLook.at) - first.start + limitLook.openMs;
  const { w, looks } = await probe(clearAt);
  const end = looks.find((l) => l.by === "wait" && l.holding === false);
  assert.ok(end, `a look ended the wait: ${JSON.stringify(looks.map((l) => [l.by, l.holding, l.timedOut]))}`);
  assert.equal(end.at, limitLook.at, "the same look");
  assert.deepEqual([end.heldBy, end.timedOut, end.notFree, end.openSells], [{ openList: false, freeCount: false }, true, [], []], "found free on the look that reached the limit");
  assert.ok(looks.filter((l) => l.by === "wait" && l.holding === true).every((l) => l.heldBy.freeCount === true), "held by the free count until then");
  assert.ok(result(w).steps.sells.some((x: any) => x.symbol === "AAA" && x.qty === 10), "and the sale sold all 10 shares at once");
});
