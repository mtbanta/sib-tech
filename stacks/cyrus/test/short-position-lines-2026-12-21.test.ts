// Where the short-position fixes 1 and 2 (Michael, 2026-12-17; short-position-2026-12-17.test.ts) meet change 1 of 2026-12-21 (one sale line per
// stock; sale-lines-2026-12-21.test.ts): a negative share count on one stock while other stocks' sales run side by side, a close-out and the
// daily loss stop asked during a single-stock sale, the sell gate's kept copy of the account, and a stock that turns negative in its own sale.
// Every overlap is forced on the simulated clock of sale-lines-rig.ts; nothing waits for real time. The simulator's negative counts are made up:
// how Alpaca reports a real short has not been measured. Paper trading only.
//
// NOT covered, on purpose (reported to Michael, 2026-12-21): a stock that turns short AFTER its sale's own positions read and before the sell
// reaches Alpaca. That short window existed before change 1; since change 1 the gate may also check that sell against a copy another line's sell
// read up to a second earlier, which makes it longer. It is main's own behaviour, for long positions too, and these fixes do not change it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { closeOut } from "../src/closeout.ts";
import { ensureDay } from "../src/morning.ts";
import { SyncMemory, enforceDailyLoss, syncOrders } from "../src/risk.ts";
import { ShortWatch, noteShorts } from "../src/short-watch.ts";
import { MemoryStore } from "../src/store.ts";
import { D, lineWorld } from "./sale-lines-rig.ts";

type World = ReturnType<typeof lineWorld>;
const KINDS = ["missing", "quick", "pair"] as const;
const SENTENCE = (sym: string, qty: number) => `${sym} reads ${qty} shares (a short). The stack is long only and cannot buy to cover; close it by hand in Alpaca.`;
const of = (w: World, sym: string) => w.reqs.filter((r) => r.sym === sym);
const from = (w: World, sym: string) => Math.min(...of(w, sym).map((r) => r.from));
const sellsOf = (w: World, sym: string) => w.sim.sellLog.filter((s) => s.symbol === sym);
const setQty = (w: World, sym: string, qty: number) => void (w.sim as any).positionsMap.set(sym, { qty, avg: 100 });

// The rig's world with the worker's short watch wired to the sales, and a simulator whose count can fall below 0 when a sell fills.
function world(o: Parameters<typeof lineWorld>[0] = {}) {
  const w = lineWorld(o);
  const rows: Array<Record<string, unknown>> = [];
  const alerts: string[] = [];
  const watch = new ShortWatch({ now: () => w.sim.simMs, dateOf: () => D, row: (f) => rows.push(f), alert: (t) => alerts.push(t) });
  const onShort = (sym: string, qty: number, where: any) => watch.seen(sym, qty, where);
  w.deps.onShort = onShort;
  (w.sim as any).removeShares = (sym: string, qty: number) => {
    const left = w.sim.heldQty(sym) - qty;
    if (Math.abs(left) <= 1e-9) (w.sim as any).positionsMap.delete(sym);
    else setQty(w, sym, left);
  };
  const said: Array<{ ch: string; text: string; mention: boolean }> = [];
  const say = async (ch: string, text: string, x?: { mentionOwner?: boolean }) => (said.push({ ch, text, mention: x?.mentionOwner === true }), true);
  return { ...w, rows, alerts, onShort, posts: said, say };
}
// Both exits of the entry fill in a very fast market: the entry's own records show it, and the account reads minus its shares.
function bothExitsFill(w: World, sym: string): void {
  const o = w.sim.orders.find((x) => x.symbol === sym && x.side === "buy")!;
  for (const l of o.legs) {
    l.status = "filled";
    l.filledQty = l.qty;
  }
  setQty(w, sym, o.qty - o.legs.reduce((n, l) => n + l.qty, 0));
}
const nothingLeftBehind = (w: World) => {
  const l = w.liquidator as any;
  assert.equal(l.lines.size + l.linesRunning.size + l.linesAsked.size + l.waitingForRoom.length, 0, "no line, no place and no waiting sale left behind");
  assert.equal(w.liquidator.isLiquidating(), false);
};

