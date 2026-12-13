// THE AFTER-OPEN LIST, LIVE (piece 3 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 3 and 4; Michael's answers of
// 2026-12-13). Paper trading only. Research input for a human decision, never an instruction to act.
//
// Switched on only by LIVE_LIST_TIME (shipped "off": then nothing here runs and the 8:15 list works as today). On a normal day with it on:
//  - 8:15: the watch set (section 3.1) instead of today's list; stored, so a restart keeps it.
//  - Armed: the "list pending" hold (list-hold.ts), then the stream on the top 30 of the watch set (S1, section 4.2).
//  - From the open to the list time: IEX snapshot rounds of the watch set (OpenWatch, below; the same bounds and "not now" rules as the shadow
//    watch of piece 1).
//  - At the list time: the list from the rounds (wouldBeList of shadow-watch.ts, in the order of section 4.1 step 2), written, the stream and
//    the strategy switched to it, then the hold cleared. No qualifying name, or no usable watch data: the hold stays (Michael's answer 2: "If the
//    8:45 list fails, no entries until the first pause").
// Load days are untouched.
import { WATCH_BATCH, WATCH_MAX_FAILED_ROUNDS, WATCH_POLL_MS, WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS, failureWaitMs, parseSnapshots, type NameRead, type Round, type SnapshotAnswer } from "./shadow-watch.ts";

export const PROVISIONAL_STREAM_SIZE = 30; // S1: the top 30 of the watch set from Armed (the free IEX stream carries at most 30)
export const LIST_STEP_WAITS_MS = [30_000, 60_000]; // the list step tries at most 3 times (section 4.3, as the re-screens do)
export const LIST_USABLE_AGE_MS = 60_000; // the last good round must be at most this long before the list time, else "no usable watch data"
export const SWITCH_SETTLE_MS = 6_000; // the hold is cleared at least this long after the switch (the gate refuses a signal queued more than 5 s)

export const LIST_TIME_PHASE = "listTime"; // the list step's outcome: "done|n", "none|0" or "failed|why" (with the time first)
export const WATCH_SET_CONTROL = (date: string) => `watch_set:${date}`;

export interface OpenWatchDeps {
  now: () => Date;
  log: (level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) => void;
  snapshots: (symbols: string[], timeoutMs: number) => Promise<SnapshotAnswer>;
  busy: () => boolean;
}

export type OpenWatchResult = { state: "pending" } | { state: "failed"; why: string; rounds: Round[] } | { state: "ready"; rounds: Round[] };

// The morning rounds of one day: from the open to the list time, every 30 s, in batches of 100, never while busy, never stacked; after a failed
// round the next waits 60 s, then 120 s; after 3 failures in a row the watch stops (no list). Never waited on by the worker; never throws.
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

  constructor(deps: OpenWatchDeps) {
    this.d = deps;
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
  }

  dayOf(): string | null {
    return this.date;
  }

  onPass(): void {
    try {
      if (!this.date || this.set.length === 0) return;
      const now = this.d.now().getTime();
      if (this.stopped || this.running || now < this.openMs || now > this.listMs + 5_000 || now < this.nextAt) return;
      if (this.d.busy()) {
        this.nextAt = now + WATCH_POLL_MS;
        return;
      }
      void this.round();
    } catch (err) {
      this.d.log("warn", "list_watch_error", { where: "pass", error: String((err as Error)?.message ?? err).slice(0, 200) });
    }
  }

  // One more round at a retry of the list step (bounded by the step's own 3 tries). Resolves when the round has ended; never rejects.
  async freshRound(): Promise<void> {
    if (!this.date || this.set.length === 0 || this.d.busy()) return;
    if (this.running) {
      await this.extra;
      return;
    }
    await this.round();
  }

  result(): OpenWatchResult {
    const now = this.d.now().getTime();
    if (!this.date) return { state: "failed", why: "no watch set today", rounds: [] };
    if (this.set.length === 0) return { state: "failed", why: "the watch set is empty", rounds: [] };
    if (this.running || now < this.listMs) return { state: "pending" };
    const ok = this.rounds.filter((r) => r.ok);
    const last = ok[ok.length - 1];
    if (!last) return { state: "failed", why: this.stopped ? `the watch stopped after ${WATCH_MAX_FAILED_ROUNDS} failed rounds in a row` : "no snapshot round worked", rounds: this.rounds };
    if (last.at < this.listMs - LIST_USABLE_AGE_MS) return { state: "failed", why: `the last good round was ${Math.round((this.listMs - last.at) / 1000)} s before the list time`, rounds: this.rounds };
    return { state: "ready", rounds: this.rounds };
  }

  private round(): Promise<void> {
    this.running = true;
    const p = (async () => {
      const started = this.d.now().getTime();
      const t0 = Date.now();
      const reads = new Map<string, NameRead>();
      let ok = true;
      try {
        for (let i = 0; i < this.set.length; i += WATCH_BATCH) {
          if (this.d.busy() || Date.now() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; break; }
          const left = Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS - (Date.now() - t0)));
          const a = await this.d.snapshots(this.set.slice(i, i + WATCH_BATCH), left);
          for (const [s, r] of parseSnapshots(a.body)) reads.set(s, r);
        }
        if (Date.now() - t0 > WATCH_ROUND_LIMIT_MS) ok = false;
      } catch (err) {
        ok = false;
        if (this.failures === 0) this.d.log("warn", "list_watch_error", { where: "round", error: String((err as Error)?.message ?? err).slice(0, 200) });
      } finally {
        this.rounds.push({ at: started, ok, reads });
        if (ok) {
          this.failures = 0;
          const k = Math.floor((started - this.openMs) / WATCH_POLL_MS) + 1;
          this.nextAt = started >= this.listMs ? Infinity : Math.min(this.openMs + k * WATCH_POLL_MS, this.listMs);
        } else {
          this.failures++;
          if (this.failures >= WATCH_MAX_FAILED_ROUNDS) this.stopped = true;
          this.nextAt = started + failureWaitMs(this.failures);
        }
        // Only the reads the list needs are kept: the rounds of this window (about 31 rounds of at most 300 names).
        this.running = false;
      }
    })();
    this.extra = p;
    return p;
  }
}

// The Discord line for a list built at the list time (section 4.1 step 3), with the skips counted.
export function listSkipsLine(skips: Record<string, number>): string {
  const parts = Object.entries(skips).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([why, n]) => `${why} ${n}`);
  return parts.length ? `Skipped: ${parts.join(", ")}.` : "";
}
