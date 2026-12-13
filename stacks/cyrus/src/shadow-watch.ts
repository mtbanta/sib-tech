// THE SHADOW WATCH (piece 1 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 3, 6, 11 and 12, step 1). LOGGING ONLY:
// nothing here changes what is traded. It builds the would-be watch set before the open, watches it by IEX snapshot rounds from the open to
// the list time and in the window before each mid-day pause, and writes, at the end of each window, the list the after-open design WOULD
// have sent, with every skip counted, for both presets; plus how long today's listed names took to print 12 times after the list time.
// Paper trading only; research input for a human decision, never an instruction to act.
//
// Switched off by default and as shipped (SHADOW_WATCH "off"; Michael's rule of 2026-12-13: "Every piece ships switched off"). Off: no read
// at all. On: normal days only (never on a load day).
//
// Safety (the proposal's section 3.2 and the review items for piece 1):
//  - Never waited on: the worker's pass only calls onPass and onTrade, which start work in the background and return at once; every error is
//    caught and logged. A hung read cannot hold up the pass, an entry or a close-out.
//  - Away from the close-out: each pause window's last round is at least 10 s before the pause; no round starts while `busy()` says a
//    close-out or a sale is near or running; a round already running checks `busy()` before each further request and sends none once it is
//    true. Each request has a 10 s time limit and each round 15 s in all.
//  - Bounds (Michael's standing rule of 2026-11-13): the pre-filter is tried at most 3 times (waits 30 s, then 60 s); a failed round is not
//    retried: the next round waits twice the interval after each failure (60 s, then 120 s, never more), and after 3 failed rounds in a row the
//    window stops. A round still running when the next is due is skipped, not stacked.
import type { Bar } from "./screen.ts";

export const WATCH_POLL_MS = 30_000;
export const WATCH_LIST_MINUTES = 15; // the list time on paper: 15 minutes after the open (Michael's answer 2 of 2026-12-12)
export const WATCH_LIST_SIZE = 30; // Michael's answer 11 of 2026-12-13: "On paper, a list of 30"
export const WATCH_BATCH = 100; // names per snapshot request (a guess until step 0 measures it)
export const WATCH_REQUEST_TIMEOUT_MS = 10_000;
export const WATCH_ROUND_LIMIT_MS = 15_000;
export const WATCH_PAUSE_GAP_MS = 10_000; // no pause-window round starts later than this before the pause (CLOSEOUT_QUIET_MS)
export const WATCH_PASS_SLACK_MS = 5_000; // the worker's pass runs every 5 s: a window's last round is due this long before its deadline
export const WATCH_MAX_FAILED_ROUNDS = 3;
export const WATCH_PREFILTER_WAITS_MS = [30_000, 60_000];
export const WATCH_MIN_PRICE = 10;
export const WATCH_MIN_SESSIONS = 4;
export const WATCH_DEFAULT_MAX_PRICE = 500; // when the largest position is not decided at the pre-filter (today's screen's maximum)
export const WARMUP_PRINTS = 12;
export const WARMUP_REPORT_MINUTES = 10; // the warm-up row is written this long after the list time

export interface Preset {
  name: "conservative" | "aggressive";
  upPct: number; // X
  downPct: number; // Y (recorded; the turn-down rule is piece 4)
  holdMinutes: number; // N, 0 is off
  windowMinutes: number; // the pause window
}
// Section 2 of the proposal (the conservative preset is the default; "sticky" is the only turn-down mode, reading R4).
export const PRESETS: readonly Preset[] = [
  { name: "conservative", upPct: 1.0, downPct: 0.5, holdMinutes: 5, windowMinutes: 15 },
  { name: "aggressive", upPct: 0.3, downPct: 1.0, holdMinutes: 0, windowMinutes: 10 },
];
export const WATCH_WINDOW_MINUTES = Math.max(...PRESETS.map((p) => p.windowMinutes));