// ---- 1. a short beside other stocks' sales ----
for (const kind of KINDS) {
  test(`1: a stock already short, asked as a ${kind} sale beside two other stocks' sales: nothing sold for it, the others end exactly when they do without it, one row and one alert`, async () => {
    const ends = async (withShort: boolean) => {
      const w = world();
      await w.hold("AAA", 5, "gone");
      setQty(w, "AAA", -5);
      for (const s of ["BBB", "CCC"]) await w.hold(s, 5, "gone");
      const at: Record<string, number> = {};
      const syms = withShort ? ["AAA", "BBB", "CCC"] : ["BBB", "CCC"];
      let short: any = null;
      for (const s of syms) void w.own(s, 5, s === "AAA" ? kind : "missing", 200).then((r) => ((at[s] = w.now()), s === "AAA" && (short = r)));
      await w.run(() => Object.keys(at).length === syms.length);
      return { w, at, short };
    };
    const alone = await ends(false);
    const { w, at, short } = await ends(true);
    assert.deepEqual({ BBB: at.BBB, CCC: at.CCC }, alone.at, "neither blocked nor delayed");
    assert.equal(w.events.filter((e) => e.event === "sale_line_waited").length, 0);
    assert.deepEqual([short.sold, short.flat, short.freshStop], [[], false, undefined]);
    assert.deepEqual(short.shorts, [{ symbol: "AAA", qty: -5 }]);
    assert.equal(sellsOf(w, "AAA").length + w.sim.pairLog.length + w.sim.stopLog.length + w.sim.oversellAttempts, 0, "no sell, stop or pair for the short");
    for (const s of ["BBB", "CCC"]) assert.deepEqual(sellsOf(w, s).map((x) => x.qty), [5], `${s} sold once`);
    assert.deepEqual(w.rows.map((r) => [r.symbol, r.qty, r.where]), [["AAA", -5, "sale"]], "one row, however many reads showed it");
    assert.deepEqual(w.alerts, [`**Michael: AAA reads -5 shares (a short).** The stack is long only and cannot buy to cover; close it by hand in Alpaca.`]);
    nothingLeftBehind(w);
  });
}

test("1: with little room at Alpaca, a short's sale beside the others makes none of them start later than one at a time, and gives its place back", async () => {
  const starts = async (kind: (typeof KINDS)[number], tokens: number, room?: () => boolean) => {
    const w = world({ tokens, ...(room ? { room } : {}) });
    await w.hold("AAA", 5, "gone");
    setQty(w, "AAA", -5);
    const others = ["BBB", "CCC", "DDD", "EEE"];
    for (const s of others) await w.hold(s, 5, "gone");
    let n = 0;
    for (const s of ["AAA", ...others]) void w.own(s, 5, s === "AAA" ? kind : "missing", 300).then(() => n++);
    await w.run(() => n === 5, 900_000);
    assert.equal(w.sim.rejected429, 0);
    assert.equal(sellsOf(w, "AAA").length + w.sim.oversellAttempts, 0);
    for (const s of others) assert.deepEqual(sellsOf(w, s).map((x) => x.qty), [5]);
    assert.equal(w.alerts.length, 1);
    nothingLeftBehind(w);
    return others.map((s) => from(w, s));
  };
  for (const kind of KINDS) for (const tokens of [100, 120, 150, 200]) {
    const now = await starts(kind, tokens);
    const oneByOne = await starts(kind, tokens, () => false);
    now.forEach((t, i) => assert.ok(t <= oneByOne[i]!, `${kind}, ${tokens}: sale ${i + 1} at ${t}, one at a time at ${oneByOne[i]}`));
  }
});

