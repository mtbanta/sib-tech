// Michael's messaging cleanups of 2026-12-21 (group 2, wording only): "the heading must not say "set" when every line was refused, and go,
// hold and load afternoon refusals get the Refused label." The command messages the differential test runs, shared by the recorder that wrote
// test/fixtures/messaging-cleanups-main.json from main's code (5469d44, before the change) and by test/messaging-cleanups-2026-12-21.test.ts,
// which runs them on the changed code and compares every store write, broker call, log row and stored state. Not a test file (no `.test.ts`).
import { CommandProcessor } from "../src/commands.ts";
import { NextSessionFinder, ensureDay } from "../src/morning.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";
import { CONTROL_NOT_FLAT, CONTROL_STOP } from "../src/store.ts";
import { updatePause } from "../src/midday.ts";
import { FakeBot, FakeBroker, liquidatorFor, order, settings } from "./helpers.ts";
import { FRI, MON, THU, plain } from "./msg-reply-scenarios.ts";

const LIMITS = { maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 as const };
const ALL = { position: true, loss: true, trades: true, cap: true };
export const EVENING = "2026-12-17T23:30:00Z"; // 5:30 PM CT Thursday: settings go to Friday
export const IN_SESSION = "2026-12-18T15:00:00Z"; // 9:00 AM CT Friday
export const PAUSED = "2026-12-18T16:45:00Z"; // 10:45 AM CT Friday, in the mid-day pause
const AFTER_SECOND = "2026-12-18T18:45:00Z"; // 12:45 PM CT, in the second pause
const LATE = "2026-12-18T19:35:00Z"; // 1:35 PM CT, too late for `load afternoon`
const SINCE = "2026-12-18T16:30:00.000Z";
const SINCE2 = "2026-12-18T18:30:00.000Z";

type Ctx = { store: MemoryStore; broker: FakeBroker };
type Setup = (c: Ctx) => Promise<void>;
export interface CleanupScenario {
  name: string;
  now: string;
  setup: Setup[];
  messages: string[];
  off?: boolean; // `load afternoon` switched off
  screen?: boolean | "finishing" | "none"; // what the worker's screen starter answers ("none": this part cannot switch the list)
  cancel?: boolean | "switched"; // a pending afternoon screen that `go`, `stop` and `flatten` cancel
  lists?: boolean; // the pause-list mode
  finish?: { switched: boolean; route: "pause" | "stop" }; // after the messages, the worker's later finishAfternoonLoad
}

