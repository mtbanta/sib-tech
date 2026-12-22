// Michael's answer 1 of 2026-12-21, night (entry 225 of builds/c2-decisions-in-force.md), word for word: "Emergency close-out: yes. More tries with
// growing waits, up to a fixed number and ending at the close." The worker's passes fail (or hang) near the close, so only the emergency close-out
// (worker.ts emergencyCloseoutIfNeeded) sells. The whole worker against the simulated Alpaca with positions answered late is in
// oversize-refusal-2026-12-21.test.ts; here each rule is alone, on the fake broker, a pass every 5 s. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EMERGENCY_CLOSEOUT_TRIES } from "../src/worker.ts";
import { FakeBroker } from "./helpers.ts";
import { D, rig, settle, z } from "./rig.ts";

const CLOSE = "21:00:00";
const pos = (symbol: string) => ({ symbol, qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 });
const never = () => new Promise<never>(() => undefined);

async function world(o: { closeoutMinutes?: number; close?: string; symbols?: string[] } = {}) {
  const broker = new FakeBroker();
  const close = o.close ?? CLOSE;
  broker.calendar = [{ date: D, open: "09:30", close: close === CLOSE ? "16:00" : "13:00" }];
  broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: z(close).toISOString() };
  const logs: Array<{ event: string; data: any; at: number }> = [];
  let now = 0;
  const r = rig({ broker, closeoutMinutes: o.closeoutMinutes ?? 15, midday: false, log: (_l, event, data) => void logs.push({ event, data, at: now }) });
  await r.at("2026-11-01T22:10:00Z");
  await r.at("14:15:00");
  broker.positions = (o.symbols ?? ["AAA"]).map(pos);
  const w = r.worker as any;
  const pass = w.pass.bind(w);
  const mode = { is: "throws" as "throws" | "degraded" | "works" | "hangs" };
  w.pass = async () => {
    if (mode.is === "throws") throw new Error("the database is unreachable (test)");
    if (mode.is === "hangs") await never();
    if (mode.is === "degraded") w.passDegraded = true;
    else await pass();
  };
  const sells: Array<{ at: number; symbol: string }> = [];
  const refuse = { on: true };
  broker.onSell = async (s) => {
    sells.push({ at: now, symbol: s.symbol });
    if (refuse.on) throw new Error("refused (test)");
  };
  // The worker's passes from one time to another, one every 5 s; `each` sees the clock reads of every pass.
  const run = async (from: string, to: string, each: (reads: number, tried: boolean) => void = () => undefined) => {
    for (let t = z(from).getTime(); t <= z(to).getTime(); t += 5_000) {
      now = t;
      if (!broker.clock.isOpen || t >= z(close).getTime()) broker.clock = { ...broker.clock, isOpen: false, nextClose: "2026-11-03T21:00:00.000Z" };
      const [reads, n] = [broker.count("getClock"), tries().length];
      if (mode.is === "hangs" && !w.ticking) {
        r.setNow(new Date(t).toISOString()); // this pass never ends: it is not waited for
        void r.worker.tick();
        await settle();
      } else await r.at(new Date(t).toISOString());
      each(broker.count("getClock") - reads, tries().length > n);
    }
  };
  const tries = () => logs.filter((x) => x.event === "emergency_closeout");
  const after = (from: string) => tries().map((x) => (x.at - z(from).getTime()) / 1_000);
  return { r, w, broker, logs, sells, refuse, mode, run, tries, after };
}
const told = (x: Awaited<ReturnType<typeof world>>, words: string) => x.r.said("alerts").filter((t) => t.includes(words)).length;

test("while nothing sells it is tried again after 20 s, 40 s, then every 60 s, from 30 minutes before the close to the close; no try starts after it, each alert is posted once, and no clock is read between tries", async () => {
  const x = await world({ closeoutMinutes: 30 });
  await x.run("20:25:00", "20:29:55");
  assert.equal(x.tries().length, 0, "not before the close-out's time");
  await x.run("20:30:00", "21:10:00", (reads, tried) => { if (!tried && x.tries().length > 0 && x.broker.clock.isOpen) assert.equal(reads, 0, "no clock read between tries"); });
  assert.deepEqual(x.after("20:30:00"), [0, 20, 60, ...Array.from({ length: 28 }, (_, i) => 120 + 60 * i)]);
  assert.equal(x.tries().length, EMERGENCY_CLOSEOUT_TRIES, "the fixed number reaches the last minute");
  assert.ok(Math.max(...x.sells.map((s) => s.at)) < z(CLOSE).getTime(), "no try from the close on (the clock stands still inside a try here)");
  assert.equal(told(x, "closing everything from the broker's clock alone"), 1);
  assert.equal(told(x, "NOT FLAT"), 1);
  assert.equal(x.r.pings.at(-1), "fail");
});