// One name in one snapshot round.
export interface NameRead {
  p: number | null; // latest trade price
  tt: number | null; // latest trade time (ms)
  dayO: number | null; // today's IEX day bar open
  dayT: string | null; // the day bar's time
  dayV: number | null; // the day bar's volume so far
  dayVW: number | null; // the day bar's volume-weighted price
  mT: number | null; // the latest minute bar's time (ms)
  mL: number | null; // the latest minute bar's low
}
export interface Round {
  at: number; // when the round started (ms)
  ok: boolean;
  reads: Map<string, NameRead>;
}

export interface SnapshotAnswer {
  body: Record<string, unknown>;
  rateRemaining: number | null;
}

export interface ShadowDeps {
  enabled: boolean;
  watchSetSize: number;
  minDollarVolume: number;
  now: () => Date;
  log: (level: "info" | "warn" | "error", event: string, data?: Record<string, unknown>) => void;
  universe: () => Promise<string[]>;
  dailyBars: (symbols: string[], startIso: string, endIso: string) => Promise<ReadonlyMap<string, readonly Bar[]>>;
  tradableSymbols: () => Promise<ReadonlySet<string>>;
  snapshots: (symbols: string[], timeoutMs: number) => Promise<SnapshotAnswer>;
  // True while a close-out or a sale is near or running (the worker's own view); read before each round and each request.
  busy: () => boolean;
  sleep?: (ms: number) => Promise<void>;
}

// What the worker gives each pass.
export interface PassContext {
  date: string; // the trading date (Eastern)
  openAt: Date;
  closeAt: Date;
  loadDay: boolean;
  approved: boolean;
  pauses: Date[]; // today's mid-day pauses (the second only when it is scheduled)
  ceilingUsd: number | null; // the decided largest position, or null
  cushionPct: number | null; // the capped-entry cushion as a fraction (0.002), or null when capped entries are off
  liveList: readonly string[];
}

