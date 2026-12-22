// Michael's request A of 2026-12-06 (about 12:30 PM CT), word for word: "A. Three sessions a day: a second mid-day pause, default 12:30 PM
// CT, run exactly like the 10:30 one (close-out to flat, review, deploy window by the mid-day route with my written yes, resume on my go).
// Both pause times become settings. In the same piece: the live list size becomes a setting, default 25 on normal days (load days stay 30),
// and the screen re-runs at each pause while flat, using the 8:15 ranking, so each session gets its own list."
// The simulated day is 2026-11-02: open 14:30 UTC (8:30 CT), pause 1 at 16:30 UTC (10:30 CT), pause 2 at 18:30 UTC (12:30 CT), 1:30 PM CT
// is 19:30 UTC, the last entry 20:00 UTC, the close-out 20:55 UTC, the close 21:00 UTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SimBroker } from "./sim-broker.ts";
import { rig, settle, z, D } from "./rig.ts";
import { FakeBroker, FakeBot } from "./helpers.ts";
import { FAKE_ENV } from "./fakes.ts";
import { clientOrderIdFor, MIDDAY_PAUSED, MIDDAY_PAUSED_2, OrderGate } from "../src/gate.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { Liquidator, SellGate } from "../src/sells.ts";
import { ensureDay } from "../src/morning.ts";
import { MemoryStore, setPhase, type Store } from "../src/store.ts";
import { CachingStore } from "../src/caching-store.ts";
import type { Signal } from "../src/strategy.ts";
import { DEFAULT_LIVE_LIST_SIZE, clockWords, loadSettings, parseLiveListSize, parseMiddayPauses } from "../src/config.ts";
import { DEFAULT_SCREEN } from "../src/screen.ts";
import { LOAD_SCREEN, LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import {
  MIDDAY2_PHASE, MIDDAY2_SKIPPED_PHASE, MIDDAY_PHASE, configureMiddayPauses, currentPause, deployRefusals, deployRoute, emptyPause, goRefusal,
  holdTarget, midday2Key, middayTimes, readHold, readPause, readPause2, secondPauseAt, secondPauseSkipWhy, updatePause, type DeployFacts,
} from "../src/midday.ts";
import { listChange, rescreenValue, rescreenWords, RESCREEN_RETRY_WAITS_MS } from "../src/rescreen.ts";
import { LOAD_AFTERNOON_HELP, helpText } from "../src/commands.ts";

const until = async (cond: () => boolean | Promise<boolean>, n = 400) => {
  for (let i = 0; i < n && !(await cond()); i++) await settle();
};

type Screen = NonNullable<Parameters<typeof rig>[0]>["screen"];

// An approved, armed day in the simulator (cap 2). `screen`: each screen's answer (default: the rig's AAA, BBB).
async function armedDay(opts: { early?: boolean; load?: boolean; screen?: Screen; pause1?: number; pause2?: number | null; loadAfternoon?: boolean } = {}) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  if (opts.early) sim.calendar = [{ date: "2026-11-02", open: "09:30", close: "13:00" }];
  const events: Array<{ e: string; d: any }> = [];
  const bot = new FakeBot();
  const r = rig<SimBroker>({
    broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (_l, e, d) => void events.push({ e, d }),
    ...(opts.screen ? { screen: opts.screen } : {}),
    ...(opts.pause1 !== undefined ? { middayPause1: opts.pause1 } : {}),
    ...(opts.pause2 !== undefined ? { middayPause2: opts.pause2 } : {}),
    ...(opts.loadAfternoon ? { loadAfternoon: true } : {}),
  });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(`${opts.load ? "load on\n" : ""}cap 2\nposition 300\napprove`, "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:15:00"); // the morning screen
  await r.at("14:25:00");
  await r.at("14:30:05");
  return { sim, r, events, bot };
}
type W = Awaited<ReturnType<typeof armedDay>>;

async function hold(sim: SimBroker, store: Store, symbol: string, qty: number, price: number, n = 1) {
  const id = clientOrderIdFor(D, symbol, n);
  await sim.submitEntry({ symbol, qty, stopPrice: price * 0.9, takeProfitPrice: price * 1.1, referencePrice: price, clientOrderId: id });
  sim.fillEntry(id, price);
  await store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: price, stopPrice: price * 0.9, takeProfitPrice: price * 1.1, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: price, note: null, createdAt: new Date(sim.simMs - 1000).toISOString() });
  return id;
}

// The worker's run-log rows (the rig's log), as { event, data }.
const rowsOf = (w: W) => w.events.map((x) => ({ event: x.e, data: x.d as Record<string, unknown> }));

const phase = async (w: W, name: string) => (await w.r.store.getDay(D))!.phases[name];

// The first pause flat, its re-screen finished, then `go` at 10:35.
async function firstPauseThenGo(w: W, goAt = "16:35:00") {
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  w.r.ownerSays("go", goAt);
  await w.r.at(new Date(z(goAt).getTime() + 5_000).toISOString());
}

