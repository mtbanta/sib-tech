// ALPACA STALLS (Michael's item 1 of 2026-12-14, after the 12:30 review, word for word: "A run-log row for Alpaca stalls like the 11:34 one:
// start, length, decisions delayed and signals refused as stale. Records only, bounded, group 2."). Records only: nothing here changes what
// the worker does, sends or refuses. Paper trading only; research input for a human decision, never an instruction to act.
//
// A stall runs from the last good read of the account view before a failed refresh (the failure behind the 11:34 alert "I could not refresh
// my view of the account") to the next good read. Its row (`alpaca_stall`, a warn row, so the run log stores it) is written
// STALL_ROW_DELAY_MS after the stall ends, so that entry decisions held up by it and answered just after it are counted:
//  - startAt: the last good view read before the first failure (the first failure's time when no good read was seen in the last
//    STALL_DECISION_WINDOW_MS); endAt: the next good read; lengthMs; firstFailureAt; failures (failed refreshes in it); error (the first
//    failure's message, at most 120 characters);
//  - decisions: entry decisions whose wait overlapped the stall (asked by its end, answered after its start) and answered by the time the row
//    is written; delayed: those whose answer took more than STALL_DELAYED_MS (a normal decision takes well under it: median 77 ms, at most
//    about 480 ms outside the stall, in the 12:30 review of 2026-12-14); longestMs; staleRefused: those refused because the signal waited
//    more than 5 s in the queue.
// A stall still open when a failure comes on another trading date is written at once with endAt null (it never ended that day).
// Bounds: at most STALL_ROWS_A_DAY rows a trading date (the last one says so: further stalls that date are not recorded); at most
// STALL_DECISIONS_KEPT decisions kept in memory, and only those asked in the last STALL_DECISION_WINDOW_MS.
export const STALL_ROW_DELAY_MS = 30_000;
export const STALL_DELAYED_MS = 1_000;
export const STALL_ROWS_A_DAY = 20;
export const STALL_DECISIONS_KEPT = 5_000;
export const STALL_DECISION_WINDOW_MS = 10 * 60_000;
// The gate's refusal of a signal that waited too long in its queue (gate.ts: "the signal waited more than 5 seconds in the queue, so it is
// stale").
export const STALE_SIGNAL = /^the signal waited more than /;

interface Stall {
  date: string;
  startMs: number;
  firstFailMs: number;
  failures: number;
  error: string;
  endMs: number | null;
}

export type StallRow = {
  date: string;
  startAt: string;
  endAt: string | null;
  lengthMs: number | null;
  firstFailureAt: string;
  failures: number;
  error: string;
  decisions: number;
  delayed: number;
  longestMs: number | null;
  staleRefused: number;
  lastRowToday?: true;
};

export class StallLog {
  private lastOkMs: number | null = null;
  private open: Stall | null = null;
  private done: Stall[] = [];
  private decisions: Array<{ askedMs: number; ms: number; stale: boolean }> = [];
  private rows = { date: "", count: 0 };

  // A good read of the account view: ends an open stall.
  viewOk(nowMs: number): void {
    this.lastOkMs = nowMs;
    if (this.open) {
      this.done.push({ ...this.open, endMs: nowMs });
      this.open = null;
    }
  }

  // A failed refresh of the account view on trading date `date`: starts a stall, or adds to the open one.
  viewFailed(date: string, nowMs: number, error: string): void {
    if (this.open && this.open.date !== date) {
      this.done.push({ ...this.open, endMs: null });
      this.open = null;
    }
    if (this.open) {
      this.open.failures++;
      return;
    }
    const recent = this.lastOkMs !== null && nowMs - this.lastOkMs >= 0 && nowMs - this.lastOkMs <= STALL_DECISION_WINDOW_MS;
    this.open = { date, startMs: recent ? this.lastOkMs! : nowMs, firstFailMs: nowMs, failures: 1, error: String(error).slice(0, 120), endMs: null };
  }

  // One entry decision: asked at `askedMs`, answered `ms` later; `stale` when refused as a stale signal.
  decision(askedMs: number, ms: number, stale: boolean): void {
    this.decisions.push({ askedMs, ms, stale });
    const from = askedMs + ms - STALL_DECISION_WINDOW_MS;
    let cut = 0;
    while (cut < this.decisions.length && this.decisions[cut]!.askedMs < from) cut++;
    if (this.decisions.length - cut > STALL_DECISIONS_KEPT) cut = this.decisions.length - STALL_DECISIONS_KEPT;
    if (cut > 0) this.decisions = this.decisions.slice(cut);
  }

  // The rows due by `nowMs` (each finished stall STALL_ROW_DELAY_MS after its end; one that never ended, at once), within the day's bound.
  take(nowMs: number): StallRow[] {
    const out: StallRow[] = [];
    const keep: Stall[] = [];
    for (const s of this.done) {
      if (s.endMs !== null && nowMs < s.endMs + STALL_ROW_DELAY_MS) {
        keep.push(s);
        continue;
      }
      if (this.rows.date !== s.date) this.rows = { date: s.date, count: 0 };
      if (this.rows.count >= STALL_ROWS_A_DAY) continue;
      this.rows.count++;
      const end = s.endMs ?? Infinity;
      const hit = this.decisions.filter((d) => d.askedMs <= end && d.askedMs + d.ms >= s.startMs);
      out.push({
        date: s.date,
        startAt: new Date(s.startMs).toISOString(),
        endAt: s.endMs === null ? null : new Date(s.endMs).toISOString(),
        lengthMs: s.endMs === null ? null : s.endMs - s.startMs,
        firstFailureAt: new Date(s.firstFailMs).toISOString(),
        failures: s.failures,
        error: s.error,
        decisions: hit.length,
        delayed: hit.filter((d) => d.ms > STALL_DELAYED_MS).length,
        longestMs: hit.length ? Math.max(...hit.map((d) => d.ms)) : null,
        staleRefused: hit.filter((d) => d.stale).length,
        ...(this.rows.count === STALL_ROWS_A_DAY ? { lastRowToday: true as const } : {}),
      });
    }
    this.done = keep;
    return out;
  }
}
