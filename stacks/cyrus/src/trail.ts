// THE TRAILING STOP, WITH AN UNCAPPED MODE (Michael's approvals of 2026-11-30; the design: builds/c2-proposal-2026-11-30-trailing-stop.md,
// with his changes of the same day). Switched OFF until Michael sends `trail on uncapped`, off again every morning.
//
// While it is on, the stop of a position that has gained enough is raised behind the price by REPLACING the stop already resting at Alpaca (one
// PATCH, never a cancel and a new order), so by design the shares keep a stop throughout. The stop only ever goes up.
//
//   - Price: the lower of the last two live trades of that stock, both at most 10 s old by their own time; never a quote. The new stop is
//     strictly below the latest trade less the trail distance. Worked out again the moment the raise is sent.
//   - Only whole filled entries with both legs open and nothing sold; normal days only (never a load day or a load window).
//   - Each raise goes through the full sell gate (Alpaca's open orders, then positions, then the replace: 3 requests), only when the sell queue
//     is empty, one at a time in the account, at most 12 a minute and 3 in 5 s, with Alpaca's remaining at 100 or more, from the shared request
//     budget as lower-priority work (P2). Without room it is DROPPED, never left waiting. It is never retried.
//   - A raise counts only once a live update, the order list or a lookup shows the new stop in force. Until then the higher of the two stops is
//     assumed for pricing. "Accepted" is not "in force" (Alpaca's page).
//   - Guard: once a position's take-profit has filled part, its stop is never raised again and today's remainder handling takes over. (So an
//     exit pair, which exists only on such leftovers, is never raised.)
//   - Uncapped: entries sent while it is on get a take-profit UNCAPPED_TAKE_PCT (20) percent away. Capped trailing is not allowed yet
//     (TRAIL_CAPPED): with it off, only such entries are trailed.
//
// Two parts: the rules (pure functions), and `Trail`, which remembers each position's stop, sends the raises, and tells every place that reads
// an order which stop is in force (`view`), so a stop shown `replaced`, or a list that lags around a raise, is never read as a lost stop.
// With trailing never switched on that day `view` returns every order untouched.
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { Order, Position } from "./alpaca-trading.ts";
import type { TradeUpdate } from "./order-stream.ts";
import type { DayRecord, OrderRecord } from "./store.ts";
import { RAISE_SALE_WAIT_MS, type RaiseResult, type SellGate } from "./sells.ts";
import { Reservation, type RequestBudget, withReservation } from "./request-budget.ts";
import { storedBracket } from "./bracket.ts";
import { inAfternoonLoad, isLoadDay } from "./load-mode.ts";

const EPS = 1e-9;
// The statuses in which an order can still execute (as sells.ts OPEN_STATUSES, repeated so this module has no run-time cycle).
const OPEN = new Set(["new", "accepted", "pending_new", "partially_filled", "held", "pending_replace", "pending_cancel", "accepted_for_bidding", "calculated"]);

const ENDED = new Set(["canceled", "expired", "filled", "rejected"]);

// ------------------------------------------------------------ settings ------------------------------------------------------------

// The one switch for capped trailing (Michael, 2026-11-30: "Capped trailing waits for a real partial fill to be seen"; "only uncapped can be
// switched on until a real partial fill has been seen"). Off: `trail on` without `uncapped` is refused, and only entries sent in uncapped mode
// are trailed. An object so the tests can check both states; nothing in the worker changes it.
export const TRAIL_CAPPED = { on: false };
// Michael, 2026-11-30: "Uncapped take-profit: fixed at 20%, no setting."
export const UNCAPPED_TAKE_PCT = 20;
export const TRAIL_RANGES = { distance: { min: 0.5, max: 2 }, start: { min: 0.25, max: 2 }, step: { min: 0.1, max: 1 } } as const;
export const TRAIL_START_DEFAULT_PCT = 0.5;
export const TRAIL_STEP_DEFAULT_PCT = 0.25;
export const TRAIL_TRADE_MAX_AGE_MS = 10_000;
// The stop never goes closer to the take-profit than the larger of these (Michael's change to the proposal's 3 cents).
export const TRAIL_TAKE_GAP_USD = 0.1;
export const TRAIL_TAKE_GAP_PCT = 0.5;
export const RAISES_PER_MINUTE = 12;
export const RAISES_PER_5S = 3;
export const RAISE_MIN_REMAINING = 100;
// A raise's most requests: the gate's open orders and positions, and the replace (fewer when the gate reuses its own under-a-second read).
export const RAISE_REQUESTS = 3;
export const RAISE_TIMEOUT_MS = 1_000;
// How long after its replace was sent a raise counts as in flight (a sale then waits for it, at most RAISE_SALE_WAIT_MS, 1 s, in all: sells.ts).
export const RAISE_IN_FLIGHT_MS = 2_000;
// An unsettled raise gets at most one lookup of its own, and is given up (no more raises for that position that day) after this long.
export const RAISE_UNSETTLED_MAX_MS = 60_000;
export const RAISE_REFUSALS_MAX = 3;
export const RAISE_REFUSED_WAIT_MS = 10_000;
// A try that asked Alpaca something and then sent no replace: that position waits this long, doubling (Michael's rule on retry loops).
export const RAISE_DROPPED_WAIT_MAX_MS = 60_000;
export const CLOSEOUT_QUIET_MS = 10_000;
const CHECK_GOOD_MS = 2_000;
export const RAISE_CLIENT_ID_PREFIX = "cyrus-t-";

export interface TrailSettings {
  uncapped: boolean;
  // Null: the day's bracket stop percent.
  distancePct: number | null;
  startPct: number;
  stepPct: number;
}

// Day phases: the switch and its settings; the spans in which entries were sent uncapped.
export const TRAIL_PHASE = "trail";
export const TRAIL_UNCAPPED_PHASE = "trailUncapped";
export const trailEndedKey = (tradeDate: string): string => `trail_ended:${tradeDate}`;

const PERCENT = /^(-?\d{1,6}(?:\.\d{1,2})?)%$/;
const USAGE = "write it as `trail on uncapped` (or with `distance 1% start 0.5% step 0.25%` after it, each optional), or `trail off`";

// The words after `trail` (lower case, split on spaces). A value outside its range is refused with the range.
export function parseTrail(words: readonly string[]): { on: false } | { on: true; settings: TrailSettings } | { error: string } {
  if (words[0] === "off") return words.length === 1 ? { on: false } : { error: USAGE };
  if (words[0] !== "on") return { error: USAGE };
  const s: TrailSettings = { uncapped: false, distancePct: null, startPct: TRAIL_START_DEFAULT_PCT, stepPct: TRAIL_STEP_DEFAULT_PCT };
  let i = 1;
  if (words[1] === "uncapped") {
    s.uncapped = true;
    i = 2;
    if (words[2] !== undefined && /^-?[\d.]+%?$/.test(words[2])) return { error: `\`uncapped\` takes no percent: its take-profit is fixed at ${UNCAPPED_TAKE_PCT}%` };
  }
  const seen = new Set<string>();
  for (; i < words.length; i += 2) {
    const name = words[i]!;
    if (name !== "distance" && name !== "start" && name !== "step") return { error: USAGE };
    if (seen.has(name)) return { error: `\`${name}\` is given twice; ${USAGE}` };
    seen.add(name);
    const r = TRAIL_RANGES[name];
    const m = PERCENT.exec(words[i + 1] ?? "");
    const v = m ? Number(m[1]) : NaN;
    if (!(v >= r.min && v <= r.max)) return { error: `the ${name} must be from ${r.min}% to ${r.max}%, at most two decimals (got \`${(words[i + 1] ?? "nothing").slice(0, 12)}\`)` };
    if (name === "distance") s.distancePct = v;
    else if (name === "start") s.startPct = v;
    else s.stepPct = v;
  }
  return { on: true, settings: s };
}

