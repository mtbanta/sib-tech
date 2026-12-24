// The mid-day cycle (Michael's decision of 2026-11-09; builds/c2-proposal-2026-11-09.md, part D). Trading runs from the open to
// 10:30 AM Central. At 10:30 new entries are paused and a mid-day close-out (the regular close-out's code, closeout.ts) sells everything
// until the account is flat. While flat and paused a deploy may happen. After a deploy the worker resumes on its own under the same
// day's limits, unless Michael sent `hold`, and only before 1:30 PM Central (or the day's last entry, if earlier). A plain restart
// stays paused. `go` resumes at any time once the mid-day close-out is flat. This file holds the times, the pause and hold records,
// the request budget for retries, and the decisions; the worker, the commands and the deploy check use them.
//
// THREE SESSIONS A DAY (Michael's request A of 2026-12-06): a second mid-day pause (default 12:30 PM Central, MIDDAY_PAUSE_2, or "off") runs
// exactly like the first (MIDDAY_PAUSE_1, default 10:30 AM Central): entries paused, the same close-out code to flat, the same review moment,
// the same deploy window by the mid-day pause route with Michael's written yes, and a resume on `go` (or on its own after a deploy, unless
// `hold`, before 1:30 PM). The first pause keeps every key and meaning it had (the control key `midday_pause:<date>`, the hold key, the day
// phase `midday` with `middayFlat: yes`, `midday1330`), so the deploy tool, the reviews, the trial tools and a rollback still read the day
// correctly. The second pause has its own keys (`midday_pause2:<date>`, `midday_hold2:<date>`, the day phase `midday2` with `midday2Flat:
// yes`, and `midday2Skipped` with the reason when it did not run).
import type { DayRecord, Store } from "./store.ts";
import { MIN_MINUTES_BEFORE_CLOSE } from "./limits.ts";
import { addMinutes, centralClock } from "./time.ts";
import { DEFAULT_MIDDAY_PAUSE_1_MINUTES, DEFAULT_MIDDAY_PAUSE_2_MINUTES } from "./config.ts";

// 10:30 AM Central is two hours after a regular 8:30 AM open; 1:30 PM Central is five hours after it.
export const MIDDAY_PAUSE_MINUTES_AFTER_OPEN = 120;
export const MIDDAY_RESUME_UNTIL_MINUTES_AFTER_OPEN = 300;
// The pause settings are Central clock times. The market opens at 8:30 AM Central on every trading day (an early-close day changes only
// the close), so a pause at clock time T is T minus 8:30 after the day's open: with the default 10:30 that is exactly the 120 minutes used
// before this piece, for every day record, so the first pause's times are unchanged. (Builder's reading, for Michael to confirm.)
export const REGULAR_OPEN_CENTRAL_MINUTES = 8 * 60 + 30;

// The pause times in force in this process. Settings are read once at start-up (config.ts) and set here by the Worker's constructor, so
// every reader (the worker, the commands, the gate through load-mode.ts) sees the same times; a process that never builds a Worker (the
// deploy tool, a pure test) has the defaults. The deploy tool's checks of the second pause use its stored record and day phase, not
// these times (deployRefusals).
export interface MiddayPauseTimes {
  first: number; // minutes after midnight, Central
  second: number | null; // null: no second pause ("off")
}
let configured: MiddayPauseTimes = { first: DEFAULT_MIDDAY_PAUSE_1_MINUTES, second: DEFAULT_MIDDAY_PAUSE_2_MINUTES };
export function configureMiddayPauses(t: MiddayPauseTimes): void {
  configured = { first: t.first, second: t.second };
}
export function middayPauseTimes(): MiddayPauseTimes {
  return { ...configured };
}
// The mid-day close-out never starts from this long before the close (the regular close-out's time; it takes over).
export const MIDDAY_NOT_AFTER_MINUTES_BEFORE_CLOSE = 5;
// A try that ends not flat is tried again at most this often (Michael's ruling of 2026-11-09: "Keep trying every 20 seconds, but only
// within 60 Alpaca requests a minute (like the loss stop's retry), never below the reserve of 80"). Since the redesign of 2026-11-14
// (part 1, Michael's approval with his change A) a retry is class P1 of the shared request budget (request-budget.ts): it reserves its
// estimated cost (the last try's measured cost, at most CLOSEOUT_RETRY_MOST) against the budget's minute only (a close-out retry cannot
// fit 15 in 5 seconds), down to 20 of Alpaca's remaining. Since Michael's decision 2 of 2026-11-17 the shared minute is 75, but a close-out
// retry still starts only within 60 of it (CLOSEOUT_MINUTE_CAP in request-budget.ts), as this ruling says.
export const MIDDAY_RETRY_MS = 20_000;
export const CLOSEOUT_RETRY_MOST = 60;
// At most this many positions a retry (builder's choice, like the loss stop's retry cap of 15 requests a check): one round with 40
// positions whose sales are refused costs about 130 requests (each refused sale reads the account again), so the retries sell a few
// positions each, in turn, to stay inside 60 a minute.
export const MIDDAY_RETRY_SYMBOLS = 10;

