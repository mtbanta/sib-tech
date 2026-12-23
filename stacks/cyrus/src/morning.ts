// The limits flow. After each close the stack posts the NEXT trading day's suggested limits and a checklist to
// the command channel. Michael approves or overrules each limit there that evening, and can review and change
// them again before the open (the stack posts a review at 60 minutes before the open, a mention at 45 and at 15 while any limit is
// undecided, and a reminder at 10).
// If any limit is undecided when the market opens, the stack does not trade that day. The borrowing cap is
// set at Alpaca, and the day's starting equity read, only at 5 minutes before the open ("arming"), so the
// account is never left at a raised cap overnight. This file builds the day record, the messages and the
// decisions (pure where it can be).
import type { Broker } from "./broker.ts";
import { LIMIT_NAMES, MAX_TRADES_PER_MINUTE, MAX_TRADES_PER_MINUTE_LOAD_DAY, SUGGESTED_LIMITS, applyOverride, describeLimits, loosened, type LimitName, type Limits } from "./limits.ts";
import { CONTROL_NOT_FLAT, CONTROL_STOP, setPhase, type DayRecord, type NotFlatState, type StopFlag, type Store } from "./store.ts";
import { NOT_ADVICE, PAPER_ONLY } from "./discord.ts";
import { LOAD_MAX_POSITION_USD, LOAD_NOTE_PHASE, LOAD_PHASE, LOAD_SWITCH_DEADLINE_MIN, isLoadDay, loadLine, loadState, loadWindow, loadWindowRules, parseLoadExits, type LoadExits } from "./load-mode.ts";
import type { Say } from "./sells.ts";
import { parseTrail, storedTrail, trailLine, trailSuffix, type TrailSettings } from "./trail.ts";
import { bracketShort, modeShort, settingLines, trailShort } from "./day-summary.ts";
import { grouped } from "./message-look.ts";
import { bracketLine, parseBracket, storedBracket, bracketInWords, type Bracket } from "./bracket.ts";
import { cappedSuffix, parseCapped } from "./capped.ts";
import { addMinutes, centralClock, dayWord, etDate, etInstant, sessionPhase } from "./time.ts";
import { firstEntryClause } from "./first-entry.ts";
import { shortSentence, shortsOf } from "./short-watch.ts";

const LIMIT_KEY: Record<LimitName, keyof Limits> = { position: "maxPositionUsd", loss: "dailyLossStopUsd", trades: "maxTradesPerMinute", cap: "borrowingCap" };

// Each limit is suggested at the value Michael most recently approved for it (a limit he decided on any earlier day),
// not at the built-in constant. A limit he has never decided (the first time for trades a minute) uses the constant.
// Returns which limits were carried forward and from which day, so the evening post can say so.
export async function suggestedFromHistory(store: Store, date: string): Promise<{ limits: Limits; carried: Partial<Record<LimitName, string>> }> {
  const days = await store.recentDays(date, 40);
  const limits: Limits = { ...SUGGESTED_LIMITS };
  const carried: Partial<Record<LimitName, string>> = {};
  for (const name of LIMIT_NAMES) {
    const source = days.find((d) => d.decided[name] === true);
    if (!source) continue;
    (limits as unknown as Record<string, unknown>)[LIMIT_KEY[name]] = source.limits[LIMIT_KEY[name]];
    carried[name] = source.tradeDate;
  }
  // Michael's ruling of 2026-11-06: above 100 orders a minute only on a load day, and a day starts normal, so a load day's 150 is never
  // carried forward (Michael types `trades 150` after `load on`).
  limits.maxTradesPerMinute = Math.min(limits.maxTradesPerMinute, MAX_TRADES_PER_MINUTE);
  return { limits, carried };
}

// Days saved before build C2 have a daily trade count and a request that Michael may already have answered. For
// every future session saved without the build C2 marker: the limits go back to the suggestions (carried forward from
// the last approved day), nothing is decided, and the request, review and reminder are forgotten, so the request is
// posted again in the new format and no old reply can count. Returns the dates it reset.
export async function resetOldShapeFutureDays(store: Store, now: Date): Promise<string[]> {
  const reset: string[] = [];
  for (const d of await store.daysFrom(etDate(now))) {
    if (!d.isTradingDay || !d.openAt || d.openAt <= now || d.phases.c2) continue;
    const { limits, carried } = await suggestedFromHistory(store, d.tradeDate);
    const { request: _r, morning: _m, reminder: _e, armed: _a, ...rest } = d.phases;
    await store.updateDay(d.tradeDate, { status: "pending", limits, suggested: limits, carried, decided: {}, phases: { ...rest, c2: "1" } });
    reset.push(d.tradeDate);
  }
  return reset;
}

export interface MorningDeps {
  store: Store;
  broker: Broker;
  // Optional so a caller that only needs the record can leave it out. When given, a day first seen after its
  // own open is created as already decided (see ensureDay).
  now?: () => Date;
}

// Builds and stores a day's record: calendar times, the suggested limits. Works for a future date, which is how
// the evening request is made. A day first seen after the close is created as lapsed with its close-out and
// summary marked skipped, so a start-up after hours posts nothing about a day that never had a request.
export async function ensureDay(deps: MorningDeps, date: string): Promise<DayRecord> {
  const existing = await deps.store.getDay(date);
  if (existing) return existing;
  const calendar = await deps.broker.getCalendar(date, date);
  const session = calendar.find((c) => c.date === date);
  const account = await deps.broker.getAccount();
  const { limits: suggested, carried } = await suggestedFromHistory(deps.store, date);
  const base = { tradeDate: date, suggested, limits: suggested, carried, decided: {}, liveList: null, phases: { c2: "1" } as Record<string, string>, dayStartEquity: account.lastEquity > 0 ? account.lastEquity : account.equity };
  if (!session) {
    return deps.store.createDay({ ...base, isTradingDay: false, openAt: null, closeAt: null, status: "not_trading_day" });
  }
  const openAt = etInstant(date, session.open);
  const closeAt = etInstant(date, session.close);
  const now = deps.now?.();
  if (now && now >= closeAt) {
    return deps.store.createDay({ ...base, phases: { ...base.phases, closeout: "skipped", summary: "skipped", request: "skipped" }, isTradingDay: true, openAt, closeAt, status: "lapsed" });
  }
  return deps.store.createDay({ ...base, isTradingDay: true, openAt, closeAt, status: "pending" });
}