async function secondPauseFlat(w: W) {
  await w.r.at("18:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY2_PHASE)) || Boolean(await phase(w, MIDDAY2_SKIPPED_PHASE)));
}

// The daily summary, with any continued messages after it.
function summaryOf(r: { said: (ch: string) => string[] }): string {
  const posts = r.said("trading");
  const i = posts.findIndex((t) => t.includes("Daily summary"));
  return i < 0 ? "" : posts.slice(i).join("\n");
}

function restart(w: W, info: { deploy: boolean; release: string } | null) {
  const r2 = rig<SimBroker>({ broker: w.sim, sleep: w.sim.sleep, simClock: w.sim, store: w.r.store, bot: w.bot, log: (_l, e, d) => void w.events.push({ e, d }) });
  if (info) r2.worker.setStartInfo(info);
  return r2;
}

// A screen answer per call: the first is the morning's list, the next ones the re-screens'.
function screens(...lists: string[][]): { screen: Screen; calls: () => number } {
  let n = 0;
  return {
    screen: async () => {
      const list = lists[Math.min(n, lists.length - 1)]!;
      n++;
      return { symbols: list, names: {}, newestBarDate: "2026-10-30" };
    },
    calls: () => n,
  };
}

// ---------------- the settings ----------------

test("settings: MIDDAY_PAUSE_1 and MIDDAY_PAUSE_2, each read on its own and then checked as a pair; a bad pair gives both defaults", () => {
  assert.deepEqual(parseMiddayPauses(undefined, undefined), { first: 630, second: 750, warnings: [] });
  assert.deepEqual(parseMiddayPauses("10:00", "13:00"), { first: 600, second: 780, warnings: [] });
  assert.deepEqual(parseMiddayPauses("10:30", "off"), { first: 630, second: null, warnings: [] });
  assert.deepEqual(parseMiddayPauses(" 10:30 ", "OFF"), { first: 630, second: null, warnings: [] });
  assert.deepEqual(parseMiddayPauses("9:00", "9:30"), { first: 540, second: 570, warnings: [] }, "the earliest first, and the second exactly 30 minutes later");
  assert.deepEqual(parseMiddayPauses("10:30", "11:00"), { first: 630, second: 660, warnings: [] }, "the latest first (10:30 since round 2, G1-6), and the second 30 minutes later");
  assert.deepEqual(parseMiddayPauses("10:30", "13:30"), { first: 630, second: 810, warnings: [] }, "the latest second");
  // unreadable: that value's own default, with a warning
  const bad1 = parseMiddayPauses("ten thirty", "12:00");
  assert.equal(bad1.first, 630);
  assert.equal(bad1.second, 720);
  assert.equal(bad1.warnings.length, 1);
  assert.match(bad1.warnings[0]!, /^Setting MIDDAY_PAUSE_1 is "ten thirty", not a Central time written HH:MM: using the default, 10:30 AM CT$/);
  const bad2 = parseMiddayPauses(undefined, "25:00");
  assert.deepEqual([bad2.first, bad2.second], [630, 750]);
  assert.match(bad2.warnings[0]!, /^Setting MIDDAY_PAUSE_2 is "25:00", not a Central time written HH:MM or "off"/);
  // a pair outside the bounds: both defaults
  for (const [a, b] of [["8:59", "12:30"], ["10:30", "10:59"], ["10:30", "13:31"], ["13:31", "off"], ["12:00", "11:00"], ["12:30", "12:30"]] as const) {
    const p = parseMiddayPauses(a, b);
    assert.deepEqual([p.first, p.second], [630, 750], `${a} / ${b}`);
    assert.equal(p.warnings.length, 1, `${a} / ${b}`);
    assert.match(p.warnings[0]!, /using both defaults, 10:30 AM CT and 12:30 PM CT$/);
  }
  assert.equal(clockWords(630), "10:30 AM CT");
  assert.equal(clockWords(750), "12:30 PM CT");
});

test("settings: LIVE_LIST_SIZE, a whole number from 1 to 30, default 25; anything else the default with a warning", () => {
  assert.deepEqual(parseLiveListSize(undefined), { size: 25, warning: null });
  assert.deepEqual(parseLiveListSize(""), { size: 25, warning: null });
  assert.deepEqual(parseLiveListSize("1"), { size: 1, warning: null });
  assert.deepEqual(parseLiveListSize("30"), { size: 30, warning: null });
  for (const v of ["0", "31", "12.5", "-3", "abc", "1e1"]) {
    const p = parseLiveListSize(v);
    assert.equal(p.size, 25, v);
    assert.ok(p.warning && p.warning.startsWith(`Setting LIVE_LIST_SIZE is "${v}"`), v);
  }
  assert.equal(DEFAULT_LIVE_LIST_SIZE, 25);
  assert.equal(DEFAULT_SCREEN.listSize, 25, "the normal screen's default size matches the setting");
  assert.equal(LOAD_SCREEN.listSize, 30, "a load day stays 30");
});

test("settings reach loadSettings, fly.toml sets all three to their defaults, and main.ts uses the size on a normal day only", () => {
  const def = loadSettings({ ...FAKE_ENV });
  assert.equal(def.middayPause1Minutes, 630);
  assert.equal(def.middayPause2Minutes, 750);
  assert.equal(def.liveListSize, 25);
  const set = loadSettings({ ...FAKE_ENV, MIDDAY_PAUSE_1: "10:00", MIDDAY_PAUSE_2: "off", LIVE_LIST_SIZE: "20" });
  assert.deepEqual([set.middayPause1Minutes, set.middayPause2Minutes, set.liveListSize], [600, null, 20]);
  const bad = loadSettings({ ...FAKE_ENV, MIDDAY_PAUSE_1: "7:00", LIVE_LIST_SIZE: "40" });
  assert.deepEqual([bad.middayPause1Minutes, bad.middayPause2Minutes, bad.liveListSize], [630, 750, 25]);
  assert.equal(bad.warnings.filter((w) => w.includes("MIDDAY_PAUSE") || w.includes("LIVE_LIST_SIZE")).length, 2);
  const fly = readFileSync(new URL("../fly.toml", import.meta.url), "utf8");
  assert.match(fly, /^ {2}MIDDAY_PAUSE_1 = "10:30"$/m);
  assert.match(fly, /^ {2}MIDDAY_PAUSE_2 = "12:30"$/m);
  assert.match(fly, /^ {2}LIVE_LIST_SIZE = "30"$/m); // Friday 2026-12-18 release (decision 1 of 2026-12-16 evening)
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /const size = liveListSize\(opts\.load \? base\.listSize : settings\.liveListSize, data\.feed\);/);
  assert.match(main, /middayPause1: clockWords\(settings\.middayPause1Minutes\), middayPause2: settings\.middayPause2Minutes === null \? "off" : clockWords\(settings\.middayPause2Minutes\), liveListSize: settings\.liveListSize/);
});