// The positions for the next retry: all of them when few are left, else the next MIDDAY_RETRY_SYMBOLS in turn.
export function retrySymbols(remaining: string[], turn: number): string[] | null {
  const pool = remaining.filter((s) => !s.startsWith("("));
  if (pool.length <= MIDDAY_RETRY_SYMBOLS) return null; // a whole-account round (it also cancels any stray order)
  const start = (turn * MIDDAY_RETRY_SYMBOLS) % pool.length;
  return [...pool, ...pool].slice(start, start + MIDDAY_RETRY_SYMBOLS);
}
// The second alert, if the account is still not flat this long after the first try ended not flat.
export const MIDDAY_NOT_FLAT_ALERT_AFTER_MS = 5 * 60_000;
// Day phases: the mid-day close-out finished (with `middayFlat: "yes"`), and the 1:30 PM note was handled.
export const MIDDAY_PHASE = "midday";
export const MIDDAY_NOTE_PHASE = "midday1330";

export const middayKey = (date: string) => `midday_pause:${date}`;
// The second pause (2026-12-06): its own keys and phases.
export const midday2Key = (date: string) => `midday_pause2:${date}`;
export const MIDDAY2_PHASE = "midday2";
export const MIDDAY2_SKIPPED_PHASE = "midday2Skipped";
// Both pauses' records are read by the order gate before every entry, so both are served from the cache like the two flags.
export const isMiddayKey = (key: string) => key.startsWith("midday_pause:") || key.startsWith("midday_pause2:");
// Michael's `hold` has its own key, so the pause's own writes can never overwrite it.
export const middayHoldKey = (date: string) => `midday_hold:${date}`;
export const middayHold2Key = (date: string) => `midday_hold2:${date}`;
export type PauseNo = 1 | 2;

// The pause for one day. It is not the stop flag: it belongs to its day only, so it can never carry into the next day, and it
// does not touch the daily loss stop.
export interface MiddayPause {
  on: boolean;
  since: string | null; // when the pause started
  reason: string;
  resumedAt: string | null;
  resumedBy: string | null; // "deploy", "go" or "load afternoon"
  deployedAt?: string | null; // a new release started while paused
}

export function emptyPause(): MiddayPause {
  return { on: false, since: null, reason: "", resumedAt: null, resumedBy: null, deployedAt: null };
}

export async function readPause(store: Store, date: string, n: PauseNo = 1): Promise<MiddayPause | null> {
  return store.getControl<MiddayPause>(n === 1 ? middayKey(date) : midday2Key(date));
}
export const readPause2 = (store: Store, date: string) => readPause(store, date, 2);

// Writes the pause record with these fields changed (read, change, write).
export async function updatePause(store: Store, date: string, patch: Partial<MiddayPause>, n: PauseNo = 1): Promise<MiddayPause> {
  const now = (await readPause(store, date, n)) ?? emptyPause();
  const next = { ...emptyPause(), ...now, ...patch };
  await store.setControl(n === 1 ? middayKey(date) : midday2Key(date), next);
  return next;
}

// The entry block held in memory (entry 240): the gate's reason from a mid-day or afternoon close-out's time until its pause and flat mark are saved.
export const MIDDAY_NOT_FINISHED = "the mid-day close-out is due and not recorded as finished";

export async function readHold(store: Store, date: string, n: PauseNo = 1): Promise<boolean> {
  return Boolean((await store.getControl<{ on: boolean }>(n === 1 ? middayHoldKey(date) : middayHold2Key(date)))?.on);
}