export interface Session {
  date: string;
  openAt: Date;
  closeAt: Date;
}

// Finds the next trading session that has not opened yet, from Alpaca's calendar (so holidays and half days
// come from the calendar, never from "tomorrow"). Looks 14 days ahead. Cached until that session opens.
export class NextSessionFinder {
  private readonly broker: Pick<Broker, "getCalendar">;
  private cached: Session | null = null;
  // Michael's request of 2026-12-02 (messaging only): the rows of the same calendar answer `next` read, with the dates it asked for, kept
  // for the limits post's calendar line. No request of its own: it is only what `next` already fetched (null until it has fetched one).
  private rows: CalendarAnswer | null = null;
  constructor(broker: Pick<Broker, "getCalendar">) {
    this.broker = broker;
  }
  calendar(): CalendarAnswer | null {
    return this.rows;
  }
  async next(now: Date): Promise<Session | null> {
    if (this.cached && this.cached.openAt > now) return this.cached;
    const from = etDate(now);
    const to = etDate(addMinutes(now, 14 * 24 * 60));
    const calendar = await this.broker.getCalendar(from, to);
    this.rows = { from, to, days: calendar.map((c) => ({ date: c.date, open: c.open, close: c.close })) };
    const sessions = calendar
      .map((c) => ({ date: c.date, openAt: etInstant(c.date, c.open), closeAt: etInstant(c.date, c.close) }))
      .filter((s) => s.openAt > now)
      .sort((a, b) => a.openAt.getTime() - b.openAt.getTime());
    this.cached = sessions[0] ?? null;
    return this.cached;
  }
}

// One calendar answer from Alpaca: the dates asked for (`from` to `to`, Eastern dates) and the sessions it listed.
export interface CalendarAnswer {
  from: string;
  to: string;
  days: Array<{ date: string; open: string; close: string }>;
}

// The regular close, Eastern time. A session that closes before it is an early close.
const REGULAR_CLOSE_ET = "16:00";
const UPCOMING_DAYS = 7;

const plusDays = (date: string, n: number): string => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + n, 12)).toISOString().slice(0, 10);
};
const isWeekday = (date: string): boolean => {
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  return wd >= 1 && wd <= 5;
};
const hhmm = (s: string): string => s.trim().padStart(5, "0");

// Michael's request of 2026-12-02 (messaging only): the limits post names an upcoming holiday or early close, from the calendar answer the
// worker already read (NextSessionFinder; no request of its own). "Upcoming" means: the day being requested if it closes early (from its
// own record), and every day from the day after the post (Eastern date) through the next 7 calendar days that is either an early close or a
// weekday with no session. A weekday with no session is named only when it lies inside the dates Alpaca was asked about and Alpaca listed a
// session on a later date, so a short or partial answer is never read as a holiday. Times are Central. Null when there is nothing to name or
// no calendar answer (the line is then left out). It never throws for bad input: a row it cannot read is skipped.
export function calendarNote(day: Pick<DayRecord, "tradeDate" | "closeAt">, cal: CalendarAnswer | null, postedAt: Date): string | null {
  const parts: string[] = [];
  const requestedEarly = day.closeAt !== null && etHhmm(day.closeAt) < REGULAR_CLOSE_ET;
  if (requestedEarly) parts.push(`${dayWord(day.tradeDate)}, the day these limits are for, closes early at ${centralClock(day.closeAt!)}`);
  if (cal) {
    const byDate = new Map(cal.days.map((d) => [d.date, d]));
    const lastListed = cal.days.reduce((m, d) => (d.date > m ? d.date : m), "");
    const start = etDate(postedAt);
    for (let i = 1; i <= UPCOMING_DAYS; i++) {
      const date = plusDays(start, i);
      if (date === day.tradeDate && requestedEarly) continue; // already named above
      const row = byDate.get(date);
      if (row) {
        if (!/^\d{1,2}:\d{2}$/.test(row.close.trim())) continue;
        if (hhmm(row.close) < REGULAR_CLOSE_ET) parts.push(`${dayWord(date)} closes early at ${centralClock(etInstant(date, hhmm(row.close)))}`);
      } else if (isWeekday(date) && date >= cal.from && date <= cal.to && lastListed > date) {
        parts.push(`${dayWord(date)} has no session (the market is closed)`);
      }
    }
  }
  return parts.length > 0 ? `**Calendar:** ${parts.join("; ")}.` : null;
}

function etHhmm(d: Date): string {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(d);
  const h = p.find((x) => x.type === "hour")?.value ?? "00";
  const m = p.find((x) => x.type === "minute")?.value ?? "00";
  return `${h.padStart(2, "0")}:${m}`;
}

export function limitLines(day: DayRecord): string {
  const l = day.limits;
  const mark = (n: LimitName) => (day.decided[n] ? "decided" : "waiting for you");
  const from = (n: LimitName) => (day.carried?.[n] ? ` [suggested from your approval for ${day.carried[n]}]` : " [new suggestion: no earlier approved value]");
  return [
    `1. position: largest single position ${l.maxPositionUsd} dollars (${mark("position")})${from("position")}`,
    `2. loss: daily loss stop ${l.dailyLossStopUsd} dollars (${mark("loss")})${from("loss")}`,
    `3. trades: at most ${l.maxTradesPerMinute} orders a minute, no daily total; the ceiling is ${loadState(day) === "on" ? `${MAX_TRADES_PER_MINUTE_LOAD_DAY} on this load day until the mid-day pause, then ${MAX_TRADES_PER_MINUTE}` : `${MAX_TRADES_PER_MINUTE} (${MAX_TRADES_PER_MINUTE_LOAD_DAY} on a load day)`} (${mark("trades")})${from("trades")}`,
    `4. cap: borrowing cap ${l.borrowingCap}, where 1 means no borrowing (${mark("cap")})${from("cap")}`,
    loadLine(day),
    ...(bracketLine(day) !== null ? [bracketLine(day)!] : []),
    ...(trailLine(day) !== null ? [trailLine(day)!] : []),
  ].join("\n");
}

