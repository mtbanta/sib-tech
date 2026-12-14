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

// What it does, in one sentence (the replies). The close-outs that carry it (worker.ts, r1For): the regular one, the first mid-day one and
// the afternoon window's, each with its retries; never the second mid-day close-out (Worker.middayPhase2, MIDDAY_PAUSE_2: giving it R1 is
// a money change for Michael and group 1, so it is named here as not covered). The 1.3 s and 3 s are R1_MIN_LEFT_MS and MOVE_FILL_WAIT_MS
// (moved-take-profit.ts; the fill wait was 2 s until Michael's decision of 2026-12-08, evening), written out so this file imports nothing from the sale; a test pins the words to those constants.
// P-all (Michael's item 1 of 2026-12-08; MOVE_PRICE_ALL_AT_FLOOR in moved-take-profit.ts, on in this release): every close-out move is
// priced at the stop plus 2 cents, so R1 finds each one already there and sends nothing. Fixed text, as the other constants here; a test
// pins it to the switch being on (if the switch is turned off, that test fails and these words must change with it).
const PALL = "while every close-out move is priced at the stop plus 2 cents (P-all), R1 finds each one already there and sends nothing";
const WHAT = `in the regular close-out, the first mid-day close-out and the afternoon window's close-out (each with its retries; not the second mid-day close-out, 12:30 PM CT by default), a moved take-profit that has filled in part, with no further piece for 300 ms, has its limit replaced once at the stop plus 2 cents; it is sent only when at least 1.3 s of the 3 s fill wait is left, so it may not fire often; any refusal or unclear answer leaves the usual sale; ${PALL}`;
// Each try of a close-out reads the switch as it starts (r1For is asked at every try).
const TRIES = "A try already selling keeps its setting; the close-out's next try reads the switch again.";

// The reply to `r1 on` / `r1 off` stored for today's record (a trading day whose session has not closed), as pairReply words it. After
// today's regular close-out has run (its day phase `closeout` written) nothing is left today for R1 (group 2, round 1 of R1: the switch is
// still stored for today, which does nothing; the reply says so and what to send instead).
export function r1Reply(on: boolean, day: DayRecord, date: string, was: boolean, now: Date): string {
  const name = dayWord(date);
  if (day.status === "lapsed") return `R1 ${on ? "on" : "off"} stored for ${name}, but that day opened with limits undecided, so there is no trading and this changes nothing.`;
  const phase = sessionPhase(day, now);
  const which = phase === "open" ? `today, ${name}` : phase === "before_open" && day.openAt ? `${name} (its session opens at ${centralClock(day.openAt)})` : name;
  const ref = phase === "open" ? "today" : "that day";
  if (day.phases?.closeout) return `R1 ${on ? "on" : "off"} stored for ${name}, but its regular close-out has already run, so nothing is left for R1 to do that day. For the next trading day, send \`r1 ${on ? "on" : "off"}\` after the close.`;
  if (!on) return `R1 off for ${which}${was ? "" : "; it was not on"}: close-outs sell partly filled moves the usual way. ${TRIES}`;
  return `R1 on for ${which}${was ? " (it was already on)" : ""}: ${WHAT}. It applies from the next close-out try that starts. ${TRIES} For ${ref} only: off again at the start of the next trading day, or with \`r1 off\`.`;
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

// The reply to `r1` alone: the switch for the trading day of `date` (New York's date, which after 11:00 PM CT is the next calendar day, so
// it is named), and the next trading day's when it is stored on.
export function r1StatusReply(date: string, today: DayRecord | null, next: { date: string; day: DayRecord | null } | null): string {
  const t = today && today.isTradingDay ? `R1 for ${dayWord(date)}: ${r1On(today) ? "on" : "off"}.` : `R1: no session on ${dayWord(date)}.`;
  const n = next && next.date !== date && next.day && r1On(next.day) ? ` Stored on for ${dayWord(next.date)}, the next trading day.` : "";
  return `${t}${n} \`r1 on\` / \`r1 off\` switch it for one day (after the close, the next trading day).`;
}

// The `status` line, shown only on a day it is on (the status message stays short on the usual day); "today", as the other status lines say.
export function r1StatusLine(day: DayRecord): string {
  // (Michael's answer of 2026-12-14, before 9:03 AM CT, words only: "the R1 line can be one short phrase, since R1 is inert under P-all". The
  // `r1 on` reply and `r1` keep the full words.)
  return r1On(day) ? "R1 today: on (sends nothing under P-all)" : "";
}
