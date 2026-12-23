// Michael's yes of 2026-12-22 (entry 227 of builds/c2-decisions-in-force.md), word for word: "build the loss stop change (it stays in charge for the
// rest of the day after stop or flatten, until resume), and correct the stop reply." The whole worker against the fake broker, with the store
// main.ts uses (CachingStore), and that store alone. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AlpacaError } from "../src/alpaca-trading.ts";
import { CachingStore } from "../src/caching-store.ts";
import { CommandProcessor, plainStop } from "../src/commands.ts";
import { goRefusal } from "../src/midday.ts";
import { CONTROL_STOP, MemoryStore, isLossStop, ownerStopOver, type StopFlag } from "../src/store.ts";
import { NextSessionFinder } from "../src/morning.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";
import { D, rig, settle, z } from "./rig.ts";

const LOSS = "daily loss stop reached (900.00 dollars)";
const lossFlag = (at = z("15:00:00").toISOString()): StopFlag => ({ on: true, at, reason: LOSS });
const own = (at = z("15:01:00").toISOString()): StopFlag => ({ on: true, at, reason: "owner command (stop)" });
const over = (o: StopFlag) => (c: StopFlag | null) => ownerStopOver(c, o);
const pos = (symbol: string) => ({ symbol, qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 });

// A worker in its session, armed, with two positions Alpaca refuses to sell; `fire` puts the loss past the limit.
async function day(db = new MemoryStore(), broker = new FakeBroker(), bot = new FakeBot()) {
  const clock = { simMs: z("12:00:00").getTime(), advanceTo(ms: number) { this.simMs = ms; } };
  const store = new CachingStore(db, () => clock.simMs);
  const r = rig<FakeBroker, CachingStore>({ store, broker, bot, simClock: clock, midday: false });
  const flag = () => store.getControl<StopFlag>(CONTROL_STOP);
  const sells = (s: string) => broker.calls.filter((c) => c.fn === "submitSell" && (c.args[0] as any).symbol === s).length;
  let refuse = true;
  broker.onSell = async () => { if (refuse) throw new AlpacaError("refused (test)", 403); };
  return { r, db, broker, store, flag, sells, allow: () => void (refuse = false) };
}
async function open(p: Awaited<ReturnType<typeof day>>) {
  await p.r.at("2026-11-01T22:10:00Z");
  p.r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await p.r.at("2026-11-01T22:20:10Z");
  for (const t of ["14:15:00", "14:25:00", "14:30:05"]) await p.r.at(t);
}
async function fired() {
  const p = await day();
  await open(p);
  p.broker.positions = [pos("AAA"), pos("BBB")];
  p.broker.account = { ...p.broker.account, equity: 10_000 };
  await p.r.at("15:00:00");
  await settle();
  assert.ok(isLossStop(await p.flag()), "the loss stop fired");
  assert.equal(p.broker.positions.length, 2, "and nothing could be sold");
  return p;
}

test("the rule: today's loss stop stays; anything else is replaced by his own stop, as before", () => {
  assert.deepEqual(ownerStopOver(lossFlag(), own()), lossFlag());
  assert.deepEqual(ownerStopOver(null, own()), own());
  assert.deepEqual(ownerStopOver({ ...lossFlag(), on: false }, own()), own(), "cleared by `resume`");
  assert.deepEqual(ownerStopOver(own(z("14:00:00").toISOString()), own()), own());
  assert.deepEqual(ownerStopOver(lossFlag("2026-11-01T20:00:00.000Z"), own()), own(), "one left on from an earlier day");
  assert.deepEqual(ownerStopOver({ ...lossFlag(), at: "2026-11-03T04:30:00.000Z" }, own("2026-11-03T04:40:00.000Z")), { ...lossFlag(), at: "2026-11-03T04:30:00.000Z" }, "the same ET date");
  assert.deepEqual(ownerStopOver(lossFlag("2026-11-02T20:30:00.000Z"), own("2026-11-03T00:10:00.000Z")), lossFlag("2026-11-02T20:30:00.000Z"), "7:10 PM ET the same evening: the ET date, not the UTC one");
  assert.deepEqual(ownerStopOver(lossFlag("2026-11-03T00:10:00.000Z"), own("2026-11-03T14:40:00.000Z")), own("2026-11-03T14:40:00.000Z"), "the next ET day, the same UTC date");
});