export async function setHold(store: Store, date: string, at: string, n: PauseNo = 1): Promise<void> {
  await store.setControl(n === 1 ? middayHoldKey(date) : middayHold2Key(date), { on: true, at });
}

// The day's mid-day times, or null when the day has no mid-day cycle (not a trading day, or a session so short that 10:30 is
// already in the close-out's last minutes). Michael's ruling of 2026-11-09: an early-close day runs the cycle at 10:30 too. The
// last entry is the close minus 60 minutes (limits.ts), and the automatic resume ends at the earlier of 1:30 PM and the last entry.
// Since 2026-12-06 the pause is MIDDAY_PAUSE_1 (default 10:30, exactly the 120 minutes after the open used before). Design point 1 of
// 2026-12-06: a pause at or after the day's last entry does not run either (with the default 10:30 this changes no real session: a session
// would have to close between 10:35 and 11:30 AM Central).
export function middayTimes(day: Pick<DayRecord, "isTradingDay" | "openAt" | "closeAt">): { pauseAt: Date; resumeUntil: Date; lastEntryAt: Date } | null {
  if (!day.isTradingDay || !day.openAt || !day.closeAt) return null;
  const pauseAt = addMinutes(day.openAt, configured.first - REGULAR_OPEN_CENTRAL_MINUTES);
  if (pauseAt >= addMinutes(day.closeAt, -MIDDAY_NOT_AFTER_MINUTES_BEFORE_CLOSE)) return null;
  const lastEntryAt = addMinutes(day.closeAt, -MIN_MINUTES_BEFORE_CLOSE);
  if (pauseAt >= lastEntryAt) return null;
  const oneThirty = addMinutes(day.openAt, MIDDAY_RESUME_UNTIL_MINUTES_AFTER_OPEN);
  return { pauseAt, resumeUntil: oneThirty < lastEntryAt ? oneThirty : lastEntryAt, lastEntryAt };
}

// The second pause's time today, or null when there is none: the setting is "off", the day has no first pause, or the time is at or after
// the close minus MIDDAY_NOT_AFTER_MINUTES_BEFORE_CLOSE or at or after the last entry (an early-close day: no second pause), or not after
// the first pause (the settings forbid it; a second guard).
export function secondPauseAt(day: Pick<DayRecord, "isTradingDay" | "openAt" | "closeAt">): Date | null {
  if (configured.second === null) return null;
  const t = middayTimes(day);
  if (!t || !day.openAt || !day.closeAt) return null;
  const at = addMinutes(day.openAt, configured.second - REGULAR_OPEN_CENTRAL_MINUTES);
  if (at >= addMinutes(day.closeAt, -MIDDAY_NOT_AFTER_MINUTES_BEFORE_CLOSE) || at >= t.lastEntryAt || at <= t.pauseAt) return null;
  return at;
}

// Today has two pauses (the second is scheduled).
export const twoPauses = (day: Pick<DayRecord, "isTradingDay" | "openAt" | "closeAt"> | null | undefined): boolean => Boolean(day && secondPauseAt(day));

// How a pause is named in messages. Builder's reading, for Michael to confirm (2026-12-06): the first pause's messages keep their words
// exactly ("the mid-day pause", with its time where they named 10:30), and every message about the second pause says "second", so no
// message about the second pause can be read as the first.
export function pauseName(n: PauseNo): string {
  return n === 1 ? "the mid-day pause" : "the second mid-day pause";
}
export function closeoutName(n: PauseNo): string {
  return n === 1 ? "the mid-day close-out" : "the second mid-day close-out";
}

export function middayFlat(day: Pick<DayRecord, "phases">): boolean {
  return Boolean(day.phases[MIDDAY_PHASE]) && day.phases.middayFlat === "yes";
}
export function midday2Flat(day: Pick<DayRecord, "phases">): boolean {
  return Boolean(day.phases[MIDDAY2_PHASE]) && day.phases.midday2Flat === "yes";
}
export const pauseFlat = (day: Pick<DayRecord, "phases">, n: PauseNo): boolean => (n === 1 ? middayFlat(day) : midday2Flat(day));