test("the fixed number of tries holds even when the close is further away", async () => {
  const x = await world({ closeoutMinutes: 60 });
  await x.run("20:00:00", "20:59:55");
  assert.equal(x.tries().length, EMERGENCY_CLOSEOUT_TRIES);
  assert.ok(x.tries().at(-1)!.at < z("20:31:00").getTime(), "and nothing in the half hour after the last");
});

test("a further try that sells ends the tries, and says the account is flat", async () => {
  const x = await world();
  await x.run("20:45:00", "20:45:15");
  assert.equal(x.broker.positions.length, 1);
  x.refuse.on = false;
  await x.run("20:45:20", "20:59:55");
  assert.equal(x.broker.positions.length, 0);
  assert.ok(x.tries().length <= 3 && x.tries().at(-1)!.data.flat, "none after it saw the account flat");
  assert.equal(x.r.said("trading").filter((t) => t.includes("Close-out done: the account is flat.")).length, 1);
  assert.equal(told(x, "NOT FLAT"), 1);
});

test("a try that throws is tried again, and Michael is told NOT FLAT by the first that ends", async () => {
  const x = await world();
  const flatten = x.w.liquidator.flatten.bind(x.w.liquidator);
  x.w.liquidator.flatten = async () => { throw new Error("the sale broke (test)"); };
  await x.run("20:45:00", "20:45:15");
  assert.equal(x.tries().length, 1);
  assert.equal(told(x, "NOT FLAT"), 0);
  x.w.liquidator.flatten = flatten;
  await x.run("20:45:20", "20:50:00");
  assert.deepEqual(x.after("20:45:00"), [0, 20, 60, 120, 180, 240, 300]);
  assert.equal(told(x, "NOT FLAT"), 1);
});

test("a pass that ran to its end on the day record in memory started the regular close-out itself: no further emergency try", async () => {
  const x = await world();
  x.mode.is = "degraded";
  await x.run("20:45:00", "20:59:55");
  assert.equal(x.tries().length, 1, "the first only, as before");
  x.mode.is = "throws";
  await x.run("20:59:55", "20:59:55");
  assert.equal(x.tries().length, 2, "the passes throw again: it takes over");
});

test("the passes work again between tries: the regular close-out takes over, no emergency try follows it once flat", async () => {
  const x = await world();
  await x.run("20:45:00", "20:45:30");
  assert.equal(x.tries().length, 2);
  x.mode.is = "works";
  x.refuse.on = false;
  await x.run("20:45:35", "20:46:00");
  assert.equal(x.broker.positions.length, 0, "sold by the regular close-out");
  assert.equal(x.tries().length, 2);
  x.mode.is = "throws";
  await x.run("20:46:05", "20:59:55");
  assert.equal(x.tries().length, 2, "the passes fail again: the account is flat, nothing to try");
});

test("a further emergency try waits after the regular close-out's last try too", async () => {
  const x = await world();
  await x.run("20:45:00", "20:47:00");
  assert.equal(x.tries().length, 4);
  x.mode.is = "works";
  await x.run("20:47:05", "20:47:05");
  assert.equal(x.w.lastCloseoutAttempt, z("20:47:05").getTime(), "the regular close-out tried");
  x.mode.is = "throws";
  await x.run("20:47:10", "20:48:10");
  assert.deepEqual(x.after("20:47:05").slice(4), [60]);
});

test("a further try is urgent work of the shared request budget: refused it is not a try, and in the last 2 minutes it is never refused", async () => {
  const x = await world({ closeoutMinutes: 5 });
  await x.run("20:55:00", "20:55:00");
  const held = x.w.budget.tryReserve("P1", 60, { fiveSec: false, label: "other urgent work (test)" });
  assert.ok(!("ok" in held), "the minute is taken");
  await x.run("20:55:05", "20:57:55");
  assert.equal(x.tries().length, 1);
  await x.run("20:58:00", "20:58:15");
  assert.equal(x.tries().length, 2, "forced");
  held.end();
  assert.equal(x.w.emergency.tries, 2);
  assert.ok(x.w.budget.totals.P1 > 0, "its requests are counted in the budgeted minute");
});

test("with more than ten positions a further try sells ten, in turn", async () => {
  const names = Array.from({ length: 14 }, (_, i) => `S${String.fromCharCode(65 + i)}`);
  const x = await world({ symbols: names });
  await x.run("20:45:00", "20:45:00");
  const n = x.sells.length;
  await x.run("20:45:05", "20:45:20");
  assert.deepEqual(new Set(x.sells.slice(n).map((s) => s.symbol)), new Set(names.slice(0, 10)));
  const m = x.sells.length;
  await x.run("20:45:25", "20:47:30");
  assert.ok(names.slice(10).every((s) => x.sells.slice(m).some((y) => y.symbol === s)), "the rest in the next");
});

