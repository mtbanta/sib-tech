// CAPPED (LIMIT) ENTRIES ON NORMAL DAYS. Michael's answers of 2026-12-03 (about 11:05 AM CT), word for word in the C2 log under "Michael's
// answers on capped entries, option C and the wider universe (2026-12-03, about 11:05 AM CT), saved verbatim":
//   "1. Cushion 0.2 percent above the signal, at least 1 cent; "capped on N%" can set it from 0.05 to 1 percent. 2. Time limit 5 seconds,
//   then cancel. 3. Partly filled at the time limit: keep working until Friday's option C test answers what Alpaca does. 4. Stop and
//   take-profit priced from the signal price, as today. 5. Only on days with a bracket set. 6. The switch: today only, off each morning, any
//   time that day, and stored for the next session if sent after the close, like pair on."
// The proposal is builds/c2-proposal-2026-12-03-capped-entries.md. Answer 3 is replaced by Michael's item d of 2026-12-07 (capped-partial.ts):
// a capped entry partly filled at its time limit has its unfilled rest cancelled and its bought shares kept with a fresh stop at the entry's
// stop price (an exit pair with `pair on`); after `stop` it keeps working (his item 4 of 2026-12-03, about 5:20 PM, not replaced).
//
// What this module holds (pure: no clock, no network):
//   - the day's switch, stored in that day's own record (day phase CAPPED_PHASE, "on 0.20" or "off"), so every new trading day starts off
//     and a restart the same day keeps it, like `pair on`;
//   - `cappedAt`, the cushion in force for an entry signalled at time t: only with the switch on, on a normal day, outside an afternoon load
//     window, with the day's `bracket` set (bracketAt). It is read at entry time. Since Michael's choice 3 of 2026-12-03 (about 5:45 PM,
//     "Really off, both"), a `bracket default` or `load on` sent after `capped on` also sets the stored switch to off for that day
//     (commands.ts), so capped entries come back only by `capped on`; the check at entry time stays as a second guard;
//   - the room under the bracket's take-profit (Michael's decision 3 of 2026-12-03, about 5:20 PM, and his choice 4 of about 5:45 PM): a
//     cushion at or above the take-profit distance minus CAPPED_TAKE_MARGIN_PCT is refused by `capped on`, and a `bracket` too small for the
//     stored cushion switches capped entries off; both name the largest cushion that passes (at most two decimals) and suggest the
//     largest on the 0.05 grid;
//   - the price arithmetic: the cushion is the larger of 1 cent and the signal price times N percent, rounded UP to the cent; the limit price
//     is the signal price plus the cushion, rounded down to the cent (Alpaca takes whole cents; rounding down never puts it above the signal
//     price plus the cushion). The hard ceiling: the limit is never more than 1 percent above the signal price, whatever is stored. Where the
//     round-up would cross it (N at 1 percent and a price that is not a whole number of dollars) the cushion is cut to the whole cents
//     under 1 percent; where even 1 cent is over 1 percent (a price under 1 dollar) there is no capped price and the gate refuses the entry;
//   - the check the gate makes before sending (cappedRefusal): Alpaca requires the take-profit at least 1 cent above the limit price and the
//     stop at least 1 cent below it, as the client sends them; a capped entry that breaks that is refused with a stored reason, never sent;
//   - the words for the commands, `status`, the morning line and the Armed line.
//
// The stop and the take-profit stay priced from the signal price exactly as before (strategy.ts), so the uncapped trail's far take-profit is
// unchanged. Off by default: with the switch off (and on load days and in load windows) every entry is sent exactly as before.
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { DayRecord } from "./store.ts";
import { bracketAt, storedBracket } from "./bracket.ts";
import { inAfternoonLoad, isLoadDay } from "./load-mode.ts";
import { centralClock, dayWord, sessionPhase } from "./time.ts";

