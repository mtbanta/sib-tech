// The trailing stop, round 6: the unanswered wait only for a copy that shows the take-profit whole; a sighting kept only while the next ask is not
// overdue; the wait's stored rows and its one alert; and, checked apart, the case that cannot be told from a healthy bracket (a stop lost alone).
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { UNANSWERED_STARTS_MS, takeWhole } from "../src/trail.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);
const NAMES = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
const stopById = (w: TrailRig, id: string) => w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === id)!;

async function hidden(n: number, trailOn = true) {
  const w = await trailRig({ midday: false, trail: trailOn });
  for (const s of NAMES.slice(0, n)) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of NAMES.slice(0, n)) {
    if (trailOn) await w.prints(s, 101);
    await w.go(6_000, 500);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.go(30_000, 500);
  return w;
}
function outage(w: TrailRig, ms: number, how: "error" | "null" = "error") {
  const until = w.sim.simMs + ms;
  const g = w.sim.getOrderById.bind(w.sim);
  (w.sim as any).getOrderById = async (x: string) => {
    if (w.sim.simMs >= until) return g(x);
    if (how === "error") throw new Error("timeout (test)");
    return null;
  };
  return until;
}
const stopOfEntry = (w: TrailRig, sym: string) => {
  const r = w.sim.replaceLog.find((x) => stopById(w, x.newId)?.symbol === sym);
  return r ? stopById(w, r.newId) : w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!.legs.find((l) => l.type === "stop")!;
};
const end = (w: TrailRig, l: any) => {
  l.status = "canceled";
  l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
};
const acted = (w: TrailRig, sym: string) => [...w.sim.sellLog, ...w.sim.stopLog].find((x) => x.symbol === sym)?.at ?? null;

// ------------------------------------------------ the loss the copy shows: as with trailing off ------------------------------------------------
for (const kind of ["both exits gone", "part filled, the stop gone"] as const) for (const secs of [60, 300]) {
  test(`${kind}, 3 of 6 really lost, the updates down, lookups not answered for ${secs} s: protected as fast as with trailing off, the other three kept`, async () => {
    const run = async (on: boolean) => {
      const w = await hidden(6, on);
      await w.setLive(false);
      outage(w, secs * 1_000);
      await w.go(20_000, 500);
      const t0 = w.sim.simMs;
      for (const s of NAMES.slice(0, 3)) {
        const take = w.sim.orders.find((o) => o.symbol === s && o.side === "buy")!.legs.find((l) => l.type === "limit")!;
        if (kind === "both exits gone") end(w, take);
        else {
          take.filledQty = 3;
          take.status = "partially_filled";
          (w.sim as any).positionsMap.set(s, { qty: 7, avg: 100 });
          (w.sim as any).cash += 303;
        }
        end(w, stopOfEntry(w, s));
      }
      await w.go(40_000, 500);
      for (const s of NAMES.slice(3, 6)) assert.equal(acted(w, s), null, `${s} kept`);
      assert.equal(w.sim.oversellAttempts, 0);
      return NAMES.slice(0, 3).map((s) => acted(w, s)! - t0);
    };
    const on = await run(true);
    const off = await run(false);
    on.forEach((x, i) => assert.ok(x > 0 && x <= Math.max(...off) + 4_000 && x <= 16_000, `${NAMES[i]}: ${on} against ${off}`));
  });
}

