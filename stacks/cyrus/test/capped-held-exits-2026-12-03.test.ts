// Michael's approved money change of 2026-12-03 (about 6:55 PM CT, his option word for word: "Treat as unprotected, sell (Recommended)"):
// "The missing-exit check counts the held exits of a cancelled entry as no protection, and sells exactly those shares through the checked sell
// path, with a log row and an alert." Group 1's finding (round 2): a capped entry partly fills between the read (0 filled) and Alpaca acting on
// the cancel; the simulator's own cancel leaves its exits `held` under the cancelled entry, and nothing sold the bought shares:
//   K1 the live update of the fill comes after the cancel (the fast sale starts, then ends: "Alpaca kept the exits");
//   K2 no live update ever arrives, the stream live;
//   K3 the stream down when it happens, back after, nothing replayed;
//   K4 K2's shape run on for 20 minutes.
// Each now sells exactly the 4 bought shares once, through the sell gate, with the stored row, the alert and the `capped_entry` row saying
// shares were bought. When Alpaca instead cancels the exits, the fast sale stays the one path that sells (no second sale). The orderings
// around it: the exits cancelled 0.5 or 1.06 s after the entry, with and without the live update; the live updates arriving after the order
// sync's sale was sent, before and after it filled; the stream staying down. Plus the rule on its own: a load entry (1 share) and a working
// entry never match. Every test ends on its own (simulated time, bounded loops).
// Michael's item d of 2026-12-07 (src/capped-partial.ts) changes two things here: a fill in part crossing the cancel no longer starts the
// fast sale, and when Alpaca cancels the exits the bought shares are kept with a fresh stop at the entry's stop price instead of sold. The
// held exits keep today's sale, decided after the look's 2 second settle wait. The tests changed for it say so above each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { heldExitsOfCancelledEntry } from "../src/risk.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle } from "./rig.ts";
import { order } from "./helpers.ts";

// The worker on a normal day with a bracket and `capped on`, after the gate has sent one capped entry (9 shares of AAA, limit 100.10). The
// read just before the 5 second cancel answers 0 filled, and 4 shares fill right after it, before the cancel reaches Alpaca. The simulator's
// cancel then cancels the entry and leaves both exits `held`, as group 1's probes left them.
async function setup() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  sim.hideFilledParents = true;
  const logged: Array<{ level: string; event: string; data: any; at: number }> = [];
  const r = rig<SimBroker>({ broker: sim, sleep: sim.sleep, simClock: sim, orderStream: true, log: (level, event, data) => void logged.push({ level, event, data, at: sim.simMs }) });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 1000\napprove\nbracket stop 1% take 2%", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("13:30:00");
  r.ownerSays("capped on", "14:10:00");
  await r.at("14:10:05");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", [...Array(12).fill(99.5), 99.9], "14:40:01");
  for (let i = 0; i < 5; i++) await settle();
  const e = sim.orders.find((o) => o.side === "buy" && o.symbol === "AAA")!;
  assert.ok(e && e.qty === 9, "the capped entry was sent");
  const sentAt = sim.simMs;
  const at = (ms: number) => new Date(sentAt + ms).toISOString().slice(11, 23);
  const real = sim.getOrderById.bind(sim);
  sim.getOrderById = async (id: string) => {
    const o = await real(id);
    if (id === e.id) {
      sim.partialFillEntry(e.clientOrderId, 4, 100.05); // just after the read answered 0 filled
      sim.getOrderById = real;
    }
    return o;
  };
  const upd = (event: string, filledQty: number, status: string, positionQty: number | null) => ({ event, order: order({ id: e.id, clientOrderId: e.clientOrderId, symbol: "AAA", side: "buy", status, qty: 9, filledQty, filledAvgPrice: 100.05, groupId: e.groupId }), positionQty, atMs: sim.simMs, price: 100.05, fillQty: 4 }) as any;
  return { sim, r, logged, e, at, upd };
}
type S = Awaited<ReturnType<typeof setup>>;