export const CAPPED_PHASE = "capped";
export const CAPPED_DEFAULT_PCT = 0.2;
export const CAPPED_MIN_PCT = 0.05;
export const CAPPED_MAX_PCT = 1;
// The hard ceiling in code: never a limit more than this percent above the signal price, whatever is stored or sent.
export const CAPPED_HARD_CEILING_PCT = 1;
// Answer 2: cancel 5 seconds after Alpaca accepted the entry if no fill has arrived (entry-expiry.ts).
export const CAPPED_WAIT_MS = 5_000;
// For the log only: a fill that arrived within this long of Alpaca's acceptance counts as "filled at once", a later one before the time
// limit as "filled within the limit" (the builder's line, for Michael to confirm; each row also stores the time itself).
export const CAPPED_AT_ONCE_MS = 1_000;
// Michael's decision 3 of 2026-12-03 (about 5:20 PM): "capped on with a cushion at or above the day's take-profit distance: refuse it, with
// the reason and the largest cushion that would work. Do not accept a setting that refuses every entry." The cushion must be below the
// bracket's take-profit by more than this margin, in percentage points (one step of the 0.05 grid). The builder's choice, for Michael to
// confirm: rounding to the cent can still refuse single entries, mostly cheap stocks (the cushion is rounded up, the limit down and the
// take-profit up, so a gap of the margin is enough at every price from about 40 dollars up: 0.05 percent of 40 dollars is 2 cents); the
// gate's per-entry check (cappedExitsFit) stays the final guard. Group 2's count at take-profit 1% over 6,634 prices from 1 to 200 dollars:
// 176 entries refused at 0.9% (the largest on the 0.05 grid this margin allows; 0.91% to 0.94% are allowed too), 386 at 0.95%, 2,042 at 0.99%, 3,301 at 1%.
export const CAPPED_TAKE_MARGIN_PCT = 0.05;

const USAGE = `write it as \`capped on\` (cushion ${CAPPED_DEFAULT_PCT}%), \`capped on 0.3%\` (from ${CAPPED_MIN_PCT}% to ${CAPPED_MAX_PCT}%, at most two decimals), or \`capped off\``;
const PERCENT = /^(\d{1,3}(?:\.\d{1,2})?)%$/;

// The words after `capped` (already lower case, split on spaces).
export function parseCapped(words: readonly string[]): { on: false } | { on: true; pct: number } | { error: string } {
  if (words.length === 1 && words[0] === "off") return { on: false };
  if (words.length === 1 && words[0] === "on") return { on: true, pct: CAPPED_DEFAULT_PCT };
  if (words.length !== 2 || words[0] !== "on") return { error: USAGE };
  const m = PERCENT.exec(words[1]!);
  if (!m) return { error: USAGE };
  const pct = Number(m[1]);
  if (!(pct >= CAPPED_MIN_PCT && pct <= CAPPED_MAX_PCT)) return { error: `the cushion must be from ${CAPPED_MIN_PCT}% to ${CAPPED_MAX_PCT}% (got ${pct}%)` };
  return { on: true, pct };
}

export const formatCapped = (pct: number): string => `on ${pct.toFixed(2)}`;
export const pctWords = (pct: number): string => `${Number(pct.toFixed(2))}%`;

// What the day's record holds: the cushion in percent while the switch is on, else null. A stored value that does not read back as a cushion
// from 0.05 to 1 percent (and never above the hard ceiling) is treated as off.
export function storedCapped(day: Pick<DayRecord, "phases"> | null | undefined): number | null {
  const v = day?.phases?.[CAPPED_PHASE];
  const m = typeof v === "string" ? /^on (\d\.\d{2})$/.exec(v) : null;
  if (!m) return null;
  const pct = Number(m[1]);
  return pct >= CAPPED_MIN_PCT && pct <= CAPPED_MAX_PCT && pct <= CAPPED_HARD_CEILING_PCT ? pct : null;
}

// The cushion that will be used on that day's normal entries (switch on, not a load day, a bracket set), or null. For the one-line posts and
// the `status` line about the next session; the time of day (an afternoon load window) is not considered here.
export function cappedWillApply(day: Pick<DayRecord, "phases"> | null | undefined): number | null {
  const pct = storedCapped(day);
  return pct !== null && !isLoadDay(day) && storedBracket(day) !== null ? pct : null;
}

// The room under the bracket's take-profit (CAPPED_TAKE_MARGIN_PCT): null when the cushion fits, else the largest cushion on the 0.05 grid
// that would (null when none does, from CAPPED_MIN_PCT up). Worked in hundredths of a percent, so no float noise decides it.
export function cappedTakeRoom(pct: number, takePct: number): { largest: number | null } | null {
  const pctH = Math.round(pct * 100);
  const limitH = Math.round(takePct * 100) - Math.round(CAPPED_TAKE_MARGIN_PCT * 100);
  if (pctH < limitH) return null;
  const g = Math.min(Math.floor((limitH - 1) / 5) * 5, Math.round(CAPPED_MAX_PCT * 100));
  return { largest: g >= Math.round(CAPPED_MIN_PCT * 100) ? g / 100 : null };
}