const pending: Setup = async ({ store }) => {
  await store.updateDay(FRI, { limits: { ...LIMITS }, suggested: { ...LIMITS }, decided: {}, status: "pending" });
  await setPhase(store, FRI, "request", "2026-12-17T21:05:00.000Z");
};
const approved: Setup = async (c) => {
  await pending(c);
  await c.store.updateDay(FRI, { decided: { ...ALL }, status: "approved" });
};
const armed: Setup = async (c) => {
  await approved(c);
  await c.store.updateDay(FRI, { dayStartEquity: 20000 });
  await setPhase(c.store, FRI, "armed", "2026-12-18T14:25:00.000Z");
};
const ph = (name: string, value: string): Setup => async ({ store }) => void (await setPhase(store, FRI, name, value));
const lapsed: Setup = async (c) => {
  await pending(c);
  await c.store.updateDay(FRI, { status: "lapsed" });
};
const pause = (n: 1 | 2, patch: Parameters<typeof updatePause>[2]): Setup => async ({ store }) => void (await updatePause(store, FRI, patch, n));
const pausedNotFlat: Setup[] = [armed, pause(1, { on: true, since: SINCE, reason: "mid-day" })];
const flat1: Setup = async ({ store }) => void (await setPhase(store, FRI, "midday", "2026-12-18T16:32:00.000Z", { middayFlat: "yes" }));
const paused: Setup[] = [...pausedNotFlat, flat1];
const resumed1: Setup[] = [...paused, pause(1, { on: false, resumedAt: "2026-12-18T16:40:00.000Z", resumedBy: "go" })];
const paused2NotFlat: Setup[] = [...resumed1, pause(2, { on: true, since: SINCE2, reason: "mid-day 2" })];
const flat2: Setup = async ({ store }) => void (await setPhase(store, FRI, "midday2", "2026-12-18T18:32:00.000Z", { midday2Flat: "yes" }));
const paused2: Setup[] = [...paused2NotFlat, flat2];
const resumed2: Setup[] = [...paused2, pause(2, { on: false, resumedAt: "2026-12-18T18:40:00.000Z", resumedBy: "go" })];
const stop = (reason: string): Setup => async ({ store }) => void (await store.setControl(CONTROL_STOP, { on: true, at: SINCE, reason }));
const own = stop("owner command (stop)");
const lossStop = stop("daily loss stop: test");
const equity = (e: number): Setup => async ({ broker }) => void (broker.account = { ...broker.account, equity: e });
const failing = (fn: string): Setup => async ({ broker }) => void broker.failOn.add(fn);
const notFlat: Setup = async ({ store }) => void (await store.setControl(CONTROL_NOT_FLAT, { on: true, at: SINCE, positions: ["AAA"] }));
const stopNotSaved: Setup = async ({ store }) => {
  const save = store.setControl.bind(store);
  store.setControl = async (key, value) => {
    if (key === CONTROL_STOP) throw new Error("setControl failed (test)");
    return save(key, value);
  };
};
const shortDay: Setup = async ({ store }) => void (await store.updateDay(FRI, { closeAt: new Date("2026-12-18T16:35:00Z") }));
const position: Setup = async ({ broker }) => void (broker.positions = [{ symbol: "AAA", qty: 1, avgEntryPrice: 10, currentPrice: 10, marketValue: 10, unrealizedPl: 0 } as unknown as (typeof broker.positions)[number]]);
const openOrder: Setup = async ({ broker }) => void (broker.orders = [order()]);
const WINDOW = "2026-12-18T16:00:00.000Z"; // a window started at 10:00 AM CT, over at 10:30
const windowOver = ph("loadAfternoon", WINDOW);

const s = (name: string, now: string, setup: Setup[], messages: string[], more: Partial<CleanupScenario> = {}): CleanupScenario => ({ name, now, setup, messages, ...more });

