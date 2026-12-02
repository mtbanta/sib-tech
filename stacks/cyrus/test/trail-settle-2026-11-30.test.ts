// Option B of A1 (Michael, 2026-11-30, about 8:00 PM CT): "When a raise Alpaca was holding settles during a running sale, the sale sends one more cancel
// of that stop by name. One cancel only, bounded and logged, through the existing sale path's limits; nothing else in the sale path changes."
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { D, settle } from "./rig.ts";
import { CANCEL_AFTER_SETTLE, cancelAfterSettle } from "../src/sells.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 60_000 }, fn);
const rows = (w: TrailRig) => w.rows("stop_raise_cancel_after_settle");

type Kind = "flatten" | "loss" | "midday" | "regular";
// A raise of AAA's stop asked just before a sale of everything, still held by Alpaca for `pending` ms; no quotes (so nothing is moved: the
// cancel-and-sell path). `shape`: whether the open list hides a held stop (true, as seen on 2026-11-18).
async function run(kind: Kind, pending: number, shape = true, o: { on?: boolean; before?: (w: TrailRig) => void; more?: string[]; maxMs?: number; raise?: boolean } = {}) {
  const was = CANCEL_AFTER_SETTLE.on;
  CANCEL_AFTER_SETTLE.on = o.on ?? true;
  try {
    const w = await trailRig({ midday: kind === "midday", quotes: false });
    w.sim.openShape20261118 = shape;
    for (const s of ["AAA", "BBB", ...(o.more ?? [])]) await w.hold(s, 10, 100);
    await w.go(11_000, 500);
    const due = kind === "midday" ? "2026-11-02T16:30:00.000Z" : kind === "regular" ? "2026-11-02T20:55:00.000Z" : null;
    if (due) {
      w.r.setNow(new Date(Date.parse(due) - 25_000).toISOString());
      await settle();
      await w.r.worker.tick();
      await settle();
      await w.go(13_000, 500);
    }
    const cancels: Array<{ id: string; at: number }> = [];
    const c = w.sim.cancelOrder.bind(w.sim);
    (w.sim as any).cancelOrder = async (x: string) => (cancels.push({ id: x, at: w.sim.simMs }), c(x));
    w.sim.pendingReplaceMs = pending;
    if (o.raise !== false) await w.prints("AAA", 101);
    w.sim.pendingReplaceMs = 0;
    o.before?.(w);
    const t0 = due ? Date.parse(due) : w.sim.simMs;
    if (kind === "flatten") w.r.ownerSays("flatten", new Date(w.sim.simMs).toISOString());
    if (kind === "loss") (w.sim as any).cash -= 400;
    let flat = -1;
    for (let i = 0; i < (o.maxMs ?? 60_000) / 100 && flat < 0; i++) {
      await w.go(100, 100);
      if (w.sim.simMs >= t0 && w.sim.positionsCount() === 0) flat = w.sim.simMs - t0;
    }
    return { w, flat, cancels, t0, nu: w.sim.replaceLog[0]?.newId ?? "" };
  } finally {
    CANCEL_AFTER_SETTLE.on = was;
  }
}

// The most it may take (a little above what was measured), and what it was without B ("never": not in the minute watched).
const CASES: Array<[Kind, number, number]> = [
  ["flatten", 4_000, 7_500],
  ["flatten", 12_000, 15_500],
  ["flatten", 30_000, 33_500],
  ["loss", 4_000, 6_500],
  ["loss", 12_000, 26_000],
  ["loss", 30_000, 41_000],
  ["midday", 4_000, 3_700],
  ["midday", 12_000, 4_000],
  ["midday", 30_000, 23_000],
  ["regular", 4_000, 3_700],
  ["regular", 12_000, 4_000],
  ["regular", 30_000, 23_000],
];
for (const shape of [true, false]) for (const [kind, pending, most] of CASES) {
  test(`${kind}, the raise pending ${pending / 1_000} s, the list ${shape ? "hiding" : "showing"} a held stop: flat, one cancel after the settle at most, logged`, async () => {
    const on = await run(kind, pending, shape);
    assert.ok(on.flat >= 0 && on.flat <= most, `${on.flat} ms`);
    assert.equal(on.w.sim.oversellAttempts, 0);
    const r = rows(on.w);
    assert.ok(r.length <= 1);
    if (r.length === 1) {
      assert.deepEqual([r[0].symbol, r[0].stopId, r[0].outcome, r[0].accepted, r[0].error], ["AAA", on.nu, "in force", true, null]);
      assert.match(r[0].raise, /^cyrus-t-20261102-AAA-/);
      assert.match(r[0].sale, { flatten: /flatten command/, loss: /daily loss stop/, midday: /mid-day close-out/, regular: /close-out/ }[kind]);
      assert.equal(on.cancels.filter((c) => c.id === on.nu && c.at >= Date.parse(r[0].sentAt)).length, 1, "that stop, once");
    } else assert.ok(pending === 4_000 || !shape, "nothing to cancel by name (settled before the sale, or the list shows it and today's path cancels it)");
    const off = await run(kind, pending, shape, { on: false });
    if (kind === "flatten" && pending > 4_000) assert.ok(off.cancels.some((c) => c.id === off.nu), "the new stop is named once at the start, as before");
    assert.equal(rows(off.w).length, 0);
    assert.ok(off.flat < 0 || on.flat <= off.flat + 100, `${on.flat} against ${off.flat} without it`);
  });
}

