// ALPACA STALLS (Michael's item 1 of 2026-12-14, after the 12:30 review, word for word: "A run-log row for Alpaca stalls like the 11:34 one:
// start, length, decisions delayed and signals refused as stale. Records only, bounded, group 2."). Records only: nothing here changes what
// the worker does, sends or refuses. Paper trading only; research input for a human decision, never an instruction to act.
//
// A stall is seen through the worker's own refresh of its view in its pass (the account and positions read from Alpaca, and every 30 s the
// settings and clock reads made in the same refresh; the failure behind the 11:34 alert "I could not refresh my view of the account"): it
// runs from the worker's last good account-and-positions read before a failed refresh to the worker's next good account-and-positions read.
// What the timings mean (group 2 rounds 2 and 3 of 2026-12-14; words only, so nothing outside this record changes):
//  - A refresh fails only after the Alpaca client's own tries: up to 3 tries a read, each with a 10 s time limit, 0.5 s and then 1 s apart
//    (a refusal that is not retried, a 4xx answer other than 429, fails at once; a 429 is retried like a 5xx or a network error). So when
//    every try times out the failure is noted about 31.5 s after that refresh began, and the pass waits at least that long.
//  - A stall that the client's tries ride through (answered on a second or third try: 10.5 s or 21.5 s of waiting a read when the earlier
//    tries timed out, plus the answering try's own time, up to about 31.5 s if the third answer comes just inside its limit) leaves no
//    alpaca_stall row: no refresh failed. Such a stall can still hold decisions up for 20 s or more. Since Michael's item 3 of 2026-12-14
//    (evening; "The short-stall hook, records only") each read whose tries rode through it leaves an `alpaca_stall_ridden` row instead,
//    when RIDDEN_STALL_MS (20 s) or more passed from that read's first try's start to its answer; see RiddenLog below.
//  - endAt is the worker's next good read, which can come well after Alpaca answers again: other reads of the same view (the gate's
//    re-read before an entry, the carried-position scan) are not seen here, and when one of them finds Alpaca answering first the worker
//    skips its own read while the view is fresh (and while the request budget has no room). Its next own read comes one refresh interval
//    after that other read, rounded up to the worker's 5 s pass: up to about 15 s later with the order stream live (14.5 s in group 2's
//    round 3 probe) and about 10 s without it (9.5 s). Those figures hold while each pass finishes within its 5 s: a pass held up by other
//    work it waits on (for example a Discord rate limit while it posts the trade digest) delays endAt by as long. A try already in flight
//    when Alpaca recovers can also run to its own 10 s limit before the next try. lengthMs and decisions include that tail.
//  - A stall opened by a failed settings or clock read ends at the next good account-and-positions read, although settings and clock are
//    due again only 30 s after the pass whose reads failed began (not 30 s after the failure was noted, which comes after the client's
//    tries).
// Its row (`alpaca_stall`, a warn row, so the run log stores it) is written STALL_ROW_DELAY_MS after the stall ends, so that entry decisions
// held up by it and answered just after it are counted:
//  - startAt: the worker's last good account-and-positions read before the first failure (the first failure's time when none was seen in
//    the last STALL_RECENT_OK_MS); endAt: the worker's next good one (see above); lengthMs; firstFailureAt (when the worker's failed refresh
//    was noted, after the client's tries; see above); failures (the worker's own failed refreshes in it, not the gate's or the scan's);
//    error (the first failure's message, at most 120 characters);
//  - decisions: entry decisions whose wait overlapped the stall (asked by its end, answered after its start) and answered by the time the row
//    is written, counted as they are answered (exact, not from a kept list); delayed: those whose answer took more than STALL_DELAYED_MS (a
//    normal decision takes well under it: per-minute decision medians of 24 to 197 ms, at most 479.5 ms outside the stall, in the 12:30
//    review of 2026-12-14); longestMs; staleRefused: those refused because the signal waited more than 5 s in the queue. A decision whose
//    wait spans two stalls back to back is counted in both rows (each row is true on its own; a day's rows are not to be added up).
// A stall still open when the date changes (a refresh on another trading date) is written at once with endAt null. At the close (the
// worker's pass after the session's end) a stall still open is written with endAt null and openAtClose true, and every row still in its
// STALL_ROW_DELAY_MS wait is written at once, so a deploy after the close loses none. A restart loses what is in memory: a stall still
// open and a row still in its wait (a restart in a session happens only under the two mid-day deploy exceptions).
// Bounds: at most STALL_ROWS_A_DAY rows a trading date (the last one says so: further stalls that date are not recorded); the decisions
// answered since the worker's last good refresh, that day, are kept (to be counted into a stall that opens next), the latest
// STALL_DECISIONS_KEPT of them; a stall says decisionsPartial true only when a dropped one was answered at or after its start; the kept ones
// are cleared at every good refresh, at the close and on a new trading date; each open or waiting stall keeps only its counts.
export const STALL_ROW_DELAY_MS = 30_000;
export const STALL_DELAYED_MS = 1_000;
export const STALL_ROWS_A_DAY = 20;
export const STALL_DECISIONS_KEPT = 5_000;
export const STALL_RECENT_OK_MS = 10 * 60_000;
// The gate's refusal of a signal that waited too long in its queue (gate.ts: "the signal waited more than 5 seconds in the queue, so it is
// stale").
export const STALE_SIGNAL = /^the signal waited more than /;