// What Michael should look at before approving: state the stack can read right now. A line that cannot be read
// says so instead of being left out.
export async function buildChecklist(deps: { store: Store; broker: Broker; feed: string }): Promise<string[]> {
  const lines: string[] = [];
  try {
    const flag = await deps.store.getControl<StopFlag>(CONTROL_STOP);
    lines.push(flag?.on ? `- Stop flag is ON (${flag.reason}). Type \`resume\` or there will be no entries.` : "- Stop flag: off.");
  } catch {
    lines.push("- Stop flag: could not be read (database problem).");
  }
  try {
    const notFlat = await deps.store.getControl<NotFlatState>(CONTROL_NOT_FLAT);
    const positions = await deps.broker.listPositions();
    // The short-position check, fix 2 (Michael, 2026-12-17): a short is named as one the stack cannot close; with none, the line is as before.
    const shorts = shortsOf(positions);
    const longs = positions.filter((p) => !shorts.some((x) => x.symbol === p.symbol)).map((p) => p.symbol);
    if (positions.length > 0 && shorts.length > 0) lines.push(`- Account is HOLDING ${positions.map((p) => p.symbol).join(", ")}.${longs.length > 0 ? ` I will sell ${longs.join(", ")} at the open.` : ""} ${shortSentence(shorts)} No entries until the account is flat.`);
    else if (positions.length > 0) lines.push(`- Account is HOLDING ${positions.map((p) => p.symbol).join(", ")}. I will sell it at the open and make no entries until the account is flat.`);
    else lines.push(notFlat?.on ? "- The last close-out ended not flat; the account looks flat now and I will confirm it shortly." : "- Account: flat, no open positions.");
  } catch {
    lines.push("- Account positions: could not be read (Alpaca or database problem).");
  }
  try {
    const config = await deps.broker.getAccountConfig();
    lines.push(`- Borrowing cap at Alpaca right now: ${config.maxMarginMultiplier}${config.noShorting ? ", long only" : ", SHORTING IS ON (I switch long only on at 5 minutes before the open)"}. The approved cap is set at Alpaca 5 minutes before the open, not before.`);
  } catch {
    lines.push("- Alpaca account settings: could not be read.");
  }
  lines.push(`- Price feed: ${deps.feed}${deps.feed === "iex" ? " (one exchange only, so prices are rough; the strategy is a placeholder to test the plumbing)" : ""}.`);
  return lines;
}

export type RequestKind = "evening" | "morning" | "reminder";

// The words of the limits post that moved to `help approve` on 2026-12-23 (Michael: "details moved to `help <topic>`"), word for word.
export const LIMITS_HELP: readonly string[] = [
  "Reply here: `approve` accepts every limit as shown, `approve cap` accepts one, or change one with `position 1500`, `loss 150`, `trades 20`, `cap 2` (that also counts as your decision). You can send several commands in one message, one per line.",
  "Until the `Armed` message 5 minutes before the open you can change any limit. After it, a limit can only be lowered (tightened), until the next evening post. Loosening is locked.",
  "`trades` is the most orders I will send in any 60 seconds to open positions; there is no daily total. The loss stop is the main safety net.",
];

// Where the suggested values come from, on one line: the day he last approved each, or a new suggestion.
export function suggestedFrom(day: Pick<DayRecord, "carried">): string {
  const by = new Map<string, LimitName[]>();
  for (const n of LIMIT_NAMES) {
    const k = day.carried?.[n] ?? "";
    by.set(k, [...(by.get(k) ?? []), n]);
  }
  const words = (k: string) => (k ? `from your approval for ${k}` : "new suggestion (no earlier approved value)");
  return [...by].map(([k, names]) => (by.size === 1 ? words(k) : `${names.join(", ")} ${words(k)}`)).join("; ");
}

// The limits post (evening, morning while undecided, reminder) in the style of the approval reply (Michael, 2026-12-23): one limit a line.
export function formatLimitsRequest(day: DayRecord, kind: RequestKind = "evening", checklist: string[] = [], calendar: string | null = null): string {
  const open = day.openAt ? centralClock(day.openAt) : "?";
  const l = day.limits;
  const mark = (n: LimitName) => (day.decided[n] ? "decided" : "waiting");
  const head =
    kind === "reminder"
      ? `**Reminder: limits for ${dayWord(day.tradeDate)} are not all decided** (opens ${open})`
      : kind === "morning"
        ? `**Good morning. Limits for today, ${dayWord(day.tradeDate)}: ${day.status === "approved" ? "all four are decided" : "NOT all decided yet"}** (opens ${open})`
        : `**Suggested limits for ${dayWord(day.tradeDate)}** (opens ${open})\nNothing is approved until you reply.`;
  return [
    head,
    `- Position: at most $${l.maxPositionUsd} (${mark("position")})`,
    `- Loss stop: $${l.dailyLossStopUsd} (${mark("loss")})`,
    `- Orders a minute: ${l.maxTradesPerMinute} (${mark("trades")})`,
    `- Borrowing cap: ${l.borrowingCap}${l.borrowingCap === 1 ? ", no borrowing" : ""} (${mark("cap")})`,
    `- Suggested: ${suggestedFrom(day)}`,
    `- Mode: ${modeShort(day)}`,
    ...(storedBracket(day) ? [`- Bracket: ${bracketShort(day)}`] : []),
    ...(storedTrail(day) ? [`- Trail: ${trailShort(day)}`] : []),
    // Michael's request of 2026-12-02: an upcoming holiday or early close (calendarNote), when the caller gives one.
    ...(calendar ? [`- ${calendar}`] : []),
    ...(checklist.length > 0 ? ["**Checklist**", ...checklist] : []),
    "Reply `approve` for all, or change one: `position 1500`, `loss 150`, `trades 20`, `cap 2`.",
    "**If any limit is still undecided at the open, I will not trade that day.**",
    "`help approve` explains the limits and when they can change.",
    // The footer rule (discord.ts): the evening post is research input; the full morning review and the reminder are not.
    kind === "evening" ? NOT_ADVICE : PAPER_ONLY,
  ].join("\n");
}