// Which pause the commands and a start-up act on (pure). The pause that is on (the first, if both are: that can only be the pause after an
// afternoon load window, which is written on the first record); else the second, once it has started; else the first.
export function currentPause(p1: MiddayPause | null, p2: MiddayPause | null): { n: PauseNo; pause: MiddayPause | null } {
  if (p1?.on) return { n: 1, pause: p1 };
  if (p2?.on || p2?.since) return { n: 2, pause: p2 };
  return { n: 1, pause: p1 };
}

// Which pause a `hold` is for (design point 5 of 2026-12-06): the pause in progress if one is on, otherwise the next pause still to come
// today; null when none is left (trading has resumed after the last one). `secondPending`: today has a second pause that has not started
// and was not skipped.
export function holdTarget(p1: MiddayPause | null, p2: MiddayPause | null, secondPending: boolean): PauseNo | null {
  if (p1?.on) return 1;
  if (p2?.on) return 2;
  if (!p1?.since && !p1?.resumedAt) return 1;
  if (!p2?.since && secondPending) return 2;
  return null;
}

// Design point 4 of 2026-12-06: why the second pause does not run today, or null when it does. It runs only if a normal second session is
// trading at its time: the first pause ended by `go` or a deploy, and no afternoon load window was started today.
export function secondPauseSkipWhy(o: { p1: MiddayPause | null; afternoonStarted: boolean }): string | null {
  if (o.afternoonStarted) return "an afternoon load window was started today";
  if (!o.p1?.since) return "the first mid-day pause did not run";
  if (o.p1.on) return "trading was still paused from the first mid-day pause";
  if (!o.p1.resumedAt || (o.p1.resumedBy !== "go" && o.p1.resumedBy !== "deploy")) return "trading did not resume by `go` or a deploy after the first mid-day pause";
  return null;
}

// Round 2 of 2026-12-06 (G1-1): the second close-out is due or still running at `now`, read from the day record and the pause records alone,
// so `load afternoon` is refused meanwhile, as it is while the first close-out has not finished flat. The worker's midday2Due conditions:
// from the second pause's time until its close-out has finished flat (`midday2` written), unless it was recorded as not running
// (`midday2Skipped`), an afternoon load window was started (`afternoonStarted`), or it will not run (secondPauseSkipWhy). Builder's reading,
// for Michael to confirm: the worker's in-memory skip mark (kept if writing `midday2Skipped` failed) cannot be read here. In that rare case
// this reads the first pause's record again: it is still false while that record still gives the skip's reason, and becomes true (so
// `load afternoon` is refused, failing closed) only if the record changed since the skip, for example a `go` after the second pause's time
// ended a first pause that was still on at it.
export function secondCloseoutPending(day: Pick<DayRecord, "isTradingDay" | "openAt" | "closeAt" | "phases">, now: Date, p1: MiddayPause | null, p2: MiddayPause | null, afternoonStarted: boolean): boolean {
  const at = secondPauseAt(day);
  if (!at || now < at || day.phases[MIDDAY2_PHASE] || day.phases[MIDDAY2_SKIPPED_PHASE] || afternoonStarted) return false;
  if (p2?.since) return true;
  return secondPauseSkipWhy({ p1, afternoonStarted }) === null;
}

// What a start-up does about the pause. `deploy` is true when the start note saw a new release; `startedAfterPause` is true when
// this process started after the pause began (a start before it, such as an evening deploy, is not a mid-day deploy).
export type StartupAction = "none" | "resume" | "stay-plain-restart" | "stay-hold" | "stay-late" | "stay-stop" | "not-flat-yet";
export function startupAction(o: { pause: MiddayPause | null; hold: boolean; flat: boolean; deploy: boolean; now: Date; resumeUntil: Date | null; stop?: { on: boolean } | null; startedAfterPause: boolean }): StartupAction {
  if (!o.pause?.on || !o.resumeUntil || !o.startedAfterPause) return "none";
  if (!o.flat) return "not-flat-yet"; // the mid-day close-out carries on
  if (!o.deploy) return "stay-plain-restart";
  if (o.hold) return "stay-hold";
  // Builder's choice: with the stop flag on (Michael's `stop`, or the daily loss stop) a deploy does not end the pause either, as `go`
  // would refuse.
  if (o.stop?.on) return "stay-stop";
  if (o.now >= o.resumeUntil) return "stay-late";
  return "resume";
}

