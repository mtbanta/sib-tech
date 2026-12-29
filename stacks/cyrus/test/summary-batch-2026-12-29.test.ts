// Michael's batch of 2026-12-29, evening (entry 243 of builds/c2-decisions-in-force.md), items 1a to 1d: the summary's lowest budget is the
// day's session's own, also after a restart; the refusals not listed are counted; closed trades count positions; the emergency close-out's
// record is stored. (Item 1e's words are in capped-partial-2026-12-07.test.ts and message-look-2026-12-23.test.ts.) Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_LOW_SAMPLES, SessionLow, sessionLowKey } from "../src/session-low.ts";
import { computeDay, formatSummary } from "../src/summary.ts";
import { KEPT_EVENT_TRIES, makeLogAndStore, shouldStoreEvent } from "../src/run-log.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import type { Order } from "../src/alpaca-trading.ts";
import { FakeBroker, order } from "./helpers.ts";
import { D, rig, settle, z } from "./rig.ts";

const OPEN = z("14:30:00");
const CLOSE = z("21:00:00");
const at = (t: string) => z(t).getTime();

test("1a: only figures from the open up to the close count, whichever side of naming the day they were heard", () => {
  const s = new SessionLow();
  s.note(5, OPEN.getTime() - 1);
  s.note(170, OPEN.getTime()); // heard before the first pass of the session names the day
  s.startDay(D, OPEN, CLOSE);
  assert.equal(s.lowestFor(D), 170);
  s.note(157, CLOSE.getTime() - 1);
  s.note(90, CLOSE.getTime());
  assert.equal(s.lowestFor(D), 157);
  s.startDay(D, OPEN, CLOSE);
  assert.equal(s.lowestFor(D), 157, "naming the same day again changes nothing");
  s.startDay("2026-11-03", z("2026-11-03T14:30:00Z"), z("2026-11-03T21:00:00Z"));
  assert.equal(s.lowestFor("2026-11-03"), null, "the next day starts with nothing");
  assert.equal(s.lowestFor(D), null);
});

test("1a: a saved figure is read before any save, never raised by a restart, and an answer for another day is ignored", () => {
  const s = new SessionLow();
  s.startDay(D, OPEN, CLOSE);
  s.note(180, at("16:00:00"));
  assert.equal(s.toSave(), null, "not read yet");
  s.loaded("2026-10-30", { lowest: 1 });
  assert.ok(s.needsRead() && s.lowestFor(D) === 180);
  s.loaded(D, { lowest: 157 });
  assert.equal(s.lowestFor(D), 157);
  assert.equal(s.toSave(), null, "180 is not lower than the 157 saved before the restart");
  assert.ok(s.includesSaved(D));
  s.note(120, at("16:00:05"));
  assert.deepEqual(s.toSave(), { date: D, value: { lowest: 120 } });
  s.savedOk(D, 120);
  assert.equal(s.toSave(), null);
  const fresh = new SessionLow();
  fresh.startDay(D, OPEN, CLOSE);
  fresh.loaded(D, null);
  assert.ok(!fresh.includesSaved(D) && fresh.toSave() === null);
  for (let i = 0; i < SESSION_LOW_SAMPLES * 3; i++) fresh.note(200, at("16:00:00"));
  assert.equal((fresh as any).samples.length, SESSION_LOW_SAMPLES);
});

const answer = (remaining: number, status = 200) => ({ path: "/v2/orders", status, limit: 200, remaining }) as never;
const summaryOf = (r: ReturnType<typeof rig>) => r.said("trading").find((t) => t.includes("Daily summary"))!;
const until = async (f: () => Promise<boolean>) => { for (let i = 0; i < 200 && !(await f()); i++) await settle(); };
async function approved(store?: MemoryStore) {
  const r = rig({ midday: false, ...(store ? { store } : {}) });
  await r.at("2026-11-01T22:10:00Z");
  await r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:05Z");
  await r.at("14:15:00");
  await r.at("14:26:00");
  return r;
}
async function toSummary(r: ReturnType<typeof rig>) {
  await r.at("20:55:00");
  const broker = r.broker as FakeBroker;
  broker.clock = { ...broker.clock, isOpen: false };
  await r.at("21:05:10");
  await until(async () => Boolean((await r.store.getDay(D))!.phases.summary));
}