// ---------------- pure parts (tested) ----------------

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const ms = (v: unknown): number | null => {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

// One snapshot answer's per-name reads (a name Alpaca left out, or sent as null, has no read).
export function parseSnapshots(body: Record<string, unknown>): Map<string, NameRead> {
  const src = (body && typeof body === "object" && (body as { snapshots?: unknown }).snapshots && typeof (body as { snapshots?: unknown }).snapshots === "object" ? (body as { snapshots: Record<string, unknown> }).snapshots : body) as Record<string, unknown>;
  const out = new Map<string, NameRead>();
  for (const [sym, raw] of Object.entries(src ?? {})) {
    if (!raw || typeof raw !== "object") continue;
    const s = raw as { latestTrade?: { p?: unknown; t?: unknown } | null; dailyBar?: { o?: unknown; t?: unknown; v?: unknown; vw?: unknown } | null; minuteBar?: { t?: unknown; l?: unknown } | null };
    out.set(sym, { p: num(s.latestTrade?.p), tt: ms(s.latestTrade?.t), dayO: num(s.dailyBar?.o), dayT: typeof s.dailyBar?.t === "string" ? s.dailyBar.t : null, dayV: num(s.dailyBar?.v), dayVW: num(s.dailyBar?.vw), mT: ms(s.minuteBar?.t), mL: num(s.minuteBar?.l) });
  }
  return out;
}

// The 8:15 pre-filter (section 3.1): at least 4 sessions, last close from 10 dollars up to the ceiling, average daily dollar volume at or above the
// floor, tradable; ranked by average dollar volume; the top `size`.
export function prefilter(bars: ReadonlyMap<string, readonly Bar[]>, tradable: ReadonlySet<string>, opts: { maxPrice: number; minDollarVolume: number; size: number }): { set: string[]; passFloor: number; passTradable: number; smallestAvg: number | null } {
  const pass: Array<{ symbol: string; avg: number }> = [];
  for (const [symbol, list] of bars) {
    if (list.length < WATCH_MIN_SESSIONS) continue;
    const sorted = [...list].sort((a, b) => a.t.localeCompare(b.t));
    const last = sorted[sorted.length - 1]!;
    if (!(last.c >= WATCH_MIN_PRICE && last.c <= opts.maxPrice)) continue;
    const avg = sorted.reduce((s, b) => s + b.c * b.v, 0) / sorted.length;
    if (!(avg >= opts.minDollarVolume)) continue;
    pass.push({ symbol, avg });
  }
  pass.sort((a, b) => b.avg - a.avg || a.symbol.localeCompare(b.symbol));
  const ok = pass.filter((p) => tradable.has(p.symbol));
  const top = ok.slice(0, opts.size);
  return { set: top.map((p) => p.symbol), passFloor: pass.length, passTradable: ok.length, smallestAvg: top.length > 0 ? top[top.length - 1]!.avg : null };
}

export interface ListOptions {
  kind: "open" | "pause";
  openAtMs: number;
  windowStartMs: number; // the open for "open"; the window's first round for "pause"
  endMs: number; // the list time (the last round's time)
  tradeDate: string; // Eastern date, to check the day bar is today's
  preset: Preset;
  ceilingUsd: number | null;
  cushionPct: number | null;
  size: number;
}

export interface ListResult {
  list: Array<{ symbol: string; chgPct: number; dollarVolume: number; price: number }>;
  skips: Record<string, number>;
  qualified: number;
}

// The would-be list from a window's rounds (sections 3.3, 4.1 step 2 and 6). Fails closed: a name with any missing piece is skipped, with why.
export function wouldBeList(watchSet: readonly string[], rounds: readonly Round[], o: ListOptions): ListResult {
  const skips: Record<string, number> = {};
  const skip = (why: string) => void (skips[why] = (skips[why] ?? 0) + 1);
  const start = o.kind === "pause" ? Math.max(o.windowStartMs, o.endMs - o.preset.windowMinutes * 60_000) : o.windowStartMs;
  const inWin = rounds.filter((r) => r.at >= start && r.at <= o.endMs);
  const okRounds = inWin.filter((r) => r.ok);
  const last = okRounds[okRounds.length - 1];
  const firstOk = okRounds[0];
  const ceiling = o.ceilingUsd !== null && o.ceilingUsd > 0 ? o.ceilingUsd / (1 + (o.cushionPct ?? 0)) : null;
  // The hold rule's span: the smaller of N and the window's minutes less 1.
  const windowMin = (o.endMs - start) / 60_000;
  const holdMin = o.preset.holdMinutes > 0 ? Math.min(o.preset.holdMinutes, Math.max(0, Math.floor(windowMin) - 1)) : 0;
  const holdRounds = holdMin > 0 ? inWin.filter((r) => r.at >= o.endMs - holdMin * 60_000) : [];
  const out: ListResult["list"] = [];
  for (const sym of watchSet) {
    const now = last?.reads.get(sym);
    if (!last || !now || now.p === null || now.tt === null) { skip("no read"); continue; }
    if (now.tt < start) { skip(o.kind === "open" ? "no trade since the open" : "no trade in the window"); continue; }
    let ref: number | null;
    if (o.kind === "open") ref = now.dayO !== null && now.dayT !== null && dayIsToday(now.dayT, o.tradeDate) ? now.dayO : null;
    else ref = firstOk?.reads.get(sym)?.p ?? null;
    if (ref === null || !(ref > 0)) { skip(o.kind === "open" ? "no opening price" : "no start price"); continue; }
    const chg = ((now.p - ref) / ref) * 100;
    if (!(chg > o.preset.upPct)) { skip("not up enough"); continue; }
    if (holdMin > 0) {
      const held = holdRounds.length > 0 && holdRounds.every((r) => r.ok && (r.reads.get(sym)?.p ?? -1) >= ref!) && (now.mL === null || now.mT === null || now.mT < start || now.mL >= ref);
      if (!held) { skip("not held above the reference"); continue; }
    }
    if (ceiling === null) { skip("no decided ceiling"); continue; }
    if (!(now.p < ceiling)) { skip("above the ceiling"); continue; }
    let dv: number | null;
    if (o.kind === "open") dv = now.dayV !== null && now.dayVW !== null ? now.dayV * now.dayVW : null;
    else {
      const v0 = firstOk?.reads.get(sym)?.dayV ?? null;
      const prices = okRounds.map((r) => r.reads.get(sym)?.p).filter((p): p is number => typeof p === "number");
      dv = v0 !== null && now.dayV !== null && prices.length > 0 ? Math.max(0, now.dayV - v0) * (prices.reduce((a, b) => a + b, 0) / prices.length) : null;
    }
    if (dv === null) { skip("no volume"); continue; }
    out.push({ symbol: sym, chgPct: Math.round(chg * 100) / 100, dollarVolume: Math.round(dv), price: now.p });
  }
  out.sort((a, b) => b.dollarVolume - a.dollarVolume || a.symbol.localeCompare(b.symbol));
  return { list: out.slice(0, o.size), skips, qualified: out.length };
}

// The day bar is today's: its time falls on the trading date in New York.
export function dayIsToday(dayT: string, tradeDate: string): boolean {
  const t = Date.parse(dayT);
  if (!Number.isFinite(t)) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)) === tradeDate;
}