interface Counts {
  decisions: number;
  delayed: number;
  longestMs: number | null;
  staleRefused: number;
  partial: boolean;
}

interface Stall extends Counts {
  date: string;
  startMs: number;
  firstFailMs: number;
  failures: number;
  error: string;
  endMs: number | null;
  openAtClose: boolean;
  dueNow: boolean;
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
  decisionsPartial?: true;
  openAtClose?: true;
  lastRowToday?: true;
};

type Decision = { askedMs: number; ms: number; stale: boolean };

function count(s: Counts, d: Decision): void {
  s.decisions++;
  if (d.ms > STALL_DELAYED_MS) s.delayed++;
  s.longestMs = s.longestMs === null ? d.ms : Math.max(s.longestMs, d.ms);
  if (d.stale) s.staleRefused++;
}

export class StallLog {
  private lastOkMs: number | null = null;
  private open: Stall | null = null;
  private done: Stall[] = [];
  // Decisions answered since the last good refresh (a stall that opens next counts those answered after its start).
  private sinceOk: Decision[] = [];
  private sinceOkDate = "";
  // The latest answer time among decisions dropped from sinceOk (the oldest go first), or null.
  private droppedAnswerMs: number | null = null;
  private rows = { date: "", count: 0 };

  // A good refresh of the view on trading date `date`: ends an open stall (one from another date never ended: endAt null).
  viewOk(date: string, nowMs: number): void {
    if (this.open) {
      this.done.push({ ...this.open, endMs: this.open.date === date ? nowMs : null });
      this.open = null;
    }
    this.lastOkMs = nowMs;
    this.clearKept(date);
  }

  private clearKept(date: string): void {
    this.sinceOk = [];
    this.sinceOkDate = date;
    this.droppedAnswerMs = null;
  }

  // A failed refresh of the view on trading date `date`: starts a stall, or adds to the open one.
  viewFailed(date: string, nowMs: number, error: string): void {
    if (this.open && this.open.date !== date) {
      this.done.push({ ...this.open, endMs: null });
      this.open = null;
    }
    if (this.open) {
      this.open.failures++;
      return;
    }
    const recent = this.lastOkMs !== null && nowMs - this.lastOkMs >= 0 && nowMs - this.lastOkMs <= STALL_RECENT_OK_MS;
    const startMs = recent ? this.lastOkMs! : nowMs;
    if (this.sinceOkDate !== date) this.clearKept(date); // decisions kept from another trading date never count into this one
    const partial = this.droppedAnswerMs !== null && this.droppedAnswerMs >= startMs;
    const s: Stall = { date, startMs, firstFailMs: nowMs, failures: 1, error: String(error).slice(0, 120), endMs: null, openAtClose: false, dueNow: false, decisions: 0, delayed: 0, longestMs: null, staleRefused: 0, partial };
    for (const d of this.sinceOk) if (d.askedMs + d.ms >= startMs) count(s, d);
    this.open = s;
  }

