// Capped entries, round 3 of the reviews (2026-12-03, night): the commands-level checks group 2 asked for.
//   - note 9: `bracket default`, `load on` and a too-small `bracket` after `capped on`, in the morning before `Armed`, for the same day: the
//     switch set to off in today's record (the worker told: `dayWritten`), the reply naming the day, one `capped_switch` row with no `sentOn`;
//   - note 3 (and group 1 note 7): the stop reply's clause whenever the open list shows a buy partly filled and still working, also after a
//     mid-day `capped off`;
//   - note 4: the `capped on` reply offers only cushions the day's take-profit accepts;
//   - note 6: "at least 1 cent" is the cushion's; the limit price is rounded down to the cent (a sub-cent signal).
// Every test ends on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPPED_PHASE, cappedCushion, cappedLimitPrice } from "../src/capped.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";
import { CommandProcessor } from "../src/commands.ts";
import { FakeBot, FakeBroker, liquidatorFor, order, settings } from "./helpers.ts";

const D = "2026-11-02";
const T = "2026-11-03";
const full = (date: string, close = "16:00") => ({ date, open: "09:30", close });
async function cmdWorld(nowIso: string) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [full(D), full(T)];
  const bot = new FakeBot();
  let now = new Date(nowIso);
  const events: Array<{ event: string; data: any }> = [];
  const written: DayRecord[] = [];
  for (const r of [D, T]) await ensureDay({ store, broker }, r);
  // The evening posts, before the commands (a message older than its day's request is ignored).
  await setPhase(store, D, "request", "2026-11-01T21:10:00.000Z");
  await setPhase(store, T, "request", "2026-11-02T21:10:00.000Z");
  const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: (event, data) => void events.push({ event, data }), dayWritten: (d: DayRecord) => void written.push(d) });
  await proc.poll();
  const send = async (text: string) => {
    bot.say(text, now);
    await proc.poll();
    return bot.last().split("\n\n**")[0]!;
  };
  return { store, broker, bot, events, written, send };
}
const cappedOf = async (store: MemoryStore, date: string) => (await store.getDay(date))?.phases[CAPPED_PHASE];
const MORNING = `${D}T13:00:00Z`; // Monday 7:00 AM CT, before `Armed` (8:25 AM CT)
const SESSION = `${D}T15:00:00Z`; // Monday 9:00 AM CT, in the session
const switchRows = (w: Awaited<ReturnType<typeof cmdWorld>>) => w.events.filter((e) => e.event === "capped_switch").map((e) => e.data);

test("note 9: `bracket default` after `capped on`, in the morning before Armed: today's switch set to off, the worker told, the reply names the day, one row with no sentOn", async () => {
  const w = await cmdWorld(MORNING);
  await setPhase(w.store, D, "bracket", "stop 1.00 take 2.00");
  assert.match(await w.send("capped on"), /^Capped entries on for Monday 2026-11-02 \(its session opens at 8:30 AM CT\), cushion 0\.2%/);
  assert.equal(await cappedOf(w.store, D), "on 0.20");
  const nWritten = w.written.length;
  const reply = await w.send("bracket default");
  assert.ok(reply.endsWith(" Capped entries are off for Monday 2026-11-02: they need a bracket."), reply);
  assert.equal(await cappedOf(w.store, D), "off");
  assert.equal(await cappedOf(w.store, T), undefined, "the next day untouched");
  assert.ok(w.written.slice(nWritten).some((d) => d.tradeDate === D && d.phases[CAPPED_PHASE] === "off"), "the worker was told of today's record with the switch off");
  assert.deepEqual(switchRows(w).at(-1), { date: D, on: false, was: 0.2, by: "bracket default" });
});

test("note 9: `load on` and a too-small `bracket` after `capped on`, in the morning before Armed, for the same day", async () => {
  const l = await cmdWorld(MORNING);
  await setPhase(l.store, D, "bracket", "stop 1.00 take 2.00");
  await l.send("capped on 0.5%");
  const loadReply = await l.send("load on");
  assert.ok(loadReply.includes("Capped entries are off for Monday 2026-11-02: they are not used on a load day."), loadReply);
  assert.equal(await cappedOf(l.store, D), "off");
  assert.deepEqual(switchRows(l).at(-1), { date: D, on: false, was: 0.5, by: "load on" });
  const b = await cmdWorld(MORNING);
  await setPhase(b.store, D, "bracket", "stop 1.00 take 2.00");
  await b.send("capped on 1%");
  const bracketReply = await b.send("bracket stop 1% take 1%");
  assert.ok(bracketReply.includes("Capped entries are off for Monday 2026-11-02: a 1% cushion leaves no room under the 1% take-profit set for that day"), bracketReply);
  assert.ok(bracketReply.includes("The largest cushion that works is 0.94% (below the take-profit less 0.05 points, at most two decimals), or 0.9% in steps of 0.05%: send `capped on 0.9%`."), bracketReply);
  assert.equal(await cappedOf(b.store, D), "off");
  assert.deepEqual(switchRows(b).at(-1), { date: D, on: false, was: 1, by: "bracket" });
});