// Why `go` cannot end the pause now, or null when it can.
// How a resume is named in `status` and the daily summary.
export function resumedByText(by: string | null | undefined): string {
  if (by === "deploy") return "after a deploy";
  if (by === "load afternoon") return "by `load afternoon`";
  return "by `go`";
}

// Since 2026-12-06 it is asked about the current pause (currentPause, `n`): the first pause's texts are unchanged; the second's say "second".
export function goRefusal(o: { hasCycle: boolean; pause: MiddayPause | null; flat: boolean; stop: { on: boolean; reason: string } | null; n?: PauseNo }): string | null {
  const n = o.n ?? 1;
  if (!o.hasCycle) return "there is no mid-day cycle today";
  if (o.pause?.resumedAt && !o.pause.on) return n === 1 ? "trading has already resumed today" : "trading has already resumed after the second mid-day pause";
  if (!o.pause?.on) return "trading is not paused for the mid-day cycle";
  if (!o.flat) return `${closeoutName(n)} has not finished flat yet`;
  if (o.stop?.on) return o.stop.reason.startsWith("daily loss stop") ? "the daily loss stop is in force" : "the stop flag is on (send `resume` first if you want trading)";
  return null;
}

// Is today's loss still past the daily limit (the same look the `resume` reply makes)? Then a `resume` is stopped again within about
// 5 seconds, and there is no more trading today.
export function lossPast(day: Pick<DayRecord, "dayStartEquity" | "limits">, equity: number | null): boolean {
  return equity !== null && day.dayStartEquity !== null && day.dayStartEquity - equity >= day.limits.dailyLossStopUsd;
}

// What will really happen next when something other than the pause blocks trading (group 2 review, rounds 1 and 2): the stop flag, the
// daily loss stop, or no entries left today. Null when nothing else blocks it (the caller then says what `go` or a deploy would do).
// `lossPast`: the loss is still past the limit. `pauseAt`: given only before the pause has started (then `go` cannot be used yet).
// `n` (2026-12-06): which pause `pauseAt` is; the second's words say "second".
export function blockedNext(o: { stop: { on: boolean; reason: string } | null; now: Date; lastEntryAt: Date; lossPast?: boolean; pauseAt?: Date | null; n?: PauseNo }): string | null {
  const before = o.pauseAt && o.now < o.pauseAt ? centralClock(o.pauseAt) : null;
  const which = o.n === 2 ? "second mid-day pause" : "pause";
  const co = closeoutName(o.n ?? 1);
  if (o.stop?.on && o.stop.reason.startsWith("daily loss stop")) {
    if (o.lossPast) return "No more trading today (the daily loss stop is in force).";
    return before
      ? `The daily loss stop is on: send \`resume\` to trade again before the ${before} ${which}; after ${co}, \`go\` resumes trading.`
      : "The daily loss stop is in force, so trading stays paused for the rest of the day unless you send `resume` and then `go`.";
  }
  if (o.stop?.on) return before ? `The stop flag is on: send \`resume\` to trade again before the ${before} ${which}; after ${co}, \`go\` resumes trading.` : "The stop flag is on: send `resume`, then `go`.";
  if (o.now >= o.lastEntryAt) return `No entries are left today (last entry ${centralClock(o.lastEntryAt)}).`;
  return null;
}