export const CLEANUPS: CleanupScenario[] = [
  // ---- go: refused ----
  s("go: no mid-day cycle", IN_SESSION, [armed, shortDay], ["go"]),
  s("go: already resumed", PAUSED, resumed1, ["go"]),
  s("go: already resumed after the second", AFTER_SECOND, resumed2, ["go"]),
  s("go: not paused", IN_SESSION, [armed], ["go"]),
  s("go: not flat yet", PAUSED, pausedNotFlat, ["go"]),
  s("go: second not flat yet", AFTER_SECOND, paused2NotFlat, ["go"]),
  s("go: stop flag on", PAUSED, [...paused, own], ["go"]),
  s("go: daily loss stop", PAUSED, [...paused, lossStop], ["go"]),
  s("go: afternoon close-out pending", PAUSED, [...paused, windowOver], ["go"]),
  s("go: afternoon close-out did not finish", "2026-12-18T20:58:00Z", [...paused, windowOver], ["go"]),
  s("go: refused, a pending window cancelled", PAUSED, [...paused, own], ["go"], { cancel: true }),
  s("go: pause list not ready", PAUSED, paused, ["go"], { lists: true }),
  s("go: pause list empty", PAUSED, [...paused, ph("rescreen1", "none|2026-12-18T16:33:00.000Z|x")], ["go"], { lists: true }),
  s("go: pause list empty, a pending window cancelled", PAUSED, [...paused, ph("rescreen1", "none|2026-12-18T16:33:00.000Z|x")], ["go"], { lists: true, cancel: "switched" }),
  // ---- go: accepted ----
  s("go: resumed", PAUSED, paused, ["go"]),
  s("go: second resumed", AFTER_SECOND, paused2, ["go"]),
  s("go: resumed, a pending window cancelled", PAUSED, paused, ["go"], { cancel: true }),
  s("go: over, no entries left", "2026-12-18T20:05:00Z", paused, ["go"]),
  // ---- hold ----
  s("hold: no mid-day cycle", IN_SESSION, [armed, shortDay], ["hold"]),
  s("hold: already resumed", AFTER_SECOND, [...resumed1, ph("midday2Skipped", "x")], ["hold"]),
  s("hold: already resumed after the second", AFTER_SECOND, resumed2, ["hold"]),
  s("hold: before the pause, twice", IN_SESSION, [armed], ["hold", "hold"]),
  s("hold: in the pause", PAUSED, paused, ["hold"]),
  s("hold: in the pause, the stop on", PAUSED, [...paused, own], ["hold"]),
  s("hold: in the pause, `go` would be refused", PAUSED, paused, ["hold"], { lists: true }),
  s("hold: in the second pause", AFTER_SECOND, paused2, ["hold"]),
  // ---- load afternoon: refused ----
  s("load afternoon: values not accepted", PAUSED, paused, ["load afternoon stop 50", "load afternoon take 11", "load afternoon stop", "load afternoon stop 5 take 30"], { screen: true }),
  s("load afternoon: switched off", PAUSED, paused, ["load afternoon", "load afternoon stop 5 take 3", "load afternoon stop 50"], { off: true }),
  s("load afternoon: no mid-day cycle", IN_SESSION, [armed, shortDay], ["load afternoon"], { screen: true }),
  s("load afternoon: not armed", PAUSED, [approved], ["load afternoon"], { screen: true }),
  s("load afternoon: already started", PAUSED, [...paused, ph("loadAfternoon", "2026-12-18T16:40:00.000Z")], ["load afternoon"], { screen: true }),
  s("load afternoon: its close-out pending", PAUSED, [...paused, windowOver, ph("loadAfternoonEndedEarly", "2026-12-18T16:10:00.000Z")], ["load afternoon"], { screen: true }),
  s("load afternoon: too late", LATE, paused, ["load afternoon", "load afternoon stop 5 take 3"], { screen: true }),
  s("load afternoon: second close-out pending", AFTER_SECOND, resumed1, ["load afternoon"], { screen: true }),
  s("load afternoon: stop route, not flat yet", PAUSED, [...pausedNotFlat, own], ["load afternoon"], { screen: true }),
  s("load afternoon: stop route, account unread", PAUSED, [...paused, own, failing("getAccount")], ["load afternoon"], { screen: true }),
  s("load afternoon: stop route, loss past", PAUSED, [...paused, own, equity(19000)], ["load afternoon"], { screen: true }),
  s("load afternoon: daily loss stop", PAUSED, [...paused, lossStop], ["load afternoon stop 5"], { screen: true }),
  s("load afternoon: not paused", IN_SESSION, [armed], ["load afternoon take 3"], { screen: true }),
  s("load afternoon: already resumed", PAUSED, resumed1, ["load afternoon"], { screen: true }),
  s("load afternoon: not flat after the last close-out", PAUSED, [...paused, notFlat], ["load afternoon"], { screen: true }),
  s("load afternoon: Alpaca unread", PAUSED, [...paused, failing("listPositions")], ["load afternoon"], { screen: true }),
  s("load afternoon: a position", PAUSED, [...paused, position], ["load afternoon"], { screen: true }),
  s("load afternoon: an open order", PAUSED, [...paused, openOrder], ["load afternoon"], { screen: true }),
  s("load afternoon: cannot switch the list", PAUSED, paused, ["load afternoon"], { screen: "none" }),
  s("load afternoon: earlier screen finishing", PAUSED, paused, ["load afternoon", "load afternoon stop 5 take 3"], { screen: "finishing" }),
  s("load afternoon: refused later, stop on", PAUSED, [...paused, own], [], { finish: { switched: true, route: "pause" } }),
  s("load afternoon: refused later, already resumed", PAUSED, resumed1, [], { finish: { switched: true, route: "pause" } }),
  // ---- load afternoon: information and confirmations ----
  s("load afternoon: already running", PAUSED, paused, ["load afternoon", "load afternoon stop 5 take 3"], { screen: false }),
  s("load afternoon: screen started", PAUSED, paused, ["load afternoon", "load afternoon stop 5 take 3"], { screen: true }),
  s("load afternoon: screen started, own stop", PAUSED, [...paused, own], ["load afternoon"], { screen: true }),
  s("load afternoon: a load day starts at once", PAUSED, [...paused, ph("load", "on")], ["load afternoon stop 5 take 3"], { screen: true }),
  s("load afternoon: starts later", PAUSED, paused, [], { finish: { switched: true, route: "pause" } }),
  // ---- the three in a several-line message ----
  s("several lines: go and load afternoon refused, hold noted", PAUSED, resumed1, ["go\nload afternoon\nload afternoon stop 50", "hold\ngo"], { screen: true }),
  s("several lines: hold refused, a limit lowered", AFTER_SECOND, resumed2, ["hold\nposition 100"]),
  // ---- headings ----
  s("heading: one line, refused", EVENING, [approved], ["trades 500", "load on now", "bracket stop 5% take 2%", "trail on"]),
  s("heading: armed day, one line refused each", IN_SESSION, [armed], ["position 9999", "bracket stop 1% take 2%", "bracket default", "load on", "approve"]),
  s("heading: every line refused", IN_SESSION, [armed], ["position 9999\nbracket stop 1% take 2%\ncapped on\ntrail on uncapped\nload on\ncap 2"]),
  s("heading: some refused", IN_SESSION, [armed], ["position 100\nposition 9999", "position 90\ncap 2\nload on\npair on"]),
  s("heading: refused lines that name no day", EVENING, [pending], ["position 300\nbracket stop 5% take 2%", "approve\ncapped on 2%\ntrail on 3%", "pair on\ntrail on uncapped"]),
  s("heading: all accepted", EVENING, [pending], ["approve\nbracket stop 1% take 2%\npair on\ncapped on\ntrail on uncapped", "load on", "load off\nr1 on"]),
  s("heading: a line not understood", EVENING, [pending], ["position 300\nfoo bar", "trades 500\nfoo bar"]),
  s("heading: nothing to change", EVENING, [approved], ["bracket default", "bracket default\ntrades 500", "bracket default\npair on"]),
  s("heading: the account cannot be read", EVENING, [pending, failing("getAccount")], ["approve", "position 300\npair on", "position 300\ntrades 500\nbracket stop 5% take 2%"]),
  s("heading: two days, one refused", IN_SESSION, [lapsed], ["trades 500\npair on", "pair on"]),
  s("heading: two days, both set", IN_SESSION, [lapsed, async ({ store }) => { await store.updateDay(MON, { limits: { ...LIMITS }, suggested: { ...LIMITS }, decided: {}, status: "pending" }); await setPhase(store, MON, "request", "2026-12-17T21:05:00.000Z"); }], ["position 300\npair on", "trades 500\npair on"]),
  s("heading: more than 20 lines", EVENING, [pending], [Array.from({ length: 22 }, () => "pair on").join("\n")]),
  s("heading: with a refused go", EVENING, [pending], ["approve\ngo"]),
  // Group 2, round 1: a line that sets nothing on the day but does act (a stop, a sale, a resume, a window), beside a refused setting.
  s("heading: stop beside a refused setting", IN_SESSION, [armed], ["stop\nposition 9999"]),
  s("heading: flatten beside a refused setting", IN_SESSION, [armed], ["flatten\nposition 9999"]),
  s("heading: resume beside a refused setting", IN_SESSION, [armed, own], ["resume\nposition 9999"]),
  s("heading: go beside a refused setting", PAUSED, paused, ["go\nposition 9999"]),
  s("heading: hold beside a refused setting", IN_SESSION, [armed], ["hold\nposition 9999"]),
  s("heading: load afternoon beside a refused setting, the screen starts", PAUSED, paused, ["load afternoon\nposition 9999"], { screen: true }),
  s("heading: load afternoon beside a refused setting, the window starts", PAUSED, [...paused, ph("load", "on")], ["load afternoon stop 5 take 3\nposition 9999"], { screen: true }),
  s("heading: stop beside nothing to change", EVENING, [approved], ["stop\nbracket default"]),
  s("heading: every setting stored, the others refused", PAUSED, resumed1, ["position 100\ngo\nload afternoon", "position 90\ngo\nposition 9999"], { screen: true }),
  s("heading: stop whose cancels failed", IN_SESSION, [armed, failing("listOrders")], ["stop\nposition 9999", "stop\nposition 100"]),
  s("heading: flatten whose stop flag was not saved", IN_SESSION, [armed, stopNotSaved], ["flatten\nposition 9999", "flatten\nposition 100"]),
];