const sold = (s: S) => s.sim.sellLog.reduce((n, x) => n + x.qty, 0);
// Runs the worker on, a pass every `stepMs`, `steps` times from `fromMs` (after the entry was sent); returns when the first sale was sent.
async function runOn(s: S, fromMs: number, steps: number, stepMs = 1_000): Promise<number | null> {
  let soldAt: number | null = null;
  for (let k = 1; k <= steps; k++) {
    await s.r.at(s.at(fromMs + k * stepMs));
    if (soldAt === null && s.sim.sellLog.length > 0) soldAt = s.sim.sellLog[0]!.at;
  }
  return soldAt;
}
// What every K case must show once the sale is done.
function soldExactlyOnce(s: S, landedAt: number) {
  assert.equal(s.e.status, "canceled", "Alpaca cancelled the entry");
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4 bought shares, one sale");
  assert.equal(s.sim.heldQty("AAA"), 0, "flat");
  assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  assert.equal(s.sim.stopLog.length, 0, "no fresh stop: a market sale of the bought shares");
  assert.ok(s.e.legs.every((l) => l.status === "canceled"), `the held exits were cancelled by the sale: ${s.e.legs.map((l) => l.status).join("/")}`);
  const row = s.logged.filter((x) => x.event === "held_exits_of_cancelled_entry");
  assert.equal(row.length, 1, "one stored row");
  assert.deepEqual([row[0]!.data.symbol, row[0]!.data.qty, row[0]!.data.filledQty, row[0]!.data.status, row[0]!.data.exits.join("/")], ["AAA", 9, 4, "canceled", "held/held"]);
  assert.ok(row[0]!.at >= landedAt);
  // Option F of 2026-12-09 (group 2 round 1): the row carries the view's age; in this quick world the view is fresh, so no staleView.
  assert.equal(typeof row[0]!.data.listAgeMs, "number");
  assert.equal(row[0]!.data.staleView, undefined);
  const alerts = s.r.said("alerts").filter((t) => t.includes("left its exits held"));
  assert.equal(alerts.length, 1, s.r.said("alerts").join(" | "));
  // The wording of 2026-12-06 (group 1's round 3 note 2): the sale is promised unless the sale's own look finds the exits working, and the
  // later post only for a sale.
  assert.ok(alerts[0]!.startsWith("**AAA: Alpaca cancelled its entry after it bought 4 of 9 shares, and left its exits held (held exits never protect the shares of a cancelled entry), so I count those 4 shares as unprotected and am selling exactly 4, unless my own look just before the sale finds the exits working (then they protect them and I sell nothing).** If I sell, I will post again when they are sold."), alerts[0]!);
  assert.ok(alerts[0]!.trimEnd().endsWith("Paper trading only."), "the alerts footer");
  // Then the existing sale's own line, as the alert promised ("If I sell, I will post again when they are sold").
  const all = s.r.said("alerts");
  const soldLine = all.findIndex((t) => t.startsWith("**AAA: I could not confirm a live protective stop, so I sold it.**"));
  assert.ok(soldLine > all.indexOf(alerts[0]!), all.join(" | "));
  const capped = s.logged.filter((x) => x.event === "capped_entry").map((x) => x.data);
  const bought = capped.filter((x) => x.outcome === "bought_after_cancel");
  assert.equal(bought.length, 1, capped.map((x) => x.outcome).join(","));
  assert.deepEqual([bought[0].filledQty, bought[0].qty, bought[0].status, bought[0].seenBy, bought[0].cancelSent], [4, 9, "canceled", "order sync", true]);
  assert.equal(s.r.bot.posts.filter((p) => p.mention).length, 0, "no mention: sold, not stuck");
  assert.ok(!s.logged.some((x) => x.level === "error"), s.logged.filter((x) => x.level === "error").map((x) => x.event).join(","));
}