// The deploy check (tools/midday-deploy.mjs): every reason a market-hours deploy must not go ahead, from facts read beforehand. Empty
// means it may go ahead. Pure, so it is tested without the network. Two routes; it may go ahead when either passes in full:
//  - the mid-day pause (Michael's ruling of 2026-11-09): today's mid-day close-out finished flat, after it and before 1:30 PM (later only
//    with --after-130), the pause on, before the close; since Michael's decision 5 of 2026-11-13, also his written yes for this deploy
//    (`michaelYes`), as on the own stop route (this route is always in market hours). His written approval of a mid-day fix counts as
//    that yes for the deploy of that fix;
//  - Michael's own stop (his rulings D of 2026-11-12, afternoon): the stop flag on from his `stop` or `flatten` (never the daily loss
//    stop), at any time of day; during market hours only with his explicit yes for this deploy (`michaelYes`, where and when he wrote
//    it), which is never inferred from `stop`, `flatten`, an earlier approval or a standing rule.
// Both routes need: Alpaca flat (no positions) with no open orders, the reviewed commit, and a clean checkout.
export interface DeployFacts {
  now: Date;
  day: Pick<DayRecord, "isTradingDay" | "openAt" | "closeAt" | "phases"> | null;
  pause: MiddayPause | null;
  // The second pause's record (2026-12-06), null or absent when it has none.
  pause2?: MiddayPause | null;
  stop?: { on: boolean; reason: string } | null;
  positions: number;
  openOrders: number;
  afterOneThirtyAllowed: boolean;
  // Michael's ruling D (2026-11-12): where and when Michael wrote his explicit yes for THIS deploy (set only after he has written it).
  michaelYes?: string | null;
  // Alpaca's own clock (the tool reads it): true while it says the market is open, null if it could not be read.
  alpacaOpen?: boolean | null;
  reviewedCommit: string | null;
  checkedOutCommit: string;
  // What `git status --porcelain` printed for the checkout (fly deploy ships the working files, so they must be exactly the commit).
  gitStatus: string;
}

// The shortest note accepted as the record of Michael's yes (where and when he wrote it).
export const MICHAEL_YES_MIN_CHARS = 10;

// During market hours on a trading day (the day's open to its close).
export function inMarketHours(day: DeployFacts["day"], now: Date): boolean {
  return Boolean(day?.isTradingDay && day.openAt && day.closeAt && now >= day.openAt && now < day.closeAt);
}

function pauseRouteRefusals(f: DeployFacts): string[] {
  const out: string[] = [];
  const times = f.day ? middayTimes(f.day) : null;
  if (!f.day || !times) out.push("today has no mid-day cycle");
  else {
    if (!middayFlat(f.day)) out.push("the mid-day close-out has not finished flat (day phase `midday` with `middayFlat: yes`)");
    // Since 2026-12-06 the first pause's time is a setting the deploy tool does not read: its stored start is used when there is one (as
    // for the second pause), else the default time (the words unchanged).
    const startedAt = f.pause?.since && !Number.isNaN(Date.parse(f.pause.since)) ? new Date(f.pause.since) : times.pauseAt;
    if (f.now < startedAt) out.push("it is before the mid-day close-out");
    if (f.now >= times.resumeUntil && !f.afterOneThirtyAllowed) out.push(`it is ${centralClock(times.resumeUntil)} or later (pass --after-130 only if Michael asked)`);
    if (f.day.closeAt && f.now >= f.day.closeAt) out.push("the market is closed: use a normal deploy");
  }
  if (!f.pause?.on) out.push("the mid-day pause is not on");
  // Michael's decision 5 of 2026-11-13: in market hours this route also needs his written yes for this deploy.
  if (mayBeMarketHours(f) && !hasMichaelYes(f)) out.push(MICHAEL_YES_REFUSAL);
  return out;
}

// The mid-day pause route at the second pause (design point 6 of 2026-12-06): the second close-out finished flat (day phase `midday2` with
// `midday2Flat: yes`), the second pause on, after it started (its stored start, so the tool needs no setting) and before 1:30 PM (later only
// with --after-130), before the close, and Michael's written yes in market hours, as at the first pause.
function pause2RouteRefusals(f: DeployFacts): string[] {
  const out: string[] = [];
  const times = f.day ? middayTimes(f.day) : null;
  if (!f.day || !times) out.push("today has no mid-day cycle");
  else {
    if (!midday2Flat(f.day)) out.push("the second mid-day close-out has not finished flat (day phase `midday2` with `midday2Flat: yes`)");
    // Round 2 of 2026-12-06 (G1-4): a stored start that is not a readable time fails closed (a comparison with an unreadable time is false,
    // which would have let the check pass).
    const since2 = f.pause2?.since ? Date.parse(f.pause2.since) : Number.NaN;
    if (f.pause2?.since && Number.isNaN(since2)) out.push("the second mid-day pause's stored start is not a readable time");
    else if (Number.isNaN(since2) || f.now.getTime() < since2) out.push("it is before the second mid-day close-out");
    if (f.now >= times.resumeUntil && !f.afterOneThirtyAllowed) out.push(`it is ${centralClock(times.resumeUntil)} or later (pass --after-130 only if Michael asked)`);
    if (f.day.closeAt && f.now >= f.day.closeAt) out.push("the market is closed: use a normal deploy");
  }
  if (!f.pause2?.on) out.push("the second mid-day pause is not on");
  if (mayBeMarketHours(f) && !hasMichaelYes(f)) out.push(MICHAEL_YES_REFUSAL);
  return out;
}