test("the pause times: the settings as minutes after the open; the second off, at or after the close minus 5 or the last entry: none; an early-close day keeps the first", () => {
  const day = { isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00") };
  const half = { isTradingDay: true, openAt: z("14:30:00"), closeAt: z("18:00:00") };
  try {
    configureMiddayPauses({ first: 630, second: 750 });
    assert.equal(middayTimes(day)!.pauseAt.toISOString(), z("16:30:00").toISOString());
    assert.equal(secondPauseAt(day)!.toISOString(), z("18:30:00").toISOString());
    assert.equal(middayTimes(half)!.pauseAt.toISOString(), z("16:30:00").toISOString(), "an early-close day keeps the first pause");
    assert.equal(secondPauseAt(half), null, "12:30 is at or after the half day's last entry (11:00) and close minus 5");
    configureMiddayPauses({ first: 660, second: 780 });
    assert.equal(middayTimes(day)!.pauseAt.toISOString(), z("17:00:00").toISOString());
    assert.equal(secondPauseAt(day)!.toISOString(), z("19:00:00").toISOString());
    configureMiddayPauses({ first: 630, second: null });
    assert.equal(secondPauseAt(day), null, "off");
    // a first pause at or after the last entry (a half day closing at 11:30 CT: last entry 10:30) does not run
    configureMiddayPauses({ first: 630, second: 750 });
    assert.equal(middayTimes({ isTradingDay: true, openAt: z("14:30:00"), closeAt: z("17:30:00") }), null);
    // a second pause at the last entry (13:30 CT on a day closing at 14:30 CT: last entry 13:30) does not run
    configureMiddayPauses({ first: 630, second: 810 });
    assert.equal(secondPauseAt({ isTradingDay: true, openAt: z("14:30:00"), closeAt: z("20:30:00") }), null);
    assert.equal(secondPauseAt(day)!.toISOString(), z("19:30:00").toISOString());
  } finally {
    configureMiddayPauses({ first: 630, second: 750 });
  }
});

// ---------------- the pure rules ----------------

test("which pause a command acts on, which pause a `hold` is for, and why the second pause is skipped", () => {
  const on = { ...emptyPause(), on: true, since: z("16:30:00").toISOString() };
  const resumedGo = { ...emptyPause(), on: false, since: z("16:30:00").toISOString(), resumedAt: z("16:35:00").toISOString(), resumedBy: "go" };
  const resumedDeploy = { ...resumedGo, resumedBy: "deploy" };
  const resumedLoad = { ...resumedGo, resumedBy: "load afternoon" };
  const on2 = { ...emptyPause(), on: true, since: z("18:30:00").toISOString() };
  const resumed2 = { ...on2, on: false, resumedAt: z("18:40:00").toISOString(), resumedBy: "go" };
  assert.deepEqual(currentPause(null, null), { n: 1, pause: null });
  assert.deepEqual(currentPause(on, null), { n: 1, pause: on });
  assert.deepEqual(currentPause(resumedGo, null), { n: 1, pause: resumedGo });
  assert.deepEqual(currentPause(resumedGo, on2), { n: 2, pause: on2 });
  assert.deepEqual(currentPause(resumedGo, resumed2), { n: 2, pause: resumed2 });
  assert.deepEqual(currentPause(on, resumed2), { n: 1, pause: on }, "a pause that is on comes first");
  // hold: the pause in progress, else the next one to come; none after the last
  assert.equal(holdTarget(null, null, true), 1, "before the first pause");
  assert.equal(holdTarget(on, null, true), 1, "during the first");
  assert.equal(holdTarget(resumedGo, null, true), 2, "between the pauses: the second");
  assert.equal(holdTarget(resumedGo, null, false), null, "no second pause today: nothing left");
  assert.equal(holdTarget(resumedGo, on2, true), 2, "during the second");
  assert.equal(holdTarget(resumedGo, resumed2, true), null, "after the second");
  // the skip reasons (design point 4)
  assert.equal(secondPauseSkipWhy({ p1: resumedGo, afternoonStarted: false }), null);
  assert.equal(secondPauseSkipWhy({ p1: resumedDeploy, afternoonStarted: false }), null);
  assert.equal(secondPauseSkipWhy({ p1: resumedGo, afternoonStarted: true }), "an afternoon load window was started today");
  assert.equal(secondPauseSkipWhy({ p1: null, afternoonStarted: false }), "the first mid-day pause did not run");
  assert.equal(secondPauseSkipWhy({ p1: on, afternoonStarted: false }), "trading was still paused from the first mid-day pause");
  assert.equal(secondPauseSkipWhy({ p1: resumedLoad, afternoonStarted: false }), "trading did not resume by `go` or a deploy after the first mid-day pause");
  // `go` at the second pause has its own words; the first's are unchanged
  assert.equal(goRefusal({ hasCycle: true, pause: resumed2, flat: true, stop: null, n: 2 }), "trading has already resumed after the second mid-day pause");
  assert.equal(goRefusal({ hasCycle: true, pause: on2, flat: false, stop: null, n: 2 }), "the second mid-day close-out has not finished flat yet");
  assert.equal(goRefusal({ hasCycle: true, pause: on2, flat: true, stop: null, n: 2 }), null);
  assert.equal(goRefusal({ hasCycle: true, pause: resumedGo, flat: true, stop: null }), "trading has already resumed today");
});

test("the re-screen's stored outcome and its words; the names in and out", () => {
  const at = z("16:31:00");
  assert.equal(rescreenValue("done", at, "25"), `done|${at.toISOString()}|25`);
  assert.equal(rescreenValue("failed", at, "a|b"), `failed|${at.toISOString()}|a/b`, "no stray separator");
  assert.equal(rescreenWords(rescreenValue("done", at, "25")), "switched the live list to 25 names at 10:31 AM CT");
  assert.equal(rescreenWords(rescreenValue("failed", at, "timeout")), "failed at 10:31 AM CT after its tries (timeout), so the earlier list stayed");
  assert.equal(rescreenWords(rescreenValue("skipped", at, "a load day keeps its 30-name list all day")), "did not run (a load day keeps its 30-name list all day)");
  assert.deepEqual(listChange(["A", "B", "C"], ["B", "C", "D"]), { in: ["D"], out: ["A"] });
  assert.deepEqual(RESCREEN_RETRY_WAITS_MS, [30_000, 60_000]);
});

// ---------------- the day ----------------

test("a full day with two pauses: the second close-out sells to flat, records its own pause, posts its own lines, `go` ends it; the summary names both", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  sim.advanceTo(z("16:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50);
  await firstPauseThenGo(w);
  assert.equal((await readPause(r.store, D))!.resumedBy, "go");
  assert.ok(r.said("commands").some((t) => t.startsWith("Resumed: the mid-day pause is over.")), "the first pause's words unchanged");
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "BBB", 20, 10, 2);
  await r.at("18:29:55");
  assert.equal(await readPause2(r.store, D), null, "nothing before 12:30");
  await secondPauseFlat(w);
  const p2 = (await readPause2(r.store, D))!;
  assert.equal(p2.on, true);
  assert.equal(p2.since, z("18:30:00").toISOString());
  assert.equal(p2.reason, "second mid-day cycle");
  assert.equal((await readPause(r.store, D))!.on, false, "the first pause's record is untouched");
  assert.equal((await sim.listPositions()).length, 0, "flat");
  assert.ok(sim.sellLog.some((x) => x.symbol === "BBB" && x.qty === 20));
  assert.equal(sim.oversellAttempts, 0);
  const day = (await r.store.getDay(D))!;
  assert.equal(day.phases.midday2Flat, "yes");
  assert.equal(day.phases.closeout, undefined, "never the regular close-out's phase");
  assert.equal(sim.config.maxMarginMultiplier, 2, "the cap is left alone");
  assert.ok(r.said("trading").includes("Second mid-day close-out done: the account is flat. Paused for the second mid-day pause."));
  const s2 = r.said("commands").find((t) => t.startsWith("Session 2 ("))!;
  assert.ok(s2 && s2.startsWith("Session 2 (10:35 AM CT to 12:30 PM CT): 1 entry sent (1 filled)"), s2);
  // Michael's decision 1 of 2026-12-14 (group 1 round 2 note, w5): with the list time off, the session 2 line's "Next:" sentence is word for word v68's.
  assert.ok(s2.endsWith(" Next: after a deploy before 1:30 PM CT I resume on my own under today's limits, unless you send `hold`. Without a deploy, send `go` to resume; from 1:30 PM CT I stay paused unless you send `go` (last entry 2:00 PM CT)."), s2);
  assert.ok(rowsOf(w).some((e) => e.event === "midday2_closeout" && e.data!.flat === true));
  await r.at("18:30:05"); // the re-screen at the second pause, while still paused
  await until(async () => Boolean(await phase(w, "rescreen2")));
  await r.at("18:30:30");
  await r.at("18:31:00");
  await r.at("18:32:00");
  await until(() => !r.worker["inflight"].has("midday"));
  assert.equal(rowsOf(w).filter((e) => e.event === "midday2_closeout").length, 1, "no further try once flat");
  assert.equal(r.said("trading").filter((t) => t.startsWith("Second mid-day close-out done")).length, 1, "posted once while paused");
  assert.equal(r.worker["middayOwnsSellingAt"]((await r.store.getDay(D))!, z("18:32:00")), false, "once flat, the second close-out no longer owns selling");
  // `go` ends the second pause, with its own words
  r.ownerSays("go", "18:40:00");
  await r.at("18:40:05");
  const after = (await readPause2(r.store, D))!;
  assert.equal(after.on, false);
  assert.equal(after.resumedBy, "go");
  assert.ok(r.said("commands").some((t) => t === "Resumed: the second mid-day pause is over. Same limits as this morning; the loss stop counts from the open."));
  r.ownerSays("go", "18:41:00");
  await r.at("18:41:05");
  assert.ok(r.said("commands").some((t) => t === "**Refused** `go`: Not resumed: trading has already resumed after the second mid-day pause."));
  r.ownerSays("status", "18:42:00");
  await r.at("18:42:05");
  const status = r.said("commands").find((t) => t.includes("Second mid-day pause: resumed at"))!;
  assert.ok(status, r.said("commands").slice(-2).join(" | "));
  assert.ok(status.includes("Settings: mid-day pauses 10:30 AM CT and 12:30 PM CT; live list size on a normal day 25 (a load day 30)"));
  // no 1:30 note after the resume
  await r.at("19:30:05");
  assert.ok(!r.said("commands").some((t) => t.startsWith("1:30 PM CT")));
  await r.at("20:55:00");
  await until(async () => Boolean(await phase(w, "closeout")));
  await r.at("21:05:00");
  await until(async () => Boolean(await phase(w, "summary")));
  const summary = summaryOf(r);
  assert.ok(summary.includes("Second mid-day pause: paused at 12:30 PM CT, flat at") && summary.includes("resumed at 12:40 PM CT"), summary.slice(-800));
  assert.ok(summary.includes("Re-screen at the mid-day pause: switched the live list to 2 names at"), summary.slice(-800));
  assert.ok(summary.includes("Re-screen at the second mid-day pause: switched the live list to 2 names at"), summary.slice(-800));
  assert.equal(r.said("trading").filter((t) => t.startsWith("Second mid-day close-out done")).length, 1, "once");
});

test("non-default times (10:00 and 13:00): both pauses run at their set times, and `status` and `help` name them", async () => {
  const w = await armedDay({ pause1: 600, pause2: 780 });
  const { r } = w;
  await r.at("15:59:55");
  assert.equal(await readPause(r.store, D), null, "no pause before 10:00");
  await r.at("16:00:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  assert.equal((await readPause(r.store, D))!.since, z("16:00:00").toISOString());
  assert.ok(r.said("commands").some((t) => t.startsWith("Morning (open to 10:00 AM CT): ")), "the morning line names the set time");
  r.ownerSays("go", "16:05:00");
  await r.at("16:05:05");
  await r.at("18:30:00");
  assert.equal(await readPause2(r.store, D), null, "no pause at 12:30");
  await r.at("19:00:00");
  await until(async () => Boolean(await phase(w, MIDDAY2_PHASE)));
  assert.equal((await readPause2(r.store, D))!.since, z("19:00:00").toISOString());
  assert.ok(r.said("commands").some((t) => t.startsWith("Session 2 (10:05 AM CT to 1:00 PM CT): ")), r.said("commands").filter((t) => t.startsWith("Session")).join(" | "));
  assert.ok(r.said("trading").includes("Second mid-day close-out done: the account is flat. Paused for the second mid-day pause."));
  r.ownerSays("status\nhelp", "19:01:00");
  await r.at("19:01:05");
  assert.ok(r.said("commands").some((t) => t.includes("Settings: mid-day pauses 10:00 AM CT and 1:00 PM CT")));
  const help = r.said("commands").find((t) => t.includes("**Commands**"))!;
  assert.ok(help.includes("`go` end a mid-day pause (at 10:00 AM CT and 1:00 PM CT) once its close-out is flat."), help);
  // back to the defaults for the module's later tests
  configureMiddayPauses({ first: 630, second: 750 });
});

test("help: both pause times, under Discord's 2,000 characters with or without the afternoon window's line, and with the second pause off", () => {
  try {
    configureMiddayPauses({ first: 630, second: 750 });
    const h = helpText();
    assert.ok(h.includes("`go` end a mid-day pause (at 10:30 AM CT and 12:30 PM CT) once its close-out is flat."));
    for (const extra of [LOAD_AFTERNOON_HELP]) {
      assert.ok([h, extra].join("\n").length < 2000, `${[h, extra].join("\n").length}`);
    }
    configureMiddayPauses({ first: 600, second: null });
    assert.ok(helpText().includes("`go` end a mid-day pause (at 10:00 AM CT) once its close-out is flat."));
  } finally {
    configureMiddayPauses({ first: 630, second: 750 });
  }
});

test("the second close-out keeps trying until flat (a retry is one round), with one alert naming the second close-out; entries stay paused", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50);
  sim.refuseSellIf = () => true;
  await r.at("18:30:00");
  await until(async () => r.said("alerts").some((t) => t.includes("the second mid-day close-out is NOT FLAT yet")));
  assert.equal((await readPause2(r.store, D))!.on, true);
  assert.equal(await phase(w, MIDDAY2_PHASE), undefined);
  r.ownerSays("go", "18:30:08");
  await r.at("18:30:09");
  assert.ok(r.said("commands").some((t) => t === "**Refused** `go`: Not resumed: the second mid-day close-out has not finished flat yet."), r.said("commands").slice(-1).join(""));
  assert.equal((await readPause2(r.store, D))!.on, true, "`go` refused while not flat");
  await r.at("18:30:30");
  await until(() => !r.worker["inflight"].has("midday"));
  assert.equal(await phase(w, MIDDAY2_PHASE), undefined, "not flat: no phase yet");
  sim.refuseSellIf = null;
  for (let k = 0; k < 20 && !(await phase(w, MIDDAY2_PHASE)); k++) {
    await r.at(new Date(Math.max(z("18:31:10").getTime(), sim.simMs) + 20_000 * k).toISOString());
    await until(() => !r.worker["inflight"].has("midday"));
  }
  assert.equal((await r.store.getDay(D))!.phases.midday2Flat, "yes");
  assert.equal(r.said("alerts").filter((t) => t.includes("the second mid-day close-out is NOT FLAT yet")).length, 1, "one alert");
  const rows = rowsOf(w).filter((e) => e.event === "midday2_closeout");
  assert.ok(rows.length >= 2 && rows[0]!.data!.step === "first" && rows.some((x) => x.data!.step === "retry"), JSON.stringify(rows.map((x) => x.data)));
  assert.equal(sim.oversellAttempts, 0);
});

