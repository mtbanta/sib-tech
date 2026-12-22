// Change 1 (Michael's approval of 2026-12-21, evening), word for word: "each stock gets its own sale line; the final check before each sell
// stays single file; close-outs, flatten and the loss stop still run alone, after any sale already under way. Tests must force both overlaps
// (two sales on the same shares; a close-out or loss stop starting beside a single-stock sale), and a no-op sale must not hold a slot or
// block other stocks. Report the replayed times for Friday's and today's 9:00 cases." On a simulated clock (sale-lines-rig.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FRIDAY, MONDAY, fitLags, lineWorld, replay, timesWithout, type Req } from "./sale-lines-rig.ts";

const soldOf = (w: ReturnType<typeof lineWorld>, sym: string) => w.sim.sellLog.filter((s) => s.symbol === sym).reduce((n, s) => n + s.qty, 0);
const span = (rs: Req[]) => ({ from: Math.min(...rs.map((r) => r.from)), to: Math.max(...rs.map((r) => r.to)) });
const of = (w: ReturnType<typeof lineWorld>, sym: string) => w.reqs.filter((r) => r.sym === sym);

test("two sales on the same shares asked together: one line, one after the other; the shares are sold once, never oversold", async () => {
  for (const kinds of [["missing", "missing"], ["quick", "missing"], ["missing", "quick"], ["pair", "missing"]] as const) {
    const w = lineWorld();
    await w.hold("AAA", 5, "gone");
    let ended = 0;
    let firstEnd = -1;
    void w.own("AAA", 5, kinds[0], 300).then(() => (ended++, (firstEnd = w.now())));
    const second = w.inLine("AAA2", 300, () => w.own("AAA", 5, kinds[1], 300)); // the same stock
    void second.then(() => ended++);
    const asked = w.reqs.length;
    await w.run(() => ended === 2);
    assert.equal(w.sim.oversellAttempts, 0, `${kinds}: no sell above what is free`);
    if (kinds[0] === "pair") assert.equal(w.sim.pairLog.length, 1, "one exit pair");
    else assert.equal(soldOf(w, "AAA"), 5, `${kinds}: sold once`);
    assert.ok(asked <= 1, `only the first had started when both were asked (${asked})`);
    assert.ok(firstEnd > 0);
    // Nothing of the two overlaps: at no moment are two requests of this stock's line in flight from different sales (each sale's own requests
    // in a round may be sent side by side; the second sale's first request comes after the first sale's end).
    assert.ok(of(w, "AAA").some((r) => r.from >= firstEnd), "the second looked again after the first had ended");
  }
});

test("different stocks run side by side: each takes what it takes alone, and neither waits for the other", async () => {
  const alone = lineWorld();
  await alone.hold("AAA", 5, "gone");
  let t1 = -1;
  void alone.own("AAA", 5, "pair", 400).then(() => (t1 = alone.now()));
  await alone.run(() => t1 >= 0);
  const w = lineWorld();
  const ends: Record<string, number> = {};
  for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 5, "gone");
  for (const s of ["AAA", "BBB", "CCC"]) void w.own(s, 5, "pair", 400).then(() => (ends[s] = w.now()));
  await w.run(() => Object.keys(ends).length === 3);
  assert.equal(w.sim.pairLog.length, 3);
  assert.ok(Math.max(...Object.values(ends)) < t1 + 3 * 1_300, `the last ended at ${Math.max(...Object.values(ends))} ms (alone: ${t1}); only the gate is shared`);
  assert.ok(Math.max(...Object.values(ends)) < 2 * t1, "well under one after the other");
  assert.ok(!w.events.some((e) => e.event === "sale_recheck" && e.data.queued), "none waited its turn");
});

test("the final check stays single file: at most one sell on its way to Alpaca at any moment, and no other sale's gate reads during it", async () => {
  const w = lineWorld();
  const syms = ["AAA", "BBB", "CCC", "DDD", "EEE"];
  for (const s of syms) await w.hold(s, 5, "gone");
  let n = 0;
  for (const [i, s] of syms.entries()) void w.own(s, 5, i % 2 ? "missing" : "pair", 200 + 70 * i).then(() => n++);
  await w.run(() => n === syms.length);
  const sells = w.reqs.filter((r) => r.call === "submitSell").sort((a, b) => a.from - b.from);
  assert.equal(sells.length, syms.length);
  for (let i = 1; i < sells.length; i++) assert.ok(sells[i]!.from >= sells[i - 1]!.to, `sell ${i} (${sells[i]!.sym}) asked at ${sells[i]!.from}, the one before answered at ${sells[i - 1]!.to}`);
  assert.equal(w.sim.oversellAttempts, 0);
});