// The next round's wait after a failure: twice the interval, then four times, never more (60 s, then 120 s at 30 s).
export function failureWaitMs(failures: number): number {
  return WATCH_POLL_MS * Math.min(4, 2 ** Math.max(1, failures));
}

// ---------------- the watch ----------------

interface WindowState {
  key: string; // "open", "pause1", "pause2"
  startMs: number;
  endMs: number; // the last round's time on the grid
  deadlineMs: number; // no round starts after this
  rounds: Round[];
  nextAt: number;
  failures: number;
  stopped: boolean;
  done: boolean;
  skippedBusy: number;
  minRate: number | null;
  roundMs: number[];
}

export class ShadowWatch {
  private readonly d: ShadowDeps;
  private date: string | null = null;
  private watchSet: string[] | null = null;
  private prefilterState: { tries: number; nextAt: number; running: boolean; done: boolean } = { tries: 0, nextAt: 0, running: false, done: false };
  private windows = new Map<string, WindowState>();
  private roundRunning = false;
  private warm: { since: number; counts: Map<string, number>; at: Map<string, number>; reportAt: number; reported: boolean } | null = null;

  constructor(deps: ShadowDeps) {
    this.d = deps;
  }

  // Called by the worker on every pass. Never throws, never waits.
  onPass(ctx: PassContext): void {
    try {
      this.step(ctx);
    } catch (err) {
      this.d.log("warn", "shadow_error", { where: "pass", error: String((err as Error)?.message ?? err).slice(0, 200) });
    }
  }

  // Called for each print of the worker's stream. Never throws, never waits.
  onTrade(symbol: string, timeIso: string): void {
    try {
      const w = this.warm;
      if (!w || w.reported) return;
      const t = Date.parse(timeIso);
      if (!Number.isFinite(t) || t < w.since || !w.counts.has(symbol)) return;
      const n = w.counts.get(symbol)! + 1;
      w.counts.set(symbol, n);
      if (n === WARMUP_PRINTS) w.at.set(symbol, t);
    } catch {
      /* logging only */
    }
  }

  private step(ctx: PassContext): void {
    if (!this.d.enabled) return;
    if (ctx.date !== this.date) this.reset(ctx.date);
    if (ctx.loadDay || !ctx.approved) return;
    const now = this.d.now().getTime();
    const open = ctx.openAt.getTime();
    // The pre-filter, from 14 minutes before the open until 2 minutes before it, and only once today's list is stored: the 8:15 screen has
    // finished, so the pre-filter's daily-bars read never competes with the screen's own reads for the market-data rate limit.
    const pf = this.prefilterState;
    if (!pf.done && !pf.running && ctx.liveList.length > 0 && now >= open - 14 * 60_000 && now < open - 2 * 60_000 && now >= pf.nextAt) this.startPrefilter(ctx);
    if (!this.watchSet) return;
    // The windows.
    const listAt = open + WATCH_LIST_MINUTES * 60_000;
    this.ensureWindow("open", open, listAt, listAt + WATCH_PASS_SLACK_MS);
    // A pause window's last round is due 15 s before the pause and none starts later than 10 s before it.
    ctx.pauses.forEach((p, i) => this.ensureWindow(`pause${i + 1}`, p.getTime() - WATCH_WINDOW_MINUTES * 60_000, p.getTime() - WATCH_PAUSE_GAP_MS - WATCH_PASS_SLACK_MS, p.getTime() - WATCH_PAUSE_GAP_MS));
    for (const w of this.windows.values()) {
      if (w.done) continue;
      if (now > w.deadlineMs + WATCH_PASS_SLACK_MS && !this.roundRunning) {
        this.finishWindow(w, ctx);
        continue;
      }
      if (w.stopped || now < w.startMs || now > w.deadlineMs || now < w.nextAt) continue;
      if (this.roundRunning) continue; // skipped, not stacked
      if (this.d.busy()) {
        w.skippedBusy++;
        w.nextAt = now + WATCH_POLL_MS;
        continue;
      }
      void this.runRound(w);
    }
    // The warm-up row.
    const wu = this.warm;
    if (wu && !wu.reported && now >= wu.reportAt) {
      wu.reported = true;
      const secs = Object.fromEntries([...wu.counts.keys()].map((s) => [s, wu.at.has(s) ? Math.round((wu.at.get(s)! - wu.since) / 1000) : null]));
      const got = Object.values(secs).filter((v): v is number => v !== null).sort((a, b) => a - b);
      this.d.log("info", "shadow_warmup", { date: this.date, prints: WARMUP_PRINTS, names: wu.counts.size, reached: got.length, medianSeconds: got.length ? got[Math.floor((got.length - 1) / 2)] : null, seconds: secs });
    }
  }