test("the second pause is skipped, once, with a row and a summary line, when trading stayed paused from the first pause", async () => {
  const w = await armedDay();
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await secondPauseFlat(w);
  assert.equal(await phase(w, MIDDAY2_SKIPPED_PHASE), "trading was still paused from the first mid-day pause");
  assert.equal(await readPause2(r.store, D), null, "nothing written on the second pause's record");
  assert.equal((await readPause(r.store, D))!.on, true, "the first pause unchanged");
  await r.at("18:30:10");
  await r.at("18:31:00");
  assert.equal(rowsOf(w).filter((e) => e.event === "midday2_skipped").length, 1, "recorded once");
  // a later `go` resumes from the first pause and never starts a late second pause
  r.ownerSays("go", "18:35:00");
  await r.at("18:35:05");
  assert.equal((await readPause(r.store, D))!.on, false);
  await r.at("18:35:30");
  assert.equal(await readPause2(r.store, D), null);
  await r.at("20:55:00");
  await until(async () => Boolean(await phase(w, "closeout")));
  await r.at("21:05:00");
  await until(async () => Boolean(await phase(w, "summary")));
  const summary = summaryOf(r);
  assert.ok(summary.includes("Second mid-day pause: did not run (trading was still paused from the first mid-day pause)."), summary.slice(-800));
});

test("the second pause is skipped after an afternoon load window, and on a day with the second pause off nothing is recorded", async () => {
  const w = await armedDay({ loadAfternoon: true });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  r.ownerSays("load afternoon", "16:40:00");
  await r.at("16:40:05");
  await r.at("16:40:10");
  assert.ok(await phase(w, LOAD_AFTERNOON_PHASE));
  await r.at("17:10:15"); // the window's end (30 minutes after 16:40:10) and its close-out
  await r.at("17:10:20");
  await until(async () => Boolean(await phase(w, "afternoonFlat")));
  assert.ok(await phase(w, "afternoonFlat"), "the window's close-out finished flat");
  assert.equal(r.worker["midday2Due"]((await r.store.getDay(D))!, z("18:30:00")), false, "after an afternoon window the second close-out is never due (so it never owns selling)");
  const sold = w.sim.sellLog.length;
  await r.at("18:29:55");
  assert.equal(await phase(w, MIDDAY2_SKIPPED_PHASE), undefined, "nothing before 12:30");
  await r.at("18:30:00");
  await r.at("18:30:05");
  await r.at("18:31:00");
  assert.equal(await readPause2(r.store, D), null);
  assert.ok(!r.said("trading").some((t) => t.startsWith("Second mid-day close-out")));
  assert.equal(await phase(w, MIDDAY2_SKIPPED_PHASE), "an afternoon load window was started today");
  assert.equal(rowsOf(w).filter((e) => e.event === "midday2_skipped").length, 1, "recorded once");
  assert.equal(w.sim.sellLog.length, sold, "nothing sold");
  assert.equal((await readPause(r.store, D))!.on, true, "the pause after the window unchanged");

  const off = await armedDay({ pause2: null });
  await firstPauseThenGo(off);
  await off.r.at("18:30:00");
  await off.r.at("18:30:05");
  assert.equal(await readPause2(off.r.store, D), null);
  assert.equal(await phase(off, MIDDAY2_SKIPPED_PHASE), undefined, "no second pause today: nothing to skip");
  assert.equal(rowsOf(off).filter((e) => e.event === "midday2_skipped").length, 0);
  configureMiddayPauses({ first: 630, second: 750 });
});

test("the second pause runs with Michael's own stop on (as the first does), and `go` then refuses until `resume`", async () => {
  const w = await armedDay();
  const { r } = w;
  await firstPauseThenGo(w);
  r.ownerSays("stop", "17:00:00");
  await r.at("17:00:05");
  await secondPauseFlat(w);
  assert.equal((await readPause2(r.store, D))!.on, true);
  assert.ok(await phase(w, MIDDAY2_PHASE));
  r.ownerSays("go", "18:35:00");
  await r.at("18:35:05");
  assert.ok(r.said("commands").some((t) => t.startsWith("**Refused** `go`: Not resumed: the stop flag is on")));
  assert.equal((await readPause2(r.store, D))!.on, true);
});

test("`hold`: after `go` it is for the second pause (the first's hold does not carry); a deploy at the second pause then stays paused", async () => {
  const w = await armedDay();
  const { r } = w;
  r.ownerSays("hold", "16:00:00");
  await r.at("16:00:05");
  assert.equal(await readHold(r.store, D, 1), true);
  assert.equal(await readHold(r.store, D, 2), false, "a hold before the first pause is the first's");
  await firstPauseThenGo(w);
  await secondPauseFlat(w);
  // the first pause's hold does not carry: a deploy now resumes
  const r2 = restart(w, { deploy: true, release: "NEWREL21" });
  await r2.at("18:40:00");
  await r2.at("18:40:05");
  const p2 = (await readPause2(r.store, D))!;
  assert.equal(p2.on, false);
  assert.equal(p2.resumedBy, "deploy");
  assert.ok(r2.said("commands").includes("Resumed after release NEWREL21 (deployed while flat during the second mid-day pause): same limits as this morning; the loss stop counts from the open."));
  assert.ok(rowsOf(w).some((e) => e.event === "midday_startup" && e.data!.action === "resume" && e.data!.pause === 2));

  const h = await armedDay();
  await firstPauseThenGo(h);
  h.r.ownerSays("hold", "17:00:00");
  await h.r.at("17:00:05");
  assert.equal(await readHold(h.r.store, D, 2), true);
  assert.ok(h.r.said("commands").some((t) => t === "Hold: after a deploy during the second mid-day pause (12:30 PM CT) I will stay paused until you send `go`."), h.r.said("commands").slice(-1).join(""));
  await secondPauseFlat(h);
  const r3 = restart(h, { deploy: true, release: "NEWREL22" });
  await r3.at("18:40:00");
  await r3.at("18:40:05");
  assert.equal((await readPause2(h.r.store, D))!.on, true, "stays paused");
  assert.ok(r3.said("commands").some((t) => t.startsWith("Release NEWREL22 started while flat and paused during the second mid-day pause. `hold` is set, so I stay paused.")));
  // after the second pause is over, `hold` changes nothing
  h.r.ownerSays("go", "18:45:00");
  await r3.at("18:45:05");
  h.r.ownerSays("hold", "18:46:00");
  await r3.at("18:46:05");
  assert.ok(r3.said("commands").some((t) => t.startsWith("**Refused** `hold`: Trading has already resumed after the second mid-day pause, so `hold` changes nothing.")));
});