for (const [reason, more] of [["close-out", {}], ["flatten command", {}], ["daily loss stop", { priority: true, maxRounds: 1 }]] as const) {
  test(`a ${reason} asked beside single-stock sales: it runs alone, after those under way; one waiting in a line stands aside, a later one waits for it`, async () => {
    const w = lineWorld();
    for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 5, "gone");
    await w.hold("DDD", 5, "live");
    const res: Record<string, any> = {};
    void w.own("AAA", 5, "missing", 500).then((r) => (res.AAA = r));
    void w.own("BBB", 5, "missing", 700).then((r) => (res.BBB = r));
    let all = false;
    let late = -1;
    void w.after(600).then(() => {
      void w.own("AAA", 5, "missing", 500).then((r) => (res.AAA2 = r)); // waits in AAA's line
      void w.whole(reason, 100, more).then(() => (all = true));
      late = w.now();
      void w.inLine("late", 0, () => w.own("CCC", 5, "missing", 500)).then((r) => (res.CCC = r)); // asked after it
    });
    await w.run(() => all && Object.keys(res).length === 4);
    const whole = span(of(w, "(all)"));
    const own = w.reqs.filter((r) => r.sym === "AAA" || r.sym === "BBB");
    assert.ok(late > 0 && own.length > 0);
    assert.ok(whole.from >= Math.max(...own.map((r) => r.to)), `the ${reason} started at ${whole.from}, the sales under way ended at ${Math.max(...own.map((r) => r.to))}`);
    // The one asked after it waits for it, then looks and finds nothing left to sell (as before change 1).
    assert.ok(of(w, "CCC").every((r) => r.from >= whole.to), "the one asked after it sent nothing until it had ended");
    assert.deepEqual(res.CCC.sold, []);
    assert.ok(!res.CCC.stoodAside, "it waited its turn rather than standing aside");
    assert.equal(res.AAA2.stoodAside, "whole account", "the one waiting in a line stood aside");
    assert.equal(w.sim.oversellAttempts, 0, "no sell above what is free");
    for (const s of ["AAA", "BBB", "CCC", "DDD"]) assert.equal(soldOf(w, s), reason === "daily loss stop" && s === "DDD" && soldOf(w, s) === 0 ? 0 : 5, `${s} sold once`);
  });
}

test("a whole-account sale asked while another runs waits for it (one at a time, as before)", async () => {
  const w = lineWorld();
  await w.hold("AAA", 5, "live");
  let n = 0;
  let firstEnd = -1;
  void w.whole("close-out", 300).then(() => (n++, (firstEnd = w.now())));
  void w.inLine("x", 0, () => w.liquidator.flatten({ reason: "flatten command", tradeDate: "2026-11-02" } as any)).then(() => n++);
  await w.run(() => n === 2);
  assert.ok(w.reqs.filter((r) => r.sym === "x").every((r) => r.from >= firstEnd));
  assert.equal(soldOf(w, "AAA"), 5);
  assert.equal(w.sim.oversellAttempts, 0);
});

test("a quick sale that finds the exits kept holds up no other stock, with room or without: the others end long before it", async () => {
  for (const room of [undefined, () => false]) {
    const w = lineWorld(room ? { room } : {});
    await w.hold("AAA", 5, "live"); // Alpaca keeps its exits: the quick sale sells nothing
    await w.hold("BBB", 5, "gone");
    const ends: Record<string, number> = {};
    void w.own("AAA", 5, "quick", 350).then(() => (ends.AAA = w.now()));
    void w.own("BBB", 5, "pair", 200).then(() => (ends.BBB = w.now()));
    await w.run(() => Object.keys(ends).length === 2);
    assert.ok(ends.BBB! < ends.AAA!, `BBB ended at ${ends.BBB}, the no-op at ${ends.AAA}`);
    assert.equal(w.events.filter((e) => e.event === "sale_line_waited").length, 0, "nobody waited for room (a quick sale takes none from another kind)");
    assert.equal(soldOf(w, "AAA"), 0);
    assert.equal(w.sim.pairLog.length, 1);
  }
});

