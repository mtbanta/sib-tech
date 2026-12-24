// The resume fix (Michael's yes of 2026-12-24, entry 241): after the daily loss stop has fired and Michael has sent `resume`, a database that then
// fails no longer makes the worker sell everything held; the loss stop sells again only if the loss is at the limit. Paper only, simulator only.
// Times are UTC on a standard-time day (15:00 is 9:00 AM CT). The day's loss limit is the suggested 200 dollars.
import { test } from "node:test";
import assert from "node:assert/strict";
import { world, type Options } from "./db-outage-rig.ts";
import { settle } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { CachingStore } from "../src/caching-store.ts";
import { ensureDay } from "../src/morning.ts";
import { enforceDailyLoss, LossStopMemory } from "../src/risk.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { SUGGESTED_LIMITS } from "../src/limits.ts";
import { CONTROL_STOP, MemoryStore, type StopFlag, type Store } from "../src/store.ts";
import { D } from "./rig.ts";

type W = Awaited<ReturnType<typeof world>>;
const fired = (x: W) => x.commands().filter((t) => /\*\*Daily loss stop reached\*\*/.test(t)).length;
const sells = (x: W) => x.sim.sellLog.length;
const flag = (x: W) => x.mem.getControl<StopFlag>(CONTROL_STOP);

let bbb = ""; // BBB's client order id
// AAA is held, the loss reaches the limit, the loss stop fires and sells it; then `resume` (unless `resume` is false) and BBB is held.
// `hide`: the open list leaves out a filled entry with its live exits (sim-broker.ts). The loss stop's retry then sells only shares no exit
// holds; without it, it cancels a healthy bracket's exits and sells.
async function firedThenResumed(o: Options & { resume?: boolean; stillPast?: boolean; hide?: boolean } = {}): Promise<W> {
  const x = await world(o);
  x.sim.hideFilledParents = o.hide === true;
  await x.run("15:00:00", 5000);
  await x.enter("AAA");
  x.sim.cash -= 500;
  await x.run("15:00:30");
  assert.equal(fired(x), 1, "the loss stop fired");
  assert.equal(x.sim.heldQty("AAA"), 0, "and sold");
  assert.equal((await flag(x))?.on, true);
  if (!o.stillPast) x.sim.cash += 500;
  if (o.resume !== false) {
    x.says("resume", "15:01:00");
    await x.run(o.stillPast ? "15:01:03" : "15:01:20");
    if (!o.stillPast) assert.equal((await flag(x))?.on, false, "resumed");
  }
  const b = await x.enter("BBB");
  await x.run("15:02:00");
  bbb = b;
  return x;
}

for (const o of [{ mode: "refuse" }, { mode: "hang", hangMs: 20_000 }, { mode: "late", hangMs: 3_000 }] as Options[])
  test(`fired, \`resume\`, then the database fails (${o.mode}): nothing is sold and BBB keeps its stop`, async () => {
    const x = await firedThenResumed(o);
    const before = sells(x);
    x.db.down = true;
    await x.run("15:07:00");
    assert.equal(x.sim.heldQty("BBB"), 10, "still held");
    assert.equal(sells(x), before, "no sale");
    assert.equal(x.bare("BBB"), 0, "its stop was never cancelled");
    assert.equal(fired(x), 1);
    x.db.down = false;
    await x.run("15:08:00");
    assert.equal(x.sim.heldQty("BBB"), 10, "nor when the database is back");
    assert.equal((await flag(x))?.on, false);
  });

test("the same, and BBB then loses its stop (the open list hides filled entries): it is protected or sold once, by the missing-exit check", async () => {
  const x = await firedThenResumed({ hide: true });
  x.db.down = true;
  await x.run("15:03:00");
  assert.equal(x.sim.heldQty("BBB"), 10);
  x.live(false);
  x.sim.cancelExitsAtFill(bbb);
  await x.run("15:05:00");
  assert.ok(x.bare("BBB") <= 20, String(x.bare("BBB")));
  assert.equal(x.count("loss_stop_sale_retried"), 0, "never the loss stop's retry");
  assert.equal(fired(x), 1);
  assert.equal(x.sim.oversellAttempts, 0);
});

for (const o of [{ mode: "refuse" }, { mode: "hang", hangMs: 20_000 }] as Options[])
  test(`the loss reaches the limit again in the outage (${o.mode}): it fires once more, sells, and is saved when the database is back`, async () => {
    const x = await firedThenResumed(o);
    x.db.down = true;
    await x.run("15:03:00");
    assert.equal(x.sim.heldQty("BBB"), 10);
    x.sim.cash -= 500;
    await x.run("15:04:30");
    assert.equal(x.sim.heldQty("BBB"), 0, "sold");
    assert.equal(fired(x), 2, "said once more, not on every check");
    x.db.down = false;
    await x.run("15:06:00");
    assert.equal((await flag(x))?.on, true, "the new stop is saved");
    assert.equal(fired(x), 2);
    assert.equal(x.sim.oversellAttempts, 0);
  });