// Michael's item d of 2026-12-07: a fill in part crossing the cancel no longer starts the fast sale (was: "the fast sale starts and finds
// the exits kept"); with the exits held, today's held-exits sale still sells exactly the 4, after the 2 second settle wait.
test("K1 held exits: the live update of the 4 shares comes after the cancel (no fast sale since item d of 2026-12-07); the next order sync sells exactly the 4", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((s.r.worker as any).entryExpiry.cancelSentAt(s.e.clientOrderId) !== undefined, "the cancel was sent");
  s.sim.advance(1_000); // the simulator's cancel has landed: the entry cancelled, its exits left held
  const landed = s.sim.simMs;
  assert.deepEqual([s.e.status, ...s.e.legs.map((l) => l.status)], ["canceled", "held", "held"]);
  await s.r.orderUpdate(s.upd("partial_fill", 4, "partially_filled", 4));
  await s.r.orderUpdate(s.upd("canceled", 4, "canceled", null));
  const soldAt = await runOn(s, 6_100, 60);
  assert.ok(!s.logged.some((x) => x.event === "lost_exit_fast_start"), "no fast sale (item d of 2026-12-07)");
  assert.ok(s.logged.some((x) => x.event === "capped_partial_crossed"), "the crossing partial seen");
  assert.ok(soldAt !== null && soldAt - landed <= 11_000, `sold by the next order sync: ${soldAt === null ? "never" : soldAt - landed} ms after the cancel landed`);
  soldExactlyOnce(s, landed);
  assert.deepEqual(s.logged.filter((x) => x.event === "capped_entry").map((x) => x.data.outcome), ["expired", "crossed", "bought_after_cancel"]);
});

test("K2 held exits: the stream live and no live update ever arrives; the next order sync sells exactly the 4", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  const landed = s.sim.simMs;
  assert.deepEqual([s.e.status, ...s.e.legs.map((l) => l.status)], ["canceled", "held", "held"]);
  const soldAt = await runOn(s, 6_100, 60);
  assert.ok(soldAt !== null && soldAt - landed <= 11_000, `sold by the next order sync: ${soldAt === null ? "never" : soldAt - landed} ms after the cancel landed`);
  soldExactlyOnce(s, landed);
  assert.deepEqual(s.logged.filter((x) => x.event === "capped_entry").map((x) => x.data.outcome), ["expired", "bought_after_cancel"]);
});

test("K3 held exits: the stream down at 4 s and back at 7 s, nothing replayed; the reconnect's order sync sells exactly the 4", async () => {
  const s = await setup();
  s.r.setNow(s.at(4_000));
  await s.r.orderStreamStatus("reconnecting");
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  const landed = s.sim.simMs;
  assert.deepEqual([s.e.status, ...s.e.legs.map((l) => l.status)], ["canceled", "held", "held"]);
  s.r.setNow(s.at(7_000));
  await s.r.orderStreamStatus("live");
  const soldAt = await runOn(s, 7_000, 60);
  assert.ok(soldAt !== null && soldAt - landed <= 11_000, `sold by an order sync: ${soldAt === null ? "never" : soldAt - landed} ms after the cancel landed`);
  soldExactlyOnce(s, landed);
});

test("K4 held exits: K2's shape run on for 20 minutes: sold once at the first order sync, nothing more, no second row or alert", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  const landed = s.sim.simMs;
  // Item d of 2026-12-07: 1 second passes for the first 30 s (the look's 2 second settle wait is a timer, and the rig fires timers only
  // at a pass), then 10 second passes.
  const soldAt = await runOn(s, 6_100, 30);
  await runOn(s, 36_100, 117, 10_000);
  assert.ok(s.sim.simMs - landed >= 20 * 60_000 - 1_000, "20 minutes of passes");
  assert.ok(soldAt !== null && soldAt - landed <= 11_000, `sold by the first order sync: ${soldAt === null ? "never" : soldAt - landed} ms`);
  soldExactlyOnce(s, landed);
});

// Michael's item d of 2026-12-07 replaces this case's fast sale: the bought 4 are kept with a fresh stop at the entry's stop price (was:
// "the fast sale sells the 4, the only sale").
test("exits cancelled by Alpaca (the A5 shape): the live update of the 4 shares comes after the cancel, Alpaca cancels the entry and both exits: no fast sale, a fresh stop for the 4 at the entry's stop price, nothing sold; the held-exits rule never acts", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((s.r.worker as any).entryExpiry.cancelSentAt(s.e.clientOrderId) !== undefined, "the cancel was sent");
  // Alpaca's cancel lands with the exits cancelled too (what paper did 24 of 24 times on 2026-11-11).
  s.sim.advance(300);
  s.e.status = "canceled";
  for (const l of s.e.legs) l.status = "canceled";
  const landed = s.sim.simMs;
  await s.r.orderUpdate(s.upd("partial_fill", 4, "partially_filled", 4));
  for (let i = 0; i < 40 && s.sim.sellLog.length === 0; i++) await settle();
  await s.r.orderUpdate(s.upd("canceled", 4, "canceled", null));
  await runOn(s, 5_400, 60);
  assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [], "nothing sold");
  assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 4, s.e.legs.find((l) => l.type === "stop")!.stopPrice]], "one fresh stop for the 4 at the entry's stop price");
  assert.ok(!s.logged.some((x) => x.event === "lost_exit_fast" || x.event === "lost_exit_fast_start"), `no fast sale: ${[...new Set(s.logged.filter((x) => x.at >= landed).map((x) => x.event))].join(",")}`);
  assert.ok(!s.logged.some((x) => x.event === "held_exits_of_cancelled_entry"), "the held-exits rule did not act");
  assert.ok(!s.logged.some((x) => x.event === "capped_entry" && x.data.outcome === "bought_after_cancel"));
  assert.equal(s.sim.heldQty("AAA"), 4);
  assert.equal(s.sim.oversellAttempts, 0);
});

