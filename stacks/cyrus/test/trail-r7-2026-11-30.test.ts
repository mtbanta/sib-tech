// The trailing stop, round 7 (group 1's finding of round 6): a loss an entry's copy shows, or a live update told, is handled at the first look although
// Alpaca does not answer the lookup of its stop, as fast as with trailing off, whatever else was lost with it; an ANSWER that does not tell is asked for
// once more half a second later, as before.
import { test as nodeTest } from "node:test";
import assert from "node:assert/strict";
import { trailRig, type TrailRig } from "./trail-rig.ts";
import { settle } from "./rig.ts";
import { UNANSWERED_STARTS_MS } from "../src/trail.ts";

const test = (name: string, fn: () => void | Promise<void>): void => void nodeTest(name, { timeout: 120_000 }, fn);
const NAMES = Array.from({ length: 12 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
const stopById = (w: TrailRig, id: string) => w.sim.orders.flatMap((o) => [o, ...o.legs]).find((l) => l.id === id)!;
const buy = (w: TrailRig, sym: string) => w.sim.orders.find((o) => o.symbol === sym && o.side === "buy")!;
const take = (w: TrailRig, sym: string) => buy(w, sym).legs.find((l) => l.type === "limit")!;
const stopOf = (w: TrailRig, sym: string) => {
  const r = w.sim.replaceLog.find((x) => stopById(w, x.newId)?.symbol === sym);
  return r ? stopById(w, r.newId) : buy(w, sym).legs.find((l) => l.type === "stop")!;
};
const acted = (w: TrailRig, sym: string) => [...w.sim.sellLog, ...w.sim.stopLog].find((x) => x.symbol === sym)?.at ?? null;
function end(w: TrailRig, l: any, tell = false) {
  l.status = "canceled";
  l.canceledAt = l.updatedAt = new Date(w.sim.simMs).toISOString();
  if (tell) w.sim.onOrderEvent!("canceled", structuredClone(l), w.sim.simMs);
}
function part(w: TrailRig, sym: string, tell = false) {
  Object.assign(take(w, sym), { filledQty: 3, status: "partially_filled" });
  (w.sim as any).positionsMap.set(sym, { qty: 7, avg: 100 });
  (w.sim as any).cash += 303;
  if (tell) w.sim.onOrderEvent!("partial_fill", structuredClone(take(w, sym)), w.sim.simMs);
}
async function hidden(n: number, on: boolean) {
  const w = await trailRig({ midday: false, trail: on });
  for (const s of NAMES.slice(0, n)) await w.hold(s, 10, 100);
  await w.go(11_000, 1_000);
  w.sim.hideSuccessors = true;
  const trail: any = w.r.worker.trail;
  trail.leavesAsksRoom = trail.requestRoom = () => true;
  for (const s of NAMES.slice(0, n)) {
    if (on) await w.prints(s, 101);
    await w.go(6_000, 500);
  }
  delete trail.leavesAsksRoom;
  delete trail.requestRoom;
  await w.go(30_000, 500);
  return w;
}
function outage(w: TrailRig, how: "error" | "null" = "error") {
  (w.sim as any).getOrderById = async () => {
    if (how === "error") throw new Error("timeout (test)");
    return null;
  };
}
// Moments at which the order sync read the day's orders.
function syncs(w: TrailRig): number[] {
  const at: number[] = [];
  const lp = w.sim.listOrdersPaged.bind(w.sim);
  (w.sim as any).listOrdersPaged = (...a: any[]) => {
    if (a[0] === "all" && !(w.r.worker as any).loop.looking) at.push(w.sim.simMs);
    return (lp as any)(...a);
  };
  return at;
}

const TABLE: number[][] = [];
for (const others of [0, 1, 3, 5, 8]) for (const kind of ["part filled", "both exits gone"] as const) {
  test(`the copy shows the loss (${kind}), the updates down, lookups not answered, ${others} other${others === 1 ? "" : "s"} lost with it: from the order sync to protected as with trailing off, every position`, async () => {
    const run = async (on: boolean, how: "error" | "null") => {
      const w = await hidden(others + 2, on);
      await w.setLive(false);
      outage(w, how);
      await w.go(12_000, 500);
      const at = syncs(w);
      const lost = NAMES.slice(0, others + 1);
      // (The one watched: a part-filled take-profit, so a fresh stop; the others' shares are sold, and sales go one at a time.)
      for (const [i, s] of lost.entries()) {
        if (i === 0 && kind === "part filled") part(w, s);
        else end(w, take(w, s));
        end(w, stopOf(w, s));
      }
      await w.go(60_000, 250);
      assert.equal(w.sim.oversellAttempts, 0);
      assert.equal(acted(w, NAMES[others + 1]!), null, "the healthy one kept");
      return lost.map((s) => acted(w, s)! - at[0]!);
    };
    const off = await run(false, "error");
    for (const how of ["error", "null"] as const) {
      const on = await run(true, how);
      on.forEach((x, i) => assert.ok(x >= 0 && x <= off[i]! + 250, `${NAMES[i]} ${how}: ${on} against ${off}`));
      TABLE.push([others, on[0]!, off[0]!]);
    }
  });
}

for (const others of [0, 1, 5]) {
  test(`told by a live update after a restart (the entry not tracked), lookups not answered, ${others} other${others === 1 ? "" : "s"} lost with it: as fast as with trailing off`, async () => {
    const run = async (on: boolean) => {
      const u = await hidden(others + 1, on);
      (u.r.worker as any).stop();
      outage(u);
      const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false, trail: on });
      await w.go(24_000, 500);
      for (const s of NAMES.slice(0, others + 1)) assert.equal(acted(w, s), null);
      const t0 = w.sim.simMs;
      for (const [i, s] of NAMES.slice(0, others + 1).entries()) {
        const stop = stopOf(w, s);
        if (i === 0) part(w, s, true);
        else end(w, take(w, s), true);
        end(w, stop, true);
      }
      await settle();
      await w.go(40_000, 250);
      assert.equal(w.sim.oversellAttempts, 0);
      return acted(w, "AAA")! - t0;
    };
    const on = await run(true);
    const off = await run(false);
    assert.ok(on > 0 && on <= off + 250, `${on} against ${off}`);
  });
}

