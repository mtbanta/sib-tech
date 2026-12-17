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
//  - Away from the close-out: each pause window's last round is due 30 s before the pause and none starts later than 25 s before it, so a
//    round reaches its own 15 s limit no later than the close-out's 10 s quiet time begins (Michael's item 2 of 2026-12-14, after the 12:30
//    review: a round is never cut off by the quiet time); no round starts while `busy()` says a close-out or a sale is near or running; a
//    round already running checks `busy()` before each further request and sends none once it is true. Each request has a 10 s time limit
//    and each round 15 s in all.
//  - Bounds (Michael's standing rule of 2026-11-13): the pre-filter is tried at most 3 times (waits 30 s, then 60 s); a failed round is not
//    retried: the next round waits 15 s after a failure, then 30 s after each further one, never more (Michael's answer of 2026-12-14,
//    received before 1:42 PM CT, for both watches), and after 3 failed rounds in a row the window stops. A round still running when the next is due is
//    skipped, not stacked.
import type { Bar } from "./screen.ts";
import { cappedAt } from "./capped.ts";
import type { DayRecord } from "./store.ts";

// Both watches read every 15 s: the shadow watch since Michael's decision 3 of 2026-12-14 (before 11:18 AM CT), and the switched-off list
// step since his item 3 of 2026-12-14 (after the 12:30 review): "The switched-off list step reads every 15 seconds, like the shadow watch,
// so the shadow shows what the real step would do."
export const WATCH_POLL_MS = 15_000;
// The waits after a failed round (Michael's answer of 2026-12-14, received before 1:42 PM CT, word for word: "After a failed read: wait 15 s, then
// 30 s for every further retry (never above 30 s), and stop after 3 failures in a row as today. Same for both watches.").
export const WATCH_FAILURE_WAITS_MS = [15_000, 30_000] as const;
// Michael's decision 2 of 2026-12-14: "Change the hold rule to judge only the reads that exist: a missing read is not a failure, as long as at
// least 80% of the reads in the window are present (otherwise the name fails)."
export const HOLD_MIN_PRESENT = 0.8;
export const WATCH_LIST_MINUTES = 15; // the list time on paper: 15 minutes after the open (Michael's answer 2 of 2026-12-12)
export const WATCH_LIST_SIZE = 30; // Michael's answer 11 of 2026-12-13: "On paper, a list of 30"
export const WATCH_BATCH = 100; // names per snapshot request (a guess until step 0 measures it)
export const WATCH_REQUEST_TIMEOUT_MS = 10_000;
export const WATCH_ROUND_LIMIT_MS = 15_000;
// No pause-window round starts later than this before the pause: the close-out's quiet time (CLOSEOUT_QUIET_MS, 10 s) plus a round's own
// limit (WATCH_ROUND_LIMIT_MS, 15 s), so a round started by then reaches its limit no later than the quiet time begins (Michael's item 2
// of 2026-12-14, after the 12:30 review: "a round is never cut off there"). The last read is due WATCH_PASS_SLACK_MS earlier (30 s).
export const WATCH_PAUSE_GAP_MS = 25_000;
export const WATCH_PASS_SLACK_MS = 5_000; // the worker's pass runs every 5 s: a window's last round is due this long before its deadline
export const WATCH_MAX_FAILED_ROUNDS = 3;
export const WATCH_PREFILTER_WAITS_MS = [30_000, 60_000];
export const WATCH_MIN_PRICE = 10;
export const WATCH_MIN_SESSIONS = 4;
export const WATCH_DEFAULT_MAX_PRICE = 500; // when the largest position is not decided at the pre-filter (today's screen's maximum)
// The opening-price record (Michael, 2026-12-14, night; records only): after the open window's row, the first IEX trade at or after the open
// for every watched name, read from the trades history in three spans (the open to 10 s after, to 60 s after, to the window's deadline), each
// span only for the names with no trade found yet. Bounds (his standing rule of 2026-11-13): at most 5 pages a span; each page tried at most 3
// times, waiting 2 s and then 4 s; each request's own limit is at most 10 s; the whole read stops at 60 s; none starts while busy().
export const OPEN_TRADE_SPAN_ENDS_MS = [10_000, 60_000] as const; // after the open; the last span runs to the open window's deadline
export const OPEN_TRADE_MAX_PAGES = 5;
export const OPEN_TRADE_TRY_WAITS_MS = [2_000, 4_000] as const;
export const OPEN_TRADE_READ_LIMIT_MS = 60_000;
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
  // One page of the trades history (the opening-price record). Unset: no record, and nothing else changes.
  trades?: (symbols: string[], startIso: string, endIso: string, pageToken: string | null, timeoutMs: number) => Promise<SnapshotAnswer>;
  // One page of one-minute bars on the snapshot reads' feed (the pause reference record). Unset: no previous-list price and no outcomes.
  minuteBars?: (symbols: string[], startIso: string, endIso: string, pageToken: string | null, timeoutMs: number) => Promise<SnapshotAnswer>;
  // True while a close-out or a sale is near or running (the worker's own view); read before each round and each request.
  busy: () => boolean;
  sleep?: (ms: number) => Promise<void>;
  // The elapsed-time clock for a round's 15 s limit and the request time limits (Date.now unless a test gives its own).
  clock?: () => number;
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
  cushionFraction: number | null; // the capped-entry cushion as a fraction (0.002 for "on 0.20"), or null when capped entries are off
  liveList: readonly string[];
  // Today's 8:15 step has finished (the day phase "screen"): with the after-open list on, the live list stays empty until the list time, so
  // the pre-filter also starts on this (the fix of 2026-12-16 night; without it the shadow watch never started in that mode).
  screenDone?: boolean;
  // The pause reference record (item 2 of 2026-12-16 evening): for each pause, when the list before it went live (ms), or null with why.
  prevListAt?: ReadonlyArray<number | null>;
  prevListWhy?: ReadonlyArray<string | null>;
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
  endMs: number; // the latest round counted (the list-time round may start up to a pass after the list time)
  listAtMs?: number; // the list time: the window's last round must be good and start at or after it, or there is no list (section 3.2)
  tradeDate: string; // Eastern date, to check the day bar is today's
  preset: Preset;
  ceilingUsd: number | null;
  cushionFraction: number | null;
  size: number;
  pollMs: number; // the interval the rounds were read at: the hold rule's grid (WATCH_POLL_MS, 15 s, for both watches)
  // The opening-price record only (Michael, 2026-12-14, night): for kind "open", each name's opening price to use in place of the IEX day bar's
  // open (its first trade at or after the open); a name not in the map keeps the day bar's open. Never given by the list step.
  openRefs?: ReadonlyMap<string, number>;
  // The opening-price record only: when given, filled with each watched name's outcome, "qualified" (passed every check; the list is the top
  // `size` of these) or its skip reason. The result is the same with or without it.
  outcomes?: Record<string, string>;
  // The pause reference record only (Michael's item 2 of 2026-12-16 evening; records only): for kind "pause", each name's reference price in
  // place of the window's first round; a name not in the map has no start price. Never given by the live list steps (worker.ts).
  pauseRefs?: ReadonlyMap<string, number>;
}