// ------------------------------------------------------------ the orderings around it ------------------------------------------------------------

// Runs the worker on in 100 ms passes from `fromMs` to `toMs` (after the entry was sent), calling `when` before each pass with the simulated
// milliseconds since `landed`.
async function runFine(s: S, fromMs: number, toMs: number, landed: number, when: (sinceLanded: number) => void | Promise<void>) {
  for (let t = fromMs + 100; t <= toMs; t += 100) {
    await when(s.sim.simMs - landed);
    await s.r.at(s.at(t));
  }
}
const cancelExitsNow = (s: S) => {
  for (const l of s.e.legs) if (l.status === "held") l.status = "canceled";
};
const rowsOf = (s: S) => ({ held: s.logged.filter((x) => x.event === "held_exits_of_cancelled_entry").length, bought: s.logged.filter((x) => x.event === "capped_entry" && x.data.outcome === "bought_after_cancel").length, alerts: s.r.said("alerts").filter((t) => t.includes("left its exits held")).length, fast: s.logged.some((x) => x.event === "lost_exit_fast") });

for (const delayMs of [500, 1_060]) {
  for (const live of [false, true]) {
    // Michael's item d of 2026-12-07 replaces this case's sale (was: "one sale of exactly the 4 shares", by the fast sale with the live
    // update, by the held-exits rule without it): the look waits up to 2 s from its first sight for the exits to settle, they are cancelled
    // inside that wait, and the 4 are kept with one fresh stop at the entry's stop price.
    test(`exits cancelled ${delayMs} ms after the entry (Alpaca's 0.05 to 1.06 s), ${live ? "with" : "without"} the live update of the fill: no sale, one fresh stop for exactly the 4 shares`, async () => {
      const s = await setup();
      s.r.setNow(s.at(5_100));
      for (let i = 0; i < 10; i++) await settle();
      s.sim.advance(1_000);
      const landed = s.sim.simMs;
      assert.deepEqual([s.e.status, ...s.e.legs.map((l) => l.status)], ["canceled", "held", "held"]);
      // Alpaca cancels the held exits `delayMs` after the entry, on the simulator's own clock (also inside a sale's waits).
      const realAdvance = s.sim.advance.bind(s.sim);
      let done = false;
      s.sim.advance = (ms: number) => {
        realAdvance(ms);
        if (!done && s.sim.simMs - landed >= delayMs) {
          cancelExitsNow(s);
          done = true;
        }
      };
      if (live) await s.r.orderUpdate(s.upd("partial_fill", 4, "partially_filled", 4));
      await runFine(s, 6_100, 6_100 + 5_000, landed, () => undefined);
      if (live) await s.r.orderUpdate(s.upd("canceled", 4, "canceled", null));
      await runOn(s, 11_100, 60);
      assert.ok(done, "the exits were cancelled");
      assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [], "nothing sold");
      assert.deepEqual(s.sim.stopLog.map((x) => [x.symbol, x.qty, x.stopPrice]), [["AAA", 4, s.e.legs.find((l) => l.type === "stop")!.stopPrice]], "one fresh stop for the 4");
      assert.equal(s.sim.heldQty("AAA"), 4);
      assert.equal(s.sim.oversellAttempts, 0);
      const r = rowsOf(s);
      assert.deepEqual([r.fast, r.held, r.bought, r.alerts], [false, 0, 0, 0], JSON.stringify(r));
      const stopAt = s.sim.stopLog[0]!.at - landed;
      // (Inside the 2 s settle wait: its looks come 0.25, 0.75, 1.75 and 2 s after the first sight, about 0.1 s after the cancel landed.)
      assert.ok(stopAt >= delayMs && stopAt <= 2_200, `the fresh stop ${stopAt} ms after the entry's cancel landed`);
      if (delayMs === 500) assert.ok(stopAt <= 900, `the fresh stop ${stopAt} ms after the entry's cancel landed`);
    });
  }
}