test("1: both exits of an entry filled (the double fill): the order sync asks for no sale of it at all, so it takes no line or place, while two other stocks' sales run", async () => {
  const w = world({ room: () => false }); // any line it took would hold the others back
  const store = new MemoryStore();
  await ensureDay({ store, broker: w.broker, now: () => new Date(w.sim.simMs) } as any, D);
  const id = await w.hold("AAA", 5, "live");
  await store.insertOrder({ clientOrderId: id, tradeDate: D, symbol: "AAA", qty: 5, referencePrice: 100, stopPrice: 99, takeProfitPrice: 120, status: "filled", alpacaOrderId: null, filledQty: 5, filledAvgPrice: 100, note: null, createdAt: new Date(w.sim.simMs - 1_000).toISOString() });
  bothExitsFill(w, "AAA");
  for (const s of ["BBB", "CCC"]) await w.hold(s, 5, "gone");
  const asked: string[] = [];
  const flatten = w.liquidator.flatten.bind(w.liquidator);
  (w.liquidator as any).flatten = (o: any) => (asked.push(...(o.only ?? ["(all)"])), flatten(o));
  let n = 0;
  for (const s of ["BBB", "CCC"]) void w.own(s, 5, "missing", 300).then(() => n++);
  const day = (await store.getDay(D))!;
  void w.after(500).then(() => w.inLine("(sync)", 100, () => syncOrders({ broker: w.broker, store, now: () => new Date(w.sim.simMs), say: w.say, liquidator: w.liquidator, syncMemory: new SyncMemory(), log: w.deps.log, onShort: w.onShort } as any, day))).then(() => n++);
  await w.run(() => n === 3);
  assert.deepEqual(asked.sort(), ["BBB", "CCC"], "no sale asked for the short");
  assert.equal(sellsOf(w, "AAA").length + w.sim.oversellAttempts, 0);
  assert.deepEqual(w.rows.map((r) => [r.symbol, r.qty, r.where]), [["AAA", -5, "order sync"]]);
  assert.equal(w.alerts.length, 1);
  assert.ok((await store.listOrders(D))[0]!.closedAt, "its own exits sold all its shares, so its entry is done; the short itself is told from the account");
});