// The Armed message, one fact a line (Michael, 2026-12-23; one line before). On a day whose load window Michael switched off (`ended`), it says
// the window is off and the 75 dollar cap stays until the mid-day pause, rather than describing a window that will not run.
// Michael's decision of 2026-12-02: on a normal day it names the first entry time (first-entry.ts); not on a load day, whose own rules apply.
export function armedLine(day: DayRecord, cap: number, start: number, firstEntryMinutes?: number, listMinutes?: number): string {
  const s = loadState(day);
  const w = loadWindow(day);
  const span = w ? `${centralClock(w.start)} to ${centralClock(w.end)}` : "the load window";
  const load =
    s === "on"
      ? `**Load day:** in the load window, ${span} (no entries before it), ${loadWindowRules()}, at most ${LOAD_MAX_POSITION_USD} dollars a position and up to ${MAX_TRADES_PER_MINUTE_LOAD_DAY} orders a minute; after the mid-day pause, a normal day (your approved largest position, at most ${MAX_TRADES_PER_MINUTE} orders a minute).`
      : s === "ended"
        ? `Load window switched off: the normal placeholder, still at most ${LOAD_MAX_POSITION_USD} dollars a position until the mid-day pause, then a normal day.`
        : "";
  const first = firstEntryClause(day, firstEntryMinutes, listMinutes);
  // Each suffix ("; bracket: ...") is a fact of its own here.
  const facts = [bracketSuffix(day), trailSuffix(day), cappedSuffix(day)].filter(Boolean).map((s) => s.replace(/^; /, ""));
  return [`**Armed for ${dayWord(day.tradeDate)}**`, `- Borrowing cap ${cap}, long only`, `- The day starts at $${grouped(start)}`, ...[...facts, first, load].filter(Boolean).map((s) => `- ${upperFirst(s!)}`)].join("\n");
}

const upperFirst = (s: string): string => `${s.slice(0, 1).toUpperCase()}${s.slice(1)}`;

// A checklist line that needs no attention (stop flag off, account flat, long only at Alpaca, the feed). The others are warnings.
const routineCheck = (l: string) => l.startsWith("- Stop flag: off") || l.startsWith("- Account: flat") || (l.startsWith("- Borrowing cap at Alpaca right now:") && l.includes(", long only.")) || l.startsWith("- Price feed:");

// The day's bracket for the one-line posts: nothing at the defaults or on a load day.
const bracketSuffix = (day: DayRecord): string => {
  const b = storedBracket(day);
  return b && !isLoadDay(day) ? `; bracket: ${bracketInWords(b)}` : "";
};

// The speed release (decision 6, "one limits post"): the morning review of a day whose four limits are all decided is short, the settings
// and the Armed time, one fact a line since Michael's request of 2026-12-23. Any checklist line that needs attention (the stop flag on, positions held,
// shorting on, something unreadable) follows it, one line each. A day with anything undecided still gets the full post.
export function formatMorningLine(day: DayRecord, checklist: string[] = [], firstEntryMinutes?: number, listMinutes?: number): string {
  const open = day.openAt ? centralClock(day.openAt) : "?";
  const first = firstEntryClause(day, firstEntryMinutes, listMinutes);
  const armedAt = day.openAt ? centralClock(addMinutes(day.openAt, -5)) : "?";
  const warnings = checklist.filter((l) => !routineCheck(l));
  return [`**Good morning: ${dayWord(day.tradeDate)}, all four limits decided**`, ...settingLines(day), `- Armed at ${armedAt}, market opens ${open}`, ...(first ? [`- ${upperFirst(first)}`] : []), ...warnings, "Change a limit before Armed. `help approve` explains them."].join("\n");
}

// The commands `help <command>` explains (Michael's messaging fix of 2026-12-17): the day settings, whose replies are now the day's summary.
// `position`, `loss`, `trades` and `cap` give the same words as `limits`. Since Michael's request of 2026-12-23 also `afternoon` (the
// afternoon load window), `pause`, `list` and `summary`: the words that left the routine messages.
export const HELP_TOPICS = ["approve", "limits", "position", "loss", "trades", "cap", "bracket", "pair", "capped", "trail", "r1", "load", "afternoon", "pause", "list", "summary"] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