export interface CleanupResult {
  storeWrites: unknown[];
  brokerCalls: unknown[];
  events: unknown[];
  written: unknown[];
  screens: unknown[];
  days: Record<string, unknown>;
  controls: Record<string, unknown>;
  posts: Array<{ message: number; text: string }>;
}

const WRITES = new Set(["setControl", "createDay", "updateDay", "insertOrder", "updateOrder", "addRefusal", "addEvent"]);

export async function runCleanup(sc: CleanupScenario): Promise<CleanupResult> {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = [THU, FRI, MON].map((date) => ({ date, open: "09:30", close: "16:00" }));
  const bot = new FakeBot();
  const now = new Date(sc.now);
  for (const d of [THU, FRI, MON]) await ensureDay({ store, broker }, d);
  for (const f of sc.setup) await f({ store, broker });
  broker.calls = [];
  const storeWrites: unknown[] = [];
  const controls: Record<string, unknown> = {};
  const recorded = new Proxy(store, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v === "function" && WRITES.has(String(prop))) {
        return (...args: unknown[]) => {
          storeWrites.push(plain({ fn: prop, args }));
          if (prop === "setControl") controls[String(args[0])] = plain(args[1]);
          return (v as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  const events: unknown[] = [];
  const written: unknown[] = [];
  const screens: unknown[] = [];
  const proc = new CommandProcessor({
    settings: sc.lists ? { ...settings, liveListTime: 30 } : settings,
    store: recorded,
    broker,
    bot,
    liquidator: liquidatorFor(broker, async () => true, () => now),
    now: () => now,
    sessions: new NextSessionFinder(broker),
    log: (event, data) => void events.push(plain({ event, data })),
    dayWritten: (d: DayRecord) => void written.push(plain(d)),
    loadAfternoonEnabled: !sc.off,
    pauseLists: sc.lists === true,
    cancelAfternoonScreen: () => sc.cancel ?? false,
    ...(sc.screen === "none" || sc.screen === undefined ? {} : { afternoonScreen: (...args) => (screens.push(plain(args)), sc.screen as boolean | "finishing") }),
  });
  await proc.poll(); // the first read sets the cursor
  const posts: CleanupResult["posts"] = [];
  const take = async (message: number, run: () => Promise<unknown>) => {
    const before = bot.posts.length;
    await run();
    await proc.idle();
    for (const p of bot.posts.slice(before)) posts.push({ message, text: p.text });
  };
  for (const [i, text] of sc.messages.entries())
    await take(i, () => {
      bot.say(text, now);
      return proc.poll();
    });
  if (sc.finish) await take(sc.messages.length, () => proc.finishAfternoonLoad(FRI, { ...sc.finish!, list: ["AAA", "BBB"] }));
  const days: Record<string, unknown> = {};
  for (const d of [THU, FRI, MON]) days[d] = plain(await store.getDay(d));
  return { storeWrites, brokerCalls: plain(broker.calls) as unknown[], events, written, screens, days, controls, posts };
}