test("told by a live update while the (frozen) list still shows the take-profit whole, not answered: handled at the first look too", async () => {
  const u = await hidden(1, true);
  (u.r.worker as any).stop();
  outage(u);
  const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
  await w.go(24_000, 500);
  w.sim.freeze();
  const stop = stopOf(w, "AAA");
  end(w, take(w, "AAA"), true);
  end(w, stop, true);
  await settle();
  const t0 = w.sim.simMs;
  const n = w.rows("stop_raise_checked").length;
  await w.go(8_000, 100);
  assert.equal(w.rows("exits_lost").length, 1);
  const looks = w.events.filter((e) => e.event === "stop_raise_checked").slice(n);
  const tried = w.events.find((e) => /^(sale_blocked|liquidation_result|fresh_stop)$/.test(e.event) && e.at >= t0)!;
  assert.ok(tried, "handled");
  assert.equal(looks.length, 0, "and nothing asked (Michael's choice (c) of 2026-12-01)");
});

test("with the other value (70 s), a whole copy and nothing told: after the 70 s it is asked once more half a second later, as before", async () => {
  const was = UNANSWERED_STARTS_MS.ms;
  UNANSWERED_STARTS_MS.ms = 70_000;
  try {
    const u = await hidden(1, true);
    (u.r.worker as any).stop();
    const asked: number[] = [];
    (u.sim as any).getOrderById = async () => {
      asked.push(u.sim.simMs);
      throw new Error("timeout (test)");
    };
    const w = await trailRig({ store: u.store, sim: u.sim, start: new Date(u.sim.simMs + 1_000).toISOString(), midday: false });
    await w.go(90_000, 100);
    const at = acted(w, "AAA")!;
    const before = asked.filter((t) => t <= at);
    assert.ok(at !== null && before.length >= 2 && before.at(-1)! - before.at(-2)! >= 500 && before.at(-1)! - before.at(-2)! <= 700, `${before.map((t) => t - at)}`);
  } finally {
    UNANSWERED_STARTS_MS.ms = was;
  }
});