// ---- 2. a close-out and the loss stop asked during a single-stock sale, with a short present ----
// AAA's own sale is under way (it has asked Alpaca for something) when the whole-account sale is asked; CCC's is asked after it.
async function besideWhole(whole: (w: ReturnType<typeof world>, store: MemoryStore) => Promise<unknown>, more: { shortTurnsDuring?: boolean; givesWay?: boolean } = {}) {
  const w = world();
  const store = new MemoryStore();
  const stored: Array<{ event: string; data: any }> = [];
  const add = store.addEvent.bind(store);
  store.addEvent = async (level: any, event: string, data?: any) => (stored.push({ event, data }), add(level, event, data));
  await w.hold("XYZ", 5, "gone");
  if (!more.shortTurnsDuring) setQty(w, "XYZ", -5);
  for (const s of ["AAA", "CCC"]) await w.hold(s, 5, "gone");
  await w.hold("DDD", 5, "live");
  const res: Record<string, any> = {};
  void w.own("AAA", 5, "missing", 500).then((r) => (res.AAA = r));
  void w.after(600).then(() => {
    void w.inLine("(all)", 100, () => whole(w, store)).then((r) => (res.whole = r ?? null));
    void w.after(150).then(() => w.own("CCC", 5, "missing", 100)).then((r) => (res.CCC = r));
  });
  if (more.shortTurnsDuring) void w.after(1_500).then(() => bothExitsFill(w, "XYZ"));
  await w.run(() => Object.keys(res).length === 3);
  const own = of(w, "AAA");
  // (For the loss stop AAA's sale stops at its next step, main's rule: the loss stop sells those shares. For a close-out it finishes first.)
  assert.ok(Math.min(...own.map((r) => r.from)) < 600 && Math.max(...own.map((r) => r.to)) >= (more.givesWay ? 1_500 : 3_000), "AAA's sale was under way when the whole-account sale was asked");
  // Its sale's own requests (the one read before it asks for its sale is left out: the close-out's clock, the loss stop's equity).
  const sale = of(w, "(all)").filter((r) => r.from >= 800);
  assert.ok(sale.length > 0 && Math.min(...sale.map((r) => r.from)) >= Math.max(...own.map((r) => r.to)), "it waited for AAA's sale");
  assert.ok(of(w, "(all)").filter((r) => r.from < 800).every((r) => r.call === "getClock" || r.call === "getAccount"), "and sent nothing of its sale before that");
  assert.ok(of(w, "CCC").every((r) => r.from >= Math.max(...of(w, "(all)").filter((x) => x.call === "submitSell").map((x) => x.to))), "it ran alone: a sale asked after it sent nothing beside it");
  assert.equal(sellsOf(w, "XYZ").length + w.sim.oversellAttempts, 0, "no share of the short sold, and none tried");
  for (const s of ["AAA", "CCC", "DDD"]) assert.deepEqual(sellsOf(w, s).map((x) => x.qty), [5], `${s} sold once`);
  assert.equal(w.sim.heldQty("XYZ"), -5);
  assert.equal(w.alerts.filter((t) => t.includes("XYZ reads -5 shares")).length, 1, "one alert for the short");
  return { w, res, stored };
}
for (const shortTurnsDuring of [false, true]) {
  test(`2: a close-out asked during a single-stock sale, with a short ${shortTurnsDuring ? "that appears while it waits its turn" : "already there"}: waits, runs alone, ends not flat with the short named, sells none of it`, async () => {
    const { w, res, stored } = await besideWhole((x, store) => closeOut({ broker: x.broker, liquidator: x.liquidator, store, now: () => new Date(x.sim.simMs), say: x.say as any, sleep: x.after, onShort: x.onShort }, D, { closeAt: new Date(x.sim.simMs + 15 * 60_000) }), { shortTurnsDuring });
    assert.deepEqual(res.whole, { flat: false, remaining: ["XYZ"] });
    assert.ok(w.now() < 60_000, `said at once, not at the deadline (${w.now()} ms)`);
    const alerts = w.posts.filter((p) => p.ch === "alerts" && p.text.includes("NOT FLAT"));
    assert.equal(alerts.length, 1);
    assert.ok(alerts[0]!.mention && alerts[0]!.text.startsWith(`**Michael: NOT FLAT after the close-out: XYZ.** ${SENTENCE("XYZ", -5)}`), alerts[0]!.text);
    const row = stored.find((e) => e.event === "closeout_result")!.data;
    assert.deepEqual([row.flat, row.remaining, row.shorts], [false, ["XYZ"], [{ symbol: "XYZ", qty: -5 }]]);
    assert.ok(!w.posts.some((p) => p.text.includes("the account is flat")));
    nothingLeftBehind(w);
  });
}

test("2: the daily loss stop asked during a single-stock sale, with a short: waits, runs alone, names the short as one it cannot close, sells none of it", async () => {
  const { w } = await besideWhole(async (x, store) => {
    await ensureDay({ store, broker: x.broker, now: () => new Date(x.sim.simMs) } as any, D);
    await store.updateDay(D, { status: "approved", phases: { armed: "x" }, dayStartEquity: 1_000_000 });
    const fired = await enforceDailyLoss({ broker: x.broker, store, now: () => new Date(x.sim.simMs), say: x.say as any, liquidator: x.liquidator, onShort: x.onShort } as any, (await store.getDay(D))!);
    assert.equal(fired, true);
  }, { givesWay: true });
  const alerts = w.posts.filter((p) => p.ch === "alerts");
  assert.deepEqual(alerts.map((p) => p.text), [`**Michael: daily loss stop reached, and I cannot close XYZ.** ${SENTENCE("XYZ", -5)}`]);
  const cmd = w.posts.find((p) => p.ch === "commands" && p.text.includes("Daily loss stop reached"))!.text;
  assert.ok(cmd.includes("sent a sell for every long position (I will say when the account is flat)") && cmd.endsWith(SENTENCE("XYZ", -5)), cmd);
  assert.ok(!cmd.includes("everything is sold") && !cmd.includes("sold everything"));
});