// The largest cushion the day's take-profit accepts, in percent: a cushion has at most two decimals and must be below the take-profit less
// CAPPED_TAKE_MARGIN_PCT, so it is one hundredth under that; worked in hundredths of a percent as cappedTakeRoom does. Words only: the check
// itself is cappedTakeRoom's, and the cushion the words suggest is still its `largest`.
const takeRoomTop = (takePct: number): number => (Math.round(takePct * 100) - Math.round(CAPPED_TAKE_MARGIN_PCT * 100) - 1) / 100;

// The words for a cushion too large for the take-profit (`ref`: "today", "that day" or the day's name), as one or more sentences, ending
// with a period. Group 2's round 3 note 6 of 2026-12-03 (wording only): `largest` is the largest cushion on the 0.05 grid, but any cushion
// with at most two decimals below the take-profit less 0.05 points works (with a 1% take-profit, 0.94% as well as 0.9%), so the words name
// the largest that works (Michael's decision 3: "the largest cushion that would work") and suggest `largest`, the largest on the grid.
export function cappedTakeRoomWords(pct: number, takePct: number, ref: string, largest: number | null): string {
  const room = Math.round(pct * 100) >= Math.round(takePct * 100) ? "no room" : "too little room";
  const head = `a ${pctWords(pct)} cushion leaves ${room} under the ${pctWords(takePct)} take-profit set for ${ref} (Alpaca needs the take-profit above the limit price).`;
  if (largest === null) return `${head} No cushion from ${CAPPED_MIN_PCT}% works with it: set a larger take-profit with \`bracket stop X% take Y%\` first.`;
  const top = takeRoomTop(takePct);
  const grid = Math.round(top * 100) === Math.round(largest * 100) ? "" : `, or ${pctWords(largest)} in steps of ${CAPPED_MIN_PCT}%`;
  return `${head} The largest cushion that works is ${pctWords(top)} (below the take-profit less ${CAPPED_TAKE_MARGIN_PCT} points, at most two decimals)${grid}: send \`capped on ${pctWords(largest)}\`. Cheap stocks may still be refused because of rounding to the cent.`;
}

// The cushion in force for a normal entry signalled at time t, or null (entries go out as market buys, as before).
export function cappedAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date): number | null {
  const pct = storedCapped(day);
  if (pct === null || !day || isLoadDay(day) || inAfternoonLoad(day, t)) return null;
  return bracketAt(day, t) !== null ? pct : null;
}

// The cushion in dollars (whole cents) at a signal price, or null when no cushion fits under the hard ceiling.
export function cappedCushion(signalPrice: number, pct: number): number | null {
  if (!(signalPrice > 0) || !Number.isFinite(signalPrice) || !(pct >= CAPPED_MIN_PCT && pct <= CAPPED_HARD_CEILING_PCT)) return null;
  const wantCents = Math.max(1, Math.ceil(signalPrice * pct - 1e-6)); // signal times N percent, in cents, rounded up; at least 1 cent
  const ceilingCents = Math.floor(signalPrice * CAPPED_HARD_CEILING_PCT + 1e-6); // the whole cents under 1 percent
  const c = Math.min(wantCents, ceilingCents);
  return c >= 1 ? c / 100 : null;
}

// The limit price of a capped entry, or null (no capped price: the gate refuses the entry, it never goes out as a market buy instead).
export function cappedLimitPrice(signalPrice: number, pct: number): number | null {
  const cushion = cappedCushion(signalPrice, pct);
  if (cushion === null) return null;
  const limit = Math.floor((signalPrice + cushion) * 100 + 1e-6) / 100;
  return limit > signalPrice && limit - signalPrice <= signalPrice * (CAPPED_HARD_CEILING_PCT / 100) + 1e-9 ? limit : null;
}

// What the strategy carries on a normal entry signalled at t (worker.ts makeStrategy): the cushion and the limit price (null: no capped price
// fits under the ceiling, and the gate refuses), or null when capped entries do not apply (a market buy, as before).
export function cappedEntryAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date, price: number): { pct: number; limitPrice: number | null } | null {
  const pct = cappedAt(day, t);
  return pct === null ? null : { pct, limitPrice: cappedLimitPrice(price, pct) };
}