export const formatTrail = (s: TrailSettings): string => `on ${s.uncapped ? "uncapped" : "capped"} distance ${s.distancePct === null ? "day" : s.distancePct.toFixed(2)} start ${s.startPct.toFixed(2)} step ${s.stepPct.toFixed(2)}`;

// What the day's record holds, whether or not it applies now. Null: off (or a value that does not read back in range).
export function storedTrail(day: Pick<DayRecord, "phases"> | null | undefined): TrailSettings | null {
  const v = day?.phases?.[TRAIL_PHASE];
  const m = typeof v === "string" ? /^on (uncapped|capped) distance (day|\d\.\d{2}) start (\d\.\d{2}) step (\d\.\d{2})$/.exec(v) : null;
  if (!m) return null;
  const s: TrailSettings = { uncapped: m[1] === "uncapped", distancePct: m[2] === "day" ? null : Number(m[2]), startPct: Number(m[3]), stepPct: Number(m[4]) };
  const inR = (x: number, r: { min: number; max: number }) => x >= r.min && x <= r.max;
  if ((s.distancePct !== null && !inR(s.distancePct, TRAIL_RANGES.distance)) || !inR(s.startPct, TRAIL_RANGES.start) || !inR(s.stepPct, TRAIL_RANGES.step)) return null;
  return s;
}
// True once trailing was switched on at any time that day (its raised stops outlive `trail off`).
export const trailUsed = (day: Pick<DayRecord, "phases"> | null | undefined): boolean => typeof day?.phases?.[TRAIL_PHASE] === "string";

// The settings in force at time t, with the distance: on, a normal day, outside a load window, the day's bracket set.
export function trailAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date): (TrailSettings & { distance: number }) | null {
  const s = storedTrail(day);
  if (!s || !day || isLoadDay(day) || inAfternoonLoad(day, t)) return null;
  if (!s.uncapped && !TRAIL_CAPPED.on) return null;
  const b = storedBracket(day);
  if (!b) return null;
  return { ...s, distance: s.distancePct ?? b.stopPct };
}
// The take-profit percent of a normal entry signalled at t while uncapped is on (the bracket's own is replaced). Null: the bracket's.
export function uncappedTakeAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date): number | null {
  return trailAt(day, t)?.uncapped ? UNCAPPED_TAKE_PCT : null;
}

// The spans in which entries were sent uncapped: "startISO>endISO" (the last one open: no end), separated by ";".
export function uncappedSpans(day: Pick<DayRecord, "phases"> | null | undefined): Array<{ from: number; to: number }> {
  const v = day?.phases?.[TRAIL_UNCAPPED_PHASE];
  if (typeof v !== "string" || v === "") return [];
  return v.split(";").flatMap((x) => {
    const [a, b] = x.split(">");
    const from = Date.parse(a ?? "");
    const to = b ? Date.parse(b) : Infinity;
    return Number.isFinite(from) && !Number.isNaN(to) ? [{ from, to }] : [];
  });
}
export function nextSpans(day: Pick<DayRecord, "phases"> | null | undefined, uncappedNow: boolean, at: Date): string {
  const v = day?.phases?.[TRAIL_UNCAPPED_PHASE] ?? "";
  const open = v.endsWith(">");
  if (uncappedNow === open) return v;
  return uncappedNow ? `${v ? `${v};` : ""}${at.toISOString()}>` : `${v}${at.toISOString()}`;
}
const cents = (x: number): number => Math.round(x * 100) / 100;
// An entry counts as uncapped only when it was written down inside such a span (a few seconds' grace after its end, for an entry decided just
// before the switch) AND its stored take-profit is the one the strategy set from it.
const SPAN_GRACE_MS = 10_000;
export function isUncappedEntry(day: Pick<DayRecord, "phases"> | null | undefined, s: Pick<OrderRecord, "createdAt" | "referencePrice" | "takeProfitPrice">): boolean {
  const at = s.createdAt ? Date.parse(s.createdAt) : NaN;
  if (!Number.isFinite(at) || s.takeProfitPrice == null) return false;
  if (Math.abs(s.takeProfitPrice - Math.max(cents(s.referencePrice * (1 + UNCAPPED_TAKE_PCT / 100)), cents(s.referencePrice + 0.02))) > 0.005) return false;
  return uncappedSpans(day).some((x) => at >= x.from && at <= x.to + SPAN_GRACE_MS);
}

export const trailInWords = (s: TrailSettings, distance: number | null): string => `${s.uncapped ? `uncapped (take-profit ${UNCAPPED_TAKE_PCT}%)` : "capped"}, distance ${s.distancePct ?? distance ?? "?"}%${s.distancePct === null ? " (the bracket's stop)" : ""}, start ${s.startPct}%, step ${s.stepPct}%`;
// Line 7 of the limits list, only when it is on that day.
export function trailLine(day: Pick<DayRecord, "phases">): string | null {
  const s = storedTrail(day);
  if (!s) return null;
  if (isLoadDay(day)) return "7. trail: on but NOT used: it is a load day, and it applies on normal days only";
  const b = storedBracket(day);
  return `7. trail: on, ${trailInWords(s, b?.stopPct ?? null)}; today only, not in a load window${s.uncapped && b ? `. Entries sent while it is on get that take-profit instead of the bracket's ${b.takePct}%` : ""}`;
}
// For the one-line posts (Armed, the morning line): nothing when off or on a load day.
export function trailSuffix(day: DayRecord): string {
  const s = storedTrail(day);
  return s && !isLoadDay(day) ? `; trail: ${trailInWords(s, storedBracket(day)?.stopPct ?? null)}` : "";
}

// ------------------------------------------------------------ the rules ------------------------------------------------------------

export interface TradePrint {
  price: number;
  atMs: number;
}
export interface RaisePlan {
  newStop: number;
  price: number;
  latest: number;
  ageMs: number;
  olderAgeMs: number;
  gainPct: number;
  stepUsd: number;
}

// The smallest step in dollars: the percent of the fill price, at least 1 cent.
export const stepUsd = (avgFill: number, stepPct: number): number => Math.max(0.01, (avgFill * stepPct) / 100);
// The closest the stop may go to the take-profit: the larger of 10 cents and 0.5 percent of the price.
export const takeGap = (price: number): number => Math.max(TRAIL_TAKE_GAP_USD, (price * TRAIL_TAKE_GAP_PCT) / 100);
// The price less the distance, rounded down to the cent, one cent lower again if that equals the figure: always strictly below it.
export function stopBelow(price: number, distancePct: number): number {
  const raw = price * (1 - distancePct / 100);
  let c = Math.floor(raw * 100 + 1e-9);
  if (c / 100 >= raw - EPS) c -= 1;
  return c / 100;
}