export type Command =
  | { kind: "help"; topic?: HelpTopic }
  | { kind: "status" }
  // The stop hint (Michael, 2026-11-30): `stop` with more words after it still stops; `extra` holds those words (only when there are any), so
  // the reply can ask "Did you mean `bracket stop ...`?".
  | { kind: "stop"; extra?: string }
  | { kind: "resume" }
  | { kind: "flatten" }
  | { kind: "limits" }
  | { kind: "approve"; name: LimitName | "all" }
  | { kind: "set"; name: LimitName; value: string }
  | { kind: "load"; on: boolean }
  // Michael's request of 2026-11-18: `exits` are the window's stop and take-profit in force (defaults filled in); `invalid` says why the
  // words after `load afternoon` were not accepted (the window then does not start and nothing changes).
  | { kind: "loadAfternoon"; exits: LoadExits; given: boolean }
  | { kind: "loadAfternoonInvalid"; why: string }
  | { kind: "go" }
  | { kind: "hold" }
  // The exit pair (Michael's approval of 2026-11-21, answer 4): `pair on` / `pair off`, one trading day (after the close, the next one).
  | { kind: "pair"; on: boolean }
  // The day's bracket (Michael's answer 4 of 2026-11-30): `bracket stop X% take Y%`; `bracketInvalid` says why it was refused.
  | { kind: "bracket"; bracket: Bracket }
  | { kind: "bracketInvalid"; why: string }
  // `bracket default` (Michael's backlog item of 2026-11-30): the day back to the default bracket, before Armed.
  | { kind: "bracketDefault" }
  // The trailing stop (Michael's approvals of 2026-11-30): `trail on uncapped ...` / `trail off`, today only; `trailInvalid` says why not.
  | { kind: "trail"; on: false }
  | { kind: "trail"; on: true; settings: TrailSettings }
  | { kind: "trailInvalid"; why: string }
  // Capped entries (Michael's answers of 2026-12-03): `capped on` / `capped on N%` / `capped off`, one trading day (after the close, the next
  // one); `cappedInvalid` says why the words were not accepted (nothing changes).
  | { kind: "capped"; on: false }
  | { kind: "capped"; on: true; pct: number }
  | { kind: "cappedInvalid"; why: string }
  // R1 (Michael's item b of 2026-12-07, night, r1.ts): `r1 on` / `r1 off`, one trading day (after the close, the next one); `r1` alone: its state.
  | { kind: "r1"; on: boolean }
  | { kind: "r1Status" }
  | { kind: "deployApproval"; commit: string }
  | { kind: "unknown"; text: string };

// Michael's bug fix request of 2026-11-17 (ported from item 4 of the speed release of 2026-11-16): his deploy approval line, "Yes, deploy
// <commit> now.", is recognised and only acknowledged. The worker never acts on it: the builder checks every deploy condition and passes
// the yes on itself. Only the whole line matches (a commit id of 7 to 40 hexadecimal characters; nothing after "now").
const DEPLOY_APPROVAL = /^yes,?\s+deploy\s+([0-9a-f]{7,40})\s+now\.?$/i;

export function parseCommand(content: string): Command {
  const approval = DEPLOY_APPROVAL.exec(content.trim());
  if (approval) return { kind: "deployApproval", commit: approval[1]!.toLowerCase() };
  const text = content.trim().replace(/^[/!]/, "").toLowerCase();
  const [word = "", arg1, arg2] = text.split(/\s+/);
  switch (word) {
    case "help":
    case "?":
      // Michael's messaging fix of 2026-12-17: `help <command>` for a command whose explanation moved out of its reply (HELP_TOPICS). Any
      // other words after `help` give the plain help, as before.
      return arg1 !== undefined && arg2 === undefined && (HELP_TOPICS as readonly string[]).includes(arg1) ? { kind: "help", topic: arg1 as HelpTopic } : { kind: "help" };
    case "status":
      return { kind: "status" };
    case "stop": {
      // Michael (2026-11-30): "when \"stop\" gets extra words, it still stops, but the reply adds \"Did you mean bracket stop ...?\"". Only
      // the first word of a line counts, so `bracket stop ...` and `load afternoon stop ...` are unchanged. Backticks are dropped from the
      // echoed words (they would break the reply's code span) and the echo is cut at 60 characters.
      const extra = text.split(/\s+/).slice(1).join(" ").replaceAll("`", "").split(/\s+/).filter(Boolean).join(" ");
      return extra === "" ? { kind: "stop" } : { kind: "stop", extra: extra.length > 60 ? `${extra.slice(0, 60)}...` : extra };
    }
    case "resume":
      return { kind: "resume" };
    case "flatten":
      return { kind: "flatten" };
    // The mid-day cycle (Michael, 2026-11-09): one word each, nothing after it (so a stray phrase is not taken for a command).
    case "go":
    case "hold":
      return arg1 === undefined ? { kind: word } : { kind: "unknown", text: content.slice(0, 40) };
    case "limits":
      return { kind: "limits" };
    case "pair":
      return arg2 === undefined && (arg1 === "on" || arg1 === "off") ? { kind: "pair", on: arg1 === "on" } : { kind: "unknown", text: content.slice(0, 40) };
    case "r1":
      if (arg1 === undefined) return { kind: "r1Status" };
      return arg2 === undefined && (arg1 === "on" || arg1 === "off") ? { kind: "r1", on: arg1 === "on" } : { kind: "unknown", text: content.slice(0, 40) };
    case "bracket": {
      if (arg1 === "default" && arg2 === undefined) return { kind: "bracketDefault" };
      const p = parseBracket(text.split(/\s+/).slice(1));
      return "bracket" in p ? { kind: "bracket", bracket: p.bracket } : { kind: "bracketInvalid", why: p.error };
    }
    case "trail": {
      const p = parseTrail(text.split(/\s+/).slice(1));
      return "error" in p ? { kind: "trailInvalid", why: p.error } : p.on ? { kind: "trail", on: true, settings: p.settings } : { kind: "trail", on: false };
    }
    case "capped": {
      const p = parseCapped(text.split(/\s+/).slice(1));
      return "error" in p ? { kind: "cappedInvalid", why: p.error } : p.on ? { kind: "capped", on: true, pct: p.pct } : { kind: "capped", on: false };
    }
    case "approve": {
      if (arg1 === undefined || arg1 === "all") return { kind: "approve", name: "all" };
      return (LIMIT_NAMES as readonly string[]).includes(arg1) ? { kind: "approve", name: arg1 as LimitName } : { kind: "unknown", text: content.slice(0, 40) };
    }
    case "load":
      // `load afternoon` (Michael, 2026-11-11): today's afternoon load window, during the mid-day pause. Since Michael's request of
      // 2026-11-18 it may carry `stop N` and `take M` (parseLoadExits); a malformed or out-of-range value is refused with the reason.
      if (arg1 === "afternoon") {
        const rest = text.split(/\s+/).slice(2);
        const p = parseLoadExits(rest);
        return "exits" in p ? { kind: "loadAfternoon", exits: p.exits, given: rest.length > 0 } : { kind: "loadAfternoonInvalid", why: p.error };
      }
      return arg2 === undefined && (arg1 === "on" || arg1 === "off") ? { kind: "load", on: arg1 === "on" } : { kind: "unknown", text: content.slice(0, 40) };
    case "position":
    case "loss":
    case "trades":
    case "cap":
      return arg1 !== undefined && arg2 === undefined ? { kind: "set", name: word, value: arg1 } : { kind: "unknown", text: content.slice(0, 40) };
    default:
      return { kind: "unknown", text: content.slice(0, 40) };
  }
}