// Alpaca's rule for a limit bracket, on the prices as the client sends them (the limit and the stop rounded down to the cent, the take-profit
// rounded up): the take-profit at least 1 cent above the limit, the stop at least 1 cent below it.
export function cappedExitsFit(limitPrice: number, stopPrice: number, takeProfitPrice: number): boolean {
  const limitC = Math.floor(limitPrice * 100 + 1e-6);
  const stopC = Math.floor(stopPrice * 100 + 1e-9);
  const takeC = Math.ceil(takeProfitPrice * 100 - 1e-9);
  return takeC - limitC >= 1 && limitC - stopC >= 1;
}

// The gate's checks on a capped signal (the gate's own read of the day gives `dayPct`, cappedAt at the gate's clock); null: it may go out.
// The limit is recomputed here from the signal price and the signal's cushion; the signal's own limit price is never trusted.
export function cappedRefusal(s: { price: number; stopPrice: number; takeProfitPrice: number; load?: boolean; limitPrice?: number; capped?: { pct: number } }, dayPct: number | null): string | null {
  const pct = s.capped?.pct;
  if (pct === undefined) return null;
  if (s.load) return "capped entry not sent: a capped entry is never made in a load window";
  if (dayPct === null) return "capped entry not sent: capped entries do not apply now (switched off, a load day or an afternoon load window, or no bracket set for today)";
  if (!(pct >= CAPPED_MIN_PCT && pct <= CAPPED_MAX_PCT && pct <= CAPPED_HARD_CEILING_PCT)) return `capped entry not sent: the cushion ${pct}% is outside ${CAPPED_MIN_PCT}% to ${CAPPED_MAX_PCT}%`;
  // Michael's choice 2 of 2026-12-03 (about 5:45 PM, "Yes, add the check"): the signal's cushion must be the day's stored one.
  if (Math.abs(pct - dayPct) > 1e-9) return `capped entry not sent: its cushion (${pct}%) is not the one set for today (${dayPct}%)`;
  const expected = cappedLimitPrice(s.price, pct);
  if (expected === null) return `capped entry not sent: at ${s.price} even a 1 cent cushion is more than the ${CAPPED_HARD_CEILING_PCT}% ceiling`;
  if (s.limitPrice === undefined || Math.abs(s.limitPrice - expected) > 1e-9) return "capped entry not sent: its limit price is not the signal price plus the cushion";
  if (!(s.limitPrice > s.price && s.limitPrice - s.price <= s.price * (CAPPED_HARD_CEILING_PCT / 100) + 1e-9)) return `capped entry not sent: its limit price is more than ${CAPPED_HARD_CEILING_PCT}% above the signal price`;
  if (!cappedExitsFit(s.limitPrice, s.stopPrice, s.takeProfitPrice)) return `capped entry not sent: Alpaca needs the take-profit (${s.takeProfitPrice.toFixed(2)}) at least 1 cent above the limit price (${s.limitPrice.toFixed(2)}) and the stop (${s.stopPrice.toFixed(2)}) at least 1 cent below it`;
  return null;
}

// ---- words ----

// Round 3 (group 2 note 6): the "at least 1 cent" is the cushion's; the limit price is then rounded down to the cent, so on a signal price
// with a fraction of a cent the limit can sit less than 1 cent above it (never at or below it: no capped price then, the entry is refused).
const WHAT = (pct: number) => `each new entry is a limit buy priced ${pctWords(pct)} above its signal price (the cushion rounded up to the cent, at least 1 cent; the limit price rounded down to the cent, never more than ${CAPPED_HARD_CEILING_PCT}% above the signal price), cancelled if nothing has filled ${CAPPED_WAIT_MS / 1000} seconds after Alpaca accepts it. One partly filled by then, or filling in part as that cancel lands, has its rest cancelled and its bought shares kept with a fresh stop at the entry's stop price (an exit pair with \`pair on\`) once Alpaca shows both exits cancelled, else sold. With the stop flag on or not read, one partly filled keeps working and a part fill across the cancel is sold; a whole fill across it is always sold. The stop and take-profit stay priced from the signal price`;