// The whole rule for one position at one moment: steps 1 to 4 of the proposal's section 3 and the take-profit's gap.
export function planRaise(i: { avgFill: number; currentStop: number; takeProfit: number; trades: readonly TradePrint[]; nowMs: number; distance: number; startPct: number; stepPct: number; refused?: { stop: number; atMs: number } | null }): { ok: true; plan: RaisePlan } | { ok: false; why: string } {
  const last = i.trades.slice(-2);
  if (last.length < 2) return { ok: false, why: "no two trades" };
  for (const t of last) if (!(t.price > 0) || !Number.isFinite(t.atMs) || Math.abs(i.nowMs - t.atMs) > TRAIL_TRADE_MAX_AGE_MS) return { ok: false, why: "trades too old" };
  const [a, b] = last as [TradePrint, TradePrint];
  const price = Math.min(a.price, b.price);
  if (!(i.avgFill > 0) || !(i.currentStop > 0) || !(i.takeProfit > 0)) return { ok: false, why: "prices unknown" };
  if (price < i.avgFill * (1 + i.startPct / 100) - EPS) return { ok: false, why: "not started" };
  const newStop = stopBelow(price, i.distance);
  const step = stepUsd(i.avgFill, i.stepPct);
  if (newStop < i.currentStop + step - EPS) return { ok: false, why: "step too small" };
  if (!(newStop < price)) return { ok: false, why: "prices unknown" };
  if (newStop > i.takeProfit - takeGap(Math.max(a.price, b.price)) + EPS) return { ok: false, why: "too near the take-profit" };
  if (i.refused) {
    if (i.nowMs - i.refused.atMs < RAISE_REFUSED_WAIT_MS) return { ok: false, why: "waiting after a refusal" };
    if (newStop < i.refused.stop + step - EPS) return { ok: false, why: "not a full step above the refused try" };
  }
  return { ok: true, plan: { newStop, price, latest: b.price, ageMs: Math.max(0, i.nowMs - b.atMs), olderAgeMs: Math.max(0, i.nowMs - a.atMs), gainPct: Math.round((price / i.avgFill - 1) * 10_000) / 100, stepUsd: Math.round(step * 10_000) / 10_000 } };
}

const isStopLeg = (l: Order): boolean => l.side === "sell" && (l.type === "stop" || l.stopPrice !== null);
// The stop leg in force among an entry's exit legs, from the list alone: with one stop leg, that one; with several (Alpaca may show a replaced
// stop beside its replacement), not one another leg replaced (a rejected replacement replaced nothing) and not a rejected replacement; an open
// one first, else the newest. With no replacement among them, the first (as before trailing).
export function stopInForce(legs: readonly Order[]): Order | undefined {
  const stops = legs.filter(isStopLeg);
  if (stops.length < 2) return stops[0];
  if (!stops.some((l) => l.status === "replaced" || l.replaces)) return stops[0];
  const replacedBy = new Set(stops.filter((l) => l.replaces && l.status !== "rejected").map((l) => l.replaces!));
  const left = stops.filter((l) => !replacedBy.has(l.id) && !(l.status === "rejected" && l.replaces));
  return left.find((l) => OPEN.has(l.status)) ?? left.filter((l) => l.status !== "replaced").at(-1) ?? left.at(-1) ?? stops[0];
}

// ------------------------------------------------------------ the book ------------------------------------------------------------

interface LiveStop {
  status: string;
  filledQty: number;
  filledAvgPrice: number | null;
  canceledAt: string | null;
}
interface Raise {
  oldId: string;
  newId: string | null;
  clientId: string;
  oldStop: number;
  newStop: number;
  plan: RaisePlan;
  askedAtMs: number;
  sentAtMs: number;
  answeredAtMs: number | null;
  state: "sending" | "accepted" | "unclear";
  answer: string | null;
  httpStatus: number | null;
  clientIdKept: boolean | null;
  replacedSeen: boolean;
  lookedUp: boolean;
  remaining: number;
  settled: Promise<void>;
  settle: () => void;
  done: boolean;
  // The old stop's cancel or expiry reported by a live update before this raise settled: told on only if the raise did not take effect.
  held: TradeUpdate[];
}
interface Pos {
  entryId: string;
  symbol: string;
  groupId: string | null;
  qty: number;
  avgFill: number;
  uncapped: boolean;
  stopId: string;
  stopClientId: string;
  stopPrice: number;
  firstStop: number;
  takeId: string;
  takeProfit: number;
  // The start of the order list read (or lookup) that last showed both legs open and nothing sold; 0: not since the live updates dropped.
  okSinceMs: number;
  superseded: Set<string>; // stop ids a confirmed raise replaced
  rejected: Set<string>; // replacement ids Alpaca said were rejected
  doubted: Map<string, { stop: number; clientId: string }>; // replacement ids taken for refused without Alpaca saying so (adopted if they show up after all)
  // The stop the last raise replaced, and what was said of it since: put back if its replacement turns out rejected after all.
  prev: { id: string; clientId: string; stop: number; held: TradeUpdate[] } | null;
  live: LiveStop;
  demoted: boolean; // the live updates dropped: what was learned from them is not used until Alpaca's records show the stop again
  checkedAtMs: number; // when a lookup by id last showed the stop in force (good for CHECK_GOOD_MS while the live updates are down)
  pending: Raise | null;
  sent: number;
  inForce: number;
  refusals: number;
  unclear: number;
  refused: { stop: number; atMs: number } | null;
  dropWaitMs: number;
  dropUntil: number;
  endedWhy: string | null;
  legGone: boolean;
  stopGoneAtMs: number | null;
  exits: Array<{ by: string; qty: number; price: number | null; atMs: number }>;
}

export interface TrailDeps {
  now: () => number;
  gate: () => SellGate;
  budget: RequestBudget;
  remaining: () => number;
  // Whether Alpaca's live order updates are connected.
  live: () => boolean;
  day: () => DayRecord | null;
  // Why no raise may go out now for this position (a close-out near or running, any sale, a sale or stop work on it, ...); null: it may.
  blocked: (symbol: string, entryId: string) => string | null;
  // The stop flag (any reason); throws when it cannot be read (then no raise).
  stopFlagOn: () => Promise<boolean>;
  lookup: (orderId: string) => Promise<Order | null>;
  loadEnded: (tradeDate: string) => Promise<string[]>;
  saveEnded: (tradeDate: string, entries: string[]) => Promise<void>;
  // A live update held while a raise was unsettled, told on because the raise did not take effect.
  replay: (u: TradeUpdate) => void;
  // Runs `fn` after `ms` (the worker's timer).
  after: (ms: number, fn: () => void) => void;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

export class Trail {
  private readonly d: TrailDeps;
  private readonly byEntry = new Map<string, Pos>();
  private readonly bySymbol = new Map<string, string>(); // symbol -> its newest tracked entry
  private readonly ofId = new Map<string, string>(); // any order id known -> entry
  private readonly prints = new Map<string, TradePrint[]>();
  private slot: Pos | null = null; // the one raise being decided, sent or settled in the account
  private slotUntil = 0;
  private connectedAt = 0; // when the live updates last (re)connected; Infinity while they are down
  private sends: number[] = [];
  private held = new Map<string, number>(); // raises held back, by reason, since the last statistics
  private ended = new Set<string>();
  private endedDay: string | null = null;
  private endedLoaded = false;
  private endedDirty = false;
  private endedAt = 0;
  private endedDelayMs = 0;
  private endedBusy = false;