  private reset(date: string): void {
    this.date = date;
    this.watchSet = null;
    this.prefilterState = { tries: 0, nextAt: 0, running: false, done: false };
    this.windows = new Map();
    this.warm = null;
  }

  private ensureWindow(key: string, startMs: number, endMs: number, deadlineMs: number): void {
    if (this.windows.has(key) || !(endMs > startMs) || !(deadlineMs >= endMs)) return;
    this.windows.set(key, { key, startMs, endMs, deadlineMs, rounds: [], nextAt: startMs, failures: 0, stopped: false, done: false, skippedBusy: 0, minRate: null, roundMs: [] });
  }

  private startPrefilter(ctx: PassContext): void {
    const pf = this.prefilterState;
    pf.running = true;
    pf.tries++;
    const date = ctx.date;
    const t0 = Date.now();
    void (async () => {
      try {
        const universe = await this.d.universe();
        const end = new Date(this.d.now().getTime() - 16 * 60_000).toISOString();
        const start = new Date(this.d.now().getTime() - 12 * 86_400_000).toISOString();
        const bars = await this.d.dailyBars(universe, start, end);
        const tradable = await this.d.tradableSymbols();
        if (this.date !== date) return;
        const maxPrice = ctx.ceilingUsd !== null && ctx.ceilingUsd > 0 ? ctx.ceilingUsd : WATCH_DEFAULT_MAX_PRICE;
        const r = prefilter(bars, tradable, { maxPrice, minDollarVolume: this.d.minDollarVolume, size: this.d.watchSetSize });
        this.watchSet = r.set;
        pf.done = true;
        this.d.log("info", "shadow_watch_set", { date, size: r.set.length, passFloor: r.passFloor, passTradable: r.passTradable, smallestAvgDollarVolume: r.smallestAvg === null ? null : Math.round(r.smallestAvg), maxPrice, floor: this.d.minDollarVolume, universe: universe.length, tradable: tradable.size, tries: pf.tries, ms: Date.now() - t0 });
      } catch (err) {
        const last = pf.tries >= 1 + WATCH_PREFILTER_WAITS_MS.length;
        if (last) pf.done = true;
        else pf.nextAt = this.d.now().getTime() + WATCH_PREFILTER_WAITS_MS[pf.tries - 1]!;
        this.d.log("warn", "shadow_error", { where: "prefilter", date, tries: pf.tries, givenUp: last, error: String((err as Error)?.message ?? err).slice(0, 200) });
      } finally {
        pf.running = false;
      }
    })();
  }