test("the loss stop's row says which of its sales sent the cancel: its first sale, or its later check", async () => {
  assert.deepEqual(rows((await run("loss", 4_000)).w).map((r) => r.sale), ["daily loss stop"]);
  assert.deepEqual(rows((await run("loss", 12_000)).w).map((r) => r.sale), ["daily loss stop (retry)"]);
});

test("no raise pending: not one request more, the same moments, with the switch on or off", async () => {
  for (const kind of ["flatten", "loss", "midday", "regular"] as const) {
    const runs = [];
    for (const on of [true, false]) {
      const r = await run(kind, 0, true, { on, raise: false });
      runs.push({ flat: r.flat, requests: r.w.sim.requests, cancels: r.cancels.map((c) => [c.id, c.at]), sells: r.w.sim.sellLog.map((s) => [s.symbol, s.qty, s.at]) });
      assert.equal(rows(r.w).length, 0);
    }
    assert.deepEqual(runs[0], runs[1]);
  }
});

test("a raise settled before the sale began, or within its wait: no cancel after the settle (the sale's own cancels see the new stop)", async () => {
  for (const pending of [0, 300, 800]) {
    const r = await run("flatten", pending);
    assert.ok(r.flat >= 0);
    assert.equal(rows(r.w).length, 0, `${pending}`);
  }
});