  constructor(d: TrailDeps) {
    this.d = d;
  }

  // ---- what the rest of the worker asks ----

  knows(entryId: string): boolean {
    return this.byEntry.has(entryId);
  }
  // The stop price of an entry the trail knows, for pricing: the one in force, or, while a raise is not settled, the higher of the two. Null:
  // nothing was ever raised on it (the caller keeps its own source).
  stopPriceFor(entryId: string): number | null {
    const p = this.byEntry.get(entryId);
    if (!p || (p.inForce === 0 && !p.pending)) return null;
    return p.pending ? Math.max(p.stopPrice, p.pending.newStop) : p.stopPrice;
  }
  entryOfGroup(groupId: string): string | null {
    for (const p of this.byEntry.values()) if (p.groupId === groupId) return p.entryId;
    return null;
  }
  // An order id of a raised stop (in force, replaced, or asked for).
  isRaisedStop(o: Pick<Order, "id" | "clientOrderId" | "side">): boolean {
    if (o.side !== "sell") return false;
    if (o.clientOrderId.startsWith(RAISE_CLIENT_ID_PREFIX)) return true;
    const p = this.byEntry.get(this.ofId.get(o.id) ?? "");
    return !!p && (p.superseded.has(o.id) || p.rejected.has(o.id) || (p.inForce > 0 && p.stopId === o.id) || p.pending?.newId === o.id);
  }
  // The raise a sale of these symbols (null: any) must wait for: its replace was sent, at most RAISE_IN_FLIGHT_MS ago, and it is not settled.
  inFlight(symbols: ReadonlySet<string> | null): { symbol: string; entryId: string; sentAtMs: number; settled: Promise<void>; unsettledIds: () => string[] } | null {
    const p = this.slot;
    const r = p?.pending;
    if (!p || !r || r.done || r.sentAtMs === 0 || this.d.now() - r.sentAtMs >= RAISE_IN_FLIGHT_MS) return null;
    if (symbols && !symbols.has(p.symbol)) return null;
    return { symbol: p.symbol, entryId: p.entryId, sentAtMs: r.sentAtMs, settled: r.settled, unsettledIds: () => (r.done || !r.newId ? [] : [r.newId]) };
  }
  // One stored row per safety sale that waited for a raise (Michael: "Log every such wait so we can see whether 1 s is enough").
  noteWait(row: { reason: string; symbol: string; waitedMs: number; settled: boolean; where: "sale" | "sell gate" }): void {
    this.d.log?.("stop_raise_wait", { ...row, limitMs: RAISE_SALE_WAIT_MS });
  }

  // The order (an entry's own copy, from a list or a lookup) as it really stands. With nothing ever raised on that entry: the same object. A
  // rejected replacement is left out; a replaced stop is left out beside its successor; a list that does not show a CONFIRMED successor yet
  // shows it in the old stop's place, with the list's own status while that is an open one (as a lagging list reads today), else with the
  // status the live updates last gave. Never masked: a raise not confirmed, or one whose live updates have dropped since (`needsCheck`).
  view(o: Order): Order {
    const p = this.byEntry.get(o.clientOrderId);
    if (!p || (p.superseded.size === 0 && p.rejected.size === 0)) return o;
    let legs = o.legs;
    if (p.rejected.size > 0) legs = legs.filter((l) => !p.rejected.has(l.id));
    if (p.superseded.size > 0) {
      if (legs.some((l) => l.id === p.stopId)) legs = legs.filter((l) => !p.superseded.has(l.id));
      else if (!p.demoted || this.d.now() - p.checkedAtMs < CHECK_GOOD_MS) {
        const old = legs.filter((l) => p.superseded.has(l.id)).at(-1);
        if (old) {
          const open = OPEN.has(old.status);
          const now: Order = { ...old, id: p.stopId, clientOrderId: p.stopClientId, stopPrice: p.stopPrice, ...(open ? {} : { status: p.live.status, filledQty: p.live.filledQty, filledAvgPrice: p.live.filledAvgPrice, canceledAt: p.live.canceledAt }) };
          legs = [...legs.filter((l) => !p.superseded.has(l.id)), now];
        }
      }
    }
    return legs === o.legs ? o : { ...o, legs };
  }

  // Before one entry's own sale: the id to look up at Alpaca when this copy cannot say which stop is in force (a raise not settled, or live
  // updates dropped since, and the copy shows no open stop). Null: the copy is enough.
  needsCheck(o: Order): string | null {
    const p = this.byEntry.get(o.clientOrderId);
    if (!p) return null;
    const stop = stopInForce(this.view(o).legs);
    if (stop && OPEN.has(stop.status)) return null;
    if (p.pending && !p.pending.done) return p.pending.newId ?? p.pending.oldId;
    return p.demoted && p.superseded.size > 0 && this.d.now() - p.checkedAtMs >= CHECK_GOOD_MS ? p.stopId : null;
  }
  // The answer of such a lookup (or of the raise's own one): what Alpaca's record of one order says. `atMs`: when it was asked.
  learn(x: Order, by: string, atMs: number): void {
    const p = this.byEntry.get(this.ofId.get(x.id) ?? this.ofId.get(x.replaces ?? "") ?? "");
    if (!p) return;
    const r = p.pending;
    if (r && !r.done) {
      if (x.id === r.oldId) {
        if (x.status === "replaced") {
          const id = x.replacedBy ?? r.newId;
          if (id) this.confirm(p, id, by);
          else r.replacedSeen = true;
        } else if (x.status !== "pending_replace" && by !== "order list") this.refuse(p, `the old stop is still ${x.status}`, by, OPEN.has(x.status) ? null : x, false);
        return;
      }
      if (x.id === r.newId || x.replaces === r.oldId) {
        if (x.status === "rejected") {
          this.ofId.set(x.id, p.entryId);
          p.rejected.add(x.id);
          this.refuse(p, "the replacement was rejected", by, null, true);
        } else if (x.status !== "pending_new" && x.status !== "pending_replace") {
          this.confirm(p, x.id, by);
          this.noteStop(p, x);
        }
        return;
      }
    }
    // A raise taken for refused that Alpaca's records show in force after all (never one Alpaca said was rejected).
    if (x.replaces === p.stopId && x.status !== "rejected" && !p.rejected.has(x.id) && x.stopPrice !== null && isStopLeg(x)) {
      this.adoptLate(p, x.id, x.clientOrderId, x.stopPrice, by);
      this.noteStop(p, x);
      return;
    }
    if (x.id === p.stopId && x.status === "rejected") return this.revert(p, x.id, by);
    if (x.id === p.stopId) {
      this.noteStop(p, x);
      if (by !== "live update" && atMs >= this.connectedAt) p.demoted = false;
      if (by === "sale lookup" || by === "lookup") p.checkedAtMs = this.d.now();
    }
  }
  private adoptLate(p: Pos, id: string, clientId: string, stop: number, by: string): void {
    p.doubted.delete(id);
    this.supersede(p, id, clientId, stop);
    this.d.log?.("stop_raise_late", { symbol: p.symbol, entry: p.entryId, newId: id, stopPrice: stop, by });
  }
  // The replacement counted in force was rejected after all: the stop before it is in force, and what was said of it meanwhile is told on.
  private revert(p: Pos, id: string, by: string): void {
    p.rejected.add(id);
    const was = p.prev;
    if (!was) return;
    p.prev = null;
    p.superseded.delete(was.id);
    p.stopId = was.id;
    p.stopClientId = was.clientId;
    p.stopPrice = was.stop;
    p.inForce = Math.max(0, p.inForce - 1);
    p.live = { status: "held", filledQty: 0, filledAvgPrice: null, canceledAt: null };
    p.refusals++;
    p.refused = { stop: was.stop, atMs: this.d.now() };
    this.d.log?.("stop_raise_reverted", { symbol: p.symbol, entry: p.entryId, newId: id, stopPrice: was.stop, by });
    if (p.refusals >= RAISE_REFUSALS_MAX) this.end(p, `${RAISE_REFUSALS_MAX} raises refused`);
    for (const u of was.held) this.d.replay(u);
  }
  private noteStop(p: Pos, x: Order): void {
    p.stopClientId = x.clientOrderId;
    // An ended stop never works again: a list older than the news of its end does not undo it.
    if (ENDED.has(p.live.status) && OPEN.has(x.status)) return;
    p.live = { status: x.status, filledQty: x.filledQty, filledAvgPrice: x.filledAvgPrice, canceledAt: x.canceledAt ?? null };
    if (x.stopPrice !== null && x.stopPrice > 0) p.stopPrice = x.stopPrice;
  }