test("a plain restart during the second pause stays paused and names the second pause; a deploy after 1:30 stays paused", async () => {
  const w = await armedDay();
  await firstPauseThenGo(w);
  await secondPauseFlat(w);
  const r2 = restart(w, { deploy: false, release: "SAMEREL2" });
  await r2.at("18:40:00");
  await r2.at("18:40:05");
  assert.equal((await readPause2(w.r.store, D))!.on, true);
  assert.ok(r2.said("alerts").some((t) => t.includes("I restarted during the second mid-day pause without a new release, so I stay paused.")));
  const r3 = restart(w, { deploy: true, release: "NEWREL23" });
  await r3.at("19:31:00");
  await r3.at("19:31:05");
  assert.equal((await readPause2(w.r.store, D))!.on, true);
  assert.ok(r3.said("commands").some((t) => t.includes("during the second mid-day pause, but it is 1:30 PM CT or later, so I stay paused")));
});

test("`resume` at 1:31 PM during the second pause says entries wait for `go` (the two-pause counterpart of the resume-reply case)", async () => {
  const w = await armedDay();
  const { r } = w;
  await firstPauseThenGo(w);
  await secondPauseFlat(w);
  r.ownerSays("stop", "19:31:00");
  await r.at("19:31:05");
  r.ownerSays("resume", "19:31:10");
  await r.at("19:31:15");
  assert.ok(r.said("commands").some((t) => t === "Stop cleared. Today's limits are approved, but entries stay paused for the second mid-day pause until you send `go`."));
});

// ---------------- the gate ----------------

async function gateSetup() {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const now = z("18:35:00");
  const governor = new Governor(() => now.getTime());
  const view = new BrokerView(broker, () => now.getTime());
  const say = async () => true;
  const liquidator = new Liquidator({ broker, gate: new SellGate({ broker, say: say as any }), now: () => now, sleep: async () => undefined });
  await ensureDay({ broker, store, now: () => now, say: say as any, liquidator } as any, D);
  await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z" } });
  const gate = new OrderGate({ broker, store, view, governor, now: () => now, say: say as any, note: () => undefined });
  const signal = (symbol = "AAA", price = 50): Signal => ({ symbol, price, tradeTime: new Date(now.getTime() - 5000), stopPrice: Math.round(price * 0.985 * 100) / 100, takeProfitPrice: Math.round(price * 1.0025 * 100) / 100 });
  return { store, broker, gate, signal };
}

test("the gate refuses every entry while the second pause is on, before any broker request, and looks again just before sending", async () => {
  const s = await gateSetup();
  await updatePause(s.store, D, { on: false, since: z("16:30:00").toISOString(), resumedAt: z("16:35:00").toISOString(), resumedBy: "go" });
  await updatePause(s.store, D, { on: true, since: z("18:30:00").toISOString(), reason: "second mid-day cycle" }, 2);
  const before = s.broker.calls.length;
  assert.deepEqual(await s.gate.enter(s.signal()), { status: "refused", reason: MIDDAY_PAUSED_2 });
  assert.equal(s.broker.calls.length, before, "no request to Alpaca");
  assert.notEqual(MIDDAY_PAUSED_2, MIDDAY_PAUSED);
  await updatePause(s.store, D, { on: false, resumedAt: z("18:40:00").toISOString(), resumedBy: "go" }, 2);
  assert.equal((await s.gate.enter(s.signal())).status, "sent");
  // the last look before sending
  const t = await gateSetup();
  const orig = t.store.getControl.bind(t.store);
  let reads = 0;
  t.store.getControl = (async (key: string) => (key === midday2Key(D) ? (reads++ === 0 ? null : { ...emptyPause(), on: true }) : orig(key))) as Store["getControl"];
  assert.deepEqual(await t.gate.enter(t.signal("BBB")), { status: "refused", reason: MIDDAY_PAUSED_2 });
  assert.equal(t.broker.count("submitEntry"), 0);
  const row = (await t.store.listOrders(D)).find((o) => o.symbol === "BBB")!;
  assert.equal(row.status, "canceled");
  assert.equal(row.note, "second mid-day pause set before sending");
});

test("the caching store serves the second pause's record like the first's", async () => {
  const inner = new MemoryStore();
  const store = new CachingStore(inner, () => 0);
  assert.equal(await readPause2(store, D), null);
  await updatePause(store, D, { on: true }, 2);
  assert.equal((await readPause2(store, D))!.on, true);
  assert.equal(await readPause(store, D), null, "separate from the first");
});

// ---------------- the deploy check ----------------