test("the loss reaches the limit again in the outage and that sale is refused: it is tried again from memory until it sells", async () => {
  const x = await firedThenResumed();
  x.db.down = true;
  await x.run("15:03:00");
  x.sim.refuseSellIf = () => true;
  x.sim.cash -= 500;
  await x.run("15:03:20");
  assert.equal(x.sim.heldQty("BBB"), 10, "refused");
  x.sim.refuseSellIf = null;
  await x.run("15:05:00");
  assert.equal(x.sim.heldQty("BBB"), 0, "sold by the retry");
  assert.equal(fired(x), 2);
  assert.equal(x.sim.oversellAttempts, 0);
});

test("`resume` while the loss is still past the limit: it fires again, as before this fix", async () => {
  const x = await firedThenResumed({ stillPast: true });
  assert.equal(fired(x), 2);
  assert.equal(x.sim.heldQty("BBB"), 0);
  assert.equal((await flag(x))?.on, true);
});

test("no `resume`: with the database down the loss stop keeps selling what is held, as before", async () => {
  const x = await firedThenResumed({ resume: false });
  assert.equal(x.sim.heldQty("BBB"), 0, "sold by the retry with the database up");
  x.db.down = true;
  await x.enter("CCC").catch(() => undefined); // its record cannot be saved
  x.sim.fillEntry(x.sim.orders.at(-1)!.clientOrderId, 100);
  await x.run("15:04:00");
  assert.equal(x.sim.positionsCount(), 0);
  assert.equal(fired(x), 1);
});

// Group 1 round 1, B1: the copy is read after the flag's read has failed, never before it.
test("the flag's read hangs, `resume` is saved meanwhile, and then that read fails: nothing is sold", async () => {
  const x = await world({ hangMs: 20_000 });
  x.sim.hideFilledParents = false; // so the retry would sell a healthy bracket
  await x.run("15:00:00", 5000);
  await x.enter("AAA");
  x.sim.cash -= 500;
  await x.run("15:00:30");
  assert.equal(fired(x), 1);
  x.sim.cash += 500;
  x.db.hangIf = (m, a) => m === "getControl" && a[0] === CONTROL_STOP; // only reads of the flag hang, then fail; writes work
  await x.run("15:00:40");
  x.says("resume", "15:00:42");
  await x.run("15:00:50");
  assert.equal((await flag(x))?.on, false, "the resume is saved");
  await x.enter("BBB");
  await x.run("15:03:00");
  assert.ok(x.count("loss_stop_flag_unreadable") > 0, "the flag could not be read");
  assert.equal(x.count("loss_stop_sale_retried"), 0, "the loss stop's sale is not tried again");
  assert.equal(x.sim.heldQty("BBB"), 10, "still held");
  assert.equal(x.bare("BBB"), 0);
  assert.equal(fired(x), 1);
});

// N2: the look-back of the first check after a restart, still owed when the database fails, through the whole worker.
for (const [name, dip, held] of [["before", "2026-11-02T15:00:10Z", 10], ["after", "2026-11-02T15:01:50Z", 0]] as const)
  test(`a restart after a resume, the look-back fails once, then the database fails: a dip ${name} the resume ${held ? "sells nothing" : "fires it"}`, async () => {
    const x = await firedThenResumed();
    let ok = false, answered = 0;
    x.sim.getEquityHistoryToday = async () => {
      if (!ok) throw new Error("history failed (test)");
      answered++;
      return [{ atMs: Date.parse(dip), equity: 19_000 }, { atMs: Date.parse("2026-11-02T15:02:00Z"), equity: 20_000 }];
    };
    x.restart();
    await x.run("15:02:20");
    assert.equal(x.store.lastSeenControl<StopFlag>(CONTROL_STOP)?.on, false, "the copy holds the resume");
    x.db.down = true;
    await x.run("15:02:25");
    ok = true;
    await x.run("15:04:00");
    assert.ok(answered > 0, "the look-back ran");
    assert.equal(x.sim.heldQty("BBB"), held);
  });