  // ---- the order sync ----

  // Every order the sync's list shows, before the walk: raises confirmed or rejected, and each known stop's status. Costs nothing with no
  // position tracked.
  observe(orders: readonly Order[], readMs: number): void {
    if (this.byEntry.size === 0) return;
    for (const o of orders) {
      const known = this.byEntry.has(o.clientOrderId);
      if (!known && o.side === "sell") {
        if (this.ofId.has(o.id) || (o.replaces && this.ofId.has(o.replaces))) this.learn(o, "order list", readMs);
        continue;
      }
      if (!known) continue;
      // The replaced order before its replacement would leave the raise unsettled for a moment; the replacement first.
      for (const l of [...o.legs].sort((a, b) => Number(Boolean(b.replaces)) - Number(Boolean(a.replaces)))) if (isStopLeg(l)) this.learn(l, "order list", readMs);
    }
  }
  // One open entry the walk reached (its copy already passed through `view`), with the moment its read was asked.
  observeEntry(s: OrderRecord, o: Order, readMs: number): void {
    const day = this.d.day();
    if (!trailUsed(day) || s.tradeDate !== day!.tradeDate) return;
    const stop = stopInForce(o.legs);
    const take = o.legs.find((l) => l.side === "sell" && l.type === "limit" && l.status !== "replaced");
    let p = this.byEntry.get(s.clientOrderId);
    if (!p) {
      if (!(o.status === "filled" && o.filledQty > 0 && Math.abs(o.filledQty - o.qty) < EPS) || o.filledAvgPrice === null || !stop || !take || stop.stopPrice === null || take.limitPrice === null) return;
      p = { entryId: s.clientOrderId, symbol: s.symbol, groupId: o.groupId ?? null, qty: o.filledQty, avgFill: o.filledAvgPrice, uncapped: isUncappedEntry(day, s), stopId: stop.id, stopClientId: stop.clientOrderId, stopPrice: stop.stopPrice, firstStop: stop.stopPrice, takeId: take.id, takeProfit: take.limitPrice, okSinceMs: 0, superseded: new Set(), rejected: new Set(), doubted: new Map(), prev: null, live: { status: stop.status, filledQty: stop.filledQty, filledAvgPrice: stop.filledAvgPrice, canceledAt: stop.canceledAt ?? null }, demoted: false, checkedAtMs: -Infinity, pending: null, sent: 0, inForce: 0, refusals: 0, unclear: 0, refused: null, dropWaitMs: 0, dropUntil: 0, endedWhy: this.ended.has(s.clientOrderId) ? "ended earlier today" : null, legGone: false, stopGoneAtMs: null, exits: [] };
      // Rebuilt after a restart: a stop leg that replaced another is a raise already in force.
      for (const l of o.legs) if (isStopLeg(l) && l.id !== stop.id) (l.status === "rejected" ? p.rejected : p.superseded).add(l.id);
      if (stop.replaces) p.superseded.add(stop.replaces);
      p.inForce = p.superseded.size;
      this.byEntry.set(p.entryId, p);
      for (const l of [...o.legs, o]) this.ofId.set(l.id, p.entryId);
      for (const id of p.superseded) this.ofId.set(id, p.entryId);
    }
    this.bySymbol.set(p.symbol, p.entryId);
    if (take && take.limitPrice !== null) {
      p.takeId = take.id;
      p.takeProfit = take.limitPrice;
      this.ofId.set(take.id, p.entryId);
    }
    const sold = o.legs.filter((l) => l.side === "sell").reduce((n, l) => n + l.filledQty, 0);
    if (sold > EPS) this.end(p, "its take-profit or stop has sold shares");
    const bothOpen = !!stop && !!take && (stop.status === "new" || stop.status === "accepted" || stop.status === "held") && (take.status === "new" || take.status === "accepted" || take.status === "held");
    if (bothOpen && stop!.id === p.stopId && !(sold > EPS) && !p.legGone && readMs >= this.connectedAt) p.okSinceMs = readMs;
    else if (!bothOpen) p.okSinceMs = 0;
  }
  // Entries no longer open: one stored row each (Michael's brief section), then forgotten.
  prune(active: ReadonlySet<string>): void {
    for (const [id, p] of [...this.byEntry]) {
      if (active.has(id)) continue;
      this.finish(p, false);
      if (p.uncapped || p.sent > 0 || TRAIL_CAPPED.on) this.d.log?.("stop_raise_ended", { symbol: p.symbol, entry: p.entryId, kind: "bracket", uncapped: p.uncapped, qty: p.qty, avgFill: p.avgFill, firstStop: p.firstStop, lastStop: p.stopPrice, takeProfit: p.takeProfit, raisesSent: p.sent, raisesInForce: p.inForce, refusals: p.refusals, unclear: p.unclear, endedWhy: p.endedWhy, exits: p.exits, exitedBy: p.exits.length > 0 ? p.exits.at(-1)!.by : "not seen by the live updates", withoutStopMs: p.stopGoneAtMs === null ? 0 : p.exits.length > 0 ? Math.max(0, p.exits.at(-1)!.atMs - p.stopGoneAtMs) : null });
      this.byEntry.delete(id);
      if (this.bySymbol.get(p.symbol) === id) this.bySymbol.delete(p.symbol);
      for (const [oid, e] of this.ofId) if (e === id) this.ofId.delete(oid);
    }
    this.saveEnded();
  }

  // ---- the live updates ----