// Round 3 (group 2 note 4): the cushions offered are only those the day's take-profit accepts (below the take-profit less 0.05 points, at
// most two decimals; group 2's round 3 note 6, wording only: not only the 0.05 grid). `takePct`: the day's bracket take-profit (null: not
// known, the full range is named). `ref`: "today" or "that day".
function another(takePct: number | null, ref: string): string {
  const room = takePct === null ? null : cappedTakeRoom(CAPPED_MAX_PCT, takePct);
  if (!room) return `\`capped on 0.3%\` sets another cushion, from ${CAPPED_MIN_PCT}% to ${CAPPED_MAX_PCT}%.`;
  if (room.largest === null) return `No other cushion works with the ${pctWords(takePct!)} take-profit set for ${ref}.`;
  return `\`capped on N%\` sets another cushion, from ${CAPPED_MIN_PCT}% to ${pctWords(takeRoomTop(takePct!))} with the ${pctWords(takePct!)} take-profit set for ${ref} (below the take-profit less ${CAPPED_TAKE_MARGIN_PCT} points, at most two decimals).`;
}

// For the one-line posts (Armed, the morning line): only when it will be used that day (on, a normal day, a bracket set).
export function cappedSuffix(day: DayRecord): string {
  const pct = cappedWillApply(day);
  return pct !== null ? `; capped entries: cushion ${pctWords(pct)}` : "";
}

// The `status` line for a trading day.
export function cappedStatusLine(day: DayRecord): string {
  const pct = storedCapped(day);
  // (Group 2's round 3 note 8 of 2026-12-03, wording only: after a mid-day `capped off`, or a switch forced off, a capped entry sent before
  // it can still be working, so "off" is said of new entries, with what happens to those already sent (entry-expiry.ts: the cancel at the
  // limit, skipped when anything has filled or the read before it fails; a whole-account sale cancels every order; `stop` cancels only buys
  // with nothing filled). Shown only when the day's stored switch is "off"; never set, the plain line as before.)
  if (pct === null) return day.phases?.[CAPPED_PHASE] === "off" ? `Capped entries today: off for new entries (a capped entry already sent with nothing filled at its ${CAPPED_WAIT_MS / 1000} second limit is cancelled then, unless the read just before that cancel fails; one partly filled by then has its unfilled rest cancelled; it, or one filled in part as that cancel lands, keeps its bought shares with a fresh stop at the entry's stop price, or an exit pair with \`pair on\`, once Alpaca shows both its exits cancelled, and they are sold if the exits stay held; a part fill across the cancel while the stop flag was on, or not read in time, is sold, as is a fill of every share across it; one whose read failed, or partly filled while the stop flag is on or cannot be read, keeps working until it fills completely or a close-out, \`flatten\` or the daily loss stop's sale cancels it; \`stop\` also cancels one with nothing filled)` : "Capped entries today: off";
  if (isLoadDay(day)) return `Capped entries today: on (cushion ${pctWords(pct)}) but NOT used: it is a load day, and they are for normal days only`;
  if (!storedBracket(day)) return `Capped entries today: on (cushion ${pctWords(pct)}) but NOT used: no bracket is set for today`;
  return `Capped entries today: on, cushion ${pctWords(pct)} (rounded up to the cent, at least 1 cent; the limit price rounded down to the cent), ${CAPPED_WAIT_MS / 1000} second limit, never used in a load window`;
}

// Why `capped on` (cushion `pct`) cannot be stored for that day, or null. `now` decides the afternoon window (only for today's record).
// `ref`: how the words name the day ("today" in its session, else the day's name; "that day" when the reply has already named it).
export function cappedOnRefusal(day: DayRecord, now: Date | null, pct: number, ref: string): string | null {
  if (isLoadDay(day)) return "it is a load day, and capped entries are for normal days only";
  if (now && inAfternoonLoad(day, now)) return "the afternoon load window is on (its entries are already 1-share limit buys); send it after the window";
  const b = storedBracket(day);
  if (!b) return `no \`bracket stop X% take Y%\` is set for ${ref}, and capped entries need it (with the default take-profit of 0.25% there is little room above the limit price); a bracket is set before \`Armed\`, and in one message it goes on a line before \`capped on\``;
  const room = cappedTakeRoom(pct, b.takePct);
  if (room) return cappedTakeRoomWords(pct, b.takePct, ref, room.largest);
  return null;
}

// Michael's choice 3 (and 4) of 2026-12-03, about 5:45 PM: the sentence added to a `bracket default`, `load on` or `bracket` reply that set the
// stored switch to off. In the day's session his words ("capped entries are off for today; they need a bracket"); outside it the day is named
// (piece b's rule).
export function cappedSwitchedOffWords(dayName: string, inSession: boolean, why: { kind: "bracket_default" } | { kind: "load_on" } | { kind: "small_take"; pct: number; takePct: number; largest: number | null }): string {
  const lead = inSession ? "Capped entries are off for today; " : `Capped entries are off for ${dayName}: `;
  if (why.kind === "bracket_default") return `${lead}they need a bracket.`;
  if (why.kind === "load_on") return `${lead}they are not used on a load day.`;
  return `${lead}${cappedTakeRoomWords(why.pct, why.takePct, inSession ? "today" : "that day", why.largest)}`;
}