test("the deploy check: the mid-day pause route passes at the second pause on its own record and flat mark; the tool names the route", () => {
  const day = { isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00"), phases: { [MIDDAY_PHASE]: z("16:31:00").toISOString(), middayFlat: "yes", [MIDDAY2_PHASE]: z("18:31:00").toISOString(), midday2Flat: "yes" } };
  const p1 = { ...emptyPause(), on: false, since: z("16:30:00").toISOString(), resumedAt: z("16:35:00").toISOString(), resumedBy: "go" };
  const p2 = { ...emptyPause(), on: true, since: z("18:30:00").toISOString() };
  const ok: DeployFacts = { now: z("18:40:00"), day, pause: p1, pause2: p2, positions: 0, openOrders: 0, afterOneThirtyAllowed: false, michaelYes: "Michael in the session, 12:39 PM: yes, deploy it", reviewedCommit: "abc1234", checkedOutCommit: "abc1234def", gitStatus: "" };
  assert.deepEqual(deployRefusals(ok), []);
  assert.equal(deployRoute(ok), "second mid-day pause");
  const has = (o: Partial<DeployFacts>, text: string) => assert.ok(deployRefusals({ ...ok, ...o }).some((r) => r.includes(text)), `${text}: ${deployRefusals({ ...ok, ...o }).join("; ")}`);
  has({ day: { ...day, phases: { ...day.phases, midday2Flat: "no" } } }, "mid-day pause route (second pause): the second mid-day close-out has not finished flat");
  has({ pause2: { ...p2, on: false } }, "mid-day pause route (second pause): the second mid-day pause is not on");
  has({ now: z("19:30:00") }, "mid-day pause route (second pause): it is 1:30 PM CT or later");
  has({ michaelYes: null }, "mid-day pause route (second pause): it is or may be market hours: --michael-yes");
  has({ positions: 1 }, "Alpaca shows 1 position(s)");
  assert.deepEqual(deployRefusals({ ...ok, now: z("19:30:00"), afterOneThirtyAllowed: true }), []);
  // the first pause's route and words are unchanged when the second has not started
  const first: DeployFacts = { ...ok, now: z("16:40:00"), pause: { ...emptyPause(), on: true, since: z("16:30:00").toISOString() }, pause2: null, day: { ...day, phases: { [MIDDAY_PHASE]: z("16:31:00").toISOString(), middayFlat: "yes" } } };
  assert.equal(deployRoute(first), "mid-day pause");
  assert.ok(deployRefusals({ ...first, pause: { ...emptyPause(), on: false } }).some((r) => r === "mid-day pause route: the mid-day pause is not on"));
  // the own-stop route is unchanged
  assert.equal(deployRoute({ ...ok, pause2: { ...p2, on: false }, stop: { on: true, reason: "owner command (stop)" } }), "own stop");
  // the tool reads the second pause's record and prints it
  const tool = readFileSync(new URL("../tools/midday-deploy.mjs", import.meta.url), "utf8");
  assert.match(tool, /midday2Key\(date\)/);
  assert.match(tool, /const facts = \{ now, day, pause, pause2, stop,/);
  assert.match(tool, /second mid-day flat \$\{day\?\.phases\?\.midday2Flat === "yes" \? "yes" : "no"\}/);
});

// ---------------- `load afternoon` at the second pause ----------------

test("`load afternoon` is accepted while flat during the second pause; it ends the second pause and the window's close-out pauses on the first record", async () => {
  const w = await armedDay({ loadAfternoon: true });
  const { r } = w;
  await firstPauseThenGo(w);
  await secondPauseFlat(w);
  r.ownerSays("load afternoon", "18:40:00");
  await r.at("18:40:05");
  await r.at("18:40:10");
  await until(async () => Boolean(await phase(w, LOAD_AFTERNOON_PHASE)));
  const p2 = (await readPause2(r.store, D))!;
  assert.equal(p2.on, false);
  assert.equal(p2.resumedBy, "load afternoon");
  const reply = r.said("commands").find((t) => t.startsWith("Afternoon load window on until"))!;
  assert.ok(reply && reply.includes("Resumed: the second mid-day pause is over."), reply);
  // the window's end (30 minutes after 18:40:10): its close-out, then the pause on the first pause's record
  await r.at("19:10:15");
  await r.at("19:10:20");
  await until(async () => Boolean(await phase(w, "afternoonFlat")));
  assert.ok(await phase(w, "afternoonFlat"), "the window's close-out finished flat");
  assert.equal((await readPause(r.store, D))!.on, true, "the pause after the window is on the first record");
  assert.equal((await readPause2(r.store, D))!.on, false, "the second record stays resumed");
  const tries = rowsOf(w).filter((e) => e.event === "midday2_closeout").length;
  r.ownerSays("go", "19:15:00");
  await r.at("19:15:05");
  assert.equal((await readPause(r.store, D))!.on, false, "`go` resumes on the first record");
  assert.equal((await readPause(r.store, D))!.resumedBy, "go");
  await r.at("19:15:30");
  await r.at("19:16:00");
  assert.equal(rowsOf(w).filter((e) => e.event === "midday2_closeout").length, tries, "no second close-out try follows");
});

test("`load afternoon` before the second close-out is flat is refused with the second pause's words", async () => {
  const w = await armedDay({ loadAfternoon: true });
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50);
  sim.refuseSellIf = () => true;
  await r.at("18:30:00");
  await until(async () => r.said("alerts").some((t) => t.includes("the second mid-day close-out is NOT FLAT yet")));
  r.ownerSays("load afternoon", "18:30:30");
  await r.at("18:30:35");
  assert.ok(r.said("commands").some((t) => t.startsWith("**Refused** `load afternoon`: Not started:")), r.said("commands").slice(-1).join(""));
  assert.equal(await phase(w, LOAD_AFTERNOON_PHASE), undefined);
  sim.refuseSellIf = null;
});

// ---------------- the re-screen ----------------

test("the re-screen: at each pause once flat, the 8:15 screen again (normal-day options), the list switched while flat, a row and a post per session", async () => {
  const s = screens(["AAA", "BBB"], ["CCC", "DDD", "AAA"], ["EEE"]);
  const w = await armedDay({ screen: s.screen });
  const { r } = w;
  assert.equal(s.calls(), 1, "the morning screen");
  await firstPauseThenGo(w);
  assert.equal(s.calls(), 2, "one re-screen at the first pause");
  assert.ok(!r.screenOpts[1]?.load, "normal-day options");
  assert.equal(r.screenOpts[1]?.priceCeilingUsd, 300, "the day's price ceiling");
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["CCC", "DDD", "AAA"]);
  const row = rowsOf(w).find((e) => e.event === "rescreen_done")!;
  assert.equal(row.data!.pause, 1);
  assert.deepEqual(row.data!.in, ["CCC", "DDD"]);
  assert.deepEqual(row.data!.out, ["BBB"]);
  assert.equal(row.data!.size, 3);
  assert.equal(row.data!.newestBarDate, "2026-10-30");
  assert.equal(row.data!.screenAt, z("16:30:05").toISOString());
  assert.ok(r.said("trading").some((t) => t.startsWith("Live list for session 2 (3), re-screened at the mid-day pause by the 8:15 screen's rules on the latest daily bars:") && t.endsWith("Paper trading only.")));
  assert.equal(await phase(w, "rescreen1"), rescreenValue("done", z("16:30:05"), "3"));
  // the switch happened while paused: the pause was still on when the list changed (the `go` came after)
  assert.ok(rowsOf(w).findIndex((e) => e.event === "rescreen_done") >= 0);
  await secondPauseFlat(w);
  await r.at("18:30:10");
  await until(async () => Boolean(await phase(w, "rescreen2")));
  assert.equal(s.calls(), 3, "one re-screen at the second pause");
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["EEE"]);
  assert.ok(r.said("trading").some((t) => t.startsWith("Live list for session 3 (1), re-screened at the second mid-day pause")));
  // never again the same day
  await r.at("18:31:00");
  await r.at("18:32:00");
  assert.equal(s.calls(), 3);
});

test("the re-screen in the 16:40 pass (the counterpart of the option B test's snapshot): it runs once the close-out is flat, with its row", async () => {
  const w = await armedDay();
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  const before = r.screenOpts.length;
  await r.at("16:40:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(r.screenOpts.length, before + 1);
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_done" && e.data!.pause === 1));
  assert.equal((await readPause(r.store, D))!.on, true, "still paused");
});

test("a failed re-screen keeps the list, alerts once, is tried at most twice more (30 s, then 60 s), then recorded as failed", async () => {
  let n = 0;
  const w = await armedDay({ screen: async () => { n++; if (n === 1) return { symbols: ["AAA", "BBB"], names: {} }; throw new Error("bars timed out"); } });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await r.at("16:30:05");
  await until(() => n === 2);
  await settle();
  assert.equal(r.said("alerts").filter((t) => t.startsWith("Re-screen at the mid-day pause failed (bars timed out).")).length, 1);
  await r.at("16:30:30");
  assert.equal(n, 2, "not before 30 s");
  await r.at("16:30:36");
  await until(() => n === 3);
  await r.at("16:31:30");
  assert.equal(n, 3, "not before 60 s");
  await r.at("16:31:37");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(n, 4, "three tries in all");
  assert.ok((await phase(w, "rescreen1"))!.startsWith("failed|"));
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["AAA", "BBB"], "the list stayed");
  assert.equal(r.said("alerts").filter((t) => t.startsWith("Re-screen at the mid-day pause failed")).length, 1, "one alert");
  const rows = rowsOf(w).filter((e) => e.event === "rescreen_failed");
  assert.deepEqual(rows.map((x) => [x.data!.try, x.data!.final]), [[1, false], [2, false], [3, true]]);
  await r.at("16:35:00");
  assert.equal(n, 4, "never again");
});

test("the re-screen never runs once the pause has ended (a `go` before the retry), and does not switch if a position appears", async () => {
  let n = 0;
  const w = await armedDay({ screen: async () => { n++; if (n === 2) throw new Error("first try fails"); return { symbols: n === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }; } });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await r.at("16:30:05");
  await until(() => n === 2);
  r.ownerSays("go", "16:30:20");
  await r.at("16:30:25");
  await r.at("16:31:00");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(n, 2, "no retry after the pause ended");
  assert.ok((await phase(w, "rescreen1"))!.startsWith("skipped|"));
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["AAA", "BBB"]);

  // a position held when the screen comes back: no switch
  let m = 0;
  const p = await armedDay({ screen: async () => { m++; if (m === 2) await hold(p.sim, p.r.store, "QQQ", 1, 10); return { symbols: m === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} }; } });
  await p.r.at("16:30:00");
  await until(async () => Boolean(await phase(p, MIDDAY_PHASE)));
  await p.r.at("16:30:05");
  await until(async () => Boolean(await phase(p, "rescreen1")));
  assert.deepEqual((await p.r.store.getDay(D))!.liveList, ["AAA", "BBB"], "not switched");
  const skip = rowsOf(p).find((e) => e.event === "rescreen_skipped")!;
  assert.match(String(skip.data!.why), /^Alpaca shows 1 position\(s\) and \d+ open order\(s\), so the account is not flat$/);
});

