// Michael's yes of 2026-12-22 (entry 227 of builds/c2-decisions-in-force.md), word for word: "build the loss stop change (it stays in charge for the
// rest of the day after stop or flatten, until resume), and correct the stop reply." The whole worker against the fake broker, with the store
// main.ts uses (CachingStore), and that store alone. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AlpacaError } from "../src/alpaca-trading.ts";
import { CachingStore } from "../src/caching-store.ts";
import { plainStop } from "../src/commands.ts";
import { goRefusal } from "../src/midday.ts";
import { CONTROL_STOP, MemoryStore, isLossStop, ownerStopOver, type StopFlag } from "../src/store.ts";
import { FakeBroker } from "./helpers.ts";
import { D, rig, settle, z } from "./rig.ts";

const LOSS = "daily loss stop reached (900.00 dollars)";
const lossFlag = (at = z("15:00:00").toISOString()): StopFlag => ({ on: true, at, reason: LOSS });
const own = (at = z("15:01:00").toISOString()): StopFlag => ({ on: true, at, reason: "owner command (stop)" });
const over = (o: StopFlag) => (c: StopFlag | null) => ownerStopOver(c, o);
const pos = (symbol: string) => ({ symbol, qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 });

// A worker in its session, armed, with two positions Alpaca refuses to sell; `fire` puts the loss past the limit.
async function day(db = new MemoryStore(), broker = new FakeBroker()) {
  const clock = { simMs: z("12:00:00").getTime(), advanceTo(ms: number) { this.simMs = ms; } };
  const store = new CachingStore(db, () => clock.simMs);
  const r = rig<FakeBroker, CachingStore>({ store, broker, simClock: clock, midday: false });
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
  assert.deepEqual(ownerStopOver({ ...lossFlag(), at: "2026-11-03T04:30:00.000Z" }, own("2026-11-03T04:40:00.000Z")), { ...lossFlag(), at: "2026-11-03T04:30:00.000Z" }, "the ET date, not the UTC one");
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
  const q = await day(p.db, p.broker);
  q.r.ownerSays("stop", z("15:00:30").toISOString());
  await q.r.at("15:00:31");
  await settle();
  assert.deepEqual(q.db.control.get(CONTROL_STOP), before);
});
