// Michael's messaging fix of 2026-12-17 (night; group 2, wording only: "no change to what any command does"). The message blocks the
// differential test runs, shared by the recorder that wrote test/fixtures/msg-reply-v78.json from the v78 code (6664ebe, before the
// change) and by test/msg-reply-2026-12-17.test.ts, which runs the same blocks on the changed code and compares every store write,
// every broker call and every log row with that fixture. Not a test file itself (no `.test.ts`).
import { CommandProcessor } from "../src/commands.ts";
import { NextSessionFinder, ensureDay, parseCommand } from "../src/morning.ts";
import { MemoryStore, setPhase, type DayRecord } from "../src/store.ts";
import { CONTROL_STOP } from "../src/store.ts";
import { FakeBot, FakeBroker, liquidatorFor, settings } from "./helpers.ts";

export const THU = "2026-12-17";
export const FRI = "2026-12-18";
export const MON = "2026-12-21";
const CAL = [THU, FRI, MON].map((date) => ({ date, open: "09:30", close: "16:00" }));
const REQUEST_AT = "2026-12-17T21:05:00.000Z"; // Thursday's evening post, 3:05 PM CT
const LIMITS = { maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 as const };

export const EVENING = "2026-12-17T23:30:00Z"; // 5:30 PM CT Thursday, after the close: commands go to Friday
export const MORNING = "2026-12-18T14:00:00Z"; // 8:00 AM CT Friday, before Armed
export const IN_SESSION = "2026-12-18T15:00:00Z"; // 9:00 AM CT Friday, armed
export const LATE_NIGHT = "2026-12-18T05:30:00Z"; // 11:30 PM CT Thursday: New York's date is already Friday

// Tonight's block, as Michael sent it (the commands as helpText writes them).
export const TONIGHT = ["approve", "bracket stop 1% take 2%", "pair on", "capped on", "trail on uncapped"].join("\n");

type Setup = (store: MemoryStore) => Promise<void>;
export interface Scenario {
  name: string;
  now: string;
  setup: Setup;
  messages: string[];
  stopOn?: boolean;
}

async function pendingFri(store: MemoryStore): Promise<void> {
  await store.updateDay(FRI, { limits: { ...LIMITS }, suggested: { ...LIMITS }, decided: {}, status: "pending" });
  await setPhase(store, FRI, "request", REQUEST_AT);
}
async function approvedFri(store: MemoryStore): Promise<void> {
  await pendingFri(store);
  await store.updateDay(FRI, { decided: { position: true, loss: true, trades: true, cap: true }, status: "approved" });
}
async function armedFri(store: MemoryStore): Promise<void> {
  await approvedFri(store);
  await store.updateDay(FRI, { dayStartEquity: 20000 });
  await setPhase(store, FRI, "armed", "2026-12-18T14:25:00.000Z");
}
async function thuClosed(store: MemoryStore): Promise<void> {
  await store.updateDay(THU, { limits: { ...LIMITS }, decided: { position: true, loss: true, trades: true, cap: true }, status: "approved", dayStartEquity: 20000 });
  await setPhase(store, THU, "request", "2026-12-16T21:05:00.000Z");
  await setPhase(store, THU, "armed", "2026-12-17T14:25:00.000Z");
  await setPhase(store, THU, "closeout", "2026-12-17T20:45:00.000Z");
}
const both = (...fs: Setup[]): Setup => async (s) => {
  for (const f of fs) await f(s);
};

