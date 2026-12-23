// THE AFTER-OPEN LIST, LIVE (piece 3 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 3 and 4; Michael's answers of
// 2026-12-13). Paper trading only. Research input for a human decision, never an instruction to act.
//
// Switched on only by LIVE_LIST_TIME (shipped "off": then nothing here runs and the 8:15 list works as today). On a normal day with it on:
//  - 8:15: the watch set (section 3.1) instead of today's list; stored, so a restart keeps it.
//  - Armed: the "list pending" hold (list-hold.ts), then the stream on the top 30 of the watch set (S1, section 4.2).
//  - From the open to the list time: IEX snapshot rounds of the watch set (OpenWatch, below; the same bounds and "not now" rules as the shadow
//    watch of piece 1).
//  - At the list time: the list from the rounds (wouldBeList of shadow-watch.ts, in the order of section 4.1 step 2), written to the day record,
//    the stream and the strategy switched to it, then (at least 6 s after the switch) the hold cleared (section 4.1 step 3). No qualifying name, or no usable watch data: the hold stays (Michael's answer 2: "If the
//    8:45 list fails, no entries until the first pause").
// Load days are untouched.
import { WATCH_BATCH, WATCH_MAX_FAILED_ROUNDS, WATCH_POLL_MS, WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS, failureWaitMs, parseSnapshots, type NameRead, type Round, type SnapshotAnswer } from "./shadow-watch.ts";

export const PROVISIONAL_STREAM_SIZE = 30; // S1: the top 30 of the watch set from Armed (the free IEX stream carries at most 30)
export const LIST_STEP_WAITS_MS = [30_000, 60_000]; // the list step tries at most 3 times (section 4.3, as the re-screens do)
export const WATCH_SET_WAITS_MS = [30_000, 60_000]; // the 8:15 watch set: at most 3 tries, 30 s then 60 s apart (section 3.1)
export const LIST_STEP_LATEST_MS = 3 * 60_000; // the list step's first try must start within this of the list time, or it ends (group 2 round 1, B1)
export const SWITCH_SETTLE_MS = 6_000; // the hold is cleared at least this long after the switch (the gate refuses a signal queued more than 5 s)

export const OPEN_WATCH_LATE_MS = 5_000; // no read of the watch's own starts later than this after the list time

export const LIST_TIME_PHASE = "listTime"; // the list step's outcome: "done|n", "none|0" or "failed|why" (with the time first)
export const WATCH_SET_CONTROL = (date: string) => `watch_set:${date}`;

export interface OpenWatchDeps {
  now: () => Date;
  log: (level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) => void;
  snapshots: (symbols: string[], timeoutMs: number) => Promise<SnapshotAnswer>;
  busy: () => boolean;
  // The elapsed-time clock for a round's 15 s limit and the request time limits (Date.now unless a test gives its own).
  clock?: () => number;
}

// `final`: no retry can change it (the watch stopped, no watch set, an empty one), so the list step ends at once (group 2 round 1, B4).
export type OpenWatchResult = { state: "pending" } | { state: "failed"; why: string; rounds: Round[]; final?: boolean } | { state: "ready"; rounds: Round[]; lastFailed?: FailedRead };
// P1 (Michael's approval of 2026-12-21, evening; at the after-open list too since the request of 2026-12-22, evening): the failed latest read a
// list was built without. `rounds` then ends at the good read before it, which started at `lastGoodAt`. `neverStarted`: the read due at the
// list time (`at`) never started, so no read failed.
export interface FailedRead {
  at: number;
  cause: string;
  lastGoodAt: number;
  neverStarted?: true;
}

// The morning rounds of one day: from the open to the list time, every 15 s (WATCH_POLL_MS; Michael's item 3 of 2026-12-14, after the 12:30
// review), in batches of 100, never while busy, never stacked; after a failed round the next waits 15 s, then 30 s after each further one
// (his answer of 2026-12-14, received before 1:42 PM CT); after 3 failures in a row the watch stops (no list). Never waited on by the worker; never throws.
export class OpenWatch {
  private readonly d: OpenWatchDeps;
  private date: string | null = null;
  private set: string[] = [];
  private openMs = 0;
  private listMs = 0;
  private rounds: Round[] = [];
  private nextAt = 0;
  private failures = 0;
  private stopped = false;
  private running = false;
  private extra: Promise<void> | null = null;
  private failCauses: Record<string, number> = {};
  private busyAt = 0; // the latest pass whose due read did not start because the worker was busy
  private lastFailCause = "error"; // the latest failed round's own cause ("timeout" told apart from other errors)
  private readonly clock: () => number;

  constructor(deps: OpenWatchDeps) {
    this.d = deps;
    this.clock = deps.clock ?? (() => Date.now());
  }

  // Sets the day (idempotent for the same day and set). A new day forgets the old one.
  begin(date: string, watchSet: readonly string[], openAt: Date, listAt: Date): void {
    if (this.date === date) return;
    this.date = date;
    this.set = [...watchSet];
    this.openMs = openAt.getTime();
    this.listMs = listAt.getTime();
    this.rounds = [];
    this.nextAt = this.openMs;
    this.failures = 0;
    this.stopped = false;
    this.busyAt = 0;
    this.failCauses = {};
  }