export type Decision = { ok: true; patch: Pick<DayRecord, "limits" | "decided" | "status">; reply: string } | { ok: false; reply: string };

// Applies an approve or overrule to a day. Pure: no clock, no network. `messageAt` is when Michael wrote it.
// Allowed any time before that day's open, including again after the day is already approved.
export function decideLimits(day: DayRecord, cmd: Extract<Command, { kind: "approve" | "set" }>, equity: number, now: Date, messageAt: Date, mode: "edit" | "tighten" = "edit"): Decision {
  if (!day.isTradingDay) return { ok: false, reply: "That day is not a trading day, so there is nothing to approve." };
  if (day.status === "lapsed") return { ok: false, reply: `Too late: ${dayWord(day.tradeDate)} opened with limits undecided, so there is no trading that day.` };
  if (mode === "edit" && (!day.openAt || now >= day.openAt)) return { ok: false, reply: `Too late: ${dayWord(day.tradeDate)} has already opened and its limits are fixed.` };
  if (mode === "tighten" && (!day.closeAt || now >= day.closeAt)) return { ok: false, reply: `${dayWord(day.tradeDate)} is over, so its limits are fixed.` };
  // A reply written before the request was posted cannot approve it (this guards a restart that re-reads old messages).
  const asked = day.phases.request && day.phases.request !== "skipped" ? new Date(day.phases.request) : null;
  if (!asked || messageAt < asked) return { ok: false, reply: "That message is older than the request for that day, so I ignored it." };

  let limits: Limits = day.limits;
  const decided = { ...day.decided };
  if (cmd.kind === "set") {
    // Michael's ruling of 2026-11-06: `trades` may go up to 150 while the day is a load day (`load on`), up to 100 otherwise.
    const r = applyOverride(limits, cmd.name, cmd.value, equity, { loadDay: loadState(day) === "on" });
    if ("error" in r) return { ok: false, reply: `Not changed: ${r.error}.` };
    limits = r.limits;
    decided[cmd.name] = true;
  } else if (cmd.name === "all") {
    for (const n of LIMIT_NAMES) decided[n] = true;
  } else {
    decided[cmd.name] = true;
  }
  if (mode === "tighten") {
    const looser = loosened(day.limits, limits);
    if (looser.length > 0) {
      return { ok: false, reply: `Locked: the day is armed, so a limit can only be lowered now. Not changed: ${looser.join(", ")} (it is ${describeLimits(day.limits)}). Loosening opens again with the next evening post.` };
    }
  }
  const all = LIMIT_NAMES.every((n) => decided[n]);
  const status = all ? "approved" : "pending";
  const next = { ...day, limits, decided, status } as DayRecord;
  const reply = all
    ? `All four limits decided for ${dayWord(day.tradeDate)}. Trading is allowed that day within: ${describeLimits(limits)}. ${mode === "tighten" ? "The day is armed, so from now a limit can only be lowered." : "You can still change any until the Armed message, 5 minutes before the open."}`
    : `Noted.\n${limitLines(next)}`;
  return { ok: true, patch: { limits, decided, status }, reply };
}

// Applies `load on` / `load off` to a day (load-mode.ts). Pure: no clock, no network. The same timing rules as the limits:
// before "Armed" either way, except that `load on` closes at the morning screen (15 minutes before the open), because the load
// day's cheap list is built there; after "Armed" (mode "tighten") only `load off`, which ends the window and keeps the
// 75 dollar cap until the mid-day pause. Returns the new phase value, or a reply that nothing changed.
export function decideLoad(day: DayRecord, on: boolean, now: Date, messageAt: Date, mode: "edit" | "tighten"): { ok: true; value: "on" | "off" | "ended"; reply: string } | { ok: false; reply: string } {
  if (!day.isTradingDay) return { ok: false, reply: "That day is not a trading day." };
  if (day.status === "lapsed") return { ok: false, reply: `Too late: ${dayWord(day.tradeDate)} opened with limits undecided, so there is no trading that day.` };
  const asked = day.phases.request && day.phases.request !== "skipped" ? new Date(day.phases.request) : null;
  if (!asked || messageAt < asked) return { ok: false, reply: "That message is older than the request for that day, so I ignored it." };
  const state = loadState(day);
  if (mode === "tighten") {
    if (!day.closeAt || now >= day.closeAt) return { ok: false, reply: `${dayWord(day.tradeDate)} is over.` };
    if (on) return { ok: false, reply: `Locked: ${dayWord(day.tradeDate)} is armed, so a load day can no longer be switched on (only \`load off\`).` };
    if (state !== "on") return { ok: false, reply: `${dayWord(day.tradeDate)} is not running as a load day, so there is nothing to switch off.` };
    return { ok: true, value: "ended", reply: `Load window switched off for ${dayWord(day.tradeDate)}: the normal placeholder from now on. Positions stay at most ${LOAD_MAX_POSITION_USD} dollars until the mid-day pause (after Armed only the tighter direction is allowed); after it, a normal day.` };
  }
  if (!day.openAt || now >= day.openAt) return { ok: false, reply: `Too late: ${dayWord(day.tradeDate)} has already opened.` };
  // Michael's ruling, 2026-11-03: if load mode was on that morning (from the morning screen, when the cheap list is built,
  // 15 minutes before the open since item 4 of 2026-11-13), the 75 dollar cap stays whenever `load off` comes: the window ends, the cap does not. Since his
  // decision of 2026-11-10 the cap ends at the mid-day pause.
  if (!on && state !== "off" && (day.phases.screen || now >= addMinutes(day.openAt, -LOAD_SWITCH_DEADLINE_MIN))) {
    return { ok: true, value: "ended", reply: `Load window switched off for ${dayWord(day.tradeDate)}: the normal placeholder, on today's cheap list. Load mode was on this morning, so positions stay at most ${LOAD_MAX_POSITION_USD} dollars until the mid-day pause; after it, a normal day.` };
  }
  if (!on) return { ok: true, value: "off", reply: `${dayWord(day.tradeDate)} is a normal day.\n${loadLine({ ...day, phases: { ...day.phases, [LOAD_PHASE]: "off" } })}` };
  if (day.phases.screen || now >= addMinutes(day.openAt, -LOAD_SWITCH_DEADLINE_MIN)) {
    return { ok: false, reply: `Too late for a load day on ${dayWord(day.tradeDate)}: its live list is built at the morning screen (${centralClock(addMinutes(day.openAt, -LOAD_SWITCH_DEADLINE_MIN))}), and a load day needs the cheap list. It stays a normal day.` };
  }
  return { ok: true, value: "on", reply: `${dayWord(day.tradeDate)} will be a **load day**${day.status === "approved" ? "" : " (once all four limits are decided)"}.\n${loadLine({ ...day, phases: { ...day.phases, [LOAD_PHASE]: "on" } })}` };
}