  // The live updates dropped (or reconnected): what they said about each stop is not used until Alpaca's records show it again.
  streamDropped(): void {
    this.connectedAt = Infinity;
    for (const p of this.byEntry.values()) {
      p.okSinceMs = 0;
      if (p.superseded.size > 0) p.demoted = true;
    }
  }
  streamBack(): void {
    this.connectedAt = this.d.now();
  }
  // One live update, before the handler acts on it. True: the handler must not act on it (it is about an order a raise replaced, or about a
  // replacement that never took effect, or it waits for a raise to settle). Whatever the event's name.
  onUpdate(u: TradeUpdate): boolean {
    const o = u.order;
    if (this.byEntry.size === 0 || o.side !== "sell") return false;
    const p = this.byEntry.get(this.ofId.get(o.id) ?? this.ofId.get(o.replaces ?? "") ?? "") ?? this.byGroup(o.groupId ?? null) ?? this.bySymbolOf(o);
    if (!p) return false;
    const atMs = u.atMs ?? this.d.now();
    const fill = u.event === "fill" || u.event === "partial_fill";
    if (fill) {
      const own = this.ofId.get(o.id) === p.entryId || (o.groupId && o.groupId === p.groupId);
      const by = !own ? (o.clientOrderId.startsWith("cyrus-p-") ? "fresh stop or exit pair" : o.clientOrderId.startsWith("cyrus-x-") ? "market sale" : "another sell") : isStopLeg(o) ? (p.inForce > 0 ? "raised stop" : "its first stop") : o.clientOrderId.startsWith("cyrus-m-") ? "moved take-profit" : "take-profit";
      if (p.exits.length < 8) p.exits.push({ by, qty: u.fillQty ?? o.filledQty, price: u.price ?? o.filledAvgPrice, atMs });
    }
    if (p.rejected.has(o.id)) return true;
    const r = p.pending && !p.pending.done ? p.pending : null;
    if (r && (o.id === r.newId || (o.replaces !== null && o.replaces !== undefined && o.replaces === r.oldId))) {
      this.ofId.set(o.id, p.entryId);
      if (u.event === "rejected" || o.status === "rejected") {
        r.newId ??= o.id;
        p.rejected.add(o.id);
        this.refuse(p, "the replacement was rejected", "live update", null, true);
        return true;
      }
      r.newId = o.id;
      if (u.event !== "pending_new" && u.event !== "pending_replace" && o.status !== "pending_new") {
        this.confirm(p, o.id, "live update");
        this.noteStop(p, o);
      }
      // Carried on below: a fill or cancel of the new stop is the position's own news.
    }
    if (r && o.id === r.oldId) {
      if (o.status === "replaced" || u.event === "replaced") {
        r.replacedSeen = true;
        const id = o.replacedBy ?? r.newId;
        if (id) this.confirm(p, id, "live update");
        return true;
      }
      if (u.event === "order_replace_rejected" || u.event === "replace_rejected") {
        if (r.newId) p.rejected.add(r.newId);
        this.refuse(p, "Alpaca rejected the replacement", "live update", null, true);
        return true;
      }
      if ((u.event === "canceled" || u.event === "expired") && !this.guarded(p)) {
        // The raise decides whether this is the old stop leaving for the new one, or the stop really gone: told on when it does, and after
        // RAISE_SALE_WAIT_MS at the latest (never longer than a safety sale's approved wait).
        r.held.push(u);
        this.d.after(RAISE_SALE_WAIT_MS, () => {
          for (const x of r.held.splice(0)) this.d.replay(x);
        });
        return true;
      }
      if (fill) this.refuse(p, "the old stop filled first", "live update", o, true);
    }
    if (p.superseded.has(o.id) && !fill) {
      if (p.prev?.id === o.id && p.prev.held.length < 4 && u.event !== "replaced") p.prev.held.push(u);
      return true;
    }
    if (!r && (u.event === "rejected" || o.status === "rejected") && o.id === p.stopId && p.prev) {
      this.revert(p, o.id, "live update");
      return true;
    }
    // A raise taken for refused that the live updates show in force after all.
    if (!r && o.id !== p.stopId && u.event !== "rejected" && o.status !== "rejected") {
      const d = p.doubted.get(o.id);
      if (d || (o.replaces && o.replaces === p.stopId && o.stopPrice !== null && isStopLeg(o))) this.adoptLate(p, o.id, o.clientOrderId, o.stopPrice ?? d!.stop, "live update");
    } else if (!r && o.id === p.stopId && (o.status === "replaced" || u.event === "replaced")) {
      const id = o.replacedBy ?? [...p.doubted.keys()].at(-1) ?? null;
      const d = id ? p.doubted.get(id) : undefined;
      if (id && d) this.adoptLate(p, id, d.clientId, d.stop, "live update");
      else p.okSinceMs = 0; // replaced by something unknown: the order list says
      return true;
    }
    if (o.id === p.stopId) {
      this.noteStop(p, o);
      if ((u.event === "canceled" || u.event === "expired" || u.event === "rejected") && p.stopGoneAtMs === null) p.stopGoneAtMs = atMs;
    }
    const isTake = o.id === p.takeId || (!!o.groupId && o.groupId === p.groupId && !isStopLeg(o));
    if (isTake && fill) this.end(p, "its take-profit has filled part or all");
    if ((o.id === p.stopId || isTake) && (u.event === "canceled" || u.event === "expired" || u.event === "rejected" || fill)) p.legGone = true;
    return false;
  }
  private byGroup(g: string | null): Pos | undefined {
    if (!g) return undefined;
    for (const p of this.byEntry.values()) if (p.groupId === g) return p;
    return undefined;
  }
  // Another sell on the symbol of a tracked position (our own market sale or fresh stop), for the record of how it exited.
  private bySymbolOf(o: Order): Pos | undefined {
    if (o.groupId) return undefined;
    return o.clientOrderId.startsWith("cyrus-x-") || o.clientOrderId.startsWith("cyrus-p-") ? this.byEntry.get(this.bySymbol.get(o.symbol) ?? "") : undefined;
  }
  private guarded(p: Pos): boolean {
    return p.endedWhy !== null && p.exits.length > 0;
  }

  // ---- the raise ----

  onTrade(t: { symbol: string; price: number; time: string }): void {
    const atMs = Date.parse(t.time);
    if (!(t.price > 0) || !Number.isFinite(atMs)) return;
    const ring = this.prints.get(t.symbol) ?? [];
    if (ring.length > 0 && atMs < ring.at(-1)!.atMs) return; // an older print never counts among the last two
    ring.push({ price: t.price, atMs });
    if (ring.length > 2) ring.shift();
    this.prints.set(t.symbol, ring);
    if (this.byEntry.size === 0) return;
    const p = this.byEntry.get(this.bySymbol.get(t.symbol) ?? "");
    if (p) this.consider(p);
  }

  private hold(why: string): null {
    this.held.set(why, (this.held.get(why) ?? 0) + 1);
    return null;
  }

  // Everything that decides whether this position's stop may be raised now, but for the request budget: null when not.
  private decide(p: Pos): RaisePlan | null {
    const now = this.d.now();
    const s = trailAt(this.d.day(), new Date(now));
    if (!s || this.byEntry.get(p.entryId) !== p || this.bySymbol.get(p.symbol) !== p.entryId) return null;
    if (!TRAIL_CAPPED.on && !p.uncapped) return null;
    if (p.endedWhy !== null || p.legGone || p.pending) return null;
    const r = planRaise({ avgFill: p.avgFill, currentStop: p.stopPrice, takeProfit: p.takeProfit, trades: this.prints.get(p.symbol) ?? [], nowMs: now, distance: s.distance, startPct: s.startPct, stepPct: s.stepPct, refused: p.refused });
    if (!r.ok) return r.why === "not started" || r.why === "step too small" ? null : this.hold(r.why);
    if (now < p.dropUntil) return this.hold("waiting after a dropped try");
    if (!this.d.live()) return this.hold("live updates not connected");
    if (p.okSinceMs === 0 || p.demoted) return this.hold("not seen whole since the live updates connected");
    if (!this.endedLoaded) return this.hold("the day's ended list is not read yet");
    const why = this.d.blocked(p.symbol, p.entryId);
    return why === null ? r.plan : this.hold(why);
  }