for (const command of ["stop", "flatten"] as const) {
  test(`\`${command}\` after the loss stop fired: the flag stays the loss stop's, and it sells what is held once Alpaca accepts it`, async () => {
    const p = await fired();
    const before = await p.flag();
    p.r.ownerSays(command, z("15:00:20").toISOString());
    await p.r.at("15:00:21");
    await settle();
    assert.deepEqual(await p.flag(), before, "same reason, same time");
    assert.deepEqual(p.db.control.get(CONTROL_STOP), before, "and in the database");
    p.allow();
    for (const t of ["15:01:30", "15:02:10", "15:02:50"]) await p.r.at(t);
    assert.equal(p.broker.positions.length, 0, "sold by the loss stop's own retry");
    assert.equal(plainStop(await p.flag()), false, "so `load afternoon` and the own-stop deploy route stay shut");
    assert.equal(goRefusal({ hasCycle: true, pause: { on: true } as any, flat: true, stop: await p.flag() }), "the daily loss stop is in force");
  });
}

test("the `stop` reply after the loss stop says who is in charge and does not promise protective stops; an own stop's reply is unchanged", async () => {
  const p = await fired();
  p.r.ownerSays("stop", z("15:00:20").toISOString());
  await p.r.at("15:00:21");
  const said = p.r.said("commands").find((t) => t.includes("Stopped. No new entries."))!;
  assert.match(said, /The daily loss stop fired today and stays in charge until `resume`: it keeps selling any position still held/);
  assert.doesNotMatch(said, /keep their protective stops/);

  const q = await day();
  await open(q);
  q.r.ownerSays("stop", z("15:00:20").toISOString());
  await q.r.at("15:00:21");
  assert.match(q.r.said("commands").at(-1)!, /Stopped\. No new entries\. Cancelled 0 unfilled entries\. Open positions keep their protective stops and will be closed at the end of the day/);
  assert.equal((await q.flag())!.reason, "owner command (stop)");
});

test("his own `stop` keeps positions, as before: nothing is sold", async () => {
  const p = await day();
  await open(p);
  p.allow();
  p.r.ownerSays("stop", z("15:00:20").toISOString());
  await p.r.at("15:00:21");
  const sold = p.broker.count("submitSell");
  p.broker.account = { ...p.broker.account, equity: 10_000 };
  await p.r.at("15:00:40");
  assert.equal(p.broker.count("submitSell"), sold, "the loss stop does not act over his own stop (unchanged)");
});

test("`resume` ends it: a `stop` after that is his own", async () => {
  const p = await fired();
  p.allow();
  await p.r.at("15:00:40");
  p.broker.account = { ...p.broker.account, equity: 20_000 }; // back inside the limit, so the loss stop does not fire again
  p.r.ownerSays("resume", z("15:01:00").toISOString());
  await p.r.at("15:01:01");
  assert.equal((await p.flag())!.on, false);
  p.r.ownerSays("stop", z("15:02:00").toISOString());
  await p.r.at("15:02:01");
  assert.equal((await p.flag())!.reason, "owner command (stop)");
});

test("the store: today's loss stop known in memory is kept with no database read, and is in force before the first wait", async () => {
  const db = new MemoryStore();
  let reads = 0;
  const get = db.getControl.bind(db);
  (db as any).getControl = (k: string) => (reads++, get(k));
  let t = 0;
  const s = new CachingStore(db, () => t);
  await s.setControl(CONTROL_STOP, lossFlag());
  t = 3_600_000; // long past the memory's normal life
  const p = s.setOwnerStop(own(), over(own()));
  assert.equal(reads, 0);
  assert.deepEqual(await s.getControl(CONTROL_STOP), lossFlag());
  assert.deepEqual(await p, lossFlag());
  await s.setControl(CONTROL_STOP, { ...own(), on: false });
  assert.deepEqual(await s.setOwnerStop(own(), over(own())), own());
  assert.equal(reads, 0);
});