export interface ListResult {
  list: Array<{ symbol: string; chgPct: number; dollarVolume: number; price: number }>;
  skips: Record<string, number>;
  qualified: number;
  // Recorded only: the hold rule is on and some grid slot in its span had no good round, or a round in it was not good (failed or abandoned
  // as busy). Since Michael's decision 2 of 2026-12-14 it fails nothing by itself; holdThin does. The hold minutes in force (the smaller of N and the window less 1).
  holdGap?: boolean;
  holdMinutes?: number;
  // Decision 2 of 2026-12-14: the hold span's grid slots, how many had a good round, how many are needed (80%, rounded up), and whether
  // fewer than that had one (then no name can pass the hold: the data is too thin to check it).
  holdSlots?: number;
  holdSlotsGood?: number;
  holdSlotsNeeded?: number;
  holdThin?: boolean;
}

// The would-be list from a window's rounds (sections 3.3, 4.1 step 2 and 6). Fails closed: a name with any missing piece is skipped, with why.
export function wouldBeList(watchSet: readonly string[], rounds: readonly Round[], o: ListOptions): ListResult {
  const skips: Record<string, number> = {};
  const outcomes: Record<string, string> = o.outcomes ?? {};
  const skip = (why: string, sym?: string) => {
    skips[why] = (skips[why] ?? 0) + 1;
    if (sym !== undefined) outcomes[sym] = why;
  };
  const start = o.kind === "pause" ? Math.max(o.windowStartMs, o.endMs - o.preset.windowMinutes * 60_000) : o.windowStartMs;
  const inWin = rounds.filter((r) => r.at >= start && r.at <= o.endMs);
  const okRounds = inWin.filter((r) => r.ok);
  // No usable watch data at the list time means no list (section 3.2): the window's last round must be good, and (when the list time is given)
  // must have started at or after it. A failed or missing list-time round, or a window stopped after failures, skips every name.
  const lastAny = inWin[inWin.length - 1];
  const last = lastAny && lastAny.ok && (o.listAtMs === undefined || lastAny.at >= o.listAtMs) ? lastAny : undefined;
  // The pause reference is the window's first round (section 3.3); a failed first round is no start price, not a later round's price.
  const firstGrid = o.windowStartMs + Math.ceil((start - o.windowStartMs) / o.pollMs) * o.pollMs;
  const first = inWin[0] && inWin[0].at < firstGrid + o.pollMs ? inWin[0] : undefined;
  const ceiling = o.ceilingUsd !== null && o.ceilingUsd > 0 ? o.ceilingUsd / (1 + (o.cushionFraction ?? 0)) : null;
  // The hold rule's span: the smaller of N and the window's minutes less 1, on the rounds' grid (o.pollMs) from the window's start. Decision 2
  // of 2026-12-14: only the reads that exist are judged. A grid slot holds a name's read when a good round started within that slot has a
  // price for it; a failed, busy-abandoned or skipped round counts as a missing read for presence, not a failure. The name is held when at
  // least 80% of the span's slots (rounded up) hold its read from a good round, every read it has in the span (from any round, a cut-short
  // one too: a read that exists is judged, group 1 round 1 B1) is at or above the reference, and the latest minute bar's low is too; otherwise it fails ("too few reads in the hold time" or "not held above the reference").
  const windowMin = (o.endMs - start) / 60_000;
  const holdMin = o.preset.holdMinutes > 0 ? Math.min(o.preset.holdMinutes, Math.max(0, Math.floor(windowMin) - 1)) : 0;
  const gridEnd = o.windowStartMs + Math.floor((o.endMs - o.windowStartMs) / o.pollMs) * o.pollMs;
  const holdFrom = gridEnd - holdMin * 60_000;
  const gridTimes: number[] = [];
  if (holdMin > 0) for (let g = holdFrom; g <= gridEnd; g += o.pollMs) if (g >= start) gridTimes.push(g);
  if (holdMin > 0 && o.listAtMs !== undefined && o.listAtMs > gridEnd && o.listAtMs <= o.endMs) gridTimes.push(o.listAtMs);
  const holdRounds = holdMin > 0 ? inWin.filter((r) => r.at >= holdFrom) : [];
  // Each slot's good rounds (a slot runs from its grid time to the next one, the last for one interval).
  const slotRounds = gridTimes.map((g, i) => holdRounds.filter((r) => r.ok && r.at >= g && r.at < (gridTimes[i + 1] ?? g + o.pollMs)));
  const slotsGood = slotRounds.filter((rs) => rs.length > 0).length;
  const slotsNeeded = Math.ceil(HOLD_MIN_PRESENT * gridTimes.length);
  const holdThin = holdMin > 0 && (gridTimes.length === 0 || slotsGood < slotsNeeded);
  const out: ListResult["list"] = [];
  // Recorded: some slot had no good round, or a round in the span was not good (failed or abandoned as busy): a gap in the data, since
  // decision 2 no longer a failure by itself.
  const holdGap = holdMin > 0 && !(slotsGood === gridTimes.length && gridTimes.length > 0 && holdRounds.every((r) => r.ok));
  const holdInfo = holdMin > 0 ? { holdSlots: gridTimes.length, holdSlotsGood: slotsGood, holdSlotsNeeded: slotsNeeded, holdThin } : {};
  if (!last) {
    for (const sym of watchSet) skip("no usable watch data at the list time", sym);
    return { list: [], skips, qualified: 0, holdGap, holdMinutes: holdMin, ...holdInfo };
  }
  for (const sym of watchSet) {
    const now = last.reads.get(sym);
    if (!now || now.p === null || now.tt === null) { skip("no read", sym); continue; }
    if (now.tt < start) { skip(o.kind === "open" ? "no trade since the open" : "no trade in the window", sym); continue; }
    let ref: number | null;
    if (o.kind === "open") ref = o.openRefs?.has(sym) ? o.openRefs.get(sym)! : now.dayO !== null && now.dayT !== null && dayIsToday(now.dayT, o.tradeDate) ? now.dayO : null;
    else if (o.pauseRefs) ref = o.pauseRefs.get(sym) ?? null;
    else ref = first && first.ok ? (first.reads.get(sym)?.p ?? null) : null;
    if (ref === null || !(ref > 0)) { skip(o.kind === "open" ? "no opening price" : "no start price", sym); continue; }
    const chg = ((now.p - ref) / ref) * 100;
    if (!(chg > o.preset.upPct)) { skip("not up enough", sym); continue; }
    if (holdMin > 0) {
      // The latest minute bar's low at or above the reference (a bar from before the window does not count); no minute bar fails closed.
      if (now.mL === null || now.mT === null) { skip("no minute bar", sym); continue; }
      const has = (r: Round) => typeof r.reads.get(sym)?.p === "number";
      const present = slotRounds.filter((rs) => rs.some(has)).length;
      if (gridTimes.length === 0 || present < slotsNeeded) { skip("too few reads in the hold time", sym); continue; }
      const held = holdRounds.every((r) => !has(r) || r.reads.get(sym)!.p! >= ref!) && (now.mT < start || now.mL >= ref);
      if (!held) { skip("not held above the reference", sym); continue; }
    }
    if (ceiling === null) { skip("no decided ceiling", sym); continue; }
    if (!(now.p < ceiling)) { skip("above the ceiling", sym); continue; }
    let dv: number | null;
    if (o.kind === "open") dv = now.dayV !== null && now.dayVW !== null ? now.dayV * now.dayVW : null;
    else {
      // The volume in the window from today's day bar at both ends (a day bar from another day is no volume).
      const r0 = first && first.ok ? first.reads.get(sym) : undefined;
      const today = (x: NameRead | undefined) => x !== undefined && x.dayV !== null && x.dayT !== null && dayIsToday(x.dayT, o.tradeDate);
      const prices = okRounds.map((r) => r.reads.get(sym)?.p).filter((p): p is number => typeof p === "number");
      dv = today(r0) && today(now) && prices.length > 0 ? Math.max(0, now.dayV! - r0!.dayV!) * (prices.reduce((a, b) => a + b, 0) / prices.length) : null;
    }
    if (dv === null) { skip("no volume", sym); continue; }
    out.push({ symbol: sym, chgPct: Math.round(chg * 100) / 100, dollarVolume: Math.round(dv), price: now.p });
    outcomes[sym] = "qualified";
  }
  out.sort((a, b) => b.dollarVolume - a.dollarVolume || a.symbol.localeCompare(b.symbol));
  return { list: out.slice(0, o.size), skips, qualified: out.length, holdGap, holdMinutes: holdMin, ...holdInfo };
}