test("the re-screen does not run if the close-out never finished flat", async () => {
  const s = screens(["AAA", "BBB"], ["ZZZ"]);
  const w = await armedDay({ screen: s.screen });
  const { sim, r } = w;
  sim.advanceTo(z("16:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50);
  sim.refuseSellIf = () => true;
  await r.at("16:30:00");
  await until(async () => r.said("alerts").some((t) => t.includes("NOT FLAT yet")));
  await r.at("16:30:30");
  await r.at("16:31:00");
  assert.equal(s.calls(), 1, "no re-screen while not flat");
  assert.equal(await phase(w, "rescreen1"), undefined);
  sim.refuseSellIf = null;
});

test("a restart after the re-screen never repeats it; a restart before it lets the new process run it once", async () => {
  const s = screens(["AAA", "BBB"], ["CCC"], ["DDD"]);
  const w = await armedDay({ screen: s.screen });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  const r2 = rig<SimBroker>({ broker: w.sim, sleep: w.sim.sleep, simClock: w.sim, store: w.r.store, bot: w.bot, screen: s.screen, log: (_l, e, d) => void w.events.push({ e, d }) });
  r2.worker.setStartInfo({ deploy: false, release: "SAMEREL3" });
  await r2.at("16:32:00");
  await r2.at("16:32:05");
  assert.equal(s.calls(), 2, "the stored outcome stops a second run");
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["CCC"]);

  // before it: the first process stopped right after the close-out
  const t = screens(["AAA", "BBB"], ["EEE"]);
  const v = await armedDay({ screen: t.screen });
  await v.r.at("16:30:00");
  await until(async () => Boolean(await phase(v, MIDDAY_PHASE)));
  const r3 = rig<SimBroker>({ broker: v.sim, sleep: v.sim.sleep, simClock: v.sim, store: v.r.store, bot: v.bot, screen: t.screen, log: (_l, e, d) => void v.events.push({ e, d }) });
  r3.worker.setStartInfo({ deploy: false, release: "SAMEREL4" });
  await r3.at("16:32:00");
  await r3.at("16:32:05");
  await until(async () => Boolean(await phase(v, "rescreen1")));
  assert.equal(t.calls(), 2, "once, by the new process");
  assert.deepEqual((await v.r.store.getDay(D))!.liveList, ["EEE"]);
});

test("a load day: no re-screen at either pause, the 30-name list stays, a row and a summary line; `load afternoon` still keeps the load list", async () => {
  const s = screens(["L1", "L2", "L3"], ["ZZZ"]);
  const w = await armedDay({ load: true, screen: s.screen, loadAfternoon: true });
  const { r } = w;
  assert.equal(r.screenOpts[0]?.load, true, "the load day's morning screen");
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(s.calls(), 1, "no re-screen");
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["L1", "L2", "L3"], "the list unchanged");
  assert.equal(await phase(w, "rescreen1"), rescreenValue("skipped", z("16:30:05"), "a load day keeps its 30-name list all day"));
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data!.pause === 1 && e.data!.why === "a load day keeps its 30-name list all day"));
  // `load afternoon` on a load day: still no screen, the load list kept (its load-day short-circuit unchanged)
  const before = r.counts();
  r.ownerSays("load afternoon", "16:40:00");
  await r.at("16:40:05");
  assert.equal(s.calls(), 1, "no screen");
  assert.equal(r.counts().streamStops, before.streamStops, "no feed switch");
  assert.ok(r.said("commands").some((t) => t.startsWith("Afternoon load window on until 11:10 AM CT") && !t.includes("live list is now")));
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["L1", "L2", "L3"]);
});

test("a load day with `go` after the first pause: the second pause runs and its re-screen is skipped too", async () => {
  const s = screens(["L1", "L2"], ["ZZZ"]);
  const w = await armedDay({ load: true, screen: s.screen });
  await firstPauseThenGo(w);
  await secondPauseFlat(w);
  await w.r.at("18:30:10");
  await until(async () => Boolean(await phase(w, "rescreen2")));
  assert.equal(s.calls(), 1);
  assert.ok((await phase(w, "rescreen2"))!.startsWith("skipped|"));
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["L1", "L2"]);
  await w.r.at("20:55:00");
  await until(async () => Boolean(await phase(w, "closeout")));
  await w.r.at("21:05:00");
  await until(async () => Boolean(await phase(w, "summary")));
  const summary = summaryOf(w.r);
  assert.ok(summary.includes("Re-screen at the mid-day pause: did not run (a load day keeps its 30-name list all day)."), summary.slice(-800));
  assert.ok(summary.includes("Re-screen at the second mid-day pause: did not run (a load day keeps its 30-name list all day)."), summary.slice(-800));
});

test("an early-close day: the first pause runs, there is no second pause and nothing is recorded for it", async () => {
  const w = await armedDay({ early: true });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  r.ownerSays("go\nstatus", "16:35:00");
  await r.at("16:35:05");
  await r.at("17:59:00");
  assert.equal(await readPause2(r.store, D), null);
  assert.equal(await phase(w, MIDDAY2_SKIPPED_PHASE), undefined);
  assert.ok(!r.said("commands").some((t) => t.includes("Second mid-day pause:")), "no second-pause line in status");
});

// ---------------- round B: the lines the first mutation run left uncovered ----------------

test("the deploy check's first-pause route follows the pause's stored start (a moved first pause, 9:30): a deploy at 9:40 is not 'before the close-out'", () => {
  const day = { isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00"), phases: { [MIDDAY_PHASE]: z("15:31:00").toISOString(), middayFlat: "yes" } };
  const f: DeployFacts = { now: z("15:40:00"), day, pause: { ...emptyPause(), on: true, since: z("15:30:00").toISOString() }, pause2: null, positions: 0, openOrders: 0, afterOneThirtyAllowed: false, michaelYes: "Michael in the session, 9:39 AM: yes, deploy it", reviewedCommit: "abc1234", checkedOutCommit: "abc1234def", gitStatus: "" };
  assert.deepEqual(deployRefusals(f), [], "the tool's module default is 10:30, but the stored start is 9:30");
  assert.equal(deployRoute(f), "mid-day pause");
  assert.ok(deployRefusals({ ...f, now: z("15:29:00") }).some((x) => x === "mid-day pause route: it is before the mid-day close-out"));
  // no stored start: the default time, as before
  assert.ok(deployRefusals({ ...f, pause: { ...emptyPause(), on: true } }).some((x) => x === "mid-day pause route: it is before the mid-day close-out"));
});

test("the second close-out that cannot get flat: after its unlimited first try, its requests stay within 60 a minute, the order sync stands aside, one alert and one 5 minute alert, then flat once Alpaca accepts", { timeout: 120_000 }, async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.onRate = (remaining) => r.governor.observe({ path: "/v2/orders", status: 200, limit: 200, remaining, reset: null });
  sim.advanceTo(z("18:00:00").getTime());
  for (let i = 0; i < 40; i++) await hold(sim, r.store, `S${i}`, 1, 10, 3);
  sim.refuseSellsTimes = 1_000_000;
  const reqDuring: number[] = [];
  const midday = () => r.worker["inflight"].has("midday");
  for (const fn of ["listPositions", "listOrders", "listOrdersPaged", "cancelOrder", "cancelAllOrders", "submitSell", "getAccount", "findOrderByClientId"] as const) {
    const orig = (sim as any)[fn].bind(sim);
    (sim as any)[fn] = (...a: unknown[]) => { if (midday()) reqDuring.push(sim.simMs); return orig(...a); };
  }
  const tries = () => rowsOf(w).filter((e) => e.event === "midday2_closeout").length;
  await r.at("18:30:00");
  await until(() => tries() === 1 && !midday(), 2000);
  const firstEnd = sim.simMs;
  let t = Math.ceil(firstEnd / 5000) * 5000;
  while (t <= z("18:40:00").getTime()) {
    await r.at(new Date(t).toISOString());
    await until(() => !midday(), 2000);
    t = Math.max(t + 5000, Math.ceil(sim.simMs / 5000) * 5000);
  }
  const retryReqs = reqDuring.filter((x) => x > firstEnd);
  let worst = 0;
  for (let i = 0; i < retryReqs.length; i++) worst = Math.max(worst, retryReqs.filter((x) => x >= retryReqs[i]! && x < retryReqs[i]! + 60_000).length);
  assert.ok(tries() >= 3, `retries happened (${tries()} tries)`);
  assert.ok(rowsOf(w).filter((e) => e.event === "midday2_closeout").slice(1).every((e) => e.data!.step === "retry"));
  assert.ok(worst <= 60, `second close-out requests in any 60 seconds after the first try: ${worst}`);
  assert.equal(r.said("alerts").filter((x) => x.includes("the second mid-day close-out is NOT FLAT yet")).length, 1, "one alert");
  assert.equal(r.said("alerts").filter((x) => x.includes("the second mid-day close-out is still NOT FLAT after 5 minutes")).length, 1, "one 5 minute alert");
  assert.equal((await readPause2(r.store, D))!.on, true);
  assert.ok(!w.events.some((e) => e.e === "unprotected_position"), "the order sync's missing-exit check stood aside while the second close-out owned the selling");
  sim.refuseSellsTimes = 0;
  for (let k = 0; k < 80 && !(await phase(w, MIDDAY2_PHASE)); k++) {
    t += 5000;
    await r.at(new Date(t).toISOString());
    await until(() => !midday(), 2000);
  }
  assert.ok(await phase(w, MIDDAY2_PHASE), "flat in the end");
  assert.equal((await sim.listPositions()).length, 0);
  assert.equal(sim.oversellAttempts, 0);
});

