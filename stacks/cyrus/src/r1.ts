// R1, THE LEFTOVER OF A PARTLY FILLED MOVE (Michael's item b of 2026-12-07, night, word for word in the C2 log): "R1, behind a setting or day
// switch, off by default: when a move is partly filled and no further piece comes within a short grace (set from the gaps between pieces in
// Alpaca's fill records, Friday and today), replace its limit once at the stop plus 2 cents; one per position per close-out, no loop; any
// refusal or unclear answer leaves today's path. Group 1 and group 2. I switch it on for a close-out as the live test."
// The proposal is builds/c2-proposal-2026-12-06-closeout-speed.md (option R1).
//
// What this module holds (pure: no clock, no network): the day switch and its words. The switch is stored in one day's own record (day phase
// R1_PHASE, "on" or "off"), exactly as `pair on` and `capped on` are (CC's reading R1-1, for Michael to confirm): every trading day starts off,
// a restart the same day keeps it, and one sent after the day's close is stored for the next trading day. No environment setting (`capped`
// has none, so `R1_DEFAULT` was not added). The worker reads the switch from its copy of today's record when a close-out starts (worker.ts,
// `r1For`), and the sale does the rest (sells.ts, the move phase's fill wait; moved-take-profit.ts, R1_GRACE_MS and MoveWatch).
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { DayRecord } from "./store.ts";
import { centralClock, dayWord, sessionPhase } from "./time.ts";

export const R1_PHASE = "r1";

// Whether R1 is on in that day's record. Anything but the exact stored "on" is off.
export function r1On(day: Pick<DayRecord, "phases"> | null | undefined): boolean {
  return day?.phases?.[R1_PHASE] === "on";
}

// What it does, in one sentence (the replies and the status line).
const WHAT = "in each close-out (the regular one, the mid-day one and the afternoon window's, with their retries), a moved take-profit that has filled in part, with no further piece for 300 ms, has its limit replaced once at the stop plus 2 cents; any refusal or unclear answer leaves today's path";

// The reply to `r1 on` / `r1 off` stored for today's record (a trading day whose session has not closed), as pairReply words it.
export function r1Reply(on: boolean, day: DayRecord, date: string, was: boolean, now: Date): string {
  const name = dayWord(date);
  if (day.status === "lapsed") return `R1 ${on ? "on" : "off"} stored for ${name}, but that day opened with limits undecided, so there is no trading and this changes nothing.`;
  const phase = sessionPhase(day, now);
  const which = phase === "open" ? `today, ${name}` : phase === "before_open" && day.openAt ? `${name} (its session opens at ${centralClock(day.openAt)})` : name;
  const ref = phase === "open" ? "today" : "that day";
  if (!on) return `R1 off for ${which}${was ? "" : "; it was not on"}: close-outs sell partly filled moves by today's path. A close-out already running keeps the setting it started with.`;
  return `R1 on for ${which}${was ? " (it was already on)" : ""}: ${WHAT}. It applies from the next close-out that starts. For ${ref} only: off again at the start of the next trading day, or with \`r1 off\`.`;
}

// Stored for the next trading day (sent after the close, or on a day with no session), as pairNextReply words it.
export function r1NextReply(on: boolean, nextDate: string, openAt: Date | null, why: string, was: boolean): string {
  const name = dayWord(nextDate);
  const opens = openAt ? ` (its session opens at ${centralClock(openAt)})` : "";
  const head = `R1 ${on ? "on" : "off"} stored for ${name}, the next trading day${opens}${why ? `, because ${why}` : ""}`;
  if (!on) return `${head}${was ? "; the `r1 on` stored for that day is cleared" : "; it was not on for that day"}.`;
  return `${head}${was ? "; it was already on for that day" : ""}. That day, ${WHAT}. For that day only: off again at the start of the trading day after it, or with \`r1 off\`.`;
}

// Nothing stored: as pairNotStoredReply. `nextDate` null: the calendar could not be read.
export function r1NotStoredReply(on: boolean, nextDate: string | null, why: string, reason: "no_record" | "not_trading_day" | "calendar"): string {
  const word = `r1 ${on ? "on" : "off"}`;
  const lead = `Nothing was stored: ${why ? `${why}, so ` : ""}\`${word}\` is for the next trading day`;
  if (reason === "calendar" || nextDate === null) return `${lead}, and I cannot read that day from Alpaca's calendar. Send \`${word}\` again in a few minutes, or on the morning of the trading day.`;
  if (reason === "not_trading_day") return `${lead}, ${dayWord(nextDate)}, and my record of that day says it is not a trading day. Send \`${word}\` on the morning of the trading day.`;
  return `${lead}, ${dayWord(nextDate)}, and there is no limits request for that day yet. I post it after the market closes; send \`${word}\` again after that post.`;
}

// The reply to `r1` alone: today's switch, and the next trading day's when it is stored on.
export function r1StatusReply(today: DayRecord | null, next: { date: string; day: DayRecord | null } | null): string {
  const t = today && today.isTradingDay ? `R1 today: ${r1On(today) ? "on" : "off"}.` : "R1 today: no session today.";
  const n = next && next.date !== today?.tradeDate && next.day && r1On(next.day) ? ` Stored on for ${dayWord(next.date)}, the next trading day.` : "";
  return `${t}${n} \`r1 on\` / \`r1 off\` switch it for one day (after the close, the next trading day).`;
}

// The `status` line, shown only on a day it is on (the status message stays short on the usual day).
export function r1StatusLine(day: DayRecord): string {
  return r1On(day) ? "R1 today: on (a partly filled move's leftover replaced once at the stop plus 2 cents, in each close-out)" : "";
}