test("the closing line of an alerted wait is in plain words, for each way it ends; the stored row keeps its own", async () => {
  const w = await hidden(1, true);
  const trail: any = w.r.worker.trail;
  const last = () => w.r.bot.posts.filter((p) => p.channel === "alerts").at(-1)!.text;
  for (const [how, want] of [
    ["answered: its stop is held (lookup)", "Alpaca answered that its stop is in place"],
    ["answered: its stop is new (order list)", "Alpaca answered that its stop is in place"],
    ["answered: its stop is canceled (sale lookup)", "Alpaca answered that its stop is no longer open (canceled)"],
    ["answered: which stop is in force was not told", "Alpaca answered, without telling which stop is in place, and I handle it as a position whose stop is not confirmed"],
    ["a live update told that its stop was cancelled", "Alpaca reported that its stop was cancelled, and I handle that"],
    ["a live update told", "Alpaca reported what became of its stop"],
    ["its copy shows the loss", "Alpaca's record now shows that its exits changed, and I handle that"],
    ["the position is gone", "the position is closed"],
    ["the day ended", "the trading day ended"],
  ] as const) {
    trail.waitStarted("e", "ZZZ", "ask", w.sim.simMs, "error/timeout");
    trail.waits.get("e").alerted = true;
    trail.waits.get("e").startedMs = w.sim.simMs - 7 * 60_000;
    trail.waitEnded("e", how);
    await settle();
    assert.equal(last().replace(/\s*Paper trading only\.\s*$/, "").trim(), `ZZZ: I no longer wait for Alpaca's answer about its protective stop (7 minutes): ${want}.`);
    assert.equal(w.rows("stop_unanswered_wait_ended").at(-1).how, how);
  }
});

test("answered, and still not told: nothing on the first look, asked once more half a second later, then handled (as before); with a copy that shows a loss nothing is asked and it is handled at once (Michael's choice (c) of 2026-12-01)", async () => {
  for (const loss of [false, true]) {
    const w = await hidden(1, true);
    const id = buy(w, "AAA").clientOrderId;
    const first = w.sim.replaceLog[0]!.id;
    (w.r.worker as any).stop();
    const old = (w.sim as any).replacedOrders.find((o: any) => o.id === first) ?? stopById(w, first);
    const asked: number[] = [];
    (w.sim as any).getOrderById = async () => (asked.push(w.sim.simMs), { ...structuredClone(old), status: "replaced", replacedBy: null });
    const bare = (o: any) => {
      if (o?.clientOrderId === id) for (const l of o.legs) if (l.status === "replaced") l.replacedBy = null;
      return o;
    };
    const list = w.sim.listOrdersPaged.bind(w.sim);
    (w.sim as any).listOrdersPaged = async (a: any, b: any, c: any) => {
      const r = await list(a, b, c);
      r.orders.forEach(bare);
      return r;
    };
    const find = w.sim.findOrderByClientId.bind(w.sim);
    (w.sim as any).findOrderByClientId = async (x: string) => bare(await find(x));
    if (loss) part(w, "AAA");
    const v = await trailRig({ store: w.store, sim: w.sim, start: new Date(w.sim.simMs + 1_000).toISOString(), midday: false });
    await v.go(8_000, 100);
    if (loss) {
      assert.equal(asked.length, 0);
      assert.ok(acted(v, "AAA") !== null && acted(v, "AAA")! - w.sim.simMs <= 0);
      continue;
    }
    assert.ok(asked.length >= 2 && asked[1]! - asked[0]! >= 500 && asked[1]! - asked[0]! <= 700, `${loss}: ${asked.map((t) => t - asked[0]!)}`);
    const at = acted(v, "AAA");
    assert.ok(at !== null && at >= asked[1]!, "after the second");
  }
});

test("the table (group 1's round 6, as it is now)", () => {
  for (const [others, on, off] of TABLE) console.log(`TABLE7 ${others} others: ${on} ms, trailing off ${off} ms`);
});