test("no second close-out try starts once the regular close-out time has come; only the regular close-out sells", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 10, 50, 3);
  sim.refuseSellsTimes = 100_000;
  const tries = () => rowsOf(w).filter((e) => e.event === "midday2_closeout").length;
  await r.at("18:30:00");
  await until(() => tries() === 1 && !r.worker["inflight"].has("midday"));
  const before = tries();
  assert.equal(r.worker["midday2Due"]((await r.store.getDay(D))!, z("20:54:59")), true, "due until the regular close-out time");
  assert.equal(r.worker["midday2Due"]((await r.store.getDay(D))!, z("20:55:00")), false, "not from the regular close-out time on");
  await r.at("20:55:00");
  await until(() => !r.worker["inflight"].has("midday") && !r.worker["inflight"].has("closeout"));
  await r.at("20:55:30");
  await until(() => !r.worker["inflight"].has("midday") && !r.worker["inflight"].has("closeout"));
  assert.equal(tries(), before, "from the regular close-out time on, only the regular close-out sells");
});

test("the re-screen does not switch when the pause ends while the screen runs (checked before the list is written)", async () => {
  let n = 0;
  const w: W = await armedDay({ screen: async () => {
    n++;
    if (n === 2) await updatePause(w.r.store, D, { on: false, resumedAt: z("16:30:06").toISOString(), resumedBy: "go" });
    return { symbols: n === 1 ? ["AAA", "BBB"] : ["ZZZ"], names: {} };
  } });
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["AAA", "BBB"], "not switched");
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data!.why === "the pause ended meanwhile"));
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done"));
});

test("the re-screen puts the old list back when the pause ends after the new list was written (the second check)", async () => {
  const s = screens(["AAA", "BBB"], ["ZZZ"]);
  const w = await armedDay({ screen: s.screen });
  const orig = w.r.store.setControl.bind(w.r.store);
  let armed = true;
  w.r.store.setControl = (async (key: string, value: unknown) => {
    const out = await orig(key, value);
    if (armed && key === `live_names:${D}` && s.calls() === 2) {
      armed = false;
      await updatePause(w.r.store, D, { on: false, resumedAt: z("16:30:06").toISOString(), resumedBy: "go" });
    }
    return out;
  }) as Store["setControl"];
  const before = w.r.counts();
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.equal(armed, false, "the pause really ended after the list was written");
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["AAA", "BBB"], "the old list written back");
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_list_restored" && e.data!.why === "the pause ended meanwhile"));
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped"));
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done"));
  assert.deepEqual(w.r.counts().streamStops, before.streamStops, "the price feed was not switched");
});

test("a failed write of the re-screen's outcome never starts it again in the same process, and is not counted as a failed screen", async () => {
  const s = screens(["AAA", "BBB"], ["ZZZ"], ["YYY"]);
  const w = await armedDay({ screen: s.screen });
  const orig = w.r.store.updateDay.bind(w.r.store);
  w.r.store.updateDay = (async (date: string, patch: any) => {
    if (patch?.phases && Object.prototype.hasOwnProperty.call(patch.phases, "rescreen1")) throw new Error("database down (test)");
    return orig(date, patch);
  }) as Store["updateDay"];
  await w.r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await w.r.at("16:30:05");
  await until(() => rowsOf(w).some((e) => e.event === "rescreen_phase_write_failed"));
  for (const t of ["16:30:40", "16:31:20", "16:32:30", "16:33:00"]) await w.r.at(t);
  assert.equal(s.calls(), 2, "one re-screen only");
  assert.deepEqual((await w.r.store.getDay(D))!.liveList, ["ZZZ"]);
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_failed"), "not a failed screen");
  assert.ok(!w.r.said("alerts").some((t) => t.startsWith("Re-screen at")), "no alert");
});

// ---------------- round C ----------------

test("the second close-out starts at 12:30:00 by its own timer (due, triggered by the timer), and owns selling from that moment", async () => {
  const w = await armedDay();
  const { sim, r } = w;
  await firstPauseThenGo(w);
  sim.advanceTo(z("18:00:00").getTime());
  await hold(sim, r.store, "AAA", 1, 50, 3);
  await r.at("18:29:50"); // a pass 10 s before the second pause sets its timer
  const timers = r.worker["closeoutTimers"] as Map<string, { dueMs: number }>;
  assert.equal(timers.get("midday2")?.dueMs, z("18:30:00").getTime(), "the second pause's timer is set for its time");
  const before = r.store.events.filter((e) => e.event === "closeout_result" && e.data!.path === "midday").length;
  r.setNow("18:30:00"); // the timer fires, no pass runs
  assert.equal(r.worker["inflight"].has("midday"), true, "started by the timer, before any pass");
  assert.equal(r.worker["middayOwnsSelling"], true, "the missing-exit check stands aside from the first moment");
  await r.worker.tick();
  await until(async () => Boolean(await phase(w, MIDDAY2_PHASE)) && !r.worker["inflight"].has("midday"));
  const rows = r.store.events.filter((e) => e.event === "closeout_result" && e.data!.path === "midday").slice(before).map((e) => e.data as any);
  assert.equal(rows.length, 1, "one try, flat");
  assert.equal(rows[0].timing.dueAt, z("18:30:00").toISOString());
  assert.equal(rows[0].timing.triggeredBy, "timer");
});

test("the re-screen and `load afternoon` never switch over each other: a window asked for while the re-screen's screen runs wins, and the re-screen is skipped", async () => {
  let release: () => void = () => undefined;
  let normal = 0;
  const w: W = await armedDay({ loadAfternoon: true, screen: async (o) => {
    if (o?.load) return { symbols: ["L1", "L2"], names: {} };
    normal++;
    if (normal === 1) return { symbols: ["AAA", "BBB"], names: {} };
    await new Promise<void>((res) => { release = res; });
    return { symbols: ["ZZZ"], names: {} };
  } });
  const { r } = w;
  await r.at("16:30:00");
  await until(async () => Boolean(await phase(w, MIDDAY_PHASE)));
  await r.at("16:30:05"); // the re-screen starts and its screen is held open
  await until(() => normal === 2);
  r.ownerSays("load afternoon", "16:30:10");
  await r.at("16:30:15"); // the cheap-symbol screen starts and finishes
  await settle();
  release();
  await until(async () => Boolean(await phase(w, "rescreen1")));
  assert.ok(rowsOf(w).some((e) => e.event === "rescreen_skipped" && e.data!.why === "the afternoon load window was asked for, so its own screen decides the list"), JSON.stringify(rowsOf(w).filter((e) => e.event.startsWith("rescreen")).map((e) => e.data)));
  assert.ok(!rowsOf(w).some((e) => e.event === "rescreen_done"));
  await r.at("16:30:20");
  await until(async () => Boolean(await phase(w, LOAD_AFTERNOON_PHASE)));
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["L1", "L2"], "the load list is the live one");
});