for (const when of ["before", "after"] as const) {
  test(`the live updates of the fill and the cancel arrive after the order sync's sale was sent, ${when} it filled: still exactly one sale of 4, one row, one alert`, async () => {
    const s = await setup();
    s.r.setNow(s.at(5_100));
    for (let i = 0; i < 10; i++) await settle();
    s.sim.advance(1_000);
    const landed = s.sim.simMs;
    let delivered = false;
    await runFine(s, 6_100, 6_100 + 20_000, landed, async () => {
      if (delivered || s.sim.sellLog.length === 0) return;
      if (when === "after" && s.sim.heldQty("AAA") > 0) return;
      delivered = true;
      await s.r.orderUpdate(s.upd("partial_fill", 4, "partially_filled", when === "before" ? 4 : 0));
      await s.r.orderUpdate(s.upd("canceled", 4, "canceled", when === "before" ? 4 : 0));
    });
    assert.ok(delivered, "the updates were delivered after the sale was sent");
    await runOn(s, 26_100, 60);
    soldExactlyOnce(s, landed);
  });
}

test("held exits that stay held and a sale Alpaca refuses: the order sync looks again and again, but the row, the alert and the bought row come once", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  const landed = s.sim.simMs;
  // Alpaca answers the cancels of the held exits but never acts on them, and refuses every sale: the entry stays as it is for a minute.
  const legIds = new Set(s.e.legs.map((l) => l.id));
  const realCancel = s.sim.cancelOrder.bind(s.sim);
  s.sim.cancelOrder = async (id: string) => (legIds.has(id) ? undefined : realCancel(id));
  s.sim.refuseSellIf = () => true;
  await runOn(s, 6_100, 60);
  assert.deepEqual(s.e.legs.map((l) => l.status), ["held", "held"], "still held");
  assert.equal(s.sim.heldQty("AAA"), 4, "nothing sold");
  assert.ok(s.logged.filter((x) => x.event === "unprotected_position").length >= 2, "the order sync looked again");
  assert.equal(s.logged.filter((x) => x.event === "held_exits_of_cancelled_entry").length, 1, "one row");
  assert.equal(s.r.said("alerts").filter((t) => t.includes("left its exits held")).length, 1, "one alert");
  assert.equal(s.logged.filter((x) => x.event === "capped_entry" && x.data.outcome === "bought_after_cancel").length, 1, "one bought row");
  assert.ok(landed > 0);
  // The wording of 2026-12-06 (group 2's round 3 note 2): the stuck alert says the exits were left held, not that they are gone.
  const stuck = s.r.said("alerts").filter((t) => t.startsWith("**Michael: I can't confirm a protective stop for AAA's"));
  assert.equal(stuck.length, 1, s.r.said("alerts").join(" | "));
  assert.ok(stuck[0]!.includes("(Alpaca cancelled its entry after a partial fill, leaving its exits held, which never protect its shares; "), stuck[0]!);
  assert.ok(!stuck[0]!.includes("its exits are gone"), stuck[0]!);
});