export const SCENARIOS: Scenario[] = [
  { name: "tonight's block, evening", now: EVENING, setup: both(thuClosed, pendingFri), messages: [TONIGHT] },
  { name: "tonight's block, then each line again alone", now: EVENING, setup: both(thuClosed, pendingFri), messages: [TONIGHT, "approve", "bracket stop 1% take 2%", "pair on", "capped on", "trail on uncapped"] },
  { name: "single commands, evening, one at a time", now: EVENING, setup: both(thuClosed, pendingFri), messages: ["capped on", "bracket stop 1% take 2%", "capped on", "capped on 0.5%", "pair on", "pair off", "trail on uncapped", "trail off", "trail on uncapped distance 1% start 0.5% step 0.25%", "r1 on", "r1 off", "r1", "position 300", "loss 600", "trades 50", "cap 2", "approve cap", "approve", "bracket default", "trail off", "bracket default", "capped off", "load on", "load off"] },
  { name: "the limits set in one block, with load on and trades 150", now: EVENING, setup: both(thuClosed, pendingFri), messages: [["trades 150", "load on", "position 300", "loss 400", "cap 2", "approve"].join("\n"), ["load off", "approve"].join("\n")] },
  { name: "refusals and lines not understood, evening", now: EVENING, setup: both(thuClosed, pendingFri), messages: [["capped on", "trail on uncapped", "bracket stop 5% take 2%", "trades 500", "position abc", "foo bar", "capped on 2%", "trail on 3%", "approve everything", "pair maybe", "go now", "load afternoon stop 50"].join("\n"), "trail on", "bracket default", "capped on 2%"] },
  { name: "a block with a bracket too small for the cushion, then bracket default", now: EVENING, setup: both(thuClosed, pendingFri), messages: [["bracket stop 1% take 2%", "capped on 1%", "bracket stop 1% take 1%"].join("\n"), ["capped on", "bracket default"].join("\n"), ["bracket stop 1% take 2%", "capped on", "load on"].join("\n")] },
  { name: "pending day: one limit only", now: EVENING, setup: both(thuClosed, pendingFri), messages: ["position 300", ["loss 450", "trades 60"].join("\n")] },
  { name: "morning before Armed: the day itself", now: MORNING, setup: both(thuClosed, approvedFri), messages: [TONIGHT, "load on", "position 200"] },
  { name: "armed day in session: tighten only", now: IN_SESSION, setup: both(thuClosed, armedFri), messages: [["position 100", "position 9999", "bracket stop 1% take 2%", "pair on", "capped on", "trail on uncapped", "load off", "load on", "cap 2", "approve"].join("\n"), "position 120", "trail off", "pair off", "capped off", "r1 on"] },
  { name: "armed day with a bracket set: in-session switches", now: IN_SESSION, setup: async (s) => { await both(thuClosed, armedFri)(s); await setPhase(s, FRI, "bracket", "stop 1.00 take 2.00"); }, messages: [["capped on", "trail on uncapped", "pair on"].join("\n"), "trail off", "trail on uncapped"] },
  { name: "load day (Friday load on): refusals and the load ceiling", now: EVENING, setup: async (s) => { await both(thuClosed, pendingFri)(s); await setPhase(s, FRI, "load", "on"); }, messages: [["bracket stop 1% take 2%", "capped on", "trail on uncapped", "trades 150", "approve"].join("\n"), "load off"] },
  { name: "a load day with settings stored first (stored but not used)", now: EVENING, setup: async (s) => { await both(thuClosed, pendingFri)(s); await setPhase(s, FRI, "bracket", "stop 1.00 take 2.00"); await setPhase(s, FRI, "capped", "on 0.20"); await setPhase(s, FRI, "trail", "on uncapped distance day start 0.50 step 0.25"); await setPhase(s, FRI, "trailUncapped", ""); }, messages: ["load on", "approve"] },
  { name: "lapsed day", now: IN_SESSION, setup: async (s) => { await both(thuClosed, pendingFri)(s); await s.updateDay(FRI, { status: "lapsed" }); }, messages: [TONIGHT, "pair on", "capped on", "r1 on", "trail on uncapped"] },
  { name: "late night: New York's date is Friday", now: LATE_NIGHT, setup: both(thuClosed, pendingFri), messages: [TONIGHT, "trail off", "pair off"] },
  { name: "no record for the next day yet", now: "2026-12-17T21:02:00Z", setup: async (s) => { await thuClosed(s); await s.updateDay(FRI, { isTradingDay: false }); }, messages: [TONIGHT, "pair on", "r1 on", "load on"] },
  { name: "commands that set nothing, evening", now: EVENING, setup: both(thuClosed, pendingFri), messages: ["status", "help", "limits", "r1", "hold", "go", "resume", "stop", "stop 1% take 2%", "resume", "Yes, deploy 6664ebe now.", "", "load afternoon"] },
  { name: "stop and flatten in a block with settings, in session", now: IN_SESSION, setup: both(thuClosed, armedFri), messages: [["stop", "position 100", "pair on"].join("\n"), ["flatten", "approve"].join("\n"), "resume"], stopOn: false },
  { name: "the stop flag on when approving", now: EVENING, setup: both(thuClosed, pendingFri), messages: [TONIGHT], stopOn: true },
  { name: "more than 20 lines", now: EVENING, setup: both(thuClosed, pendingFri), messages: [[...Array.from({ length: 22 }, (_, i) => (i % 2 === 0 ? "pair on" : "foo")), "approve", "capped on"].join("\n")] },
  { name: "help with words after it", now: EVENING, setup: both(thuClosed, pendingFri), messages: ["help capped", "help", ["help bracket", "approve"].join("\n")] },
];