  private consider(p: Pos): void {
    if (this.endedDay !== this.d.day()?.tradeDate || !this.endedLoaded) this.loadEnded();
    if (!this.decide(p)) return;
    const now = this.d.now();
    if (this.slot !== null && (this.slot.pending === null || !this.slot.pending.done) && now < this.slotUntil) return void this.hold("another raise in flight");
    this.sends = this.sends.filter((t) => now - t < 60_000);
    if (this.sends.length >= RAISES_PER_MINUTE) return void this.hold("12 a minute");
    if (this.sends.filter((t) => now - t < 5_000).length >= RAISES_PER_5S) return void this.hold("3 in 5 s");
    const remaining = this.d.remaining();
    if (remaining < RAISE_MIN_REMAINING) return void this.hold("Alpaca's remaining under 100");
    this.slot = p;
    this.slotUntil = Infinity; // until the try ends (below)
    void this.tryRaise(p, remaining).catch((err) => this.d.log?.("stop_raise_failed", { symbol: p.symbol, error: (err as Error).message.slice(0, 120) })).finally(() => {
      // Dropped: the slot is free at once. Sent: until it settles, at most RAISE_IN_FLIGHT_MS after it was sent (`consider`).
      if (this.slot === p) this.slotUntil = p.pending && !p.pending.done ? p.pending.sentAtMs + RAISE_IN_FLIGHT_MS : 0;
    });
  }

  private async tryRaise(p: Pos, remaining: number): Promise<void> {
    try {
      if (await this.d.stopFlagOn()) return void this.hold("the stop flag is on");
    } catch {
      return void this.hold("the stop flag could not be read");
    }
    // Lower-priority work of the shared budget (P2), its whole cost reserved; without room it is dropped (it never waits, so nothing gives way for it).
    const res = this.d.budget.tryReserve("P2", RAISE_REQUESTS, { label: "stop raise", limitRetries: true });
    if (!(res instanceof Reservation)) return void this.hold("no room in the request budget");
    this.sends.push(this.d.now());
    await withReservation(res, () => this.raise(p, res, remaining));
  }

  private async raise(p: Pos, res: Reservation, remaining: number): Promise<void> {
    const day = this.d.day();
    const askedAtMs = this.d.now();
    const clientId = `${RAISE_CLIENT_ID_PREFIX}${(day?.tradeDate ?? "").replaceAll("-", "")}-${p.symbol}-${askedAtMs.toString(36)}`;
    const oldId = p.stopId;
    let raise: Raise | null = null;
    const result: RaiseResult = await this.d.gate().raise({
      orderId: oldId,
      symbol: p.symbol,
      qty: p.qty,
      clientOrderId: clientId,
      reason: "trailing stop raise",
      timeoutMs: RAISE_TIMEOUT_MS,
      // The last word, with Alpaca's own open orders and positions, right before the replace is sent (no await between this and the send).
      decide: (v) => {
        if (res.roomLeft() < 1) return { drop: "its reads were retried, so no room is left for the replace" };
        if (p.stopId !== oldId) return { drop: "its stop changed meanwhile" };
        const why = whyNotWhole(v, p);
        if (why) return { drop: why };
        const plan = this.decide(p);
        if (!plan) return { drop: "the price or the position changed meanwhile" };
        let settle: () => void = () => undefined;
        const settled = new Promise<void>((r) => (settle = r));
        raise = { oldId, newId: null, clientId, oldStop: p.stopPrice, newStop: plan.newStop, plan, askedAtMs, sentAtMs: this.d.now(), answeredAtMs: null, state: "sending", answer: null, httpStatus: null, clientIdKept: null, replacedSeen: false, lookedUp: false, remaining, settled, settle, done: false, held: [] };
        p.pending = raise;
        p.sent++;
        this.slotUntil = raise.sentAtMs + RAISE_IN_FLIGHT_MS;
        return { stopPrice: plan.newStop };
      },
    });
    const r = raise as Raise | null;
    if (!r) {
      const why = result.status === "dropped" ? result.why : result.status === "sent" ? "sent" : result.reason;
      this.hold(`dropped: ${why.slice(0, 60)}`);
      // A try that asked Alpaca something and sent nothing: that position waits 10 s, doubling to a minute, before the next.
      if (res.used > 0) {
        p.dropWaitMs = p.dropWaitMs > 0 ? Math.min(p.dropWaitMs * 2, RAISE_DROPPED_WAIT_MAX_MS) : RAISE_REFUSED_WAIT_MS;
        p.dropUntil = this.d.now() + p.dropWaitMs;
      }
      return;
    }
    p.dropWaitMs = 0;
    r.answeredAtMs = this.d.now();
    if (result.status === "sent") {
      r.state = "accepted";
      r.newId = result.order.id;
      r.clientIdKept = result.order.clientOrderId === clientId;
      this.ofId.set(result.order.id, p.entryId);
      if (r.done) return; // the live update came first
      if (result.order.status === "rejected") {
        p.rejected.add(result.order.id);
        this.refuse(p, "the answer itself says rejected", "answer", null, true);
      } else if (r.replacedSeen) this.confirm(p, result.order.id, "live update");
      return;
    }
    if (result.status === "error" && result.unclear) {
      r.state = "unclear";
      r.answer = `unclear: ${result.reason.slice(0, 160)}`;
      p.unclear++;
      return; // a live update, the order list or the one lookup settles it
    }
    r.answer = result.status === "dropped" ? result.why : result.reason.slice(0, 200);
    r.httpStatus = result.status === "error" ? (result.httpStatus ?? null) : null;
    if (!r.done) this.refuse(p, r.answer, "answer", null, true);
  }

  // Every pass (5 s): the one lookup of a raise the live updates and the list have not settled, and its end.
  tick(): void {
    const now = this.d.now();
    for (const p of this.byEntry.values()) {
      const r = p.pending;
      if (!r || r.done || now - r.sentAtMs < RAISE_IN_FLIGHT_MS) continue;
      if (r.lookedUp && now - r.sentAtMs >= RAISE_UNSETTLED_MAX_MS) {
        this.end(p, "a raise's outcome was never seen");
        this.finish(p, true);
        continue;
      }
      if (r.lookedUp) continue;
      const res = this.d.budget.tryReserve("P2", 1, { label: "stop raise lookup", limitRetries: true });
      if (!(res instanceof Reservation)) {
        // No room: nothing is sent; asked again on the next pass, until the end above (which then comes without a lookup).
        if (now - r.sentAtMs >= RAISE_UNSETTLED_MAX_MS) r.lookedUp = true;
        continue;
      }
      r.lookedUp = true;
      void withReservation(res, async () => {
        const asked = this.d.now();
        const x = await this.d.lookup(r.oldId);
        if (x && !r.done) this.learn(x, "lookup", asked);
      }).catch((err) => this.d.log?.("stop_raise_lookup_failed", { symbol: p.symbol, error: (err as Error).message.slice(0, 120) }));
    }
    this.saveEnded();
  }