test("the store just after a start: his stop is believed at once, then the database's loss stop from today is found and kept", async () => {
  const db = new MemoryStore();
  await db.setControl(CONTROL_STOP, lossFlag());
  const s = new CachingStore(db, () => 0);
  const p = s.setOwnerStop(own(), over(own()));
  assert.equal((await s.getControl<StopFlag>(CONTROL_STOP))!.on, true, "no entry can slip in while the database answers");
  assert.deepEqual(await p, lossFlag());
  assert.deepEqual([await s.getControl(CONTROL_STOP), db.control.get(CONTROL_STOP), s.hasUnsavedStop()], [lossFlag(), lossFlag(), false]);
});

test("the database down: his stop still reports a failed save, stays in force, and the later save keeps the loss stop (saved before, or never saved)", async () => {
  // Never saved: the loss stop fired while the database was down.
  const db = new MemoryStore();
  const s = new CachingStore(db, () => 0);
  db.failing = true;
  await assert.rejects(s.setControl(CONTROL_STOP, lossFlag()));
  await assert.rejects(s.setOwnerStop(own(), over(own())));
  assert.deepEqual(await s.getControl(CONTROL_STOP), lossFlag());
  db.failing = false;
  assert.equal(await s.retryUnsavedStop(), true);
  assert.deepEqual(db.control.get(CONTROL_STOP), lossFlag());

  // Saved by an earlier run of the program; this one starts with the database down.
  const db2 = new MemoryStore();
  await db2.setControl(CONTROL_STOP, lossFlag());
  const s2 = new CachingStore(db2, () => 0);
  db2.failing = true;
  await assert.rejects(s2.setOwnerStop(own(), over(own())));
  await assert.rejects(s2.setOwnerStop({ ...own(), reason: "owner command (flatten)" }, over(own())), "and again");
  assert.equal((await s2.getControl<StopFlag>(CONTROL_STOP))!.on, true);
  db2.failing = false;
  assert.equal(await s2.retryUnsavedStop(), true);
  assert.deepEqual([db2.control.get(CONTROL_STOP), await s2.getControl(CONTROL_STOP), s2.hasUnsavedStop()], [lossFlag(), lossFlag(), false]);
});

test("the loss stop fires, or `resume` comes, while his stop is still being decided just after a start: the later one wins", async () => {
  for (const later of [lossFlag(z("15:01:01").toISOString()), { ...own(), on: false, reason: "owner command (resume)" }]) {
    const db = new MemoryStore();
    const s = new CachingStore(db, () => 0);
    let go: () => void = () => undefined;
    const gate = new Promise<void>((ok) => (go = ok));
    const get = db.getControl.bind(db);
    (db as any).getControl = async (k: string) => (await gate, get(k));
    const a = s.setOwnerStop(own(), over(own()));
    const b = s.setControl(CONTROL_STOP, later);
    go();
    await Promise.all([a, b]);
    assert.deepEqual([db.control.get(CONTROL_STOP), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [later, later, false]);
  }
});

test("a restart, then `stop` as the first command: the loss stop is still in charge", async () => {
  const p = await fired();
  const before = await p.flag();
  const q = await day(p.db, p.broker, p.r.bot); // the same Discord channel, so the command is a new message
  let asked = 0;
  const set = q.store.setOwnerStop.bind(q.store);
  q.store.setOwnerStop = (o, d) => (asked++, set(o, d));
  q.r.ownerSays("stop", z("15:00:30").toISOString());
  await q.r.at("15:00:31");
  await settle();
  assert.equal(asked, 1, "his command was handled");
  assert.ok(q.r.said("commands").some((t) => t.includes("The daily loss stop fired today and stays in charge until `resume`")));
  assert.deepEqual(q.db.control.get(CONTROL_STOP), before);
});

// ---- Group 1, round 1 ----
// A database whose next calls can be held back or made to fail, one by one.
function heldDb(start: StopFlag | null = null) {
  const db = new MemoryStore();
  if (start) db.control.set(CONTROL_STOP, start);
  const get = db.getControl.bind(db);
  const set = db.setControl.bind(db);
  const reads: Array<Promise<void>> = [];
  const writes: Array<Promise<void>> = [];
  (db as any).getControl = async (k: string) => { const v = await get(k); await reads.shift(); return v; };
  (db as any).setControl = async (k: string, v: unknown) => { await writes.shift(); return set(k, v); };
  const hold = (list: Array<Promise<void>>) => { let go!: () => void; list.push(new Promise((ok) => (go = ok))); return go; };
  const fail = () => { const p = Promise.reject(new Error("write failed (test)")); p.catch(() => undefined); writes.push(p); };
  return { db, reads, writes, hold, fail, stored: () => db.control.get(CONTROL_STOP) as StopFlag | undefined };
}
const turns = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

test("the loss stop fires while his stop's read waits and the writes fail: his stop is not called saved; the retry stores the loss stop", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  const go = h.hold(h.reads);
  const a = s.setOwnerStop(own(), over(own()));
  const b = s.setControl(CONTROL_STOP, lossFlag());
  h.fail();
  h.fail();
  go();
  await assert.rejects(a, /write failed/);
  await assert.rejects(b, /write failed/);
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [undefined, lossFlag(), true]);
  assert.equal(await s.retryUnsavedStop(), true);
  assert.deepEqual(h.stored(), lossFlag());
});