test("note 3: the stop reply's clause whenever a buy is partly filled and still working, also after a mid-day `capped off`; not for a buy with nothing filled", async () => {
  const w = await cmdWorld(SESSION);
  await setPhase(w.store, D, "bracket", "stop 1.00 take 2.00");
  await w.send("capped on");
  await w.send("capped off");
  assert.equal(await cappedOf(w.store, D), "off");
  w.broker.orders.push(order({ id: "00000000-0000-0000-0000-000000000901", clientOrderId: "cyrus-2026-11-02-AAA-1", symbol: "AAA", side: "buy", qty: 9, filledQty: 4, status: "partially_filled", type: "limit", limitPrice: 100.1 }));
  const clause = " (a capped entry already partly filled keeps working until it fills completely or the close-out, and its shares have no active stop until it fills completely)";
  assert.equal(await w.send("stop"), `Stopped. No new entries. Cancelled 0 unfilled entries. Open positions keep their protective stops${clause} and will be closed at the end of the day (or type \`flatten\`).`);
  assert.equal(w.broker.orders[0]!.status, "partially_filled", "the partly filled entry is not cancelled");
  await w.send("resume");
  // Nothing partly filled: an unfilled buy is cancelled, and with the switch off there is no clause.
  w.broker.orders.length = 0;
  w.broker.orders.push(order({ id: "00000000-0000-0000-0000-000000000902", clientOrderId: "cyrus-2026-11-02-BBB-2", symbol: "BBB", side: "buy", qty: 9, filledQty: 0, status: "accepted", type: "limit", limitPrice: 20.04 }));
  assert.equal(await w.send("stop"), "Stopped. No new entries. Cancelled 1 unfilled entry. Open positions keep their protective stops and will be closed at the end of the day (or type `flatten`).");
  await w.send("resume");
  // A market buy caught partly filled (not a capped entry) on a day capped entries are off: no clause.
  w.broker.orders.length = 0;
  w.broker.orders.push(order({ id: "00000000-0000-0000-0000-000000000903", clientOrderId: "cyrus-2026-11-02-CCC-3", symbol: "CCC", side: "buy", qty: 9, filledQty: 4, status: "partially_filled", type: "market" }));
  assert.equal(await w.send("stop"), "Stopped. No new entries. Cancelled 0 unfilled entries. Open positions keep their protective stops and will be closed at the end of the day (or type `flatten`).");
});

test("note 4: the `capped on` reply offers only cushions the day's take-profit accepts", async () => {
  const one = await cmdWorld(SESSION);
  await setPhase(one.store, D, "bracket", "stop 1.00 take 1.00");
  const r1 = await one.send("capped on");
  assert.ok(r1.endsWith(" `capped on N%` sets another cushion, from 0.05% to 0.94% with the 1% take-profit set for today (below the take-profit less 0.05 points, at most two decimals)."), r1);
  const two = await cmdWorld(SESSION);
  await setPhase(two.store, D, "bracket", "stop 1.00 take 2.00");
  const r2 = await two.send("capped on");
  assert.ok(r2.endsWith(" `capped on 0.3%` sets another cushion, from 0.05% to 1%."), r2);
  // Stored for the next trading day: that day's take-profit.
  const next = await cmdWorld("2026-11-02T22:00:00Z");
  await setPhase(next.store, T, "bracket", "stop 1.00 take 1.05");
  const r3 = await next.send("capped on");
  assert.ok(r3.endsWith(" `capped on N%` sets another cushion, from 0.05% to 0.99% with the 1.05% take-profit set for that day (below the take-profit less 0.05 points, at most two decimals)."), r3);
});

test("note 6: \"at least 1 cent\" is the cushion's; on a signal price with a fraction of a cent the limit price, rounded down to the cent, sits less than 1 cent above it, and the words say so", async () => {
  assert.equal(cappedCushion(10.005, 0.05), 0.01);
  assert.equal(cappedLimitPrice(10.005, 0.05), 10.01);
  assert.ok(10.01 - 10.005 < 0.01);
  const w = await cmdWorld(SESSION);
  await setPhase(w.store, D, "bracket", "stop 1.00 take 2.00");
  const r = await w.send("capped on");
  assert.ok(r.includes("(the cushion rounded up to the cent, at least 1 cent; the limit price rounded down to the cent, never more than 1% above the signal price)"), r);
});