// The capped-entry cushion for the would-be list, as a fraction: cappedAt gives percent (0.2 for a stored "on 0.20"), so 0.002.
export function shadowCushion(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, now: Date): number | null {
  const pct = cappedAt(day, now);
  return pct === null ? null : pct / 100;
}

// The day bar is today's: its time falls on the trading date in New York.
export function dayIsToday(dayT: string, tradeDate: string): boolean {
  const t = Date.parse(dayT);
  if (!Number.isFinite(t)) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)) === tradeDate;
}

// The earliest trade of each symbol in one page of a multi-symbol trades answer ({ trades: { SYM: [{ t, p }, ...] } }); a trade with no price
// above 0 or no time is left out.
export function firstTradesFromPage(body: Record<string, unknown>): Map<string, { p: number; t: number }> {
  const out = new Map<string, { p: number; t: number }>();
  const trades = body && typeof body === "object" ? (body as { trades?: unknown }).trades : undefined;
  if (!trades || typeof trades !== "object") return out;
  for (const [sym, list] of Object.entries(trades as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const p = num((raw as { p?: unknown } | null)?.p);
      const t = ms((raw as { t?: unknown } | null)?.t);
      if (p === null || !(p > 0) || t === null) continue;
      const prev = out.get(sym);
      if (!prev || t < prev.t) out.set(sym, { p, t });
    }
  }
  return out;
}

export interface OpenCompare {
  // Per watched name: [the IEX day bar's open, the first trade's price, the first trade's seconds after the open] (null where there is none).
  opens: Record<string, [number | null, number | null, number | null]>;
  differ: number; // names with both prices that differ
  medianAbsDiffPct: number | null;
  maxAbsDiffPct: number | null;
  presets: Record<string, { dayBar: { qualified: number; listed: number }; firstTrade: { qualified: number; listed: number }; changed: string[]; listAdded: string[]; listRemoved: string[] }>;
}

// The comparison (pure): the would-be open list of each preset with the day bar's open, as the row has it, and with the first trade in its
// place where one was found; and every name whose qualification would change, with both outcomes. A name with no first trade found keeps
// the day bar's open in both, so it never shows as changed.
export function compareOpens(watchSet: readonly string[], rounds: readonly Round[], base: Omit<ListOptions, "openRefs" | "preset" | "outcomes">, firsts: ReadonlyMap<string, { p: number; t: number }>): OpenCompare {
  const lastOk = [...rounds].reverse().find((r) => r.ok);
  const opens: OpenCompare["opens"] = {};
  const diffs: number[] = [];
  for (const sym of watchSet) {
    const r = lastOk?.reads.get(sym);
    const dayO = r && r.dayO !== null && r.dayT !== null && dayIsToday(r.dayT, base.tradeDate) ? r.dayO : null;
    const ft = firsts.get(sym);
    opens[sym] = [dayO, ft ? ft.p : null, ft ? Math.round((ft.t - base.openAtMs) / 100) / 10 : null];
    if (dayO !== null && dayO > 0 && ft) diffs.push(Math.abs(((ft.p - dayO) / dayO) * 100));
  }
  const refs = new Map([...firsts].filter(([s]) => watchSet.includes(s)).map(([s, ft]) => [s, ft.p]));
  const presets: OpenCompare["presets"] = {};
  for (const preset of PRESETS) {
    const oa: Record<string, string> = {};
    const ob: Record<string, string> = {};
    const a = wouldBeList(watchSet, rounds, { ...base, preset, outcomes: oa });
    const b = wouldBeList(watchSet, rounds, { ...base, preset, openRefs: refs, outcomes: ob });
    const changed = watchSet.filter((s) => refs.has(s) && (oa[s] === "qualified") !== (ob[s] === "qualified")).map((s) => `${s} dayBar: ${oa[s] ?? "none"}; firstTrade: ${ob[s] ?? "none"}`);
    const la = new Set(a.list.map((x) => x.symbol));
    const lb = new Set(b.list.map((x) => x.symbol));
    presets[preset.name] = { dayBar: { qualified: a.qualified, listed: la.size }, firstTrade: { qualified: b.qualified, listed: lb.size }, changed, listAdded: [...lb].filter((s) => !la.has(s)), listRemoved: [...la].filter((s) => !lb.has(s)) };
  }
  const sorted = [...diffs].sort((x, y) => x - y);
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  return { opens, differ: diffs.filter((d) => d > 0).length, medianAbsDiffPct: sorted.length ? r3(sorted[Math.floor((sorted.length - 1) / 2)]!) : null, maxAbsDiffPct: sorted.length ? r3(sorted[sorted.length - 1]!) : null, presets };
}

// The next round's wait after a failure: 15 s after the first, 30 s after each further one, never more; for both watches.
export function failureWaitMs(failures: number): number {
  return failures <= 1 ? WATCH_FAILURE_WAITS_MS[0] : WATCH_FAILURE_WAITS_MS[1];
}

// ---------------- the pause reference record (pure parts; Michael's item 2 of 2026-12-16 evening; records only) ----------------

// The references judged at each pause, side by side: the shadow window's first round (15 minutes before the pause), the day's opening price
// (the IEX day bar's open, and the first IEX trade at or after the open where the opening-price record found one: Michael decides the opening
// price after Friday's close), and the price when the previous list went live. The price at the pause (the window's last round) is the price
// each is judged against, so it is recorded beside them but is not itself a reference (against itself no name is ever up).
export const PAUSE_REFS = ["windowStart", "dayBarOpen", "firstTradeOpen", "previousList"] as const;
export type PauseRef = (typeof PAUSE_REFS)[number];
export const PAUSE_OUTCOME_MINUTES = [60, 90] as const;
export const BAR_LOOKBACK_MS = 15 * 60_000; // a price at time T: the close of the last one-minute bar that ended at or before T, within 15 minutes
export const FOLLOW_TRY_WAITS_MS = [30_000, 60_000] as const; // a follow-up read: at most 3 tries, 30 s then 60 s apart
export const FOLLOW_BUSY_WAIT_MS = 15_000; // a follow-up due while busy waits this long, never past its deadline
export const REFS_DUE_AFTER_PAUSE_MS = 60_000; // the previous-list read, after the pause's close-out has begun (it runs while not busy)
export const REFS_DEADLINE_AFTER_PAUSE_MS = 20 * 60_000;
export const OUTCOME_DUE_AFTER_MS = 2 * 60_000; // the outcome read, 2 minutes after the 90-minute mark (its minute bar has ended)
export const OUTCOME_DEADLINE_AFTER_MS = 30 * 60_000;
export const BARS_MAX_PAGES = 5;
export const BARS_PAGE_TRY_WAITS_MS = [2_000, 4_000] as const;
export const BARS_READ_LIMIT_MS = 60_000;