// ---- 3. the sell gate's kept copy of the account ----
const ask = (w: World, sym: string, lagMs: number) => w.inLine(sym, lagMs, () => w.gate.sell({ symbol: sym, qty: 5, clientOrderId: `cyrus-x-${sym}`, reason: "test" }));

test("3: another line's read that shows the stock short is kept: its sell, checked against that copy, is refused", async () => {
  const w = world();
  for (const s of ["AAA", "BBB"]) await w.hold(s, 5, "gone");
  bothExitsFill(w, "AAA");
  let n = 0;
  void ask(w, "BBB", 200).then(() => n++);
  await w.run(() => n === 1);
  const reads = of(w, "AAA").length;
  let r: any = null;
  void ask(w, "AAA", 200).then((x) => (r = x));
  await w.run(() => r !== null);
  assert.equal(of(w, "AAA").length, reads, "the kept copy was used");
  assert.equal(r.status, "refused");
  assert.equal(w.events.find((e) => e.event === "sell_refused")!.data.held, -5);
  assert.equal(sellsOf(w, "AAA").length + w.sim.oversellAttempts, 0);
});

test("3: a read that saw the stock long, cleared by another line while under way, is not kept: after the stock turns short its sell is checked against a new read and refused", async () => {
  const w = world();
  for (const s of ["AAA", "BBB"]) await w.hold(s, 5, "gone");
  let n = 0;
  void ask(w, "BBB", 200).then(() => n++); // reads the orders to 200 ms, then the positions (taken at 300): AAA still long
  void w.after(350).then(() => {
    bothExitsFill(w, "AAA");
    w.gate.invalidate(); // another line has just cancelled something
  });
  await w.run(() => n === 1);
  let r: any = null;
  void ask(w, "AAA", 50).then((x) => (r = x));
  await w.run(() => r !== null);
  assert.equal(of(w, "AAA").filter((x) => x.call === "listPositions").length, 1, "read again");
  assert.equal(r.status, "refused");
  assert.equal(sellsOf(w, "AAA").length + w.sim.oversellAttempts, 0);
});