test("the cancel refused or unclear: logged, never sent again, nothing else changed (today's path goes on)", async () => {
  for (const status of [422, 503]) {
    const mine: number[] = [];
    const r = await run("loss", 12_000, true, {
      before: (w) => {
        const c = w.sim.cancelOrder.bind(w.sim);
        (w.sim as any).cancelOrder = async (x: string) => {
          if (x === w.sim.replaceLog[0]!.newId && !w.sim.orders.some((o) => o.legs.some((l) => l.status === "pending_replace"))) {
            mine.push(w.sim.simMs);
            throw Object.assign(new Error(`refused (test ${status})`), { status });
          }
          return c(x);
        };
      },
      maxMs: 60_000,
    });
    assert.equal(r.flat, -1, "as without it: the stop stays");
    const row = rows(r.w);
    assert.equal(row.length, 1);
    assert.deepEqual([row[0].accepted, /refused \(test/.test(row[0].error)], [false, true]);
    assert.equal(mine.filter((t) => t >= Date.parse(row[0].sentAt)).length, 1, "once");
    assert.equal(r.w.sim.heldQty("AAA"), 10);
    assert.ok(["held", "new"].includes(r.w.stopOf("cyrus-20261102-AAA-1").status), "still protected");
  }
});

test("a settle around the sale's end, half a second apart on both sides of it: the cancel only while the sale runs, at most one, never after it ended", async () => {
  let before = 0;
  let after = 0;
  for (let pending = 24_000; pending <= 36_000; pending += 500) {
    const x = await run("flatten", pending, true, { maxMs: 45_000 });
    const ended = x.w.events.find((e) => e.event === "liquidation_result")!.at;
    const r = rows(x.w);
    assert.ok(r.length <= 1);
    if (r.length === 1) {
      before++;
      assert.ok(Date.parse(r[0].sentAt) <= ended, `${pending}`);
    } else {
      after++;
      assert.equal(x.w.sim.heldQty("AAA"), 10, `${pending}: kept, under its raised stop`);
      assert.ok(["held", "new"].includes(x.w.stopOf("cyrus-20261102-AAA-1").status));
    }
    assert.equal(x.w.sim.oversellAttempts, 0);
  }
  assert.ok(before > 0 && after > 0, `${before} ${after}`);
});

test("a raise that settles long after the sale ended: nothing is sent", async () => {
  const r = await run("flatten", 120_000, true, { maxMs: 160_000 });
  assert.equal(r.flat, -1);
  assert.equal(rows(r.w).length, 0);
  assert.equal(r.w.sim.heldQty("AAA"), 10);
});

test("a replacement Alpaca rejects during the sale: the one cancel names the old stop, back in force", async () => {
  const r = await run("flatten", 0, true, { raise: false });
  assert.ok(r.flat >= 0);
  const was = CANCEL_AFTER_SETTLE.on;
  CANCEL_AFTER_SETTLE.on = true;
  try {
    const w = await trailRig({ midday: false, quotes: false });
    const id = await w.hold("AAA", 10, 100);
    await w.hold("BBB", 10, 100);
    await w.go(11_000, 500);
    w.sim.rejectReplaceAfterMs = 12_000;
    w.sim.pendingReplaceMs = 12_000;
    const old = w.stopOf(id).id;
    await w.prints("AAA", 101);
    w.r.ownerSays("flatten", new Date(w.sim.simMs).toISOString());
    await w.go(40_000, 100);
    const [row] = rows(w);
    assert.deepEqual([row.stopId, row.outcome, row.accepted], [old, "refused", true]);
    assert.equal(w.sim.positionsCount(), 0);
    assert.equal(w.sim.oversellAttempts, 0);
  } finally {
    CANCEL_AFTER_SETTLE.on = was;
  }
});

test("two raised entries, one raise pending: one cancel, of the pending raise's stop alone; a raise on another symbol settled earlier is not named", async () => {
  const r = await run("flatten", 12_000, true, {
    before: () => undefined,
    more: ["CCC"],
  });
  assert.ok(r.flat >= 0);
  assert.deepEqual(rows(r.w).map((x) => x.symbol), ["AAA"]);
  // Two raises pending at once (the first still pending after its 2 s in flight): one cancel each.
  const w = await trailRig({ midday: false, quotes: false });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 10, 100);
  await w.go(11_000, 500);
  w.sim.pendingReplaceMs = 14_000;
  await w.prints("AAA", 101);
  await w.go(2_500, 100);
  await w.prints("BBB", 101);
  assert.equal(w.sim.replaceLog.length, 2);
  w.r.ownerSays("flatten", new Date(w.sim.simMs).toISOString());
  await w.go(45_000, 100);
  assert.equal(w.sim.positionsCount(), 0);
  assert.deepEqual(rows(w).map((x) => x.symbol).sort(), ["AAA", "BBB"]);
});