test("his stop while an earlier `resume` is still being written, the flag never read: his stop is the one in force and stored", async () => {
  const h = heldDb(lossFlag("2026-11-01T20:00:00.000Z"));
  let t = 0;
  const s = new CachingStore(h.db, () => t);
  const go = h.hold(h.writes);
  const a = s.setControl(CONTROL_STOP, { ...own(), on: false, reason: "owner command (resume)" });
  const b = s.setOwnerStop(own(), over(own()));
  t = 60_000; // however long the write takes
  assert.deepEqual(await s.getControl(CONTROL_STOP), own());
  go();
  await a;
  assert.deepEqual(await s.getControl(CONTROL_STOP), own(), "the `resume` landing does not take his later stop away");
  assert.deepEqual(await b, own());
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [own(), own(), false]);
});

test("the same, and his stop's own save fails: he is told so, his stop is in force all the same, and the retry stores it", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  const go = h.hold(h.writes);
  const a = s.setControl(CONTROL_STOP, { ...own(), on: false, reason: "owner command (resume)" });
  h.fail();
  const b = s.setOwnerStop(own(), over(own()));
  go();
  await a;
  await assert.rejects(b, /write failed/);
  assert.deepEqual([await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [own(), true]);
  assert.equal(await s.retryUnsavedStop(), true);
  assert.deepEqual(h.stored(), own());
});

// ---- Group 1, round 2 ----
test("the loss stop fires while his `stop` is being written, then `flatten` comes: the loss stop stays in charge, every save working", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  await s.getControl(CONTROL_STOP); // read before: off
  const goStop = h.hold(h.writes);
  const goLoss = h.hold(h.writes);
  const a = s.setOwnerStop(own(), over(own()));
  await turns();
  const b = s.setControl(CONTROL_STOP, lossFlag());
  goStop();
  assert.deepEqual(await a, lossFlag(), "his reply names the flag in force");
  const flatten: StopFlag = { ...own(), reason: "owner command (flatten)" };
  const c = s.setOwnerStop(flatten, over(flatten));
  goLoss();
  await b;
  assert.deepEqual(await c, lossFlag());
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [lossFlag(), lossFlag(), false]);
});

test("the same, and the loss stop's own save fails: it stays in force and the retry stores it", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  await s.getControl(CONTROL_STOP);
  const goStop = h.hold(h.writes);
  h.fail();
  const a = s.setOwnerStop(own(), over(own()));
  await turns();
  const b = s.setControl(CONTROL_STOP, lossFlag());
  goStop();
  await a;
  await assert.rejects(b, /write failed/);
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [own(), lossFlag(), true]);
  assert.equal(await s.retryUnsavedStop(), true);
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP)], [lossFlag(), lossFlag()]);
});

