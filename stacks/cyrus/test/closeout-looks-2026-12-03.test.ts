// Michael's decision 2 of 2026-12-03 (about 12:30 PM CT; builds/build-c2-log.md, "Michael's decisions on close-out scoring and the close-out's
// checks"): "the close-out stores what each of its checks saw (open orders, free shares, positions, with times), logging only, like
// missing-exit sales." The close-out's sale keeps one account-wide entry per look of its wait for the shares (CloseoutChecks in sells.ts),
// stored in `closeout_result.checks`. Logging only: the requests the sale sends, their order and their simulated times, and what it
// returns, are the same with the record on and off (pinned below), and no other sale records it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Liquidator, SellGate, CLOSEOUT_LOOKS_STORED, CLOSEOUT_LOOK_ITEMS_STORED, type LiquidateOptions } from "../src/sells.ts";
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
  assert.deepEqual(Object.keys(c), ["rounds", "looks", "looksMore", "polls", "pollsMore"]);
  assert.ok(c.rounds >= 1);
  assert.equal(c.looksMore, 0);
  const looks = c.looks as any[];
  for (const l of looks) assert.deepEqual(Object.keys(l).filter((k) => k !== "blind"), ["round", "by", "at", "openMs", "positionsMs", "ok", "positions", "shares", "openSells", "openSellsMore", "notFree", "notFreeMore", "holding"]);
  for (let i = 1; i < looks.length; i++) assert.ok(Date.parse(looks[i - 1].at) <= Date.parse(looks[i].at), "looks in the order they were made");
  const blind = looks.find((l) => l.blind);
  assert.ok(blind && blind.by === "wait" && blind.holding === null && blind.ok, "the look before the plain half second is kept, not acted on");
  assert.ok(blind.openSells.length >= 1 && blind.openSells.every((x: any) => x.status === "pending_cancel"), `it saw the cancels pending: ${JSON.stringify(blind.openSells)}`);
  assert.equal(blind.openMs, READ_MS);
  assert.equal(blind.positionsMs, READ_MS);
  const waits = looks.filter((l) => l.by === "wait" && !l.blind);
  assert.ok(waits.length >= 3, `several looks: ${waits.length}`);
  const sawOpen = waits.filter((l) => l.holding && l.openSells.length > 0);
  const sawFreeOnly = waits.filter((l) => l.holding && l.openSells.length === 0 && l.notFree.length > 0);
  assert.ok(sawOpen.length >= 1, "a look held by the open list");
  assert.ok(sawFreeOnly.length >= 1, "a look held only by the free count");
  assert.deepEqual(sawFreeOnly[0].notFree, [{ symbol: first, qty: 5, qtyAvailable: 3 }]);
  const lastWait = waits.at(-1);
  assert.equal(lastWait.holding, false, "the wait ended on a look that found the shares free");
  assert.deepEqual([lastWait.openSells, lastWait.notFree], [[], []]);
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

test("a look whose reads fail is kept (ok false, holding null), and the sale goes on as before", async () => {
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
  const failed = looks.find((l) => !l.ok);
  assert.ok(failed, `a failed look: ${JSON.stringify(looks)}`);
  assert.deepEqual([failed.by, failed.holding, failed.positions, failed.shares, failed.notFree, failed.positionsMs], ["wait", null, null, null, null, null]);
});

test("bounded: at most CLOSEOUT_LOOKS_STORED looks and polls and CLOSEOUT_LOOK_ITEMS_STORED open sells and positions per look; the rest counted; the stored row stays under 100 KB", async () => {
  const w = world();
  await ensureDay({ store: w.store, broker: w.sim, now: w.now }, D);
  for (let i = 0; i < 30; i++) await hold(w, `Q${String(i).padStart(2, "0")}`, 10, 20 + i, i + 1);
  for (let i = 0; i < 30; i++) w.sim.staleHeld.set(`Q${String(i).padStart(2, "0")}`, 10); // never free: every round waits its full time
  w.sim.cancelMs = 1_600;
  await closeOut(deps(w), D, { closeAt: CLOSE, path: "midday", alert: false, maxRounds: 4, waitForOwnSells: false });
  const r = result(w);
  const c = r.checks;
  assert.equal(c.looks.length, CLOSEOUT_LOOKS_STORED);
  assert.ok(c.looksMore > 0, `looksMore ${c.looksMore}`);
  assert.ok(c.polls.length <= CLOSEOUT_LOOKS_STORED);
  for (const l of c.looks) {
    assert.ok((l.openSells?.length ?? 0) <= CLOSEOUT_LOOK_ITEMS_STORED && (l.notFree?.length ?? 0) <= CLOSEOUT_LOOK_ITEMS_STORED);
  }
  assert.ok(c.looks.some((l: any) => l.notFreeMore === 30 - CLOSEOUT_LOOK_ITEMS_STORED), "the positions beyond the cap are counted");
  assert.ok(c.looks.some((l: any) => l.openSellsMore > 0), "the open sells beyond the cap are counted");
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