  // One entry decision: asked at `askedMs`, answered `ms` later; `stale` when refused as a stale signal. Counted into every stall, open or
  // waiting for its row, whose span it overlaps.
  decision(askedMs: number, ms: number, stale: boolean): void {
    const d: Decision = { askedMs, ms, stale };
    if (this.open && askedMs + ms >= this.open.startMs) count(this.open, d);
    for (const s of this.done) if (s.endMs !== null && askedMs <= s.endMs && askedMs + ms >= s.startMs) count(s, d);
    this.sinceOk.push(d);
    if (this.sinceOk.length > STALL_DECISIONS_KEPT) {
      const old = this.sinceOk.shift()!;
      this.droppedAnswerMs = Math.max(this.droppedAnswerMs ?? -Infinity, old.askedMs + old.ms);
    }
  }

  // The session is over (the worker's pass after the close, on trading date `date`): a stall still open is written with endAt null and
  // openAtClose true, and every row still waiting is written at the next take, without the wait.
  atClose(date: string): void {
    if (this.open && this.open.date === date) {
      this.done.push({ ...this.open, endMs: null, openAtClose: true });
      this.open = null;
    }
    for (const s of this.done) s.dueNow = true;
    this.clearKept(date);
  }

  // The rows due by `nowMs` (each finished stall STALL_ROW_DELAY_MS after its end; one that never ended or was cut by the close, at once),
  // within the day's bound.
  take(nowMs: number): StallRow[] {
    const out: StallRow[] = [];
    const keep: Stall[] = [];
    for (const s of this.done) {
      if (!s.dueNow && s.endMs !== null && nowMs < s.endMs + STALL_ROW_DELAY_MS) {
        keep.push(s);
        continue;
      }
      if (this.rows.date !== s.date) this.rows = { date: s.date, count: 0 };
      if (this.rows.count >= STALL_ROWS_A_DAY) continue;
      this.rows.count++;
      out.push({
        date: s.date,
        startAt: new Date(s.startMs).toISOString(),
        endAt: s.endMs === null ? null : new Date(s.endMs).toISOString(),
        lengthMs: s.endMs === null ? null : s.endMs - s.startMs,
        firstFailureAt: new Date(s.firstFailMs).toISOString(),
        failures: s.failures,
        error: s.error,
        decisions: s.decisions,
        delayed: s.delayed,
        longestMs: s.longestMs,
        staleRefused: s.staleRefused,
        ...(s.partial ? { decisionsPartial: true as const } : {}),
        ...(s.openAtClose ? { openAtClose: true as const } : {}),
        ...(this.rows.count === STALL_ROWS_A_DAY ? { lastRowToday: true as const } : {}),
      });
    }
    this.done = keep;
    return out;
  }
}