test("just after a start, the loss stop fires during his stop's read and only the loss stop's own save fails: the loss stop is stored by his write", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  const go = h.hold(h.reads);
  h.writes.push(Promise.resolve());
  h.fail();
  const a = s.setOwnerStop(own(), over(own()));
  const b = s.setControl(CONTROL_STOP, lossFlag());
  go();
  assert.deepEqual(await a, lossFlag());
  await assert.rejects(b, /write failed/);
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP)], [lossFlag(), lossFlag()]);
});

test("just after a start with today's loss stop stored: his first stop's read fails, and his second comes while the retry runs: the loss stop stays", async () => {
  const h = heldDb(lossFlag());
  const s = new CachingStore(h.db, () => 0);
  const bad = Promise.reject(new Error("read failed (test)"));
  bad.catch(() => undefined);
  h.reads.push(bad);
  await assert.rejects(s.setOwnerStop(own(), over(own())), /read failed/);
  const go = h.hold(h.reads);
  const retry = s.retryUnsavedStop();
  await turns();
  const again = own(z("15:01:10").toISOString());
  const b = s.setOwnerStop(again, over(again));
  go();
  await retry;
  assert.deepEqual(await b, lossFlag());
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [lossFlag(), lossFlag(), false]);
});

// ---- Group 1, round 3 (entry 231) ----
for (const lossSaved of [true, false]) {
  test(`just after a start: his stop's read fails, the retry reads, he sends \`resume\`, then the loss stop fires: the earlier \`resume\` does not turn it off (its own save ${lossSaved ? "works" : "fails"})`, async () => {
    const h = heldDb();
    const s = new CachingStore(h.db, () => 0);
    const bad = Promise.reject(new Error("read failed (test)"));
    bad.catch(() => undefined);
    h.reads.push(bad);
    await assert.rejects(s.setOwnerStop(own(), over(own())), /read failed/);
    const goRead = h.hold(h.reads);
    const retry = s.retryUnsavedStop();
    await turns();
    const off = { ...own(z("15:01:10").toISOString()), on: false, reason: "owner command (resume)" };
    const resume = s.setControl(CONTROL_STOP, off);
    const flag = lossFlag(z("15:01:11").toISOString());
    h.writes.push(Promise.resolve(), Promise.resolve()); // the retry's write and the `resume`'s
    const goLoss = lossSaved ? h.hold(h.writes) : (h.fail(), () => undefined);
    const loss = s.setControl(CONTROL_STOP, flag);
    loss.catch(() => undefined);
    goRead();
    await retry;
    await resume;
    await turns();
    assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [off, flag, true], "the `resume` is stored, the newer loss stop is in force and still to be saved");
    const again = own(z("15:01:12").toISOString());
    if (lossSaved) {
      const b = s.setOwnerStop(again, over(again)); // a `stop` in that gap does not take over
      goLoss();
      await loss;
      assert.deepEqual(await b, flag);
    } else {
      await assert.rejects(loss, /write failed/);
      assert.equal(await s.retryUnsavedStop(), true, "kept for the retry, as the alert says");
    }
    assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [flag, flag, false]);
  });
}

test("the loss stop fires again: its flag turned off while the loss is still past the limit, the next check 5 seconds later sets it again and sells", async () => {
  const p = await fired();
  await p.r.at("15:00:05");
  await settle();
  const sold = p.sells("AAA");
  await p.store.setControl(CONTROL_STOP, { ...own(z("15:00:06").toISOString()), on: false, reason: "owner command (resume)" });
  assert.equal((await p.flag())!.on, false);
  p.allow();
  await p.r.at("15:00:10");
  await settle();
  const flag = (await p.flag())!;
  assert.ok(isLossStop(flag) && flag.at >= z("15:00:10").toISOString(), JSON.stringify(flag));
  assert.deepEqual(p.db.control.get(CONTROL_STOP), flag, "and in the database");
  assert.ok(p.sells("AAA") > sold);
  assert.equal(p.broker.positions.length, 0, "sold by the new first sale");
});

