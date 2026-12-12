// Michael's instructions of Saturday 2026-12-12 (the C2 log): the not-flat check outside market hours failed all Saturday afternoon (Alpaca
// 503, then timeouts), was tried again on every pass and posted every 30 minutes. This small class decides, outside market hours only, when
// the check is tried again after a failure and which alerts about the FAILURE are posted. It makes no request and posts nothing itself; the
// worker asks `due` before a try and passes each outcome to `failed` or `succeeded`, which return the alerts to post. The alert that the
// account is not flat (positions held outside the session) is not here and is unchanged (Michael, 2026-12-12).
//
// Retries (item 1, the standing rule of 2026-11-13: a limit and a backoff): after consecutive failures the next try waits 5 s, 30 s, 2 min,
// 10 min, then 30 min for as long as failures continue; a success starts over. So a long outage costs at most 2 tries an hour (the limit is
// the rate). On a trading day (Michael's answer of 2026-12-12, "All outside hours"), a try is made at 60 minutes before Armed (65 minutes
// before the open; Armed is 5 minutes before it) and from then until the open the wait is at most 5 minutes, so the check runs before
// Armed. Each try is one positions read, which the trading client itself tries at most 3 times (10 s timeout each, waits 0.5 s and 1 s).
//
// Alerts about the failure (items 2 and 3, and Michael's answer "Same as no-session days" for trading days outside market hours): one when
// failures start, one when they clear, at most one reminder every 6 hours in between; and on a trading day, if the check is still failing at
// 60 minutes before Armed, one alert saying so (once a day). Market hours are unchanged: the worker does not use this class in the session
// and calls `reset` there, silently.

export const NOT_FLAT_RETRY_WAITS_MS: readonly number[] = [5_000, 30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000];
export const NOT_FLAT_REMINDER_MS = 6 * 60 * 60_000;
// 60 minutes before Armed, which is 5 minutes before the open.
export const NOT_FLAT_PREARM_CHECK_BEFORE_OPEN_MS = 65 * 60_000;
export const NOT_FLAT_PREARM_MAX_WAIT_MS = 5 * 60_000;

export interface NotFlatAlert {
  text: string;
  mention: boolean;
}

// The trading day still before its open, when there is one (null on a day with no session, or after the close).
export interface BeforeOpen {
  tradeDate: string; // e.g. "2026-12-14"
  dayLabel: string; // e.g. "Monday 2026-12-14"
  openAtMs: number;
}

const CT = "America/Chicago";
// "Saturday 1:10 PM CT", for messages that may cover more than one day.
export function centralDayClock(ms: number): string {
  const d = new Date(ms);
  const day = new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "long" }).format(d);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: CT, hour: "numeric", minute: "2-digit" }).format(d);
  return `${day} ${time} CT`;
}

const short = (s: string): string => s.replace(/\s+/g, " ").slice(0, 100);

export class NotFlatWatch {
  private failures = 0;
  private firstFailAt = 0;
  private lastTryAt = 0;
  private nextAt = 0;
  private lastAlertAt = 0;
  private preArmAlertDate: string | null = null;

  // The number of failed tries in a row (0 when the last try worked), for logging and tests.
  get failedTries(): number {
    return this.failures;
  }

  // When the next try may go ahead, given what the day is (0 when it may now).
  dueAt(beforeOpen: BeforeOpen | null): number {
    if (this.failures === 0) return 0;
    let at = this.nextAt;
    if (beforeOpen) {
      const checkpoint = beforeOpen.openAtMs - NOT_FLAT_PREARM_CHECK_BEFORE_OPEN_MS;
      if (this.lastTryAt < checkpoint) at = Math.min(at, checkpoint); // a try at 60 minutes before Armed
      else at = Math.min(at, this.lastTryAt + NOT_FLAT_PREARM_MAX_WAIT_MS); // then at least every 5 minutes until the open
    }
    return at;
  }

  // True when a try may go ahead now.
  due(nowMs: number, beforeOpen: BeforeOpen | null): boolean {
    return nowMs >= this.dueAt(beforeOpen);
  }

  // A try failed at `nowMs`: schedule the next one and return the alerts to post (often none).
  failed(nowMs: number, error: string, beforeOpen: BeforeOpen | null): NotFlatAlert[] {
    const out: NotFlatAlert[] = [];
    const first = this.failures === 0;
    if (first) this.firstFailAt = nowMs;
    this.failures += 1;
    this.lastTryAt = nowMs;
    const wait = NOT_FLAT_RETRY_WAITS_MS[Math.min(this.failures - 1, NOT_FLAT_RETRY_WAITS_MS.length - 1)]!;
    this.nextAt = nowMs + wait;
    const since = centralDayClock(this.firstFailAt);
    if (first) {
      this.lastAlertAt = nowMs;
      out.push({
        mention: false,
        text: `The not-flat check outside market hours failed (${short(error)}). I try again after 5 s, 30 s, 2 min and 10 min, then every 30 minutes while it keeps failing; on a trading day also at 60 minutes before Armed and then at least every 5 minutes until the open. I will post when it works again before the next open, and at most once every 6 hours while it lasts; from the open the in-session checks take over and nothing more is posted about this failure. Paper trading only.`,
      });
    }
    if (beforeOpen) {
      const checkpoint = beforeOpen.openAtMs - NOT_FLAT_PREARM_CHECK_BEFORE_OPEN_MS;
      if (nowMs >= checkpoint && nowMs < beforeOpen.openAtMs && this.firstFailAt < checkpoint && this.preArmAlertDate !== beforeOpen.tradeDate) {
        this.preArmAlertDate = beforeOpen.tradeDate;
        this.lastAlertAt = nowMs;
        const armedAt = centralDayClock(beforeOpen.openAtMs - 5 * 60_000).replace(/^\S+ /, "");
        out.push({
          mention: true,
          text: `**Michael: the not-flat check is still failing 60 minutes before Armed for ${beforeOpen.dayLabel}** (failing since ${since}, ${this.failures} failed tries, last: ${short(error)}). I cannot confirm from here that the account is flat. I keep trying at least every 5 minutes until the open; from the open the in-session checks take over. Arming at ${armedAt} also needs Alpaca: if it does not answer, the day is not armed and no entry is sent until arming works. Paper trading only.`,
        });
        return out;
      }
    }
    if (!first && nowMs - this.lastAlertAt >= NOT_FLAT_REMINDER_MS) {
      this.lastAlertAt = nowMs;
      out.push({
        mention: false,
        text: `The not-flat check outside market hours is still failing (since ${since}, ${this.failures} failed tries, last: ${short(error)}). I keep trying every 30 minutes and will post when it works again before the next open; from the open the in-session checks take over. Paper trading only.`,
      });
    }
    return out;
  }

  // A try worked: start over, and say so if failures had been reported.
  succeeded(nowMs: number): NotFlatAlert[] {
    if (this.failures === 0) return [];
    const text = `The not-flat check outside market hours works again: the try at ${centralDayClock(nowMs)} worked (failing since ${centralDayClock(this.firstFailAt)}, ${this.failures} failed ${this.failures === 1 ? "try" : "tries"}). Paper trading only.`;
    this.reset();
    return [{ mention: false, text }];
  }

  // Forget the failure streak without posting (the session has started; the in-session checks take over).
  reset(): void {
    this.failures = 0;
    this.firstFailAt = 0;
    this.lastTryAt = 0;
    this.nextAt = 0;
    this.lastAlertAt = 0;
  }
}