// One page of a multi-symbol bars answer ({ bars: { SYM: [{ t, c }, ...] } }) added to `into`; a bar with no close above 0 or no time is left out.
export function addBarsFromPage(body: Record<string, unknown>, into: Map<string, Array<{ t: number; c: number }>>): void {
  const bars = body && typeof body === "object" ? (body as { bars?: unknown }).bars : undefined;
  if (!bars || typeof bars !== "object") return;
  for (const [sym, list] of Object.entries(bars as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const out = into.get(sym) ?? [];
    for (const raw of list) {
      const c = num((raw as { c?: unknown } | null)?.c);
      const t = ms((raw as { t?: unknown } | null)?.t);
      if (c === null || !(c > 0) || t === null) continue;
      out.push({ t, c });
    }
    into.set(sym, out);
  }
}

// A name's price at time T from its one-minute bars: the close of the last bar that ended at or before T (a bar's time is its start, so it
// ends a minute later) and started within the lookback; null when there is none (no trade on the feed in those 15 minutes).
export function priceAt(bars: readonly { t: number; c: number }[] | undefined, atMs: number, lookbackMs = BAR_LOOKBACK_MS): number | null {
  let best: { t: number; c: number } | null = null;
  for (const b of bars ?? []) if (b.t + 60_000 <= atMs && b.t >= atMs - lookbackMs && (best === null || b.t > best.t)) best = b;
  return best ? best.c : null;
}

// When the list before each pause went live, from the stored day phases (the phase names are list-hold.ts's writtenPhase(0) and (1), and
// rescreen.ts's rescreenPhase(1), written out here so this file imports neither; a test pins them). Pause 1: the after-open list's
// "written" time; with the after-open list off, the 8:15 list went out before the open, so there is no price for it. Pause 2: the first
// pause's list ("written" time in the after-open mode, else the daily-bar re-screen's "done" time).
export function prevListTimes(phases: Readonly<Record<string, string>>, afterOpenOn: boolean): { prevListAt: Array<number | null>; prevListWhy: Array<string | null> } {
  const firstTime = (v: string | undefined, at = 0): number | null => {
    if (typeof v !== "string") return null;
    const t = Date.parse(v.split("|")[at] ?? "");
    return Number.isFinite(t) ? t : null;
  };
  const p1 = afterOpenOn ? firstTime(phases.listWritten) : null;
  const why1 = p1 !== null ? null : afterOpenOn ? "no list went live at the list time" : "the 8:15 list went out before the open";
  const r1 = phases.rescreen1;
  const p2 = firstTime(phases.listWritten1) ?? (typeof r1 === "string" && r1.startsWith("done|") ? firstTime(r1, 1) : null);
  const why2 = p2 !== null ? null : "no list went live at the first pause";
  return { prevListAt: [p1, p2], prevListWhy: [why1, why2] };
}

function changePct(from: number | null | undefined, to: number | null): number | null {
  return typeof from === "number" && from > 0 && to !== null ? Math.round(((to - from) / from) * 10_000) / 100 : null;
}

// The outcome summary for one set of names: how many had a price, and the mean and median change, at one mark.
export function outcomeStats(changes: ReadonlyArray<number | null>): { n: number; mean: number | null; median: number | null } {
  const xs = changes.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (xs.length === 0) return { n: 0, mean: null, median: null };
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const mid = xs.length % 2 ? xs[(xs.length - 1) / 2]! : (xs[xs.length / 2 - 1]! + xs[xs.length / 2]!) / 2;
  return { n: xs.length, mean: r2(xs.reduce((a, b) => a + b, 0) / xs.length), median: r2(mid) };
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
  failCauses: Record<string, number>; // failed rounds by cause: "busy", "time limit", "http 429" and the like, "error"
}

// A pause's reference record still to finish (in memory only: a restart loses it, as it loses the windows).
interface PauseFollow {
  date: string;
  key: string; // "pause1", "pause2"
  pauseMs: number;
  closeMs: number;
  stage: "refs" | "outcome";
  set: string[];
  rounds: Round[]; // kept until the references are judged, then dropped
  base: Omit<ListOptions, "preset" | "pauseRefs" | "outcomes">;
  firstAt: number | null;
  lastAt: number;
  refs: Record<PauseRef, Map<string, number>>;
  atPause: Map<string, number>;
  prevAt: number | null;
  prevWhy: string | null;
  prevDone?: boolean; // the previous list's price read has ended (kept across a judging held back by busy)
  prevRead?: BarsRead;
  prevNote?: string | null;
  qualified: Record<string, Record<string, string[]>>;
  nextAt: number;
  deadline: number;
  tries: number;
  finished: boolean;
}

interface BarsRead {
  bars: Map<string, Array<{ t: number; c: number }>>;
  complete: boolean;
  cause: string | null;
  requests: number;
  pages: number;
  minRateRemaining: number | null;
}

export class ShadowWatch {
  private readonly d: ShadowDeps;
  private date: string | null = null;
  private watchSet: string[] | null = null;
  private prefilterState: { tries: number; nextAt: number; running: boolean; done: boolean } = { tries: 0, nextAt: 0, running: false, done: false };
  private windows = new Map<string, WindowState>();
  private roundRunning = false;
  private lastCtx: PassContext | null = null;
  private passErrors = 0;
  private readonly clock: () => number;
  private warm: { since: number; counts: Map<string, number>; at: Map<string, number>; reportAt: number; reported: boolean } | null = null;
  // The pause reference record (item 2 of 2026-12-16 evening; records only).
  private openFirsts: Map<string, { p: number; t: number }> | null = null;
  private follows: PauseFollow[] = [];
  private followRunning = false;

  constructor(deps: ShadowDeps) {
    this.d = deps;
    this.clock = deps.clock ?? (() => Date.now());
  }

  // Called by the worker on every pass. Never throws, never waits.
  onPass(ctx: PassContext): void {
    try {
      this.step(ctx);
    } catch (err) {
      // At most 5 stored warnings a day from the pass (a fault that repeats every pass would otherwise write about 720 rows an hour).
      this.passErrors++;
      if (this.passErrors <= 5) this.d.log("warn", "shadow_error", { where: "pass", error: String((err as Error)?.message ?? err).slice(0, 200), count: this.passErrors, ...(this.passErrors === 5 ? { furtherSuppressedToday: true } : {}) });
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
    this.lastCtx = ctx;
    const now = this.d.now().getTime();
    const open = ctx.openAt.getTime();
    // The pre-filter, from 14 minutes before the open until 2 minutes before it, and only once today's list is stored: the 8:15 screen has
    // finished, so the pre-filter's daily-bars read never competes with the screen's own reads for the market-data rate limit.
    const pf = this.prefilterState;
    if (!pf.done && !pf.running && (ctx.liveList.length > 0 || ctx.screenDone === true) && now >= open - 14 * 60_000 && now < open - 2 * 60_000 && now >= pf.nextAt) this.startPrefilter(ctx);
    if (!this.watchSet) return;
    // The windows.
    const listAt = open + WATCH_LIST_MINUTES * 60_000;
    this.ensureWindow("open", open, listAt, listAt + WATCH_PASS_SLACK_MS);
    if (!this.warm) this.warm = { since: listAt, counts: new Map(ctx.liveList.map((s) => [s, 0])), at: new Map(), reportAt: listAt + WARMUP_REPORT_MINUTES * 60_000, reported: false };
    // A pause window's last round is due 30 s before the pause and none starts later than 25 s before it (WATCH_PAUSE_GAP_MS).
    ctx.pauses.forEach((p, i) => this.ensureWindow(`pause${i + 1}`, p.getTime() - WATCH_WINDOW_MINUTES * 60_000, p.getTime() - WATCH_PAUSE_GAP_MS - WATCH_PASS_SLACK_MS, p.getTime() - WATCH_PAUSE_GAP_MS));
    for (const w of this.windows.values()) {
      if (w.done) continue;
      // The row as soon as the list-time round has finished (runRound writes it then); this is the fallback: by the deadline, when the
      // list-time round failed or never ran (no round starts at or after the deadline).
      if (!this.roundRunning && (w.nextAt === Infinity || now >= w.deadlineMs)) {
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
      this.runRound(w).catch(() => undefined); // never an unhandled rejection (main.ts exits on one)
    }
    // The pause reference record's later reads (one at a time, never during a round).
    this.stepFollows(now);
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
    this.passErrors = 0;
    this.watchSet = null;
    this.prefilterState = { tries: 0, nextAt: 0, running: false, done: false };
    this.windows = new Map();
    this.warm = null;
    this.openFirsts = null;
    this.follows = [];
  }

  private ensureWindow(key: string, startMs: number, endMs: number, deadlineMs: number): void {
    if (this.windows.has(key) || !(endMs > startMs) || !(deadlineMs >= endMs)) return;
    this.windows.set(key, { key, startMs, endMs, deadlineMs, rounds: [], nextAt: startMs, failures: 0, stopped: false, done: false, skippedBusy: 0, minRate: null, roundMs: [], failCauses: {} });
  }

  private startPrefilter(ctx: PassContext): void {
    const pf = this.prefilterState;
    pf.running = true;
    pf.tries++;
    const date = ctx.date;
    const t0 = this.clock();
    void (async () => {
      try {
        const universe = await this.d.universe();
        const end = new Date(this.d.now().getTime() - 16 * 60_000).toISOString();
        const start = new Date(this.d.now().getTime() - 12 * 86_400_000).toISOString();
        const bars = await this.d.dailyBars(universe, start, end);
        const tradable = await this.d.tradableSymbols();
        if (this.date !== date) return;
        // The newest daily bar's date, as the 8:15 screen logs it (a partial bar for today would show here).
        let newest: string | null = null;
        for (const list of bars.values()) for (const b of list) if (newest === null || b.t > newest) newest = b.t;
        const maxPrice = ctx.ceilingUsd !== null && ctx.ceilingUsd > 0 ? ctx.ceilingUsd : WATCH_DEFAULT_MAX_PRICE;
        const r = prefilter(bars, tradable, { maxPrice, minDollarVolume: this.d.minDollarVolume, size: this.d.watchSetSize });
        this.watchSet = r.set;
        pf.done = true;
        this.d.log("info", "shadow_watch_set", { date, size: r.set.length, passFloor: r.passFloor, passTradable: r.passTradable, smallestAvgDollarVolume: r.smallestAvg === null ? null : Math.round(r.smallestAvg), maxPrice, floor: this.d.minDollarVolume, universe: universe.length, tradable: tradable.size, newestBarDate: newest === null ? null : newest.slice(0, 10), tries: pf.tries, ms: this.clock() - t0, fixedInCode: { minPrice: WATCH_MIN_PRICE, pollMs: WATCH_POLL_MS, holdMinPresent: HOLD_MIN_PRESENT, presets: PRESETS.map((p) => p.name) } });
      } catch (err) {
        const last = pf.tries >= 1 + WATCH_PREFILTER_WAITS_MS.length;
        if (last) pf.done = true;
        else pf.nextAt = this.d.now().getTime() + WATCH_PREFILTER_WAITS_MS[pf.tries - 1]!;
        this.d.log("warn", "shadow_error", { where: "prefilter", date, tries: pf.tries, givenUp: last, error: String((err as Error)?.message ?? err).slice(0, 200) });
      } finally {
        pf.running = false;
      }
    })().catch(() => undefined); // never an unhandled rejection (main.ts exits on one)
  }

  // The opening-price record (Michael, 2026-12-14, night; records only, never waited on): the first trade at or after the open for every
  // watched name, then one row comparing it with the day bar's open (compareOpens). A span read in full (no page left) passes the names with
  // no trade in it to the next span; a span cut short (busy, the 60 s limit, the page limit, or a page failed 3 times) leaves the names it did
  // not reach "unknown", and no later span is read. Names with no trade by the window's deadline are "none".
  private startOpenCompare(date: string, set: readonly string[], rounds: readonly Round[], deadlineMs: number, base: Omit<ListOptions, "openRefs" | "preset" | "outcomes">): void {
    const trades = this.d.trades!;
    const sleep = this.d.sleep ?? ((n: number) => new Promise<void>((r) => setTimeout(r, n)));
    const t0 = this.clock();
    const left = () => OPEN_TRADE_READ_LIMIT_MS - (this.clock() - t0);
    const open = base.openAtMs;
    void (async () => {
      const firsts = new Map<string, { p: number; t: number }>();
      const unknown: string[] = [];
      const spans: Array<Record<string, unknown>> = [];
      let pending = [...set];
      let requests = 0;
      let minRate: number | null = null;
      const bounds = [open, ...OPEN_TRADE_SPAN_ENDS_MS.map((x) => open + x), deadlineMs];
      for (let k = 0; k + 1 < bounds.length && pending.length > 0; k++) {
        const from = bounds[k]!;
        const to = bounds[k + 1]!;
        if (!(to > from)) continue;
        const names = pending;
        const seen = new Set<string>();
        let token: string | null = null;
        let pages = 0;
        let complete = false;
        let cause: string | null = null;
        for (;;) {
          if (pages >= OPEN_TRADE_MAX_PAGES) { cause = "page limit"; break; }
          let answer: SnapshotAnswer | null = null;
          for (let tr = 0; tr < 1 + OPEN_TRADE_TRY_WAITS_MS.length; tr++) {
            if (tr > 0) await sleep(OPEN_TRADE_TRY_WAITS_MS[tr - 1]!);
            if (this.d.busy()) { cause = "busy"; break; }
            if (left() <= 0) { cause = "time limit"; break; }
            try {
              requests++;
              answer = await trades(names, new Date(from).toISOString(), new Date(to).toISOString(), token, Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, left())));
              cause = null;
              break;
            } catch (err) {
              const code = /answered (\d{3})/.exec(String((err as Error)?.message ?? ""));
              cause = code ? `http ${code[1]}` : "error";
            }
          }
          if (!answer) break;
          pages++;
          if (answer.rateRemaining !== null) minRate = minRate === null ? answer.rateRemaining : Math.min(minRate, answer.rateRemaining);
          for (const [s, ft] of firstTradesFromPage(answer.body)) {
            if (!names.includes(s)) continue;
            seen.add(s);
            const prev = firsts.get(s);
            if (!prev || ft.t < prev.t) firsts.set(s, ft);
          }
          const next = (answer.body as { next_page_token?: unknown }).next_page_token;
          token = typeof next === "string" && next.length > 0 ? next : null;
          if (!token) { complete = true; break; }
        }
        spans.push({ fromS: (from - open) / 1000, toS: (to - open) / 1000, names: names.length, found: seen.size, pages, complete, ...(cause ? { cause } : {}) });
        if (complete) pending = names.filter((s) => !seen.has(s));
        else {
          for (const s of names) if (!seen.has(s)) unknown.push(s);
          pending = [];
        }
      }
      if (this.date !== date) return;
      this.openFirsts = firsts; // for the pause reference record's "firstTradeOpen"
      const c = compareOpens(set, rounds, base, firsts);
      this.d.log("info", "shadow_open_compare", {
        date,
        watchSet: set.length,
        found: firsts.size,
        unknown,
        none: pending,
        spans,
        requests,
        ms: this.clock() - t0,
        minRateRemaining: minRate,
        differ: c.differ,
        medianAbsDiffPct: c.medianAbsDiffPct,
        maxAbsDiffPct: c.maxAbsDiffPct,
        presets: c.presets,
        opens: c.opens,
      });
    })().catch((err) => {
      try {
        this.d.log("warn", "shadow_error", { where: "open compare", error: String((err as Error)?.message ?? err).slice(0, 200) });
      } catch {
        /* records only */
      }
    }); // never an unhandled rejection (main.ts exits on one)
  }

  private async runRound(w: WindowState): Promise<void> {
    this.roundRunning = true;
    const started = this.d.now().getTime();
    const t0 = this.clock();
    const reads = new Map<string, NameRead>();
    let ok = true;
    let cause: string | null = null;
    const set = this.watchSet ?? [];
    try {
      for (let i = 0; i < set.length; i += WATCH_BATCH) {
        if (this.d.busy()) { ok = false; cause = "busy"; break; } // a close-out started: no further request
        if (this.clock() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; cause = "time limit"; break; }
        const left = Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS - (this.clock() - t0)));
        const a = await this.d.snapshots(set.slice(i, i + WATCH_BATCH), left);
        for (const [s, r] of parseSnapshots(a.body)) reads.set(s, r);
        if (a.rateRemaining !== null) w.minRate = w.minRate === null ? a.rateRemaining : Math.min(w.minRate, a.rateRemaining);
      }
      if (ok && this.clock() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; cause = "time limit"; }
    } catch (err) {
      ok = false;
      const code = /answered (\d{3})/.exec(String((err as Error)?.message ?? ""));
      cause = code ? `http ${code[1]}` : "error";
      if (w.failures === 0) this.d.log("warn", "shadow_error", { where: "round", window: w.key, error: String((err as Error)?.message ?? err).slice(0, 200) });
    } finally {
      w.rounds.push({ at: started, ok, reads });
      w.roundMs.push(this.clock() - t0);
      if (ok) {
        w.failures = 0;
        // The next round on the 15 s grid from the window's start (a slow round never stacks the next).
        const k = Math.floor((started - w.startMs) / WATCH_POLL_MS) + 1;
        w.nextAt = Math.min(w.startMs + k * WATCH_POLL_MS, w.endMs);
        if (started >= w.endMs) w.nextAt = Infinity;
      } else if (cause === "busy") {
        // Abandoned because a close-out or a sale started: counted, kept as not good (it never counts as a read present for the hold rule, but
        // any price it did read is still judged against the reference, so a dip fails the name; group 1 round 1 B1), and not a failure, so it never stops the window; the next round on the grid as usual.
        w.failCauses.busy = (w.failCauses.busy ?? 0) + 1;
        const k = Math.floor((started - w.startMs) / WATCH_POLL_MS) + 1;
        w.nextAt = started >= w.endMs ? started + WATCH_POLL_MS : Math.min(w.startMs + k * WATCH_POLL_MS, w.endMs);
      } else {
        w.failures++;
        const c = cause ?? "error";
        w.failCauses[c] = (w.failCauses[c] ?? 0) + 1;
        if (w.failures >= WATCH_MAX_FAILED_ROUNDS) w.stopped = true;
        w.nextAt = started + failureWaitMs(w.failures);
      }
      this.roundRunning = false;
      // The list-time round has finished: the window's row now (not at the next pass), so it lands within seconds of the list time.
      if (w.nextAt === Infinity && !w.done && this.lastCtx && this.lastCtx.date === this.date) {
        try {
          this.finishWindow(w, this.lastCtx);
        } catch (err) {
          this.d.log("warn", "shadow_error", { where: "finish", window: w.key, error: String((err as Error)?.message ?? err).slice(0, 200) });
        }
      }
    }
  }

  private finishWindow(w: WindowState, ctx: PassContext): void {
    w.done = true;
    const set = this.watchSet ?? [];
    const okRounds = w.rounds.filter((r) => r.ok);
    // At the list time: the list-time round (started from the list time up to the deadline) must be good, or both presets list nothing.
    const endMs = w.deadlineMs;
    const presets: Record<string, unknown> = {};
    let conservative: ListResult | null = null;
    for (const p of PRESETS) {
      const r = wouldBeList(set, w.rounds, { kind: w.key === "open" ? "open" : "pause", openAtMs: ctx.openAt.getTime(), windowStartMs: w.key === "open" ? ctx.openAt.getTime() : w.startMs, endMs, listAtMs: w.endMs, tradeDate: ctx.date, preset: p, ceilingUsd: ctx.ceilingUsd, cushionFraction: ctx.cushionFraction, size: WATCH_LIST_SIZE, pollMs: WATCH_POLL_MS });
      if (p.name === "conservative") conservative = r;
      // Decision 4 of 2026-12-14: both presets stay in the record. A preset with a hold rule also records its hold span's slots (decision 2).
      presets[p.name] = { qualified: r.qualified, listed: r.list.length, list: r.list.map((x) => `${x.symbol} ${x.chgPct}% ${x.price}`), skips: r.skips, ...(r.holdSlots !== undefined ? { holdSlots: r.holdSlots, holdSlotsGood: r.holdSlotsGood, holdSlotsNeeded: r.holdSlotsNeeded, holdGap: Boolean(r.holdGap) } : {}) };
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
      // The rounds that were not good, by cause: "busy" (abandoned because a close-out or a sale started; not counted as a failure), "time
      // limit", "http 429" and the like, "error".
      failedRounds: w.failCauses,
      // Each round's start, in seconds from the window's start ("x" marks a round that was not good: failed, or abandoned as busy), to check
      // no round ran during a close-out.
      roundTimes: w.rounds.map((r) => `${Math.round((r.at - w.startMs) / 1000)}${r.ok ? "" : "x"}`).join(","),
      medianRoundMs: sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null,
      maxRoundMs: sorted.length ? sorted[sorted.length - 1] : null,
      minRateRemaining: w.minRate,
      watchSet: set.length,
      ceilingUsd: ctx.ceilingUsd,
      cushionFraction: ctx.cushionFraction,
      presets,
      overlapWithLiveList: [...listed].filter((s) => live.has(s)).length,
      overlapWithProvisional30: w.key === "open" ? provisional.filter((s) => listed.has(s)).length : null,
    });
    // (The warm-up count, for today's listed names, was set up with the open window and counts from the list time.)
    // The opening-price record (records only): the open window's reads go to it, then are dropped with it.
    if (w.key === "open" && this.d.trades && set.length > 0) {
      try {
        this.startOpenCompare(ctx.date, set, w.rounds, w.deadlineMs, { kind: "open", openAtMs: ctx.openAt.getTime(), windowStartMs: ctx.openAt.getTime(), endMs, listAtMs: w.endMs, tradeDate: ctx.date, ceilingUsd: ctx.ceilingUsd, cushionFraction: ctx.cushionFraction, size: WATCH_LIST_SIZE, pollMs: WATCH_POLL_MS });
      } catch (err) {
        this.d.log("warn", "shadow_error", { where: "open compare", error: String((err as Error)?.message ?? err).slice(0, 200) });
      }
    }
    // The pause reference record (item 2 of 2026-12-16 evening; records only): queued here, finished later (followsStep).
    if (w.key !== "open") {
      try {
        this.queuePauseRefs(w, ctx, set);
      } catch (err) {
        this.d.log("warn", "shadow_error", { where: "pause refs", window: w.key, error: String((err as Error)?.message ?? err).slice(0, 200) });
      }
    }
    w.rounds = []; // the window's reads are not kept after its row (a queued pause record keeps its own reference until it is judged)
  }

  private queuePauseRefs(w: WindowState, ctx: PassContext, set: readonly string[]): void {
    const i = Number(w.key.slice("pause".length)) - 1;
    const pauseMs = ctx.pauses[i]?.getTime() ?? w.deadlineMs + WATCH_PAUSE_GAP_MS;
    const inWin = w.rounds.filter((r) => r.at >= w.startMs && r.at <= w.deadlineMs);
    const lastAny = inWin[inWin.length - 1];
    const last = lastAny && lastAny.ok && lastAny.at >= w.endMs ? lastAny : undefined;
    const first = inWin[0] && inWin[0].ok && inWin[0].at < w.startMs + WATCH_POLL_MS ? inWin[0] : undefined;
    const prevAt = ctx.prevListAt?.[i] ?? null;
    const prevWhy = prevAt === null ? (ctx.prevListWhy?.[i] ?? "no time for the previous list") : null;
    if (!last) {
      this.d.log("info", "shadow_pause_refs", { date: ctx.date, window: w.key, pauseAt: new Date(pauseMs).toISOString(), noPauseRead: "no good price read at the end of the window, so nothing is judged and no outcome is read" });
      return;
    }
    const refs: Record<PauseRef, Map<string, number>> = { windowStart: new Map(), dayBarOpen: new Map(), firstTradeOpen: new Map(), previousList: new Map() };
    const atPause = new Map<string, number>();
    for (const sym of set) {
      const now = last.reads.get(sym);
      if (now && typeof now.p === "number") atPause.set(sym, now.p);
      const p0 = first?.reads.get(sym)?.p;
      if (typeof p0 === "number") refs.windowStart.set(sym, p0);
      if (now && now.dayO !== null && now.dayT !== null && dayIsToday(now.dayT, ctx.date)) refs.dayBarOpen.set(sym, now.dayO);
      const ft = this.openFirsts?.get(sym);
      if (ft) refs.firstTradeOpen.set(sym, ft.p);
    }
    this.follows.push({
      date: ctx.date,
      key: w.key,
      pauseMs,
      closeMs: ctx.closeAt.getTime(),
      stage: "refs",
      set: [...set],
      rounds: w.rounds,
      base: { kind: "pause", openAtMs: ctx.openAt.getTime(), windowStartMs: w.startMs, endMs: w.deadlineMs, listAtMs: w.endMs, tradeDate: ctx.date, ceilingUsd: ctx.ceilingUsd, cushionFraction: ctx.cushionFraction, size: WATCH_LIST_SIZE, pollMs: WATCH_POLL_MS },
      firstAt: first ? first.at : null,
      lastAt: last.at,
      refs,
      atPause,
      prevAt,
      prevWhy,
      qualified: {},
      nextAt: pauseMs + REFS_DUE_AFTER_PAUSE_MS,
      deadline: pauseMs + REFS_DEADLINE_AFTER_PAUSE_MS,
      tries: 0,
      finished: false,
    });
  }

  // Each pass: at most one follow-up step at a time, never during a round, never while busy (a close-out near or running, or a sale), each
  // read with at most 3 tries (30 s, then 60 s apart) and a deadline (20 minutes after the pause for the references, 30 minutes after the
  // 90-minute mark for the outcomes). Group 1 round 1 (2026-12-16 night): no step of it runs while busy, the judging included (it yields
  // between its 8 list builds and stops when busy comes on); a busy spell is waited out in fixed 15 s steps, bounded by the deadline; past
  // its deadline the row is written with what it has, without judging ("not judged").
  private stepFollows(now: number): void {
    if (this.followRunning || this.roundRunning) return;
    for (const f of this.follows) {
      if (f.finished || f.date !== this.date || now < f.nextAt) continue;
      const expired = now > f.deadline;
      if (!expired && this.d.busy()) {
        f.nextAt = now + FOLLOW_BUSY_WAIT_MS;
        continue;
      }
      const needsRead = this.d.minuteBars !== undefined && (f.stage === "outcome" || (f.prevAt !== null && !f.prevDone));
      this.followRunning = true;
      this.runFollow(f, needsRead && !expired, expired)
        .catch((err) => {
          f.finished = true;
          this.d.log("warn", "shadow_error", { where: "pause follow", window: f.key, error: String((err as Error)?.message ?? err).slice(0, 200) });
        })
        .finally(() => {
          this.followRunning = false;
        });
      break;
    }
    this.follows = this.follows.filter((f) => !f.finished);
  }

  private async runFollow(f: PauseFollow, read: boolean, expired: boolean): Promise<void> {
    const lastTry = f.tries + 1 >= 1 + FOLLOW_TRY_WAITS_MS.length;
    if (f.stage === "refs") {
      if (read && f.prevAt !== null) {
        f.tries++;
        const r = await this.readBars(f.set, f.prevAt - BAR_LOOKBACK_MS, f.prevAt);
        if (!r.complete && !lastTry) {
          f.nextAt = this.d.now().getTime() + FOLLOW_TRY_WAITS_MS[f.tries - 1]!;
          return;
        }
        for (const sym of f.set) {
          const p = priceAt(r.bars.get(sym), f.prevAt);
          if (p !== null) f.refs.previousList.set(sym, p);
        }
        // Kept: a judging held back by busy later does not read again.
        f.prevDone = true;
        f.prevRead = r;
      }
      if (f.prevAt !== null && !f.prevDone) f.prevNote = expired ? "not read: busy until its deadline, 20 minutes after the pause" : !this.d.minuteBars ? "not read: no bars reader" : f.prevNote;
      if (expired) {
        this.writePauseRefs(f, false);
        return;
      }
      await this.judgePauseRefs(f);
      return;
    }
    const names = this.followNames(f);
    const at60 = f.pauseMs + PAUSE_OUTCOME_MINUTES[0] * 60_000;
    const at90 = f.pauseMs + PAUSE_OUTCOME_MINUTES[1] * 60_000;
    const end = Math.min(at90, f.closeMs);
    let r: BarsRead | null = null;
    if (read && end > at60 - BAR_LOOKBACK_MS) {
      f.tries++;
      r = await this.readBars(names, at60 - BAR_LOOKBACK_MS, end);
      if (!r.complete && !lastTry) {
        f.nextAt = this.d.now().getTime() + FOLLOW_TRY_WAITS_MS[f.tries - 1]!;
        return;
      }
    }
    this.writeOutcome(f, names, r, at60, at90, expired ? "not read: busy until its deadline, 30 minutes after the 90-minute mark" : !this.d.minuteBars ? "not read: no bars reader" : null);
  }

  private followNames(f: PauseFollow): string[] {
    const all = new Set<string>();
    for (const byPreset of Object.values(f.qualified)) for (const names of Object.values(byPreset)) for (const s of names) all.add(s);
    return f.set.filter((s) => all.has(s));
  }

  // The judging: 8 list builds (4 references times 2 presets), each in its own turn of the event loop, and each only while not busy; if busy
  // comes on, it stops, keeps nothing of this try and comes back 15 s later (the read, if any, is kept).
  private async judgePauseRefs(f: PauseFollow): Promise<void> {
    const qualified: Record<string, Record<string, string[]>> = {};
    for (const ref of PAUSE_REFS) {
      qualified[ref] = {};
      for (const preset of PRESETS) {
        await this.turn();
        if (this.date !== f.date) {
          f.finished = true;
          return;
        }
        if (this.d.busy()) {
          f.nextAt = this.d.now().getTime() + FOLLOW_BUSY_WAIT_MS;
          return;
        }
        const outcomes: Record<string, string> = {};
        wouldBeList(f.set, f.rounds, { ...f.base, preset, pauseRefs: f.refs[ref], outcomes });
        qualified[ref]![preset.name] = f.set.filter((s) => outcomes[s] === "qualified");
      }
    }
    f.qualified = qualified;
    this.writePauseRefs(f, true);
  }

  // One turn of the event loop (in tests, the given sleep).
  private turn(): Promise<void> {
    return this.d.sleep ? this.d.sleep(0) : new Promise<void>((res) => setImmediate(res));
  }

  private writePauseRefs(f: PauseFollow, judged: boolean): void {
    const r = f.prevRead;
    const note = f.prevNote;
    const counts: Record<string, Record<string, number>> = {};
    for (const [ref, byPreset] of Object.entries(f.qualified)) counts[ref] = Object.fromEntries(Object.entries(byPreset).map(([p, names]) => [p, names.length]));
    const prices: Record<string, Array<number | null>> = {};
    for (const sym of f.set) prices[sym] = [...PAUSE_REFS.map((ref) => f.refs[ref].get(sym) ?? null), f.atPause.get(sym) ?? null];
    const names = this.followNames(f);
    this.d.log("info", "shadow_pause_refs", {
      date: f.date,
      window: f.key,
      pauseAt: new Date(f.pauseMs).toISOString(),
      windowStartRound: f.firstAt === null ? null : new Date(f.firstAt).toISOString(),
      pauseRound: new Date(f.lastAt).toISOString(),
      previousListAt: f.prevAt === null ? null : new Date(f.prevAt).toISOString(),
      ...(f.prevWhy ? { previousListNote: f.prevWhy } : {}),
      ...(note ? { previousListRead: note } : {}),
      ...(r ? { read: { complete: r.complete, cause: r.cause, requests: r.requests, pages: r.pages, minRateRemaining: r.minRateRemaining, tries: f.tries } } : {}),
      ...(judged ? {} : { notJudged: "busy until its deadline, 20 minutes after the pause, so no reference was judged and no outcome is read" }),
      columns: [...PAUSE_REFS, "atPause"],
      prices,
      counts,
      qualified: f.qualified,
      outcomeNames: names.length,
    });
    f.rounds = [];
    if (!judged || names.length === 0) {
      f.finished = true;
      return;
    }
    const at90 = f.pauseMs + PAUSE_OUTCOME_MINUTES[1] * 60_000;
    f.stage = "outcome";
    f.tries = 0;
    f.nextAt = at90 + OUTCOME_DUE_AFTER_MS;
    f.deadline = at90 + OUTCOME_DEADLINE_AFTER_MS;
  }

  private writeOutcome(f: PauseFollow, names: string[], r: BarsRead | null, at60: number, at90: number, note: string | null): void {
    const marks = [at60, at90];
    const rows: Record<string, Array<number | null>> = {};
    const change = new Map<string, Array<number | null>>();
    for (const sym of names) {
      const p0 = f.atPause.get(sym) ?? null;
      const ps = marks.map((m) => (r && m <= f.closeMs ? priceAt(r.bars.get(sym), m) : null));
      const cs = ps.map((p) => changePct(p0, p));
      change.set(sym, cs);
      rows[sym] = [p0, ps[0]!, cs[0]!, ps[1]!, cs[1]!];
    }
    const byReference: Record<string, Record<string, unknown>> = {};
    for (const ref of PAUSE_REFS) {
      byReference[ref] = {};
      for (const preset of PRESETS) {
        const q = f.qualified[ref]?.[preset.name] ?? [];
        byReference[ref]![preset.name] = { names: q.length, at60: outcomeStats(q.map((s) => change.get(s)?.[0] ?? null)), at90: outcomeStats(q.map((s) => change.get(s)?.[1] ?? null)) };
      }
    }
    this.d.log("info", "shadow_pause_outcome", {
      date: f.date,
      window: f.key,
      pauseAt: new Date(f.pauseMs).toISOString(),
      at60: new Date(at60).toISOString(),
      at90: new Date(at90).toISOString(),
      ...(marks.some((m) => m > f.closeMs) ? { afterTheClose: marks.filter((m) => m > f.closeMs).map((m) => new Date(m).toISOString()) } : {}),
      ...(note ? { note } : {}),
      ...(r ? { read: { complete: r.complete, cause: r.cause, requests: r.requests, pages: r.pages, minRateRemaining: r.minRateRemaining, tries: f.tries } } : {}),
      columns: ["atPause", "at60", "chg60Pct", "at90", "chg90Pct"],
      names: rows,
      byReference,
    });
    f.finished = true;
  }

  // One-minute bars for the names between two times: at most 5 pages, each tried at most 3 times (2 s, then 4 s apart), 60 s in all, stopped
  // at once when busy. Records only; never throws.
  private async readBars(names: readonly string[], fromMs: number, toMs: number): Promise<BarsRead> {
    const out: BarsRead = { bars: new Map(), complete: false, cause: null, requests: 0, pages: 0, minRateRemaining: null };
    if (!this.d.minuteBars || names.length === 0 || !(toMs > fromMs)) return { ...out, complete: names.length === 0, cause: names.length === 0 ? null : "nothing to read" };
    const sleep = this.d.sleep ?? ((n: number) => new Promise<void>((res) => setTimeout(res, n)));
    const t0 = this.clock();
    const left = () => BARS_READ_LIMIT_MS - (this.clock() - t0);
    let token: string | null = null;
    for (;;) {
      if (out.pages >= BARS_MAX_PAGES) { out.cause = "page limit"; break; }
      let answer: SnapshotAnswer | null = null;
      for (let tr = 0; tr < 1 + BARS_PAGE_TRY_WAITS_MS.length; tr++) {
        if (tr > 0) await sleep(BARS_PAGE_TRY_WAITS_MS[tr - 1]!);
        if (this.d.busy()) { out.cause = "busy"; break; }
        if (left() <= 0) { out.cause = "time limit"; break; }
        try {
          out.requests++;
          answer = await this.d.minuteBars([...names], new Date(fromMs).toISOString(), new Date(toMs).toISOString(), token, Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, left())));
          out.cause = null;
          break;
        } catch (err) {
          const code = /answered (\d{3})/.exec(String((err as Error)?.message ?? ""));
          out.cause = code ? `http ${code[1]}` : "error";
        }
      }
      if (!answer) break;
      out.pages++;
      if (answer.rateRemaining !== null) out.minRateRemaining = out.minRateRemaining === null ? answer.rateRemaining : Math.min(out.minRateRemaining, answer.rateRemaining);
      addBarsFromPage(answer.body, out.bars);
      const next = (answer.body as { next_page_token?: unknown }).next_page_token;
      token = typeof next === "string" && next.length > 0 ? next : null;
      if (!token) { out.complete = true; break; }
    }
    return out;
  }
}