test("without Alpaca's room a second line waits, first come first served, and starts when room comes back during the first sale, not only at its end", async () => {
  let ok = false;
  const w = lineWorld({ room: () => ok });
  for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 5, "gone");
  const ends: Record<string, number> = {};
  void w.own("AAA", 5, "missing", 600).then(() => (ends.AAA = w.now()));
  void w.own("BBB", 5, "missing", 100).then(() => (ends.BBB = w.now()));
  void w.own("CCC", 5, "missing", 100).then(() => (ends.CCC = w.now()));
  void w.after(1_000).then(() => (ok = true));
  await w.run(() => Object.keys(ends).length === 3);
  assert.ok(span(of(w, "BBB")).from >= 1_000 && span(of(w, "BBB")).from < ends.AAA!, `BBB started at ${span(of(w, "BBB")).from}, AAA ended at ${ends.AAA}`);
  assert.ok(span(of(w, "BBB")).from <= span(of(w, "CCC")).from);
  const waited = w.events.filter((e) => e.event === "sale_line_waited").map((e) => e.data.symbol);
  assert.deepEqual(waited, ["BBB", "CCC"]);
  // Having waited, each reads its entry's shares again right before it sells.
  for (const s of ["BBB", "CCC"]) assert.equal(w.events.filter((e) => e.event === "sale_recheck" && e.data.symbol === s && e.data.queued).length, 1);
});

test("never any room: the sales still go, one at a time; once a whole-account sale is asked, the waiting ones stand aside, sending nothing", async () => {
  const w = lineWorld({ room: () => false });
  for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 5, "gone");
  let n = 0;
  for (const s of ["AAA", "BBB", "CCC"]) void w.own(s, 5, "missing", 300).then(() => n++);
  await w.run(() => n === 3);
  for (const s of ["AAA", "BBB", "CCC"]) assert.equal(soldOf(w, s), 5);
  assert.ok(span(of(w, "BBB")).from >= span(of(w, "AAA")).to && span(of(w, "CCC")).from >= span(of(w, "BBB")).to);

  const v = lineWorld({ room: () => false });
  for (const s of ["AAA", "BBB", "CCC"]) await v.hold(s, 5, "gone");
  const res: any[] = [];
  for (const s of ["AAA", "BBB", "CCC"]) void v.own(s, 5, "missing", 300).then((r) => res.push([s, r.stoodAside ?? null]));
  let all = false;
  void v.after(400).then(() => v.whole("close-out", 100)).then(() => (all = true));
  await v.run(() => all && res.length === 3);
  assert.deepEqual(res.filter((x) => x[1]).map((x) => x[0]).sort(), ["BBB", "CCC"]);
  assert.equal(of(v, "BBB").length + of(v, "CCC").length, 0);
  for (const s of ["AAA", "BBB", "CCC"]) assert.equal(soldOf(v, s), 5);
  assert.equal(v.sim.oversellAttempts, 0);
});

test("the close-out time comes while sales wait for room: at their turn they stand aside, sending nothing", async () => {
  let may = true;
  const w = lineWorld({ room: () => false, ownSalesMayRun: () => may });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 5, "gone");
  const res: Record<string, any> = {};
  void w.own("AAA", 5, "missing", 300).then((r) => (res.AAA = r));
  void w.own("BBB", 5, "missing", 300).then((r) => (res.BBB = r));
  void w.after(500).then(() => (may = false));
  await w.run(() => Object.keys(res).length === 2);
  assert.equal(res.BBB.stoodAside, "close-out");
  assert.equal(of(w, "BBB").length, 0);
});

test("a sale that throws ends its line and gives its place back", async () => {
  const w = lineWorld({ room: () => false });
  for (const s of ["AAA", "BBB"]) await w.hold(s, 5, "gone");
  let threw = 0;
  let done = 0;
  const run = (w.liquidator as any).run.bind(w.liquidator);
  (w.liquidator as any).run = async (o: any, q: any) => {
    if (o.only?.[0] === "AAA" && threw === 0) {
      threw++;
      await w.after(200);
      throw new Error("thrown (test)");
    }
    return run(o, q);
  };
  void w.own("AAA", 5, "missing", 100).catch(() => done++);
  void w.own("BBB", 5, "missing", 100).then(() => done++);
  void w.own("AAA", 5, "missing", 100).then(() => done++);
  await w.run(() => done === 3);
  assert.equal(soldOf(w, "AAA"), 5);
  assert.equal(soldOf(w, "BBB"), 5);
  assert.equal(w.liquidator.isLiquidating(), false);
  assert.equal((w.liquidator as any).lines.size + (w.liquidator as any).linesRunning.size + (w.liquidator as any).waitingForRoom.length, 0, "nothing left behind");
  assert.equal((w.liquidator as any).alone, null);
});