test("1a: the summary prints the session's lowest, not the evening before's leftover (154 against 157 on 2026-12-29) nor the minutes after the close", async () => {
  const r = await approved();
  r.setNow("14:27:00");
  r.governor.observe(answer(154));
  await r.at("14:31:00");
  r.governor.observe(answer(157));
  await r.at("14:31:05");
  r.setNow("21:01:00");
  r.governor.observe(answer(140));
  await toSummary(r);
  assert.match(summaryOf(r), /lowest budget in the session 157 of 200/);
  assert.equal(r.governor.stats().lowestBudget, null, "the governor's own figure is cleared after the summary, as before");
});

test("1a: a worker started during the day keeps the lowest from before the restart, and the restart line leaves that figure out", async () => {
  const one = await approved();
  await one.at("14:31:00");
  one.governor.observe(answer(121));
  await one.at("14:31:05");
  assert.deepEqual(await one.store.getControl(sessionLowKey(D)), { lowest: 121 });
  const two = rig({ midday: false, store: one.store, broker: one.broker });
  await two.at("17:00:00");
  two.governor.observe(answer(188));
  await two.at("17:00:05");
  assert.deepEqual(await two.store.getControl(sessionLowKey(D)), { lowest: 121 }, "not raised");
  await toSummary(two);
  assert.match(summaryOf(two), /lowest budget in the session 121 of 200/);
  assert.match(summaryOf(two), /Restarted at 11:00 AM CT; the request figures \(except the lowest budget\), the live-update figures/);
});

test("1a: a worker started more than 10 minutes after the close, with the summary not posted yet, reads the saved figure itself", async () => {
  const one = await approved();
  await one.at("14:31:00");
  one.governor.observe(answer(121));
  await one.at("14:31:05");
  await one.at("20:55:00");
  const broker = one.broker as FakeBroker;
  broker.clock = { ...broker.clock, isOpen: false };
  const two = rig({ midday: false, store: one.store, broker: one.broker });
  two.setNow("21:20:00");
  two.governor.observe(answer(60));
  await two.at("21:20:05");
  await until(async () => Boolean((await two.store.getDay(D))!.phases.summary));
  assert.match(summaryOf(two), /lowest budget in the session 121 of 200/);
});

test("1a: a rate-limit answer counts as 0; with the database refusing the figure's saves the day goes on, and the saves wait longer each time", async () => {
  const store = new MemoryStore();
  const r = await approved(store);
  let saves = 0;
  const real = store.setControl.bind(store);
  store.setControl = async (k: string, v: unknown) => {
    if (k === sessionLowKey(D)) { saves++; throw new Error("no (test)"); }
    return real(k, v);
  };
  await r.at("14:31:00");
  r.governor.observe(answer(0, 429));
  for (let t = at("14:31:05"); t <= at("14:36:05"); t += 5_000) await r.at(new Date(t).toISOString());
  assert.ok(saves >= 3 && saves <= 9, String(saves));
  await toSummary(r);
  assert.match(summaryOf(r), /lowest budget in the session 0 of 200/);
});

const day = (): DayRecord => ({ tradeDate: D, isTradingDay: true, openAt: OPEN, closeAt: CLOSE, status: "approved", limits: { largestPositionUsd: 250, dailyLossUsd: 500, borrowingCap: 1, maxTradesPerMinute: 100 }, decided: {}, suggested: {}, dayStartEquity: 20000, phases: {} }) as never;
const text = (orders: Order[], refusals: Array<[string, number]> = []) =>
  formatSummary({ day: day(), stored: [], refusals: refusals.map(([reason, count]) => ({ tradeDate: D, symbol: "AAA", reason, detail: { count } })) as never, alpacaOrders: orders, account: { equity: 20000 } as never, peak: null, stop: null, flat: true });

test("1b: the reasons not listed are counted, so the figures add up to the total; nothing is added when all are listed", () => {
  const reasons: Array<[string, number]> = [["a", 60], ["b", 50], ["c", 40], ["d", 30], ["e", 20], ["f", 7], ["g", 4], ["market is closed", 1]];
  const line = text([], reasons).split("\n").find((l) => l.startsWith("- Refused entries"))!;
  assert.equal(line, "- Refused entries: 212 (a: 60; b: 50; c: 40; d: 30; e: 20; market is closed: 1; other reasons: 11)");
  assert.ok(!text([], reasons.slice(0, 5)).includes("other reasons"));
  assert.ok(text([]).includes("\n- Refused entries: 0\n"));
});