test("the main loop hangs: the watchdog's tries go on the same way, on a half day too", async () => {
  const x = await world({ close: "18:00:00" });
  x.mode.is = "hangs";
  await x.run("17:40:00", "17:44:55");
  assert.equal(x.tries().length, 0);
  await x.run("17:45:00", "18:10:00");
  assert.deepEqual(x.after("17:45:00"), [0, 20, 60, ...Array.from({ length: 13 }, (_, i) => 120 + 60 * i)]);
  assert.equal(told(x, "My main loop is stuck near the close"), 1);
  assert.equal(told(x, "NOT FLAT"), 1);
});

test("a try still running is never doubled: neither by a pass nor by the regular close-out", async () => {
  const x = await world();
  await x.run("20:45:00", "20:45:15");
  let release: () => void = () => undefined;
  const gate = new Promise<void>((go) => (release = go));
  x.broker.onSell = async () => { await gate; };
  x.r.setNow("20:45:20");
  void x.r.worker.tick();
  await settle();
  const n = x.broker.count("submitSell");
  x.mode.is = "works";
  await x.run("20:45:25", "20:47:30");
  assert.equal(x.broker.count("submitSell"), n, "one sale under way, no other");
  release();
  await settle();
  assert.equal(x.broker.positions.length, 0);
});

// ---- The guards, each alone (group 1, round 1: a deliberate break of each must be caught) ----
const notice = "closing everything from the broker's clock alone";
// Calls the emergency close-out as its callers do, without waiting for it.
const ask = async (x: Awaited<ReturnType<typeof world>>) => {
  void x.w.emergencyCloseoutIfNeeded("Trouble (test)").catch(() => undefined);
  await settle();
};
const held = () => {
  let open: () => void = () => undefined;
  const wait = new Promise<void>((go) => (open = go));
  return { wait, open: async () => { open(); await settle(); } };
};

test("guard: while the first try's own post is unanswered, no second try starts", async () => {
  const x = await world();
  const post = held();
  const say = x.w.say.bind(x.w);
  x.w.say = async (c: string, t: string, o: unknown) => { if (t.includes(notice)) await post.wait; return say(c, t, o); };
  x.r.setNow("20:45:30");
  await ask(x);
  await ask(x);
  assert.equal(x.w.emergency.tries, 0);
  assert.equal(x.broker.count("submitSell"), 0);
  await post.open();
  assert.equal(x.w.emergency.tries, 1);
});

test("guard: two callers in the clock read at once make one first try and one post", async () => {
  const x = await world();
  x.r.setNow("20:45:30");
  await Promise.all([x.w.emergencyCloseoutIfNeeded("one"), x.w.emergencyCloseoutIfNeeded("two")]);
  assert.equal(x.tries().length, 1);
  assert.equal(told(x, notice), 1);
});

test("guard: the regular close-out does not start beside a running emergency try, first or further", async () => {
  for (const further of [false, true]) {
    const x = await world();
    if (further) await x.run("20:45:00", "20:45:00");
    const sale = held();
    x.broker.onSell = async () => { await sale.wait; };
    x.r.setNow("20:45:30");
    await ask(x);
    const regular = () => x.w.startRegularCloseout(x.w.lastDay, x.w.d.now(), D, "pass");
    regular();
    assert.equal(x.w.inflight.has("closeout"), false, "it stands aside");
    await sale.open();
    assert.equal(x.w.closingOut, false);
    regular();
    assert.equal(x.w.inflight.has("closeout"), true, "and starts once the emergency try has ended");
    await settle();
  }
});

test("guard: no emergency try, first or further, beside a regular close-out in flight", async () => {
  for (const further of [false, true]) {
    const x = await world();
    if (further) await x.run("20:45:00", "20:45:00");
    const n = x.tries().length;
    x.w.inflight.add("closeout");
    await x.run("20:45:30", "20:46:00");
    assert.equal(x.tries().length, n);
    x.w.inflight.delete("closeout");
    await x.run("20:46:05", "20:46:05");
    assert.equal(x.tries().length, n + 1, "once it has ended");
  }
});

test("guard: a further try keeps to the 60 of the minute that are the close-out retries', not the whole 75", async () => {
  const x = await world();
  await x.run("20:45:00", "20:45:00");
  x.w.emergency.lastCost = 20;
  const other = x.w.budget.tryReserve("P1", 50, { fiveSec: false, label: "other urgent work (test)" });
  await x.run("20:45:30", "20:45:30");
  assert.equal(x.tries().length, 1, "50 + 20 is over 60");
  other.end();
  await x.run("20:45:35", "20:45:35");
  assert.equal(x.tries().length, 2);
});

test("guard: a further try whose clock read fails after the close has passed sends nothing", async () => {
  for (const [ends, sells] of [["20:59:58", 1], ["21:00:01", 0]] as const) {
    const x = await world();
    await x.run("20:45:00", "20:45:00");
    const n = x.broker.count("submitSell");
    x.broker.getClock = async () => { x.r.setNow(ends); throw new Error("no clock (test)"); };
    x.r.setNow("20:59:55");
    await ask(x);
    assert.equal(x.tries().length, 2);
    assert.equal(x.broker.count("submitSell") - n, sells, `the clock read ends at ${ends}`);
  }
});