  // Failed rounds today by cause ("busy", "time limit", "http 429" and the like, "error"), for the list step's row.
  causes(): Record<string, number> {
    return { ...this.failCauses };
  }

  dayOf(): string | null {
    return this.date;
  }

  onPass(): void {
    try {
      if (!this.date || this.set.length === 0) return;
      const now = this.d.now().getTime();
      if (this.stopped || this.running || now < this.openMs || now > this.listMs + OPEN_WATCH_LATE_MS || now < this.nextAt) return;
      if (this.d.busy()) {
        this.busyAt = now;
        this.nextAt = now + WATCH_POLL_MS;
        return;
      }
      this.round().catch(() => undefined); // never an unhandled rejection (main.ts exits on one)
    } catch (err) {
      this.d.log("warn", "list_watch_error", { where: "pass", error: String((err as Error)?.message ?? err).slice(0, 200) });
    }
  }

  // One more round at a retry of the list step (bounded by the step's own 3 tries). Resolves when the round has ended; never rejects.
  async freshRound(): Promise<void> {
    // Group 2 round 1, B4: a stopped watch sends nothing more (its answer would be thrown away).
    if (!this.date || this.set.length === 0 || this.stopped || this.d.busy()) return;
    if (this.running) {
      await this.extra;
      return;
    }
    await this.round();
  }

  // `lastGoodWithinMs` (P1; Michael, 2026-12-21, evening: "P1 uses the last good price read only if it is at most 20 seconds
  // old"): when only the latest round failed and the one just before it is good and started at most this long before the list time, the rounds up
  // to that good one are the answer. No retry, no request. Not given (a retry of the list step): a failed latest round is a failure, as before.
  // `orNeverStarted` (the after-open list; Michael, 2026-12-22, evening: "if the last price read before the after-open list can't start or
  // fails, build the list from the last good read if it is at most 20 seconds old"): the same when the read due at the list time never started
  // (the worker was busy, or its pass came too late); and while a read of the watch's own can still start, the answer is "pending", not the
  // older read. The pauses give it too (Michael, 2026-12-22, evening: "a last price read that never starts is handled like one that fails").
  result(o: { lastGoodWithinMs?: number; orNeverStarted?: boolean } = {}): OpenWatchResult {
    const now = this.d.now().getTime();
    if (!this.date) return { state: "failed", why: "no watch set today", rounds: [], final: true };
    if (this.set.length === 0) return { state: "failed", why: "the watch set is empty", rounds: [], final: true };
    if (this.running || now < this.listMs) return { state: "pending" };
    // No usable watch data at the list time means no list (section 3.2): the latest round must be good and must have started at or after the
    // list time (the list-time round, or a retry's fresh round). A good round before it is not enough, except as
    // the options above allow (P1).
    const last = this.rounds[this.rounds.length - 1];
    if (this.stopped) return { state: "failed", why: `the price reads stopped after ${WATCH_MAX_FAILED_ROUNDS} failed in a row`, rounds: this.rounds, final: true };
    if (!last) return { state: "failed", why: "no price read ran", rounds: this.rounds };
    if (!last.ok) {
      const good = this.rounds[this.rounds.length - 2];
      if (o.lastGoodWithinMs !== undefined && good?.ok && good.at >= this.listMs - o.lastGoodWithinMs) {
        if (o.orNeverStarted && this.readStillDue(now)) return { state: "pending" };
        return { state: "ready", rounds: this.rounds.slice(0, -1), lastFailed: { at: last.at, cause: this.lastFailCause, lastGoodAt: good.at } };
      }
      return { state: "failed", why: "the latest price read failed", rounds: this.rounds };
    }
    if (last.at < this.listMs && o.orNeverStarted && o.lastGoodWithinMs !== undefined && last.at >= this.listMs - o.lastGoodWithinMs) {
      if (this.readStillDue(now)) return { state: "pending" };
      return { state: "ready", rounds: this.rounds, lastFailed: { at: this.listMs, cause: this.busyAt > last.at ? "busy" : "late", lastGoodAt: last.at, neverStarted: true } };
    }
    if (last.at < this.listMs) return { state: "failed", why: "no price read at the list time", rounds: this.rounds };
    return { state: "ready", rounds: this.rounds };
  }

  // True while onPass can still start a read of its own (due, and not too long after the list time).
  private readStillDue(now: number): boolean {
    const latest = this.listMs + OPEN_WATCH_LATE_MS;
    return !this.stopped && now <= latest && this.nextAt <= latest;
  }