  private async runRound(w: WindowState): Promise<void> {
    this.roundRunning = true;
    const started = this.d.now().getTime();
    const t0 = Date.now();
    const reads = new Map<string, NameRead>();
    let ok = true;
    const set = this.watchSet ?? [];
    try {
      for (let i = 0; i < set.length; i += WATCH_BATCH) {
        if (this.d.busy()) { ok = false; break; } // a close-out started: no further request
        if (Date.now() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; break; }
        const left = Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS - (Date.now() - t0)));
        const a = await this.d.snapshots(set.slice(i, i + WATCH_BATCH), left);
        for (const [s, r] of parseSnapshots(a.body)) reads.set(s, r);
        if (a.rateRemaining !== null) w.minRate = w.minRate === null ? a.rateRemaining : Math.min(w.minRate, a.rateRemaining);
      }
      if (Date.now() - t0 > WATCH_ROUND_LIMIT_MS) ok = false;
    } catch (err) {
      ok = false;
      if (w.failures === 0) this.d.log("warn", "shadow_error", { where: "round", window: w.key, error: String((err as Error)?.message ?? err).slice(0, 200) });
    } finally {
      w.rounds.push({ at: started, ok, reads });
      w.roundMs.push(Date.now() - t0);
      if (ok) {
        w.failures = 0;
        // The next round on the 30 s grid from the window's start (a slow round never stacks the next).
        const k = Math.floor((started - w.startMs) / WATCH_POLL_MS) + 1;
        w.nextAt = Math.min(w.startMs + k * WATCH_POLL_MS, w.endMs);
        if (started >= w.endMs) w.nextAt = Infinity;
      } else {
        w.failures++;
        if (w.failures >= WATCH_MAX_FAILED_ROUNDS) w.stopped = true;
        w.nextAt = started + failureWaitMs(w.failures);
      }
      this.roundRunning = false;
    }
  }

  private finishWindow(w: WindowState, ctx: PassContext): void {
    w.done = true;
    const set = this.watchSet ?? [];
    const okRounds = w.rounds.filter((r) => r.ok);
    const endMs = okRounds.length > 0 ? okRounds[okRounds.length - 1]!.at : w.endMs;
    const presets: Record<string, unknown> = {};
    let conservative: ListResult | null = null;
    for (const p of PRESETS) {
      const r = wouldBeList(set, w.rounds, { kind: w.key === "open" ? "open" : "pause", openAtMs: ctx.openAt.getTime(), windowStartMs: w.key === "open" ? ctx.openAt.getTime() : w.startMs, endMs, tradeDate: ctx.date, preset: p, ceilingUsd: ctx.ceilingUsd, cushionPct: ctx.cushionPct, size: WATCH_LIST_SIZE });
      if (p.name === "conservative") conservative = r;
      presets[p.name] = { qualified: r.qualified, listed: r.list.length, list: r.list.map((x) => `${x.symbol} ${x.chgPct}% ${x.price}`), skips: r.skips };
    }
    const listed = new Set((conservative?.list ?? []).map((x) => x.symbol));
    const live = new Set(ctx.liveList);
    const provisional = set.slice(0, WATCH_LIST_SIZE);
    const sorted = [...w.roundMs].sort((a, b) => a - b);
    this.d.log("info", "shadow_list", {
      date: ctx.date,
      window: w.key,
      firstRound: w.rounds[0] ? new Date(w.rounds[0].at).toISOString() : null,
      lastRound: w.rounds.length ? new Date(w.rounds[w.rounds.length - 1]!.at).toISOString() : null,
      rounds: w.rounds.length,
      roundsOk: okRounds.length,
      stoppedAfterFailures: w.stopped,
      skippedBusy: w.skippedBusy,
      medianRoundMs: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null,
      maxRoundMs: sorted.length ? sorted[sorted.length - 1] : null,
      minRateRemaining: w.minRate,
      watchSet: set.length,
      ceilingUsd: ctx.ceilingUsd,
      cushionPct: ctx.cushionPct,
      presets,
      overlapWithLiveList: [...listed].filter((s) => live.has(s)).length,
      overlapWithProvisional30: w.key === "open" ? provisional.filter((s) => listed.has(s)).length : null,
    });
    // The warm-up count starts at the list time, for today's listed names (the stream carries them).
    if (w.key === "open" && !this.warm) this.warm = { since: endMs, counts: new Map(ctx.liveList.map((s) => [s, 0])), at: new Map(), reportAt: endMs + WARMUP_REPORT_MINUTES * 60_000, reported: false };
    w.rounds = []; // the window's reads are not kept after its row
  }
}