// ---------- the rule itself, without the worker ----------
const AAA = { symbol: "AAA", qty: 20, marketValue: 1000, avgEntryPrice: 50, unrealizedPl: 0 };
const LOSS: StopFlag = { on: true, at: "2026-11-02T15:00:00.000Z", reason: "daily loss stop reached (500.00 dollars)" };
const RESUME: StopFlag = { on: false, at: "2026-11-02T15:30:00.000Z", reason: "resume" };
const PLAIN: StopFlag = { on: true, at: "2026-11-02T15:40:00.000Z", reason: "stop command" };
// An approved, armed day (start equity 20,000, limit 200) at 16:00 UTC holding AAA, over the caching store with no cache lifetime.
async function unit(o: { equity: number; firedHere: boolean; flags: StopFlag[]; plainStore?: boolean }) {
  const mem = new MemoryStore();
  const store: Store = o.plainStore ? mem : new CachingStore(mem, Date.now, { controlTtlMs: 0, dayTtlMs: 0 });
  const broker = new FakeBroker();
  const now = new Date("2026-11-02T16:00:00Z");
  const say = (async () => true) as any;
  const lossMemory = new LossStopMemory();
  const deps = { broker, store, now: () => now, say, lossMemory, liquidator: new Liquidator({ broker, gate: new SellGate({ broker, say, nowMs: () => now.getTime() }), now: () => now, sleep: async () => undefined }) };
  await ensureDay(deps, D);
  await store.updateDay(D, { status: "approved", dayStartEquity: 20000, limits: { ...SUGGESTED_LIMITS, dailyLossStopUsd: 200, maxPositionUsd: 1000 }, decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "x", armed: "x" } });
  for (const f of o.flags) await store.setControl(CONTROL_STOP, f);
  if (o.firedHere) lossMemory.firedDate = D;
  const day = (await store.getDay(D))!;
  broker.positions = [{ ...AAA }];
  broker.account = { ...broker.account, equity: o.equity };
  const read = mem.getControl.bind(mem);
  const down = (on: boolean) => void (mem.getControl = on ? async () => { throw new Error("the flag read failed (test)"); } : read);
  down(true);
  const check = async (opts = {}) => {
    const r = await enforceDailyLoss(deps, day, opts);
    await settle();
    return r;
  };
  return { mem, store, broker, deps, day, check, down, held: () => broker.positions.length, lossMemory };
}

test("unreadable flag, fired in this process: the last copy decides", async () => {
  const cases: Array<[string, StopFlag[], number, boolean, number]> = [
    // name, flags stored in order, equity, fires, positions left
    ["resumed, loss under the limit", [LOSS, RESUME], 19_900, false, 1],
    ["resumed, loss at the limit", [LOSS, RESUME], 19_800, true, 0],
    ["resumed, then a plain stop, under the limit", [LOSS, RESUME, PLAIN], 19_900, false, 1],
    ["resumed, then a plain stop, past the limit (the equity check runs when the flag cannot be read, entry 2)", [LOSS, RESUME, PLAIN], 19_500, true, 0],
    ["still in force: the sale is tried again, not fired again", [LOSS], 19_900, false, 0],
    ["resumed, and fired again since", [LOSS, RESUME, LOSS], 19_900, false, 0],
  ];
  for (const [name, flags, equity, fires, left] of cases) {
    const u = await unit({ equity, firedHere: true, flags });
    assert.equal(await u.check(), fires, name);
    assert.equal(u.held(), left, name);
  }
});

test("unreadable flag with no copy (a store that keeps none): this process's memory that it fired decides, as before", async () => {
  const u = await unit({ equity: 19_900, firedHere: true, flags: [LOSS, RESUME], plainStore: true });
  assert.equal(await u.check(), false);
  assert.equal(u.held(), 0, "the sale is tried again");
});

test("fired before a restart (not in this process), the copy says in force and the flag cannot be read: only the equity check, as before", async () => {
  const under = await unit({ equity: 19_900, firedHere: false, flags: [LOSS] });
  assert.equal(await under.check(), false);
  assert.equal(under.held(), 1, "no retry of the sale: the missing-exit check watches (lossStopFromCopy)");
  const past = await unit({ equity: 19_500, firedHere: false, flags: [LOSS] });
  assert.equal(await past.check(), true);
  assert.equal(past.held(), 0);
});

test("a `resume` that could not be saved is not remembered: the loss stop stays in force", async () => {
  const u = await unit({ equity: 19_900, firedHere: true, flags: [LOSS] });
  const write = u.mem.setControl.bind(u.mem);
  u.mem.setControl = async () => { throw new Error("the write failed (test)"); };
  await assert.rejects(u.store.setControl(CONTROL_STOP, RESUME));
  u.mem.setControl = write;
  assert.equal(await u.check(), false);
  assert.equal(u.held(), 0, "the sale is tried again");
});

test("the first check after a restart, flag read once and then unreadable: a dip before the `resume` does not fire it, one after it does", async () => {
  for (const [dipAt, fires] of [["2026-11-02T15:00:00Z", false], ["2026-11-02T15:45:00Z", true]] as const) {
    const u = await unit({ equity: 19_900, firedHere: false, flags: [LOSS, RESUME] });
    u.broker.getEquityHistoryToday = async () => [{ atMs: Date.parse(dipAt), equity: 19_500 }, { atMs: Date.parse("2026-11-02T15:50:00Z"), equity: 19_900 }];
    assert.equal(await u.check({ rederive: true }), fires, dipAt);
    assert.equal(u.held(), fires ? 0 : 1, dipAt);
  }
});

test("the first check after a restart with a loss stop or a plain stop in the copy: the dip still counts from the open, as before", async () => {
  for (const f of [{ ...LOSS, at: "2026-11-02T15:30:00.000Z" }, PLAIN]) {
    const u = await unit({ equity: 19_900, firedHere: false, flags: [f] });
    u.broker.getEquityHistoryToday = async () => [{ atMs: Date.parse("2026-11-02T15:00:00Z"), equity: 19_500 }];
    assert.equal(await u.check({ rederive: true }), true, f.reason);
  }
});