// Group 1's round 3 note 3 of 2026-12-03 (the reviewer's probe P2, now a repo test): the held-exits alert is not waited for. Its Discord post
// never answers until the test ends, and the sale still goes at the same time as in K2, exactly the 4 shares.
test("the held-exits alert is not waited for: its post never answers, and the order sync still sells exactly the 4 on time", { timeout: 60_000 }, async () => {
  const s = await setup();
  const realPost = s.r.bot.post.bind(s.r.bot);
  let release: () => void = () => undefined;
  const never = new Promise<boolean>((r) => (release = () => r(true)));
  let held = 0;
  s.r.bot.post = async (channel, text, opts) => {
    if (text.includes("left its exits held")) {
      held++;
      await realPost(channel, text, opts);
      return never; // the post is recorded, but its answer does not come until the test ends
    }
    return realPost(channel, text, opts);
  };
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  const landed = s.sim.simMs;
  try {
    const soldAt = await runOn(s, 6_100, 60);
    assert.equal(held, 1, "the alert's post was asked for");
    assert.ok(soldAt !== null && soldAt - landed <= 11_000, `sold by the next order sync: ${soldAt === null ? "never" : soldAt - landed} ms after the cancel landed`);
    assert.deepEqual(s.sim.sellLog.map((x) => [x.symbol, x.qty]), [["AAA", 4]], "exactly the 4 bought shares, one sale");
    assert.equal(s.sim.heldQty("AAA"), 0, "flat");
    assert.equal(s.sim.oversellAttempts, 0, "never more than held");
  } finally {
    release();
  }
});

test("the first look's position list misses the symbol: the row is written then, the alert at the next look that shows it held, each once", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  // Alpaca answers the cancels of the held exits but never acts on them, and refuses every sale, so the entry stays as it is.
  const legIds = new Set(s.e.legs.map((l) => l.id));
  const realCancel = s.sim.cancelOrder.bind(s.sim);
  s.sim.cancelOrder = async (id: string) => (legIds.has(id) ? undefined : realCancel(id));
  s.sim.refuseSellIf = () => true;
  // Every position read leaves the symbol out (a read a moment stale) until the row is written; every later read is Alpaca's own. At the
  // first read after the row, the alerts posted so far are counted: none, since the look that wrote the row did not see the symbol held.
  const heldAlerts = () => s.r.said("alerts").filter((t) => t.includes("left its exits held")).length;
  const rows = () => s.logged.filter((x) => x.event === "held_exits_of_cancelled_entry").length;
  const realPositions = s.sim.listPositions.bind(s.sim);
  let staleReads = 0;
  let alertsAtRow = -1;
  s.sim.listPositions = async () => {
    const p = await realPositions();
    if (rows() === 0) {
      staleReads++;
      return p.filter((x) => x.symbol !== "AAA");
    }
    if (alertsAtRow < 0) alertsAtRow = heldAlerts();
    return p;
  };
  for (let k = 1; k <= 40; k++) await s.r.at(s.at(6_100 + k * 1_000));
  assert.ok(staleReads > 0, "the stale reads were used");
  assert.equal(rows(), 1, "one row");
  assert.equal(alertsAtRow, 0, "no alert from the look whose position list did not show the symbol");
  assert.equal(heldAlerts(), 1, "one alert, at a later look");
});

test("the worst case: a regular order sync runs just before Alpaca's cancel lands, so the held exits are found at the next one, 10 s later, and sold half a second after", async () => {
  const s = await setup();
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  assert.ok((s.r.worker as any).entryExpiry.cancelSentAt(s.e.clientOrderId) !== undefined, "the cancel was sent");
  await s.r.at(s.at(5_250)); // a regular sync: the entry still working (pending cancel), 4 bought, nothing to do
  const syncAt = (s.r.worker as any).lastSync as number;
  assert.equal(syncAt, s.sim.simMs, "a regular order sync ran at this pass");
  assert.notEqual(s.e.status, "canceled", "the cancel has not landed yet");
  await s.r.at(s.at(5_350)); // the simulator's cancel lands (200 ms after it was sent)
  assert.equal(s.e.status, "canceled");
  const landed = Date.parse(s.e.canceledAt!);
  assert.ok(!s.logged.some((x) => x.event === "held_exits_of_cancelled_entry"), "not seen yet");
  const soldAt = await runOn(s, 5_350, 30);
  // Item d of 2026-12-07: the look's first sight (the settle row) is the next regular sync; the held-exits row comes after the 2 second
  // settle wait (the next 1 second pass after it), and the sale half a second after that, as before.
  const seen = s.logged.find((x) => x.event === "capped_partial_settle")!;
  assert.ok(seen.at - syncAt >= 10_000 && seen.at - syncAt <= 10_100, `found by the next regular sync: ${seen.at - syncAt} ms after the one before`);
  const row = s.logged.find((x) => x.event === "held_exits_of_cancelled_entry")!;
  assert.ok(row.at - seen.at >= 2_000 && row.at - seen.at <= 3_000, `decided after the settle wait: ${row.at - seen.at} ms`);
  assert.ok(soldAt !== null && soldAt - landed <= 13_500 && soldAt - row.at === 500, `sold ${soldAt === null ? "never" : soldAt - landed} ms after the cancel landed, ${soldAt === null ? "" : soldAt - row.at} ms after it was found`);
  soldExactlyOnce(s, landed);
});