const buy = (id: string, symbol: string, qty: number, price: number, t: string) => order({ id, clientOrderId: id, symbol, qty, filledQty: qty, filledAvgPrice: price, status: "filled", filledAt: z(t).toISOString() });
const sell = (id: string, symbol: string, qty: number, price: number, t: string) => order({ ...buy(id, symbol, qty, price, t), side: "sell" });

test("1c: a position sold in several orders counts once, by its whole result; one still held in part is not closed; the money is unchanged", () => {
  const orders = [
    buy("d", "DVN", 5, 44, "15:00:00"), sell("d1", "DVN", 4, 44.1, "16:30:03"), sell("d2", "DVN", 1, 43.5, "16:30:07"), // +0.4 then -0.5: one loss
    buy("e", "EEE", 3, 10.1, "15:00:00"), sell("e1", "EEE", 1, 10.2, "15:10:00"), sell("e2", "EEE", 2, 10.05, "15:11:00"), // +0.1 then -0.1: even but for rounding dust
    buy("w1", "WWW", 2, 20, "15:00:00"), sell("w1s", "WWW", 2, 21, "15:05:00"), buy("w2", "WWW", 2, 20, "15:06:00"), sell("w2s", "WWW", 2, 21, "15:09:00"), // one stock, two positions
    buy("h", "HHH", 4, 10, "15:00:00"), sell("h1", "HHH", 1, 11, "15:05:00"), // three shares still held
    sell("z", "ZZZ", 3, 20, "14:40:00"), // carried from the day before: no buy to match
  ];
  const r = computeDay(orders);
  assert.deepEqual([r.wins, r.losses, r.breakEven], [2, 1, 1]);
  assert.ok(Math.abs(r.realized - (-0.1 + 0 + 4 + 1)) < 1e-9, String(r.realized));
  assert.equal(r.sells, 8);
  assert.ok(text(orders).includes("\n- Closed trades: 4 positions (2 won, 1 lost, 1 broke even)\n"));
  assert.ok(text(orders.slice(0, 3)).includes("\n- Closed trades: 1 position (0 won, 1 lost, 0 broke even)\n"));
});

test("1a: while the database is not answering, the figure is neither read nor saved; it is saved once it answers", async () => {
  const r = await approved();
  await r.at("14:31:00");
  const w = r.worker as any;
  let calls = 0;
  const real = r.store.setControl.bind(r.store);
  r.store.setControl = async (k: string, v: unknown) => { if (k === sessionLowKey(D)) calls++; return real(k, v); };
  r.governor.observe(answer(99));
  const day = (await r.store.getDay(D))!;
  w.passDegraded = true;
  w.sessionLowStep(D, day, z("14:31:05"));
  await settle();
  assert.equal(calls, 0);
  w.passDegraded = false;
  w.sessionLowStep(D, day, z("14:31:10"));
  await settle();
  assert.equal(calls, 1);
  assert.deepEqual(await r.store.getControl(sessionLowKey(D)), { lowest: 99 });
});

test("1d: the emergency close-out's record is stored, also when the database is down as it is logged: tried again, with growing waits and a limit", async () => {
  assert.ok(shouldStoreEvent("info", "emergency_closeout"));
  const run = async (failures: number, event = "emergency_closeout") => {
    const rows: any[] = [];
    const waits: number[] = [];
    const queue: Array<() => void> = [];
    let tries = 0;
    const store = { addEvent: async (_l: string, e: string, data: unknown) => { if (++tries <= failures) throw new Error("down (test)"); rows.push({ e, data }); } };
    const log = makeLogAndStore(() => undefined, store as never, (s) => s.replace("SECRETVALUE", "[redacted]"), (fn, ms) => { waits.push(ms); queue.push(fn); });
    log("info", event, { try: 1, flat: true, note: "SECRETVALUE" });
    await settle();
    while (queue.length > 0) { queue.shift()!(); await settle(); }
    return { rows, waits, tries };
  };
  const once = await run(0);
  assert.equal(once.rows.length, 1);
  assert.equal(once.waits.length, 0);
  const late = await run(3);
  assert.equal(late.rows.length, 1);
  assert.deepEqual(late.waits, [30_000, 60_000, 120_000]);
  assert.equal(late.rows[0].data.note, "[redacted]");
  assert.ok(Number.isFinite(Date.parse(late.rows[0].data.loggedAt)));
  const never = await run(1_000);
  assert.equal(never.tries, KEPT_EVENT_TRIES);
  assert.equal(Math.max(...never.waits), 300_000);
  assert.equal((await run(1_000, "lost_exit_fast")).tries, 1, "every other row is tried once, as before");
});