// ---- the steps the scheduler runs ----

export interface MorningSteps extends MorningDeps {
  say: (channel: "commands" | "trading" | "alerts", text: string, opts?: { mentionOwner?: boolean }) => Promise<boolean>;
  now: () => Date;
  feed: string;
  // The FIRST_ENTRY_MINUTES_AFTER_OPEN setting (Michael's decision of 2026-12-02), for the morning and Armed lines. Not given: they do not name it.
  firstEntryMinutes?: number;
  // Piece 3 (B5): LIVE_LIST_TIME when the after-open list is on (entries wait for the list); not given when it is "off".
  liveListMinutes?: number;
  // Michael's request of 2026-12-02 (messaging only): the evening post's calendar line for that day (calendarNote), or null. Not given, or
  // throwing: the post goes out without the line, unchanged otherwise.
  calendarNote?: (day: DayRecord) => string | null;
}

// Posts the request for a day, once, as soon as the scheduler decides it is time (after the close, or at any
// quiet hour if it was missed). The phase time is stored so a restart does not post it twice, and it is the
// moment before which a reply cannot count as an approval.
export async function postLimitsRequest(steps: MorningSteps, day: DayRecord): Promise<DayRecord> {
  if (!day.isTradingDay || day.phases.request || day.status === "lapsed") return day;
  const checklist = await buildChecklist({ store: steps.store, broker: steps.broker, feed: steps.feed });
  let calendar: string | null = null;
  try {
    calendar = steps.calendarNote?.(day) ?? null;
  } catch {
    calendar = null; // messaging only: the post goes out without the line
  }
  const posted = await steps.say("commands", formatLimitsRequest(day, "evening", checklist, calendar));
  if (!posted) throw new Error("Could not post the limits request to Discord");
  await setPhase(steps.store, day.tradeDate, LOAD_NOTE_PHASE, "with the request"); // the request shows the mode line itself
  return setPhase(steps.store, day.tradeDate, "request", steps.now().toISOString());
}

// At 60 minutes before the open: the day's limits as they stand and the checklist again, so Michael can review
// and change them once more. Posted once, only if the request went out earlier.
export async function postMorningReview(steps: MorningSteps, day: DayRecord): Promise<DayRecord> {
  const t = steps.now();
  if (!day.isTradingDay || !day.openAt || !day.phases.request || day.phases.morning || day.status === "lapsed") return day;
  if (t < addMinutes(day.openAt, -60) || t >= day.openAt) return day;
  // A request that itself went out inside this window (the worker was down overnight) already is the review.
  if (new Date(day.phases.request!) >= addMinutes(day.openAt, -60)) return setPhase(steps.store, day.tradeDate, "morning", "skipped");
  const checklist = await buildChecklist({ store: steps.store, broker: steps.broker, feed: steps.feed });
  const text = day.status === "approved" ? formatMorningLine(day, checklist, steps.firstEntryMinutes, steps.liveListMinutes) : formatLimitsRequest(day, "morning", checklist);
  if (!(await steps.say("commands", text))) return day; // not posted: try again next tick
  return setPhase(steps.store, day.tradeDate, "morning", t.toISOString());
}

// One reminder, ten minutes before the open, if anything is still undecided.
export async function postReminderIfNeeded(steps: MorningSteps, day: DayRecord): Promise<DayRecord> {
  const t = steps.now();
  if (!day.isTradingDay || day.status !== "pending" || day.phases.reminder || !day.openAt) return day;
  if (t < addMinutes(day.openAt, -10) || t >= day.openAt) return day;
  if (!(await steps.say("commands", formatLimitsRequest(day, "reminder")))) return day; // not posted: try again next tick
  return setPhase(steps.store, day.tradeDate, "reminder", t.toISOString());
}