// RIDDEN STALLS (Michael's item 3 of 2026-12-14, evening, word for word: "The short-stall hook, records only: a row when the Alpaca client's
// own retries ride through a stall of about 20 s or more."). Records only: nothing here changes what the worker or the client does, sends,
// waits or refuses. Paper trading only; research input for a human decision, never an instruction to act.
//  - What is seen: every read the worker's Alpaca client makes through its retrying `read()` (any caller: the view refresh, the gate's
//    re-read before an entry, the order sync, the rest) that is answered on its second or third try, RIDDEN_STALL_MS (20 s) or
//    more after its first try began (alpaca-trading.ts, RiddenStall). Not seen: a read answered on its first try, however slow (one try is
//    at most 10 s); a read that fails after its tries (it throws; the worker's own refresh then leaves an alpaca_stall row as above, other
//    callers none); a read in a try whose client retries are limited and had no room for a retry (it fails after one try); writes (an
//    order send's own 429 waits included); and the cancel loops, which retry in their own code. A lookup an order send makes through
//    `read()` after an unclear answer is a read like any other.
//  - Its row (`alpaca_stall_ridden`, a warn row, so the run log stores it; a name of its own so the alpaca_stall rows, their fields and
//    their count stay as they were): date (the market's calendar date, New York, at answeredAt); path (the read's path, no query); startAt
//    (just before its first try was sent); answeredAt (once the answering try's body was read and parsed); lengthMs (the difference: the
//    failed tries, the client's waits between them, 0.5 s then 1 s, and the answering try); tries (2 or 3); failed (each failed try's
//    answer in order: its HTTP status, 0 for a request the client refused to send, or "network"). One stall can leave several rows, one
//    for each read that rode through it (a day's rows are not one row a stall).
//  - When written: kept in memory and written at the close (the same passes, in the 10 minutes after the market's close, that write the
//    alpaca_stall rows still waiting), and at once when the date changes (the worker's first pass on another date writes every row of an
//    earlier date). A row kept after the close's passes (a read in the evening) is written by the first pass on the next date. Since
//    Michael's decision 5 of 2026-12-15 (evening; "write the overnight stall row at the open too"; records only), a row of the trading
//    date answered before the open (a read overnight or in the morning, after midnight New York) is also written at the open: the worker's
//    first pass at or after the day's open time writes every kept row answered before that time (takeAnsweredBefore), once a date, whether
//    or not the day's limits were approved, so the 10:30 and 12:30 reviews can see it. Rows answered from the open on still wait for the
//    close. Each row is written once: a row taken at the open is no longer kept. A restart loses what is in memory, as for alpaca_stall.
//    Never written from inside the read itself: the client only hands the row over.
//  - Bounds: at most RIDDEN_ROWS_A_DAY rows a date, its own count, apart from the alpaca_stall rows' (the last one says so: further ones
//    that date are not recorded).
export const RIDDEN_ROWS_A_DAY = 20;

export type RiddenRow = {
  date: string;
  path: string;
  startAt: string;
  answeredAt: string;
  lengthMs: number;
  tries: number;
  failed: (number | "network")[];
  lastRowToday?: true;
};

export class RiddenLog {
  private held: RiddenRow[] = [];
  private counted = { date: "", count: 0 };

  // One read the client's tries rode through, answered on date `date` (kept in memory; at most RIDDEN_ROWS_A_DAY a date).
  add(date: string, info: { path: string; startedAt: number; answeredAt: number; lengthMs: number; tries: number; failed: (number | "network")[] }): void {
    if (this.counted.date !== date) this.counted = { date, count: 0 };
    if (this.counted.count >= RIDDEN_ROWS_A_DAY) return;
    this.counted.count++;
    this.held.push({
      date,
      path: String(info.path),
      startAt: new Date(info.startedAt).toISOString(),
      answeredAt: new Date(info.answeredAt).toISOString(),
      lengthMs: info.lengthMs,
      tries: info.tries,
      failed: [...info.failed],
      ...(this.counted.count === RIDDEN_ROWS_A_DAY ? { lastRowToday: true as const } : {}),
    });
  }

  // The rows to write now, on date `date`: every row of another date (the date changed); with `closed` (the passes after the close), every
  // row. The rest stay kept.
  take(date: string, closed: boolean): RiddenRow[] {
    if (this.held.length === 0) return [];
    const out = closed ? this.held : this.held.filter((r) => r.date !== date);
    this.held = closed ? [] : this.held.filter((r) => r.date === date);
    return out;
  }

  // Michael's decision 5 of 2026-12-15, evening (records only): the rows to write at the open, every kept row answered before `ms` (the
  // day's open time). They are no longer kept; the rest stay kept for the close.
  takeAnsweredBefore(ms: number): RiddenRow[] {
    if (this.held.length === 0) return [];
    const before = (r: RiddenRow) => Date.parse(r.answeredAt) < ms;
    const out = this.held.filter(before);
    this.held = this.held.filter((r) => !before(r));
    return out;
  }
}