// Turns Dates into ISO strings and drops undefined, so a run compares with the fixture as JSON.
export const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x ?? null));

export interface ScenarioResult {
  storeWrites: unknown[];
  brokerCalls: unknown[];
  events: unknown[];
  written: unknown[];
  days: Record<string, unknown>;
  stop: unknown;
  posts: Array<{ message: number; text: string }>;
  postsPerMessage: number[];
}

const WRITES = new Set(["setControl", "createDay", "updateDay", "insertOrder", "updateOrder", "addRefusal", "addEvent"]);

export async function runScenario(sc: Scenario): Promise<ScenarioResult> {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  broker.calendar = CAL;
  const bot = new FakeBot();
  const now = new Date(sc.now);
  for (const d of [THU, FRI, MON]) await ensureDay({ store, broker }, d);
  await sc.setup(store);
  if (sc.stopOn !== undefined) await store.setControl(CONTROL_STOP, { on: sc.stopOn, at: now.toISOString(), reason: "owner command (stop)" });
  broker.calls = [];
  const storeWrites: unknown[] = [];
  const recorded = new Proxy(store, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v === "function" && WRITES.has(String(prop))) {
        return (...args: unknown[]) => {
          storeWrites.push(plain({ fn: prop, args }));
          return (v as (...a: unknown[]) => unknown).apply(target, args);
        };
      }
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  const events: unknown[] = [];
  const written: unknown[] = [];
  const proc = new CommandProcessor({ settings, store: recorded, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker), log: (event, data) => void events.push(plain({ event, data })), dayWritten: (d: DayRecord) => void written.push(plain(d)), loadAfternoonEnabled: true });
  await proc.poll(); // the first read sets the cursor
  const posts: Array<{ message: number; text: string }> = [];
  const postsPerMessage: number[] = [];
  for (const [i, text] of sc.messages.entries()) {
    const before = bot.posts.length;
    bot.say(text, now);
    await proc.poll();
    await proc.idle();
    for (const p of bot.posts.slice(before)) posts.push({ message: i, text: p.text });
    postsPerMessage.push(bot.posts.length - before);
  }
  const days: Record<string, unknown> = {};
  for (const d of [THU, FRI, MON]) days[d] = plain(await store.getDay(d));
  return { storeWrites, brokerCalls: plain(broker.calls) as unknown[], events, written, days, stop: plain(await store.getControl(CONTROL_STOP)), posts, postsPerMessage };
}

// Every command string the parser corpus checks: every example in helpText, the lines above, and the shapes the existing tests send.
export const PARSE_CORPUS: string[] = [
  "help", "?", "/help", "!help", "HELP", "status", "stop", "stop 1% take 2%", "stop `now`", "resume", "flatten", "limits", "approve", "approve all", "approve cap", "approve position", "approve loss", "approve trades", "approve everything",
  "position 1500", "loss 150", "trades 20", "cap 2", "position", "position 1 2", "trades 150", "go", "go now", "hold", "hold on", "pair on", "pair off", "pair", "pair on now", "r1", "r1 on", "r1 off", "r1 maybe",
  "bracket stop 1% take 2%", "bracket default", "bracket stop 5% take 2%", "bracket stop 1 take 2", "bracket", "bracket default now", "trail on uncapped", "trail off", "trail on", "trail on uncapped distance 1% start 0.5% step 0.25%", "trail on 3%", "trail on uncapped 2%", "trail",
  "capped on", "capped on 0.3%", "capped on 0.5%", "capped off", "capped on 2%", "capped", "load on", "load off", "load afternoon", "load afternoon stop 5 take 3", "load afternoon stop 50", "load", "load maybe",
  "Yes, deploy 6664ebe now.", "yes deploy 6664ebe now", "foo", "foo bar", "", "   ", "Capped on 0.5%", "PAIR ON", "helpme", "help me", "help capped", "help trail", "help bracket", "help pair", "help approve", "help limits", "help load", "help r1", "help stop", "help ?", "? capped",
];

export function parseAll(): Array<{ text: string; cmd: unknown }> {
  return PARSE_CORPUS.map((text) => ({ text, cmd: plain(parseCommand(text)) }));
}