// ---- 3 and 4. a stock that turns short at any moment of its own sale ----
for (const kind of KINDS) {
  test(`3 and 4: a stock whose exits both fill at any moment of its own ${kind} sale, two other lines clearing and refreshing the gate's copy beside it: once its own read shows the short nothing more is sent for it`, async () => {
    let turned = 0;
    let before = 0;
    for (const lag of [100, 300]) for (const bAt of [0, 500, 1_000, 1_500]) for (let at = 50; at <= 5_000; at += 150) {
      const w = world();
      for (const s of ["AAA", "BBB", "CCC"]) await w.hold(s, 5, "gone");
      let turnedAt = Infinity;
      const askedAt: number[] = [];
      const sell = w.gate.sell.bind(w.gate);
      (w.gate as any).sell = (req: any, t: any) => (req.symbol === "AAA" && askedAt.push(w.now()), sell(req, t));
      let n = 0;
      void w.own("AAA", 5, kind, lag).then(() => n++);
      void w.after(bAt).then(() => w.own("BBB", 5, "missing", 60)).then(() => n++);
      void w.after(bAt + 200).then(() => w.own("CCC", 5, "missing", 90)).then(() => n++);
      void w.after(at).then(() => {
        if (w.sim.heldQty("AAA") !== 5 || askedAt.length > 0) return; // (its sell already asked: the next test)
        turnedAt = w.now();
        bothExitsFill(w, "AAA");
      });
      await w.run(() => n === 3);
      const name = `${lag} ms a request, the others at ${bAt}, short at ${turnedAt}`;
      if (turnedAt !== Infinity) {
        turned++;
        for (const t of askedAt) {
          // The sale's own last positions read before it asked: Alpaca took it halfway through the request.
          const read = of(w, "AAA").filter((r) => r.call === "listPositions" && r.to <= t).at(-1)!;
          assert.ok(read.from + lag / 2 <= turnedAt, `${name}: a sell asked at ${t} although the read taken at ${read.from + lag / 2} showed the short`);
        }
        if (askedAt.length === 0) before++;
        assert.ok(askedAt.length <= (kind === "pair" ? 2 : 1), `${name}: never asked again once refused (${askedAt})`);
        assert.equal(sellsOf(w, "AAA").length + w.sim.pairLog.length + w.sim.stopLog.length, 0, `${name}: nothing accepted for the short`);
        assert.equal(w.sim.heldQty("AAA"), -5);
        // A sale whose only sight of the short was the gate's refusal, or its entry's lookup, ends without telling it (as on the code reviewed on
        // 2026-12-17): the next account read does. Never twice.
        assert.ok(w.alerts.length <= 1, name);
        noteShorts(w.onShort, await w.sim.listPositions(), "order sync");
        assert.equal(w.alerts.length, 1, name);
      }
      for (const s of ["BBB", "CCC"]) assert.deepEqual(sellsOf(w, s).map((x) => x.qty), [5], `${name}: ${s} sold once`);
      nothingLeftBehind(w);
    }
    assert.ok(before > 50 && turned >= before, `the overlap was forced (${turned} times, ${before} of them before the sell was asked)`);
  });
}

test("4: an exit fills while the stack's own sell of the same shares works, so both sell them: the sale sends no second sell, and the short is alerted once", async () => {
  for (const lag of [100, 300]) for (const afterSell of [50, 400, 900, 1_400]) {
    const w = world();
    const id = await w.hold("AAA", 5, "left"); // one share taken; the take-profit's rest is still open and the sale cancels it
    for (const s of ["BBB", "CCC"]) await w.hold(s, 5, "gone");
    const tp = w.sim.orders.find((o) => o.clientOrderId === id)!.legs.find((l) => l.type === "limit")!;
    let n = 0;
    void w.own("AAA", 5, "missing", lag, { cancelIds: [tp.id] }).then(() => n++);
    for (const s of ["BBB", "CCC"]) void w.own(s, 5, "missing", 80).then(() => n++);
    const submit = w.sim.submitSell.bind(w.sim);
    w.sim.submitSell = async (x) => {
      const r = await submit(x);
      if (x.symbol === "AAA") void w.after(afterSell).then(() => {
        tp.filledQty = tp.qty; // the take-profit's rest had filled after all
        tp.status = "filled";
        (w.sim as any).removeShares("AAA", 5);
      });
      return r;
    };
    await w.run(() => n === 3);
    // The stock is short from here on: a later sale of it, as the order sync would ask with a copy of the entry from before, sends nothing.
    let again: any = null;
    void w.after(3_000).then(() => w.own("AAA", 5, "missing", lag)).then((r) => (again = r));
    await w.run(() => again !== null);
    assert.equal(w.sim.heldQty("AAA"), -5, `${lag}, ${afterSell}: both sold the shares`);
    assert.deepEqual(sellsOf(w, "AAA").map((x) => x.qty), [5], `${lag}, ${afterSell}: one sell in all`);
    assert.equal(w.sim.oversellAttempts, 0);
    assert.deepEqual(again.sold, []);
    assert.equal(w.alerts.length, 1);
    for (const s of ["BBB", "CCC"]) assert.deepEqual(sellsOf(w, s).map((x) => x.qty), [5]);
    nothingLeftBehind(w);
  }
});