  private round(): Promise<void> {
    this.running = true;
    const p = (async () => {
      const started = this.d.now().getTime();
      const t0 = this.clock();
      const reads = new Map<string, NameRead>();
      let ok = true;
      let cause: string | null = null;
      let timedOut = false;
      try {
        for (let i = 0; i < this.set.length; i += WATCH_BATCH) {
          if (this.d.busy()) { ok = false; cause = "busy"; break; } // a close-out or a sale started: no further request
          if (this.clock() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; cause = "time limit"; break; }
          const left = Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS - (this.clock() - t0)));
          const a = await this.d.snapshots(this.set.slice(i, i + WATCH_BATCH), left);
          for (const [s, r] of parseSnapshots(a.body)) reads.set(s, r);
        }
        if (ok && this.clock() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; cause = "time limit"; }
      } catch (err) {
        ok = false;
        const code = /answered (\d{3})/.exec(String((err as Error)?.message ?? ""));
        cause = code ? `http ${code[1]}` : "error";
        if (!code && /timeout|timed out/i.test(String((err as Error)?.message ?? ""))) timedOut = true;
        if (this.failures === 0) this.d.log("warn", "list_watch_error", { where: "round", error: String((err as Error)?.message ?? err).slice(0, 200) });
      } finally {
        this.rounds.push({ at: started, ok, reads });
        if (!ok) this.lastFailCause = timedOut ? "timeout" : (cause ?? "error");
        if (ok) {
          this.failures = 0;
          const k = Math.floor((started - this.openMs) / WATCH_POLL_MS) + 1;
          this.nextAt = started >= this.listMs ? Infinity : Math.min(this.openMs + k * WATCH_POLL_MS, this.listMs);
        } else if (cause === "busy") {
          // Abandoned because a close-out or a sale started: not good (no list from it when it is the list-time round; in the hold time it never
          // counts as a read present, but any price it did read is still judged against the reference, so a dip fails the name: Michael's
          // decision 2 of 2026-12-14 and group 1 round 1 B1), and not a failure.
          this.failCauses.busy = (this.failCauses.busy ?? 0) + 1;
          const k = Math.floor((started - this.openMs) / WATCH_POLL_MS) + 1;
          this.nextAt = started >= this.listMs ? Infinity : Math.min(this.openMs + k * WATCH_POLL_MS, this.listMs);
        } else {
          this.failures++;
          const c = cause ?? "error";
          this.failCauses[c] = (this.failCauses[c] ?? 0) + 1;
          if (this.failures >= WATCH_MAX_FAILED_ROUNDS) this.stopped = true;
          this.nextAt = started + failureWaitMs(this.failures);
        }
        // Only the reads the list needs are kept: the rounds of this window (about 61 rounds of at most 300 names at a 15-minute list time).
        this.running = false;
      }
    })();
    this.extra = p;
    return p;
  }
}

// The Discord line for a list built at the list time (section 4.1 step 3), with the skips counted.
// Plain words for the skip reasons in the posts (group 2 round 1 note); the run log keeps wouldBeList's own words.
const SKIP_WORDS: Readonly<Record<string, string>> = {
  "no read": "no price read",
  "no trade since the open": "no trade since the open",
  "no opening price": "no opening price",
  "not up enough": "not up enough",
  "no minute bar": "no recent minute of prices",
  "not held above the reference": "dipped below the opening price in the hold time",
  "too few reads in the hold time": "too few price reads in the hold time",
  "no decided ceiling": "no price ceiling decided",
  "above the ceiling": "above the price ceiling",
  "no volume": "no volume figure",
  "no usable watch data at the list time": "no usable price reads at the list time",
};
// At a pause the hold rule's reference is the window's first price, not the opening price (Michael's item 4 of 2026-12-14, after the 12:30
// review: the held note that "dipped below the opening price" was untrue there).
const PAUSE_SKIP_WORDS: Readonly<Record<string, string>> = { "not held above the reference": "dipped below the window's first price in the hold time" };
// Short words for the list posts (Michael, 2026-12-23): "skipped: 260 not up enough, 6 no trade". The full words are in `help list`.
const SKIP_SHORT: Readonly<Record<string, string>> = {
  "no read": "no price",
  "no trade since the open": "no trade",
  "no opening price": "no opening price",
  "not up enough": "not up enough",
  "no minute bar": "no recent prices",
  "not held above the reference": "dipped",
  "too few reads in the hold time": "too few reads",
  "no decided ceiling": "no ceiling decided",
  "above the ceiling": "over the price ceiling",
  "no volume": "no volume",
  "no usable watch data at the list time": "no usable reads",
};
export function listSkipsShort(skips: Record<string, number>): string {
  const parts = Object.entries(skips).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([why, n]) => `${n} ${SKIP_SHORT[why] ?? why}`);
  return parts.length ? `skipped: ${parts.join(", ")}` : "";
}
// `help list`: each short word with the full words.
export const skipWordsExplained = (): string[] => Object.entries(SKIP_SHORT).map(([why, s]) => `"${s}": ${SKIP_WORDS[why]}${PAUSE_SKIP_WORDS[why] ? ` (at a pause: ${PAUSE_SKIP_WORDS[why]})` : ""}`);
export function listSkipsLine(skips: Record<string, number>, kind: "open" | "pause" = "open"): string {
  const words = (why: string) => (kind === "pause" ? PAUSE_SKIP_WORDS[why] : undefined) ?? SKIP_WORDS[why] ?? why;
  const parts = Object.entries(skips).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([why, n]) => `${words(why)} ${n}`);
  return parts.length ? `Skipped: ${parts.join(", ")}.` : "";
}