// The reply to `capped on` / `capped off` stored for today's record (a trading day whose session has not closed), as pairReply words it.
export function cappedReply(cmd: { on: false } | { on: true; pct: number }, day: DayRecord, date: string, was: number | null, now: Date): string {
  const name = dayWord(date);
  const phase = sessionPhase(day, now);
  const which = phase === "open" ? `today, ${name}` : phase === "before_open" && day.openAt ? `${name} (its session opens at ${centralClock(day.openAt)})` : name;
  if (day.status === "lapsed") return `Capped entries ${cmd.on ? "on" : "off"} stored for ${name}, but that day opened with limits undecided, so there is no trading and this changes nothing.`;
  if (!cmd.on) return `Capped entries off for ${which}${was !== null ? ": new entries are market buys again" : "; they were not on: new entries are market buys"}. A capped entry already working keeps its ${CAPPED_WAIT_MS / 1000} second limit.`;
  const before = was === null ? "" : was === cmd.pct ? " (they were already on)" : ` (the cushion was ${pctWords(was)})`;
  const ref = phase === "open" ? "today" : "that day";
  return `Capped entries on for ${which}${before}, cushion ${pctWords(cmd.pct)}: from now on ${WHAT(cmd.pct)}. For ${ref} only: off again at the start of the next trading day, or with \`capped off\`. ${another(storedBracket(day)?.takePct ?? null, ref)}`;
}

// Stored for the next trading day (sent after the close, or on a day with no session), as pairNextReply words it.
export function cappedNextReply(cmd: { on: false } | { on: true; pct: number }, nextDate: string, openAt: Date | null, why: string, was: number | null, takePct: number | null = null): string {
  const name = dayWord(nextDate);
  const opens = openAt ? ` (its session opens at ${centralClock(openAt)})` : "";
  const head = `Capped entries ${cmd.on ? `on (cushion ${pctWords(cmd.pct)})` : "off"} stored for ${name}, the next trading day${opens}${why ? `, because ${why}` : ""}`;
  if (!cmd.on) return `${head}${was !== null ? "; the `capped on` stored for that day is cleared" : "; they were not on for that day"}. That day, entries are market buys.`;
  const before = was === null ? "" : was === cmd.pct ? "; they were already on for that day" : `; the cushion stored for that day was ${pctWords(was)}`;
  return `${head}${before}. That day, ${WHAT(cmd.pct)}. For that day only: off again at the start of the trading day after it, or with \`capped off\`. ${another(takePct, "that day")}`;
}

// Nothing stored: as pairNotStoredReply, plus the refusals (a load day, an afternoon window, no bracket). `nextDate` null: the calendar.
export function cappedNotStoredReply(cmd: { on: false } | { on: true; pct: number }, target: { date: string | null; next: boolean }, why: string, reason: "no_record" | "not_trading_day" | "calendar" | "refused", refusal = ""): string {
  const word = cmd.on ? (cmd.pct === CAPPED_DEFAULT_PCT ? "capped on" : `capped on ${pctWords(cmd.pct)}`) : "capped off";
  const end = refusal.endsWith(".") ? "" : ".";
  if (reason === "refused") return target.next ? `Nothing was stored: \`${word}\` is for ${dayWord(target.date!)}, the next trading day${why ? ` (${why})` : ""}, and ${refusal}${end}` : `Capped entries not switched on: ${refusal}${end}`;
  const lead = `Nothing was stored: ${why ? `${why}, so ` : ""}\`${word}\` is for the next trading day`;
  if (reason === "calendar" || target.date === null) return `${lead}, and I cannot read that day from Alpaca's calendar. Send \`${word}\` again in a few minutes, or on the morning of the trading day.`;
  if (reason === "not_trading_day") return `${lead}, ${dayWord(target.date)}, and my record of that day says it is not a trading day. Send \`${word}\` on the morning of the trading day.`;
  return `${lead}, ${dayWord(target.date)}, and there is no limits request for that day yet. I post it after the market closes; send \`${word}\` again after that post.`;
}