test("K3 with the stream staying down: the regular order sync sells exactly the 4", async () => {
  const s = await setup();
  s.r.setNow(s.at(4_000));
  await s.r.orderStreamStatus("reconnecting");
  s.r.setNow(s.at(5_100));
  for (let i = 0; i < 10; i++) await settle();
  s.sim.advance(1_000);
  const landed = s.sim.simMs;
  const soldAt = await runOn(s, 6_100, 60);
  assert.ok(soldAt !== null && soldAt - landed <= 11_000, `sold by the regular order sync: ${soldAt === null ? "never" : soldAt - landed} ms after the cancel landed`);
  soldExactlyOnce(s, landed);
});

// ------------------------------------------------------------ the rule on its own ------------------------------------------------------------

const leg = (id: string, type: "limit" | "stop", status: string, filledQty = 0) => order({ id, clientOrderId: id, symbol: "AAA", side: "sell", qty: 9, type, status, filledQty, ...(type === "stop" ? { stopPrice: 99 } : { limitPrice: 102 }) });
const entry = (status: string, qty: number, filledQty: number, legs: ReturnType<typeof leg>[]) => order({ id: "e", clientOrderId: "cyrus-e", symbol: "AAA", side: "buy", qty, status, filledQty, type: "limit", limitPrice: 100.1, legs });

test("heldExitsOfCancelledEntry: only a cancelled or expired entry with some, not all, shares bought and every live exit held", () => {
  assert.equal(heldExitsOfCancelledEntry(entry("canceled", 9, 4, [leg("t", "limit", "held"), leg("s", "stop", "held")])), true);
  assert.equal(heldExitsOfCancelledEntry(entry("expired", 9, 4, [leg("t", "limit", "held"), leg("s", "stop", "held")])), true);
  // A working entry (partly filled): its held exits wake when it fills completely (answer 3), never sold here.
  assert.equal(heldExitsOfCancelledEntry(entry("partially_filled", 9, 4, [leg("t", "limit", "held"), leg("s", "stop", "held")])), false);
  // Nothing bought: nothing to sell. Everything bought: Alpaca reports it filled, and its exits are live.
  assert.equal(heldExitsOfCancelledEntry(entry("canceled", 9, 0, [leg("t", "limit", "held"), leg("s", "stop", "held")])), false);
  assert.equal(heldExitsOfCancelledEntry(entry("filled", 9, 9, [leg("t", "limit", "new"), leg("s", "stop", "new")])), false);
  // A load entry is 1 share: it can never be partly bought, so it never matches (the load path is exactly as before).
  assert.equal(heldExitsOfCancelledEntry(entry("canceled", 1, 1, [leg("t", "limit", "held"), leg("s", "stop", "held")])), false);
  // Exits cancelled by Alpaca: no live exit at all, the existing missing-exit path (and the fast sale) as before.
  assert.equal(heldExitsOfCancelledEntry(entry("canceled", 9, 4, [leg("t", "limit", "canceled"), leg("s", "stop", "canceled")])), false);
  // An exit that is working (not held), or one that sold anything: not this case.
  assert.equal(heldExitsOfCancelledEntry(entry("canceled", 9, 4, [leg("t", "limit", "new"), leg("s", "stop", "held")])), false);
  assert.equal(heldExitsOfCancelledEntry(entry("canceled", 9, 4, [leg("t", "limit", "held", 1), leg("s", "stop", "held")])), false);
  // A sell is never an entry.
  assert.equal(heldExitsOfCancelledEntry({ ...entry("canceled", 9, 4, [leg("t", "limit", "held")]), side: "sell" }), false);
});

test("the held-exits row is stored in the run log", () => {
  assert.ok(STORED_INFO_EVENTS.has("held_exits_of_cancelled_entry"));
  assert.ok(STORED_INFO_EVENTS.has("capped_entry"));
});