// Michael's request of 2026-11-27 (messaging only): "if the day's limits are still undecided at 7:45 AM Central, the bot posts a
// mention in commands asking me to approve; again at 8:15 AM if still undecided." The times are the open less 45 and less 15 minutes
// (7:45 and 8:15 AM Central with the open at 8:30, which is every trading day, early-close days included). Each nudge is posted at most
// once (its day phase), only while the day is still pending (any limit undecided) and the evening request went out, and only inside its
// own window: the first from open - 45 until open - 15, the second from open - 15 until the open. A worker started after a window has
// passed does not post that nudge late (the next one, or the reminder at open - 10, follows). It never changes a limit or the day.
export const NUDGES = [
  { phase: "nudge745", fromMin: -45, untilMin: -15 },
  { phase: "nudge815", fromMin: -15, untilMin: 0 },
] as const;
// A failed post is tried again at most NUDGE_MAX_TRIES times in all, waiting 30 s, then 60 s (the bot itself retries a rate limit once);
// after the last failure the phase is stored as "failed <time>" so it is not tried again. The tries are counted in memory (a restart
// starts the count again, still bounded by the window). A nudge posted (or given up) is also remembered in memory before its phase
// is stored, so a failed database write cannot make it post again in the same process (group 2, round 1, finding 1).
export const NUDGE_MAX_TRIES = 3;
export const NUDGE_RETRY_WAITS_MS = [30_000, 60_000] as const;
export class NudgeTries {
  private readonly tries = new Map<string, { n: number; nextAt: number }>();
  private readonly finished = new Set<string>();
  due(key: string, t: number): boolean {
    if (this.finished.has(key)) return false;
    const s = this.tries.get(key);
    return !s || t >= s.nextAt;
  }
  // Posted, or given up: never tried again in this process.
  finish(key: string): void {
    this.tries.delete(key);
    this.finished.add(key);
    if (this.finished.size > 20) this.finished.delete(this.finished.values().next().value!);
  }
  // Records a failed try; returns true when no try is left.
  failed(key: string, t: number): boolean {
    const n = (this.tries.get(key)?.n ?? 0) + 1;
    this.tries.set(key, { n, nextAt: t + (NUDGE_RETRY_WAITS_MS[n - 1] ?? 0) });
    if (n >= NUDGE_MAX_TRIES) this.finish(key);
    return n >= NUDGE_MAX_TRIES;
  }
}

const LIMIT_WORDS: Record<LimitName, string> = { position: "largest position (`position`)", loss: "daily loss stop (`loss`)", trades: "orders a minute (`trades`)", cap: "borrowing cap (`cap`)" };

export function formatUndecidedNudge(day: DayRecord): string {
  const open = day.openAt ? centralClock(day.openAt) : "?";
  const waiting = LIMIT_NAMES.filter((n) => !day.decided[n]).map((n) => LIMIT_WORDS[n]);
  return `**Michael: the limits for ${dayWord(day.tradeDate)} are still not all decided** (waiting for you: ${waiting.length > 0 ? waiting.join(", ") : "see `limits`"}). The market opens at ${open}; if any limit is still undecided then, I will not trade today. Type \`limits\` to see the suggested values, then reply \`approve\` to accept them all, or change one (for example \`position 250\`).`;
}

export async function postUndecidedNudges(steps: MorningSteps, day: DayRecord, tries: NudgeTries): Promise<DayRecord> {
  const openAt = day.openAt;
  if (!day.isTradingDay || day.status !== "pending" || !openAt || !day.phases.request) return day;
  const t = steps.now();
  for (const n of NUDGES) {
    if (day.phases[n.phase] || day.status !== "pending") continue;
    if (t < addMinutes(openAt, n.fromMin) || t >= addMinutes(openAt, n.untilMin)) continue;
    const key = `${day.tradeDate}:${n.phase}`;
    if (!tries.due(key, t.getTime())) continue;
    const posted = await steps.say("commands", formatUndecidedNudge(day), { mentionOwner: true }).catch(() => false);
    if (posted) {
      tries.finish(key);
      day = await setPhase(steps.store, day.tradeDate, n.phase, t.toISOString());
    } else if (tries.failed(key, t.getTime())) {
      day = await setPhase(steps.store, day.tradeDate, n.phase, `failed ${t.toISOString()}`);
    }
  }
  return day;
}

// At the open, a day that is not fully approved becomes lapsed: no trading. Michael is told only if the session
// is actually on; a day first seen after the close lapses quietly (ensureDay already created it that way).
export async function lapseIfUndecided(steps: MorningSteps, day: DayRecord): Promise<DayRecord> {
  const phase = sessionPhase(day, steps.now());
  if (day.status !== "pending" || (phase !== "open" && phase !== "after_close")) return day;
  const updated = await steps.store.updateDay(day.tradeDate, { status: "lapsed" });
  let told = false;
  if (phase === "open") {
    told = await steps.say("commands", `The market opened at ${centralClock(day.openAt!)} and the limits for ${dayWord(day.tradeDate)} were not all decided, so **I will not trade today**. Nothing is open.`);
  }
  await steps.store.addEvent("warn", "day_lapsed", { date: day.tradeDate, phase, told });
  return updated;
}

// Arming, from 5 minutes before the open for an approved day: set long only and the approved borrowing cap at
// Alpaca (and read them back), and read the day's starting equity. Until a day is armed the gate refuses every
// entry, so a failure here means no trading, never trading at an unchecked cap. Throws on failure; the
// scheduler reports it and tries again.
export async function armDay(steps: MorningSteps, day: DayRecord): Promise<DayRecord> {
  if (day.status !== "approved" || day.phases.armed || !day.openAt || !day.closeAt) return day;
  const t = steps.now();
  if (t < addMinutes(day.openAt, -5) || t >= day.closeAt) return day;
  const cap = day.limits.borrowingCap;
  const config = await steps.broker.setAccountConfig({ maxMarginMultiplier: cap, noShorting: true });
  if (config.maxMarginMultiplier !== cap || !config.noShorting) throw new Error(`Alpaca did not keep the borrowing cap ${cap} and long only`);
  const account = await steps.broker.getAccount();
  const start = account.lastEquity > 0 ? account.lastEquity : account.equity;
  await steps.store.updateDay(day.tradeDate, { dayStartEquity: start });
  const armed = await setPhase(steps.store, day.tradeDate, "armed", t.toISOString());
  await steps.say("commands", armedLine(armed, cap, start, steps.firstEntryMinutes, steps.liveListMinutes));
  return armed;
}