  private supersede(p: Pos, newId: string, clientId: string, stop: number): void {
    p.superseded.add(p.stopId);
    p.prev = { id: p.stopId, clientId: p.stopClientId, stop: p.stopPrice, held: [] };
    p.stopId = newId;
    p.stopClientId = clientId;
    p.stopPrice = stop;
    p.inForce++;
    p.live = { status: "held", filledQty: 0, filledAvgPrice: null, canceledAt: null };
    this.ofId.set(newId, p.entryId);
  }
  private confirm(p: Pos, newId: string, by: string): void {
    const r = p.pending;
    if (!r || r.done) return;
    this.supersede(p, newId, r.clientIdKept === false ? newId : r.clientId, r.newStop);
    r.newId = newId;
    if (p.prev) p.prev.held.push(...r.held.splice(0));
    p.refused = null;
    this.row(p, r, "in force", by);
  }
  private refuse(p: Pos, why: string, by: string, old: Order | null, definite: boolean): void {
    const r = p.pending;
    if (!r || r.done) return;
    r.answer ??= why;
    if (r.newId && definite) p.rejected.add(r.newId);
    else if (r.newId) p.doubted.set(r.newId, { stop: r.newStop, clientId: r.clientId });
    p.refusals++;
    p.refused = { stop: r.newStop, atMs: this.d.now() };
    if (old) p.legGone = true;
    this.row(p, r, "refused", by, why);
    if (p.refusals >= RAISE_REFUSALS_MAX) this.end(p, `${RAISE_REFUSALS_MAX} raises refused`);
  }
  // The one stored row of a raise, and what waited for it told on.
  private row(p: Pos, r: Raise, outcome: "in force" | "refused" | "not known", by: string, why?: string): void {
    r.done = true;
    p.pending = null;
    if (this.slot === p) this.slotUntil = 0;
    const now = this.d.now();
    this.d.log?.("stop_raise", { symbol: p.symbol, entry: p.entryId, kind: "bracket", uncapped: p.uncapped, qty: p.qty, outcome, oldStop: r.oldStop, newStop: r.newStop, oldId: r.oldId, newId: r.newId, clientId: r.clientId, clientIdKept: r.clientIdKept, price: r.plan.price, latest: r.plan.latest, ageMs: r.plan.ageMs, olderAgeMs: r.plan.olderAgeMs, gainPct: r.plan.gainPct, stepUsd: r.plan.stepUsd, takeProfit: p.takeProfit, askedAt: iso(r.askedAtMs), sentAt: iso(r.sentAtMs), answeredAt: r.answeredAtMs === null ? null : iso(r.answeredAtMs), answer: r.answer, httpStatus: r.httpStatus, unclear: r.state === "unclear", settledBy: by, ...(why ? { why } : {}), msToSettle: now - r.sentAtMs, lookedUp: r.lookedUp, remaining: Math.floor(r.remaining) });
    r.settle();
    // The raise took effect: the old stop's cancel was its replacement (kept in `prev`). It did not: the old stop is really gone, told on now.
    if (outcome !== "in force") for (const u of r.held.splice(0)) this.d.replay(u);
  }
  private finish(p: Pos, replay: boolean): void {
    const r = p.pending;
    if (!r || r.done) return;
    if (!replay) r.held.length = 0;
    this.row(p, r, "not known", "never seen");
  }
  private end(p: Pos, why: string): void {
    if (p.endedWhy !== null) return;
    p.endedWhy = why;
    this.ended.add(p.entryId);
    if (this.ended.size > 2_000) this.ended.delete(this.ended.values().next().value!);
    this.endedDirty = true;
    this.saveEnded();
  }

  // ---- the positions whose trailing has ended that day (kept over a restart) ----

  private loadEnded(): void {
    const date = this.d.day()?.tradeDate;
    const now = this.d.now();
    if (!date || this.endedBusy) return;
    if (this.endedDay !== date) {
      this.endedDay = date;
      this.endedLoaded = false;
      this.ended = new Set([...this.byEntry.values()].filter((p) => p.endedWhy !== null).map((p) => p.entryId));
      this.endedAt = 0;
      this.endedDelayMs = 0;
    }
    if (this.endedLoaded || now < this.endedAt) return;
    this.endedBusy = true;
    void this.d
      .loadEnded(date)
      .then((list) => {
        for (const id of list) {
          this.ended.add(id);
          const p = this.byEntry.get(id);
          if (p) p.endedWhy ??= "ended earlier today";
        }
        this.endedLoaded = true;
        this.endedDelayMs = 0;
      })
      .catch(() => this.endedFailed())
      .finally(() => void (this.endedBusy = false));
  }
  private saveEnded(): void {
    const date = this.d.day()?.tradeDate;
    if (!this.endedDirty || !this.endedLoaded || this.endedBusy || !date || date !== this.endedDay || this.d.now() < this.endedAt) return;
    this.endedBusy = true;
    this.endedDirty = false;
    void this.d
      .saveEnded(date, [...this.ended])
      .then(() => void (this.endedDelayMs = 0))
      .catch(() => {
        this.endedDirty = true;
        this.endedFailed();
      })
      .finally(() => void (this.endedBusy = false));
  }
  private endedFailed(): void {
    this.endedDelayMs = this.endedDelayMs > 0 ? Math.min(this.endedDelayMs * 2, 60_000) : 5_000;
    this.endedAt = this.d.now() + this.endedDelayMs;
  }

  // ---- statistics ----

  // Raises held back since the last call, by reason (null: nothing), and positions tracked now.
  takeMinute(): { tracked: number; heldBack: Record<string, number> } | null {
    const heldBack = Object.fromEntries([...this.held].sort((a, b) => b[1] - a[1]).slice(0, 15));
    this.held.clear();
    return this.byEntry.size === 0 && Object.keys(heldBack).length === 0 ? null : { tracked: this.byEntry.size, heldBack };
  }
  // For tests.
  position(entryId: string): Readonly<Pos> | null {
    return this.byEntry.get(entryId) ?? null;
  }
}

const iso = (t: number): string => new Date(t).toISOString();

// Alpaca's own view right before the replace: the whole position is this entry's, its take-profit is open with nothing filled, and no other
// sell is open on the symbol (the held stop is not in Alpaca's open list; when it is shown, it must be the one being replaced).
export function whyNotWhole(v: { positions: Position[]; open: Order[] }, p: Pick<Pos, "symbol" | "qty" | "takeId" | "stopId">): string | null {
  const held = v.positions.find((x) => x.symbol === p.symbol)?.qty ?? 0;
  if (Math.abs(held - p.qty) > 1e-6) return `${held} held, not the entry's ${p.qty}`;
  const sells = v.open.flatMap((o) => [o, ...flat(o)]).filter((x) => x.symbol === p.symbol && x.side === "sell" && OPEN.has(x.status));
  const take = sells.find((x) => x.id === p.takeId);
  if (!take) return "its take-profit is not shown open";
  if (take.filledQty > EPS || !(take.status === "new" || take.status === "accepted" || take.status === "held") || Math.abs(take.qty - p.qty) > 1e-6) return `its take-profit is ${take.filledQty > EPS ? "part filled" : take.status}`;
  if (sells.some((x) => x.id !== p.takeId && x.id !== p.stopId)) return "another sell is open on the symbol";
  return null;
}
const flat = (o: Order): Order[] => o.legs.flatMap((l) => [l, ...flat(l)]);