test("the stated cost: a part-filled take-profit whose raised stop Alpaca KEPT has that stop replaced in an outage, at the raised price, no oversell (as round 4)", async () => {
  const w = await hidden(1);
  await w.setLive(false);
  outage(w, 120_000);
  await w.go(20_000, 500);
  const take = w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs.find((l) => l.type === "limit")!;
  take.filledQty = 3;
  take.status = "partially_filled";
  (w.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
  (w.sim as any).cash += 303;
  await w.go(30_000, 500);
  assert.deepEqual(w.sim.stopLog.map((x) => [x.qty, x.stopPrice]), [[7, 99.98]]);
  assert.equal(w.sim.oversellAttempts, 0);
});

// (Round 10, Michael's answer 1 of 2026-12-01, about 7:30 PM CT: only a take-profit going or gone counts as a loss; pending_cancel is not yet gone.)
test("takeWhole: nothing sold and the take-profit not going or gone", async () => {
  const w = await hidden(1);
  const o = structuredClone(w.sim.orders.find((x) => x.symbol === "AAA" && x.side === "buy")!);
  const take = o.legs.find((l) => l.type === "limit")!;
  for (const [status, sold, yes] of [["new", 0, true], ["held", 0, true], ["accepted", 0, true], ["partially_filled", 3, false], ["new", 1, false], ["canceled", 0, false], ["filled", 10, false], ["pending_cancel", 0, true], ["expired", 0, false], ["done_for_day", 0, false], ["pending_replace", 0, true], ["replaced", 0, true]] as const) {
    Object.assign(take, { status, filledQty: sold });
    assert.equal(takeWhole(o), yes, `${status} ${sold}`);
  }
  o.legs = o.legs.filter((l) => l !== take);
  assert.equal(takeWhole(o), false);
});

// ------------------------------------------------ an overdue ask keeps nothing ------------------------------------------------
test("one ask not answered, then the asks stand aside (Alpaca's remaining under 100): the sighting stops counting 10 s after the next ask was due, the order sync asks, and a stop lost alone is found", async () => {
  const w = await hidden(1);
  await w.setLive(false);
  const trail: any = w.r.worker.trail;
  const g = w.sim.getOrderById.bind(w.sim);
  let failed = 0;
  (w.sim as any).getOrderById = async (x: string) => {
    if (failed++ === 0) throw new Error("timeout (test)");
    return g(x);
  };
  for (let i = 0; i < 80 && failed === 0; i++) await w.go(500, 500);
  assert.equal(failed, 1);
  const p = trail.byEntry.get([...trail.byEntry.keys()][0]);
  assert.ok(p.askRetryMs > 0);
  const real = trail.d.remaining;
  trail.d.remaining = () => 99;
  end(w, stopOfEntry(w, "AAA"));
  const t0 = w.sim.simMs;
  await w.go(40_000, 500);
  trail.d.remaining = real;
  assert.ok(acted(w, "AAA") !== null && acted(w, "AAA")! - t0 <= 32_000, `${acted(w, "AAA")! - t0} ms`);
  // The moment itself.
  const v = await hidden(1);
  const t: any = v.r.worker.trail;
  const q = t.byEntry.get([...t.byEntry.keys()][0]);
  const copy = (await v.sim.listOrdersPaged("all", "2000-01-01T00:00:00Z")).orders.find((o) => o.symbol === "AAA")!;
  const now = v.sim.simMs;
  Object.assign(q, { checkedAtMs: -Infinity, seenOpenAtMs: now - 300_000, askRetryMs: 20_000, askAfterMs: now - 9_999 });
  const open = () => t.view(copy).legs.some((l: any) => l.id === q.stopId && l.status === "held");
  assert.equal(open(), true);
  q.askAfterMs = now - 10_000;
  assert.equal(open(), false);
  // Nor with a copy that shows a change, though it was sighted so.
  q.askAfterMs = now + 5_000;
  Object.assign(copy.legs.find((l) => l.type === "limit")!, { filledQty: 3, status: "partially_filled" });
  q.sig = t.sigOf(q, copy);
  q.askMs = 9_000;
  assert.equal(open(), false);
  q.seenOpenAtMs = now - 8_000;
  assert.equal(open(), true, "its ordinary time");
});

// ------------------------------------------------ the case that cannot be told apart ------------------------------------------------
test("a stop lost ALONE (the take-profit whole), the list hiding it, lookups not answered, the updates down: not found while it lasts, found within 36 s of the first answer (the asks) or 71 s (not tracked), over many moments; with trailing off within 15 s", async () => {
  let worst = 0;
  for (let k = 0; k < 12; k++) {
    const w = await hidden(1);
    await w.go(k * 1_700, 500);
    await w.setLive(false);
    const until = outage(w, 15_000 + k * 4_000, k % 2 === 0 ? "error" : "null");
    await w.go(3_000 + k * 500, 500);
    end(w, stopOfEntry(w, "AAA"));
    await w.go(until - w.sim.simMs - 500, 500);
    await w.go(40_000, 500);
    const at = acted(w, "AAA");
    assert.ok(at !== null && at - until <= 36_000, `${k}: ${at === null ? "never" : at - until}`);
    worst = Math.max(worst, at - until);
  }
  assert.ok(worst > 0);
  const off = await hidden(1, false);
  await off.setLive(false);
  end(off, stopOfEntry(off, "AAA"));
  const t0 = off.sim.simMs;
  await off.go(20_000, 500);
  assert.ok(acted(off, "AAA")! - t0 <= 15_000);
  // Not tracked (restarted inside the outage).
  const w = await hidden(1);
  (w.r.worker as any).stop();
  const until = outage(w, 60_000);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  await v.setLive(false);
  await v.go(20_000, 500);
  end(v, stopOfEntry(v, "AAA"));
  await v.go(until + 71_000 - v.sim.simMs, 500);
  assert.ok(acted(v, "AAA") !== null && acted(v, "AAA")! > until - 1);
});

// ------------------------------------------------ the records and the one alert ------------------------------------------------
test("the wait's rows: one when it starts (entry, symbol, kind, since, what Alpaca said), one when it ends (milliseconds, how), for the asks and for the order sync's own lookup; each failed or empty ask and lookup stored with which it was; a wait that never began has none", async () => {
  assert.ok(STORED_INFO_EVENTS.has("stop_unanswered_wait") && STORED_INFO_EVENTS.has("stop_unanswered_wait_ended"));
  for (const how of ["error", "null"] as const) {
    const said = how === "error" ? "error/timeout" : "no such order";
    const w = await hidden(1);
    const id = [...(w.r.worker.trail as any).byEntry.keys()][0] as string;
    const seen = () => new Date((w.r.worker.trail as any).byEntry.get(id).seenOpenAtMs).toISOString();
    const until = outage(w, 70_000, how);
    await w.go(until - w.sim.simMs, 500);
    const [row, ...more] = w.rows("stop_unanswered_wait");
    assert.equal(more.length, 0);
    assert.deepEqual([row.entry, row.symbol, row.kind, row.since, row.said], [id, "AAA", "ask", seen(), said]);
    const asks = w.rows("stop_raise_lookup_failed");
    assert.ok(asks.length >= 3 && asks.every((r) => r.said === said && r.entry === id && typeof r.orderId === "string"));
    assert.equal(w.rows("stop_unanswered_wait_ended").length, 0);
    await w.go(30_000, 500);
    const [done] = w.rows("stop_unanswered_wait_ended");
    assert.deepEqual([done.entry, done.symbol, done.how, done.alerted], [id, "AAA", "answered: its stop is held (lookup)", false]);
    assert.ok(done.ms > 30_000 && done.ms < 80_000, `${done.ms}`);
    assert.deepEqual(w.alerts(), []);
    // Short: no wait, no row but the failed ask's.
    const v = await hidden(1);
    outage(v, 6_000, how);
    await v.go(60_000, 500);
    assert.equal(v.rows("stop_unanswered_wait").length, 0);
    // The order sync's own lookup (not tracked).
    const u = await hidden(1);
    (u.r.worker as any).stop();
    outage(u, 40_000, how);
    const x = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
    await x.go(30_000, 500);
    const [r] = x.rows("stop_unanswered_wait");
    assert.deepEqual([r.entry, r.kind, r.said], [id, "bare", said]);
    const told = x.rows("stop_raise_checked").filter((y) => y.unanswered);
    assert.ok(told.length >= 2 && told.every((y) => y.said === said && y.status === "not known"));
    const bare = x.rows("bare_remainder");
    assert.equal(bare[0]!.waiting, undefined, "the first look came before the wait");
    assert.ok(bare.slice(2).every((y) => y.waiting === true));
    await x.go(60_000, 500);
    assert.equal(x.rows("stop_unanswered_wait_ended")[0].how, "answered: its stop is held (sale lookup)");
    assert.equal(x.rows("bare_remainder").at(-1)!.waiting, true);
  }
});

test("how a wait ends: a live update, a copy that shows the loss, the position gone, the day ended, no answer for the other value's 70 s, answered and not told", async () => {
  const start = async () => {
    const w = await hidden(1);
    const id = [...(w.r.worker.trail as any).byEntry.keys()][0] as string;
    outage(w, 600_000);
    await w.go(50_000, 500);
    assert.equal(w.rows("stop_unanswered_wait").length, 1);
    return { w, id, trail: w.r.worker.trail as any };
  };
  const how = (w: TrailRig) => w.rows("stop_unanswered_wait_ended").map((r) => r.how);
  const a = await start();
  a.w.sim.partialTakeProfitLive(a.id, 3, 120);
  await settle();
  await a.w.go(2_000, 500);
  assert.equal(how(a.w).length, 1);
  assert.match(how(a.w)[0], /a live update told/);
  const b = await start();
  await b.w.setLive(false);
  end(b.w, b.w.entry(b.id).legs.find((l) => l.type === "limit")!);
  end(b.w, stopOfEntry(b.w, "AAA"));
  await b.w.go(15_000, 500);
  assert.deepEqual(how(b.w), ["its copy shows the loss"]);
  const c = await start();
  await c.w.store.updateOrder(c.id, { closedAt: new Date(c.w.sim.simMs).toISOString() });
  await c.w.hold("ZZZ", 1, 100);
  await c.w.go(15_000, 500);
  assert.deepEqual(how(c.w), ["the position is gone"]);
  const d = await start();
  const day = d.trail.d.day();
  d.trail.d.day = () => ({ ...day, tradeDate: "2026-11-03" });
  d.trail.checkWaits(d.w.sim.simMs);
  assert.deepEqual(how(d.w), ["the day ended"]);
  const was = UNANSWERED_STARTS_MS.ms;
  try {
    const e = await start();
    UNANSWERED_STARTS_MS.ms = 70_000;
    await e.w.go(60_000, 500);
    assert.deepEqual(how(e.w), ["no answer for 70 s"]);
  } finally {
    UNANSWERED_STARTS_MS.ms = was;
  }
  const f = await start();
  f.trail.waitEnded("nobody", "x");
  assert.equal(how(f.w).length, 0);
  const first = f.w.sim.replaceLog[0]!.id;
  const list = f.w.sim.listOrdersPaged.bind(f.w.sim);
  void first;
  void list;
  f.w.sim.onOrderEvent!("canceled", { ...structuredClone(stopOfEntry(f.w, "AAA")), status: "canceled", canceledAt: new Date(f.w.sim.simMs).toISOString() }, f.w.sim.simMs);
  await settle();
  assert.deepEqual(how(f.w), ["a live update told"]);
});

test("the one alert of a wait: at 5 minutes, mentioning Michael, never saying the position has no stop; one line when it ends; none for a wait that ended before; a second wait has its own; no request of its own and no other alert changed", async () => {
  const w = await hidden(2);
  const posts = () => w.r.bot.posts.filter((p) => p.channel === "alerts");
  const n0 = posts().length;
  const until = outage(w, 400_000);
  await w.go(300_000, 1_000);
  const starts = w.rows("stop_unanswered_wait");
  assert.equal(starts.length, 2);
  assert.equal(posts().length, n0, "not yet");
  await w.go(60_000, 1_000);
  const got = posts().slice(n0);
  assert.equal(got.length, 2, "one a position");
  for (const [i, s] of ["AAA", "BBB"].entries()) {
    const p = got.find((x) => x.text.includes(s))!;
    assert.ok(p.mention === true, `${i}`);
    assert.match(p.text, new RegExp(`^\\*\\*Michael: I can't confirm a protective stop for ${s}: Alpaca's lookups do not tell whether it has one\\*\\* \\(for 5 minutes; last confirmed or first asked at \\d+:\\d\\d [AP]M CT\\)\\. I do not act on that alone, and I keep asking\\. Please check ${s} in Alpaca's dashboard\\. I will post again when it ends\\.`));
    assert.ok(!/no stop|without a stop|unprotected|has lost/.test(p.text));
  }
  await w.go(until - w.sim.simMs + 60_000, 1_000);
  const after = posts().slice(n0 + 2);
  assert.equal(after.length, 2);
  for (const p of after) {
    assert.match(p.text, /^(AAA|BBB): I no longer wait for Alpaca's answer about its protective stop \(\d+ minutes\): Alpaca answered that its stop is in place\./);
    assert.ok(!p.mention);
  }
  await w.go(60_000, 1_000);
  assert.equal(posts().length, n0 + 4, "nothing more");
  assert.equal(w.rows("stop_unanswered_wait_ended").every((r) => r.alerted === true), true);
  // A second wait: its own row; ended before 5 minutes: no alert.
  outage(w, 120_000);
  await w.go(200_000, 1_000);
  assert.equal(w.rows("stop_unanswered_wait").length, 4);
  assert.equal(posts().length, n0 + 4);
  assert.equal(w.sim.sellLog.length + w.sim.stopLog.length, 0);
});

test("a wait is not an unprotected position: not among those the sync found unprotected, no protect-first mark, none of the protection waits that hold raises back; and the records of waits are bounded", async () => {
  const w = await hidden(1);
  (w.r.worker as any).stop();
  outage(w, 600_000);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  const k: any = v.r.worker;
  const marks: string[] = [];
  let unmarked = 0;
  const un = k.protectFirst.protectedNow.bind(k.protectFirst);
  k.protectFirst.protectedNow = (x: string) => (unmarked++, un(x));
  const mark = k.protectFirst.mark.bind(k.protectFirst);
  k.protectFirst.mark = (id: string, s: string, why: string) => (marks.push(why), mark(id, s, why));
  await v.go(30_000, 500);
  const id = v.rows("stop_unanswered_wait")[0].entry as string;
  assert.equal(k.protectFirst.marks.size, 0);
  assert.ok(unmarked >= 1, "the mark of the first look is taken back");
  marks.length = 0;
  await v.go(60_000, 500);
  assert.deepEqual(marks, []);
  assert.equal(k.loop.pendingWakes().size, 0);
  assert.equal(k.trail.waiting(id), true);
  for (let i = 0; i < 2_100; i++) k.trail.waitStarted(`e${i}`, "ZZZ", "ask", 0, "x");
  assert.ok(k.trail.waits.size <= 2_000);
  for (let i = 0; i < 2_100; i++) k.syncMemory.stopUnanswered.set(`u${i}`, { sinceMs: 0, nextMs: 0, delayMs: 0 });
  k.syncMemory.stopUnanswered.delete(id);
  k.trail.waits.delete(id);
  const take = v.entry(id);
  void take;
  const store = v.store;
  const active = store.listOrders.bind(store);
  void active;
  await k.syncMemory.stopUnanswered; // (kept until the next sync drops what is not open)
  await v.go(11_000, 500);
  assert.ok(k.syncMemory.stopUnanswered.size <= 1);
});

test("the sale's record of unanswered entries is bounded at 2,000; the oldest goes", async () => {
  const w = await hidden(1);
  (w.r.worker as any).stop();
  outage(w, 600_000);
  const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
  const mem = (v.r.worker as any).syncMemory;
  const id = v.rows("stop_unanswered_wait")[0]?.entry ?? "";
  mem.stopUnanswered.clear();
  // (Filled inside the sync's own turn: the entry's lookup is what adds the 2,001st.)
  const find = v.sim.findOrderByClientId.bind(v.sim);
  let most = 0;
  (v.sim as any).findOrderByClientId = async (x: string) => {
    for (let i = 0; i < 2_000; i++) mem.stopUnanswered.set(`u${i}`, { sinceMs: 0, nextMs: 0, delayMs: 0 });
    const set = mem.stopUnanswered.set.bind(mem.stopUnanswered);
    mem.stopUnanswered.set = (k: string, y: unknown) => {
      const r = set(k, y);
      setImmediate(() => (most = Math.max(most, mem.stopUnanswered.size)));
      return r;
    };
    return find(x);
  };
  await v.go(12_000, 500);
  assert.ok(most > 0 && most <= 2_000, `${most}`);
  void id;
});

test("a successor Alpaca's record names that was one of our own raises taken for refused: its own price and client id are used", async () => {
  const w = await trailRig({ midday: false });
  const id = await w.hold("AAA", 10, 100);
  await w.go(11_000);
  const trail: any = w.r.worker.trail;
  const p = trail.byEntry.get(id);
  const stop = structuredClone(w.stopOf(id));
  p.doubted.set("d1", { stop: 100.4, clientId: "cyrus-t-x" });
  trail.learn({ ...stop, status: "replaced", replacedBy: "d1" }, "lookup", w.sim.simMs);
  assert.deepEqual([p.stopId, p.stopPrice, p.stopClientId, p.doubted.size], ["d1", 100.4, "cyrus-t-x", 0]);
  assert.deepEqual(w.rows("stop_raise_late").map((r) => [r.newId, r.clientId, r.stopPrice, r.oldStop]), [["d1", "cyrus-t-x", 100.4, 99]]);
});
void D;

test("told by a live update, an entry not tracked: its wait ends with that; a loss the copy shows is marked as ever; a lookup not answered is stored also when the copy told otherwise", async () => {
  for (const [how, want] of [["stop", "a live update told that its stop was cancelled"], ["both", "a live update told that its exits were cancelled"]] as const) {
    const w = await hidden(1);
    (w.r.worker as any).stop();
    outage(w, 600_000);
    const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
    await v.go(30_000, 500);
    assert.equal(v.rows("stop_unanswered_wait").length, 1);
    const marks: string[] = [];
    const k: any = v.r.worker;
    const mark = k.protectFirst.mark.bind(k.protectFirst);
    k.protectFirst.mark = (id: string, s: string, why: string) => (marks.push(why), mark(id, s, why));
    const take = v.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!.legs.find((l) => l.type === "limit")!;
    const stop = stopOfEntry(v, "AAA");
    if (how === "stop") {
      Object.assign(take, { filledQty: 3, status: "partially_filled" });
      (v.sim as any).positionsMap.set("AAA", { qty: 7, avg: 100 });
      (v.sim as any).cash += 360;
      v.sim.onOrderEvent!("partial_fill", structuredClone(take), v.sim.simMs);
    } else {
      end(v, take);
      v.sim.onOrderEvent!("canceled", structuredClone(take), v.sim.simMs);
    }
    end(v, stop);
    v.sim.onOrderEvent!("canceled", structuredClone(stop), v.sim.simMs);
    await settle();
    await v.go(8_000, 500);
    assert.deepEqual(v.rows("stop_unanswered_wait_ended").map((r) => r.how), [want]);
    assert.ok(acted(v, "AAA") !== null);
    assert.ok(marks.length >= 1, "marked");
    assert.ok([...v.rows("unprotected_position"), ...(how === "stop" ? v.rows("bare_remainder").slice(-1) : [])].every((r) => r.waiting === undefined));
  }
  const w = await hidden(1);
  await w.setLive(false);
  outage(w, 600_000);
  const e = w.sim.orders.find((o) => o.symbol === "AAA" && o.side === "buy")!;
  for (const l of [...e.legs, ...(w.sim as any).replacedOrders]) if (l.status === "replaced") l.status = "canceled";
  const list = w.sim.listOrdersPaged.bind(w.sim);
  const bend = (o: any) => {
    if (o?.symbol === "AAA" && o.side === "buy") for (const l of o.legs) if (l.status === "replaced") l.status = "canceled";
    return o;
  };
  (w.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
    const r = await list(a, b, c);
    r.orders.forEach(bend);
    return r;
  };
  const find = w.sim.findOrderByClientId.bind(w.sim);
  (w.sim as any).findOrderByClientId = async (x: string) => bend(await find(x));
  const p = (w.r.worker.trail as any).byEntry.values().next().value;
  (w.r.worker.trail as any).d.remaining = () => 99; // (the asks stand aside: the order sync asks)
  Object.assign(p, { seenOpenAtMs: w.sim.simMs - 100_000, askAfterMs: 0 });
  await w.go(12_000, 500);
  const row = w.rows("stop_raise_checked").find((r) => r.status === "told otherwise");
  assert.deepEqual([row?.unanswered, row?.said], [true, "error/timeout"]);
});