test("the gate: a read under way when another line's sale clears the view is not kept, so the next sell reads again", async () => {
  const w = lineWorld();
  for (const s of ["AAA", "BBB"]) await w.hold(s, 5, "gone");
  let n = 0;
  const reads = () => w.reqs.filter((r) => r.call === "listPositions").length;
  void w.inLine("BBB", 200, () => w.gate.sell({ symbol: "BBB", qty: 5, clientOrderId: "cyrus-x-b", reason: "test" })).then(() => n++);
  void w.after(150).then(() => w.gate.invalidate()); // AAA's sale has just cancelled something
  await w.run(() => n === 1);
  const before = reads();
  void w.inLine("AAA", 200, () => w.gate.sell({ symbol: "AAA", qty: 5, clientOrderId: "cyrus-x-a", reason: "test" })).then(() => n++);
  await w.run(() => n === 2);
  assert.equal(reads(), before + 1, "AAA's check read the account again");
});

test("random mixes of single-stock and whole-account sales: never above what is free, whole-account sales always alone, nothing sold twice", async () => {
  let seed = 20261221;
  const rnd = () => ((seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
  for (let trial = 0; trial < 60; trial++) {
    const w = lineWorld({ tokens: 90 + Math.floor(rnd() * 111) });
    const syms = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF"];
    for (const s of syms) await w.hold(s, 5, rnd() < 0.7 ? "gone" : "live");
    let left = 0;
    for (let i = 0; i < 10; i++) {
      left++;
      const at = Math.floor(rnd() * 6_000);
      const lag = 50 + Math.floor(rnd() * 500);
      const kind = (["pair", "missing", "quick"] as const)[Math.floor(rnd() * 3)]!;
      const sym = syms[Math.floor(rnd() * syms.length)]!;
      const isWhole = rnd() < 0.15;
      void w.after(at).then(async () => {
        if (isWhole) await w.whole("close-out", lag);
        else await w.own(sym, 5, kind, lag);
        left--;
      });
    }
    await w.run(() => left === 0);
    assert.equal(w.sim.oversellAttempts, 0, `trial ${trial}: no sell above what is free`);
    for (const s of syms) assert.ok(soldOf(w, s) <= 5, `trial ${trial}: ${s} sold ${soldOf(w, s)} of 5`);
    // Whole-account requests never share a moment with a single-stock sale's.
    const all = of(w, "(all)");
    const own = w.reqs.filter((r) => r.sym !== "(all)" && r.sym !== "?");
    for (const a of all) for (const b of own) assert.ok(a.to <= b.from || b.to <= a.from, `trial ${trial}: a whole-account request (${a.from} to ${a.to}) beside ${b.sym}'s (${b.from} to ${b.to})`);
    assert.equal(w.sim.rejected429, 0, `trial ${trial}: no rate-limit answer`);
  }
});

// Group 1 round 1, B1: sales that must cancel their own exits first, with Alpaca slow to cancel, send far more requests each (every look while they
// wait is 2). Side by side they must not use Alpaca's room up: no rate-limit answer, and about the reserve of 80 kept from 180 (78 at the lowest here).
test("ten or six sales at once, each waiting on its own slow cancel (3, 8 and 11 s): no rate-limit answer, at least 75 left, every share sold or protected", async () => {
  for (const kind of ["missing", "pair"] as const) for (const cancelMs of [3_000, 8_000, 11_000]) for (const k of [6, 10]) {
    const w = lineWorld({ tokens: 180 });
    w.sim.cancelMs = cancelMs;
    const syms = Array.from({ length: k }, (_, i) => String.fromCharCode(65 + i).repeat(3));
    for (const s of syms) await w.hold(s, 3, "left");
    let n = 0;
    for (const s of syms) {
      const cancelIds = w.sim.orders.find((o) => o.symbol === s)!.legs.filter((l) => ["new", "accepted", "held", "partially_filled", "pending_cancel"].includes(l.status)).map((l) => l.id);
      assert.ok(cancelIds.length > 0, "an exit is still open");
      void w.own(s, 3, kind, 100, { cancelIds }).then(() => n++);
    }
    await w.run(() => n === k, 900_000);
    const name = `${k} ${kind}, cancels ${cancelMs} ms`;
    assert.equal(w.sim.rejected429, 0, name);
    assert.ok(w.sim.lowestTokens >= 75, `${name}: lowest ${w.sim.lowestTokens}`);
    assert.equal(w.sim.oversellAttempts, 0, name);
    for (const s of syms) assert.ok(w.sim.heldQty(s) === 0 || w.sim.pairLog.some((x) => x.symbol === s), `${name}: ${s}`);
  }
});

// The room rule never makes a sale later than one at a time (the code before change 1), whatever the room.
test("with little room, no sale starts later than it would one at a time", async () => {
  const starts = async (tokens: number, room?: () => boolean) => {
    const w = lineWorld({ tokens, ...(room ? { room } : {}) });
    const syms = Array.from({ length: 10 }, (_, i) => String.fromCharCode(65 + i).repeat(3));
    for (const s of syms) await w.hold(s, 3, "gone");
    let n = 0;
    for (const s of syms) void w.own(s, 3, "missing", 350).then(() => n++);
    await w.run(() => n === 10, 900_000);
    assert.equal(w.sim.rejected429, 0);
    return syms.map((s) => span(of(w, s)).from);
  };
  for (const tokens of [100, 120, 150, 200]) {
    const now = await starts(tokens);
    const oneByOne = await starts(tokens, () => false);
    now.forEach((t, i) => assert.ok(t <= oneByOne[i]!, `${tokens}: sale ${i + 1} at ${t}, one at a time at ${oneByOne[i]}`));
  }
});

// Group 1 round 2's finding: a real quick sale waiting beside a no-op one was overtaken by other kinds asked after it, and then waited for them too.
test("with little room, a waiting quick sale is not held back by sales asked after it: sold no later than one at a time", async () => {
  const soldAt = async (tokens: number, others: number, oneByOne: boolean) => {
    const w = lineWorld({ tokens });
    const later = Array.from({ length: others }, (_, i) => String.fromCharCode(67 + i).repeat(3));
    await w.hold("AAA", 3, "live"); // the no-op: its exits are kept
    await w.hold("BBB", 3, "gone");
    for (const s of later) await w.hold(s, 3, "gone");
    const plan = [["AAA", "quick"], ["BBB", "quick"], ...later.map((s) => [s, "missing"] as const)] as ReadonlyArray<readonly [string, "quick" | "missing"]>;
    let n = 0;
    let before: Promise<unknown> = Promise.resolve();
    plan.forEach(([s, kind], i) => {
      const asked = w.after(100 * (i + 1));
      const turn = oneByOne ? Promise.all([asked, before]) : asked;
      before = turn.then(() => w.own(s, 3, kind, 350)).then(() => n++);
    });
    await w.run(() => n === plan.length, 900_000);
    assert.equal(w.sim.oversellAttempts, 0);
    assert.equal(soldOf(w, "AAA"), 0);
    assert.equal(soldOf(w, "BBB"), 3);
    return w.sim.sellLog.find((x) => x.symbol === "BBB")!.at;
  };
  for (const tokens of [100, 110, 120, 130]) for (const others of [1, 3, 6]) {
    const now = await soldAt(tokens, others, false);
    const single = await soldAt(tokens, others, true);
    assert.ok(now <= single, `${tokens}, ${others} asked after it: sold ${now - single} ms later than one at a time`);
  }
});

// The replay (each case alone takes what it took on the day after its turn; the request times are fitted). On the code before change 1 the
// same replay gives Friday 8.41, 11.80, 16.15 and 22.90 s and Monday 7.46, 20.35, 32.53, 34.25 and 35.79 s, within 6 percent of the days' own.
test("the 9:00 cases replayed: Friday's worst under 10 s (24.0 s on the day), Monday's under 8 s (35.1 s on the day)", async () => {
  for (const [cs, worst] of [[FRIDAY, 10], [MONDAY, 8]] as const) {
    const { end, w } = await replay(cs, await fitLags(cs));
    const t = timesWithout(cs, end);
    for (const [s, v] of Object.entries(t)) assert.ok(v < worst, `${s} ${v} s`);
    assert.equal(w.sim.rejected429, 0);
    assert.equal(w.sim.oversellAttempts, 0);
  }
});