test("the same with the loss back inside the limit: it does not fire again", async () => {
  const p = await fired();
  await p.r.at("15:00:05");
  await settle();
  await p.store.setControl(CONTROL_STOP, { ...own(z("15:00:06").toISOString()), on: false, reason: "owner command (resume)" });
  p.broker.account = { ...p.broker.account, equity: 20_000 };
  p.allow();
  await p.r.at("15:00:10");
  await settle();
  assert.equal((await p.flag())!.on, false);
  assert.equal(p.broker.positions.length, 2);
});

test("just after a start with the database down: his stop, then the loss stop, neither saved; the later save stores the loss stop", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  h.db.failing = true;
  await assert.rejects(s.setOwnerStop(own(), over(own())));
  await assert.rejects(s.setControl(CONTROL_STOP, lossFlag()));
  h.db.failing = false;
  assert.equal(await s.retryUnsavedStop(), true);
  assert.deepEqual([h.stored(), await s.getControl(CONTROL_STOP)], [lossFlag(), lossFlag()]);
});

test("the loss stop fires during his stop's write and its own save fails once: the loss stop stays in force and is stored by the retry", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  const go = h.hold(h.writes);
  const a = s.setOwnerStop(own(), over(own()));
  await turns(); // its read is done, its write waits
  h.fail();
  const b = s.setControl(CONTROL_STOP, lossFlag());
  go();
  assert.deepEqual(await a, lossFlag(), "the flag in force");
  await assert.rejects(b, /write failed/);
  assert.deepEqual([await s.getControl(CONTROL_STOP), s.hasUnsavedStop()], [lossFlag(), true]);
  assert.equal(await s.retryUnsavedStop(), true);
  assert.deepEqual(h.stored(), lossFlag());
});

test("a read of the flag (the gate's) already waiting when his stop comes, just after a start, answers \"on\"", async () => {
  const h = heldDb();
  const s = new CachingStore(h.db, () => 0);
  const goRead = h.hold(h.reads);
  const goOwn = h.hold(h.reads);
  const gate = s.getControl<StopFlag>(CONTROL_STOP);
  await turns();
  const a = s.setOwnerStop(own(), over(own()));
  goRead();
  assert.equal((await gate)?.on, true);
  goOwn();
  assert.deepEqual(await a, own());
});

test("with a cancelled afternoon screen the line says there is no more trading today, also once the loss has recovered; after the close the reply has no selling words", async () => {
  for (const [at, close] of [["17:00:00", false], ["21:30:00", true]] as const) {
    for (const command of ["stop", "flatten"]) {
      const store = new MemoryStore(); // a store without setOwnerStop: read, then written
      await store.createDay({ tradeDate: D, isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00"), status: "approved", dayStartEquity: 20_000, suggested: null, limits: { maxPositionUsd: 250, dailyLossStopUsd: 200, maxTradesPerMinute: 20, borrowingCap: 1 }, decided: {}, liveList: null, phases: { armed: "x" } } as any);
      await store.setControl(CONTROL_STOP, lossFlag());
      const broker = new FakeBroker(); // equity 20,000: the loss has recovered
      const bot = new FakeBot();
      const now = () => z(at);
      const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, now), now, sessions: new NextSessionFinder(broker), log: () => undefined, dayWritten: () => undefined, cancelAfternoonScreen: () => true } as any);
      await proc.poll();
      bot.say(command, now());
      await proc.poll();
      await settle();
      const said = bot.posts.map((p) => p.text).join("\n");
      assert.ok(said.includes("The daily loss stop is in force, so there is no more trading today."), said);
      assert.ok(!said.includes("To try again"), said);
      if (command === "stop") assert.equal(said.includes("it keeps selling any position still held"), !close, said);
      assert.deepEqual(await store.getControl(CONTROL_STOP), lossFlag());
    }
  }
});