test("one entry's own sale: only a raise of a stop it names itself; a fast sale (which cancels nothing) never", async () => {
  const w = await trailRig({ midday: false, quotes: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 500);
  const k: any = w.r.worker;
  const asked: any[] = [];
  let done = false;
  k.liquidator.d.raise = { inFlight: () => null, unsettledIds: () => [], noteWait: () => undefined, pendingRaises: (s: any) => (asked.push(s && [...s]), [{ raise: "r", symbol: "AAA", oldId: "the-old", settledStop: () => (done ? { id: "the-new", outcome: "in force" } : null) }]) };
  const named: string[] = [];
  const c = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => (named.push(x), x === "the-new" ? undefined : c(x));
  done = true;
  const take = w.entry("cyrus-20261102-AAA-1").legs.find((l) => l.type === "limit")!.id;
  const base = { reason: "x", tradeDate: D, only: ["AAA"], ownEntryOnly: { maxQty: { AAA: 10 } }, maxRounds: 1 };
  await k.liquidator.flatten({ ...base, cancelIds: [take] });
  assert.ok(!named.includes("the-new"), "a stop of another entry on the symbol");
  await k.liquidator.flatten({ ...base, cancelIds: [take, "the-old"] });
  assert.equal(named.filter((x) => x === "the-new").length, 1);
  named.length = 0;
  await k.liquidator.flatten({ ...base, cancelIds: [], waitForAlpacaCancel: true, waitCancelMs: 500 });
  assert.ok(!named.includes("the-new"));
  assert.ok(asked.every((s) => s[0] === "AAA"));
});

test("the one cancel: nothing before the settle, once after it, its row stored", async () => {
  const log: any[] = [];
  let s: any = null;
  const x = { raise: "r", symbol: "AAA", oldId: "o", settledStop: () => s, sent: false };
  let n = 0;
  const broker = { cancelOrder: async () => void n++ };
  assert.equal(await cancelAfterSettle(x, "sale", broker, (e, d) => void log.push([e, d]), () => 0), null);
  assert.equal(n, 0);
  s = { id: "n", outcome: "in force" };
  assert.deepEqual(await cancelAfterSettle(x, "sale", broker, (e, d) => void log.push([e, d]), () => 0), { id: "n", accepted: true });
  assert.equal(await cancelAfterSettle(x, "sale", broker, undefined, () => 0), null);
  assert.equal(n, 1);
  assert.deepEqual(log, [["stop_raise_cancel_after_settle", { raise: "r", sale: "sale", symbol: "AAA", stopId: "n", outcome: "in force", sentAt: "1970-01-01T00:00:00.000Z", accepted: true, error: null }]]);
  assert.ok(STORED_INFO_EVENTS.has("stop_raise_cancel_after_settle"));
  assert.equal(CANCEL_AFTER_SETTLE.on, true);
});

test("how long Alpaca holds each raise is in its row: msToSettle, from the send to the update that settled it", async () => {
  const w = await trailRig({ midday: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 3_000;
  await w.prints("AAA", 101);
  await w.go(6_000, 100);
  const [r] = w.rows("stop_raise");
  assert.ok(r.outcome === "in force" && r.settledBy === "live update" && r.msToSettle >= 3_000 && r.msToSettle <= 3_100, JSON.stringify(r));
  assert.ok(Date.parse(r.sentAt) > 0 && Date.parse(r.answeredAt) >= Date.parse(r.sentAt));
});

test("a stop already cancelled by the sale, or of a symbol it does not hold, is not named; an accepted one is in the cancel memory, a refused one is not; only the loss stop's sale keeps its watch", async () => {
  const w = await trailRig({ midday: false, quotes: false });
  await w.hold("AAA", 10, 100);
  await w.go(11_000, 500);
  const k: any = w.r.worker;
  const liq = k.liquidator;
  const named: string[] = [];
  let refuse = false;
  const c = w.sim.cancelOrder.bind(w.sim);
  (w.sim as any).cancelOrder = async (x: string) => {
    named.push(x);
    if (!x.startsWith("the-")) return c(x);
    if (refuse) throw new Error("refused (test)");
  };
  let raises: any[] = [];
  liq.d.raise = { inFlight: () => null, unsettledIds: () => (own ? ["the-new"] : []), noteWait: () => undefined, pendingRaises: () => raises };
  let own = true;
  const handle = (symbol: string, id = "the-new") => ({ raise: "r", symbol, oldId: "the-old", settledStop: () => ({ id, outcome: "in force" }) });
  const take = w.entry("cyrus-20261102-AAA-1").legs.find((l) => l.type === "limit")!.id;
  raises = [handle("AAA")];
  await liq.flatten({ reason: "x", tradeDate: D, only: ["AAA"], ownEntryOnly: { maxQty: { AAA: 10 } }, maxRounds: 1, cancelIds: [take, "the-old"] });
  assert.equal(named.filter((x) => x === "the-new").length, 1, "named by the sale itself already");
  assert.deepEqual(liq.lossWatch, []);
  own = false;
  // The whole account, and a symbol it does not hold.
  const v = await trailRig({ midday: false, quotes: false });
  await v.hold("AAA", 10, 100);
  await v.go(11_000, 500);
  const l2 = (v.r.worker as any).liquidator;
  const named2: string[] = [];
  const c2 = v.sim.cancelOrder.bind(v.sim);
  (v.sim as any).cancelOrder = async (x: string) => {
    named2.push(x);
    if (!x.startsWith("the-")) return c2(x);
    if (refuse) throw new Error("refused (test)");
  };
  refuse = true;
  l2.d.raise = { inFlight: () => null, unsettledIds: () => [], noteWait: () => undefined, pendingRaises: () => [handle("ZZZ", "the-z"), handle("AAA", "the-a")] };
  await l2.flatten({ reason: "x", tradeDate: D, maxRounds: 1 });
  assert.deepEqual(named2.filter((x) => x.startsWith("the-")), ["the-a"]);
  assert.equal(l2.cancelSent.has("the-a"), false);
  assert.deepEqual(l2.lossWatch, []);
  const u = await trailRig({ midday: false, quotes: false });
  await u.hold("AAA", 10, 100);
  await u.go(11_000, 500);
  const l3 = (u.r.worker as any).liquidator;
  (u.sim as any).cancelOrder = async () => undefined;
  l3.d.raise = { inFlight: () => null, unsettledIds: () => [], noteWait: () => undefined, pendingRaises: () => [handle("AAA", "the-b")] };
  await l3.flatten({ reason: "x", tradeDate: D, maxRounds: 1, priority: true });
  assert.ok(l3.cancelSent.has("the-b"));
  assert.deepEqual(l3.lossWatch.map((x: any) => [x.symbol, x.sent]), [["AAA", true]]);
});

test("the loss stop's retry: only that symbol's stop, not while a sell of ours is open on it, and inside the check's own requests", async () => {
  const w = await trailRig({ midday: false, quotes: false });
  for (let i = 0; i < 26; i++) await w.hold(String.fromCharCode(65 + i).repeat(3), 2, 100);
  await w.go(11_000, 500);
  const k: any = w.r.worker;
  const named: string[] = [];
  (w.sim as any).cancelOrder = async (x: string) => void named.push(x);
  (w.sim as any).cancelAllOrders = async () => ({ failed: [] }); // nothing is cancelled: every share stays held by a stop the list hides
  for (const o of w.sim.orders) for (const l of o.legs) if (l.type === "limit") l.status = "canceled";
  (w.sim as any).cash -= 400;
  await w.go(12_000, 500);
  const syms = [...(w.sim as any).positionsMap.keys()] as string[];
  const handle = (symbol: string) => ({ raise: `r-${symbol}`, symbol, oldId: "o", sent: false, settledStop: () => ({ id: `the-${symbol}`, outcome: "in force" as const }) });
  named.length = 0;
  k.liquidator.lossWatch = [handle("ZZZZ")];
  await w.go(11_000, 500);
  assert.deepEqual(named, [], "no raise of these");
  // A sell of ours open on AAA: left alone.
  const gate = k.sellGate;
  const look = gate.look.bind(gate);
  gate.look = async () => {
    const v = await look();
    return { ...v, open: [...v.open, { ...structuredClone(w.sim.orders[0]!), id: "x", clientOrderId: "cyrus-x-1", symbol: "AAA", side: "sell", type: "market", status: "new", qty: 2, filledQty: 0, legs: [] }] };
  };
  k.liquidator.lossWatch = [handle("AAA")];
  await w.go(11_000, 500);
  assert.deepEqual(named, []);
  gate.look = look;
  k.liquidator.lossWatch = syms.map(handle);
  const before = w.rows("loss_stop_sale_retried").length;
  for (let i = 0; i < 30 && w.rows("loss_stop_sale_retried").length === before; i++) await w.go(500, 500);
  assert.equal(w.rows("loss_stop_sale_retried").length, before + 1);
  assert.ok(named.length >= 1 && named.length <= 12, `${named.length} in one check of at most 15 requests`);
  assert.equal(new Set(named).size, named.length);
});

test("what a raise pending at the start settles as: in force (the new stop), rejected or reverted (the old one), never seen (nothing); only the symbols asked, only raises not settled", async () => {
  const w = await trailRig({ midday: false });
  const a = await w.hold("AAA", 10, 100);
  await w.hold("BBB", 10, 100);
  await w.go(11_000);
  w.sim.pendingReplaceMs = 1_500;
  await w.prints("AAA", 101);
  const trail: any = w.r.worker.trail;
  const r = trail.byEntry.get(a).pending;
  const [h] = trail.pendingRaises(null);
  assert.deepEqual([h.symbol, h.oldId, h.settledStop()], ["AAA", r.oldId, null]);
  assert.equal(trail.pendingRaises(new Set(["BBB"])).length, 0);
  assert.equal(trail.pendingRaises(new Set(["AAA"])).length, 1);
  await w.go(2_000, 100);
  assert.deepEqual(h.settledStop(), { id: w.sim.replaceLog[0]!.newId, outcome: "in force" });
  assert.equal(trail.pendingRaises(null).length, 0);
  trail.byEntry.get(a).rejected.add(w.sim.replaceLog[0]!.newId);
  assert.deepEqual(h.settledStop(), { id: r.oldId, outcome: "refused" });
  r.outcome = "not known";
  assert.equal(h.settledStop(), null);
  r.outcome = "refused";
  assert.deepEqual(h.settledStop(), { id: r.oldId, outcome: "refused" });
});