// Michael's rulings D of 2026-11-12 and 5 of 2026-11-13: the record of his written yes (where and when he wrote it) for this deploy.
const hasMichaelYes = (f: DeployFacts): boolean => (f.michaelYes ?? "").trim().length >= MICHAEL_YES_MIN_CHARS;
const MICHAEL_YES_REFUSAL = "it is or may be market hours: --michael-yes \"<where and when Michael wrote his yes for this deploy>\" is required, only after he has written it";

// Group 1, round 1 of the night release: fail closed. The yes is required in market hours by the day record, while Alpaca's clock says
// open, and whenever it cannot be told (no day record, a trading day without its open and close times, or Alpaca's clock unread).
function mayBeMarketHours(f: DeployFacts): boolean {
  if (f.alpacaOpen === true || f.alpacaOpen === null) return true;
  if (!f.day) return true;
  if (!f.day.isTradingDay) return false;
  if (!f.day.openAt || !f.day.closeAt) return true;
  return inMarketHours(f.day, f.now);
}

function stopRouteRefusals(f: DeployFacts): string[] {
  const out: string[] = [];
  if (!f.stop?.on) out.push("the stop flag is not on");
  else if (f.stop.reason.startsWith("daily loss stop")) out.push("the stop flag is the daily loss stop, not Michael's own `stop` or `flatten`");
  if (mayBeMarketHours(f) && !hasMichaelYes(f)) out.push(MICHAEL_YES_REFUSAL);
  return out;
}

export function deployRefusals(f: DeployFacts): string[] {
  const common: string[] = [];
  if (f.positions !== 0) common.push(`Alpaca shows ${f.positions} position(s)`);
  if (f.openOrders !== 0) common.push(`Alpaca shows ${f.openOrders} open order(s)`);
  if (!f.reviewedCommit) common.push("--reviewed <commit> is required (the commit that passed group 1)");
  else if (!f.checkedOutCommit.startsWith(f.reviewedCommit) || f.reviewedCommit.length < 7) common.push(`the checkout is ${f.checkedOutCommit.slice(0, 7)}, not the reviewed commit ${f.reviewedCommit}`);
  if (f.gitStatus.trim() !== "") common.push("the checkout has changed or untracked files (git status is not clean), and fly deploy would ship them");
  const viaPause = pauseRouteRefusals(f);
  const viaPause2 = pause2RouteRefusals(f);
  const viaStop = stopRouteRefusals(f);
  if (viaPause.length === 0 || viaPause2.length === 0 || viaStop.length === 0) return common;
  // The refusals shown for the mid-day pause route are those of the pause the day is at: the second once it has started, else the first
  // (the first's words unchanged).
  const pauseLines = f.pause2?.since ? viaPause2.map((r) => `mid-day pause route (second pause): ${r}`) : viaPause.map((r) => `mid-day pause route: ${r}`);
  return [...common, ...pauseLines, ...viaStop.map((r) => `own stop route: ${r}`)];
}

// Round 2 of 2026-12-06 (G2-3b): what comes next when a mid-day line is written at or after the end of the automatic resume and nothing
// else blocks trading (`until`: that end; `last`: the last entry, later than now, or blockedNext would have said no entries are left).
export function lateResumeLine(until: string, last: string): string {
  return `It is ${until} or later, so a deploy no longer resumes trading on its own: send \`go\` to trade until ${last} (the last entry).`;
}

// Which route a deploy that passed went by (for the tool's output).
export function deployRoute(f: DeployFacts): "mid-day pause" | "second mid-day pause" | "own stop" | null {
  if (pauseRouteRefusals(f).length === 0) return "mid-day pause";
  if (pause2RouteRefusals(f).length === 0) return "second mid-day pause";
  if (stopRouteRefusals(f).length === 0) return "own stop";
  return null;
}
