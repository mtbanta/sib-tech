// THE ORDER GATE. The only code in the worker that may send an entry order. Every entry passes, in order:
//   1. the stop flag (kept in memory and written through to the database, so a stop command is seen at once)
//   2. the approval (no approved limits today means no entry), the arming (the borrowing cap and long only are
//      set at Alpaca at 5 minutes before the open; an unarmed day does not trade), and no carried position
//   3. a broker snapshot no older than a few seconds (account, positions, settings, clock): too old means refused
//   4. the fixed limit checks in limits.ts, including the trades-a-minute cap; then, when switched on, the position cap (piece 2 of the
//      screen-after-open proposal, MAX_OPEN_POSITIONS) and the first minute's gap (FIRST_ENTRIES_GAP_SECONDS); the list check (piece 2b, LIST_CHECK) runs earlier, before any request
//   5. the governor: a slot under the per-minute cap and under Alpaca's request headroom
//   6. the broker's own switches (long only, borrowing cap no higher than approved)
//   7. a record of the intent in the database, with a unique id (date, symbol and a running number, because a name
//      can be entered again after its first position closed), written BEFORE the order is sent
//   8. the stop flag again, immediately before sending
// and then the order is sent with its exits (a take-profit and a protective stop) resting at Alpaca. If the database
// or the broker cannot be read, the entry is refused: the stack fails closed. Calls are handled one at a time.
//
// Speed: nothing in here waits on Discord. Trade news goes to a digest that the worker posts in batches.
import { AlpacaError } from "./alpaca-trading.ts";
import type { BrokerView } from "./broker-view.ts";
import type { GateBroker } from "./broker.ts";
import type { Governor } from "./governor.ts";
import { MAX_TRADES_PER_MINUTE_LOAD_DAY, checkEntry, tradesCeiling, type EntryContext } from "./limits.ts";
import { firstEntriesGapLeftMs, firstEntryMinutes } from "./first-entry.ts";
import { LOAD_ENTRY_ABOVE_CENTS, LOAD_MAX_POSITION_USD, LOAD_WINDOW_SHARES, afternoonCloseoutPending, beforeLoadWindow, hasLoadEntries, inAfternoonLoad, isLoadDay, loadCeilingOn, loadRulesApply, loadWindow } from "./load-mode.ts";
import { CONTROL_NOT_FLAT, CONTROL_STOP, type NotFlatState, type OrderRecord, type StopFlag, type Store } from "./store.ts";
import { MIDDAY_NOT_FINISHED, readPause, readPause2, type MiddayPause } from "./midday.ts";
import { dayOrderIndex, isActiveOrder } from "./order-index.ts";
import type { Signal } from "./strategy.ts";
import { inRequestScope } from "./request-scope.ts";
import { centralTime, etDate, minutesBetween } from "./time.ts";
import { cappedAt, cappedRefusal } from "./capped.ts";
import { LIST_PENDING, listHoldOn } from "./list-hold.ts";

// The refusal while the mid-day cycle has entries paused.
export const MIDDAY_PAUSED = "paused for the mid-day cycle";
// The refusal while the second mid-day pause (2026-12-06) has entries paused.
export const MIDDAY_PAUSED_2 = "paused for the second mid-day pause";
export const AFTERNOON_WINDOW_ENDED = "the afternoon load window has ended (its close-out sells to flat)";
// The position cap (Michael's answers 10 and 11 of 2026-12-13; piece 2 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, section 5).
export const OPEN_CAP_REACHED = "open positions cap reached";
// The gap between the first minute's entries (Michael's approval of 2026-12-21, evening: the 9:00 split, option A; FIRST_ENTRIES_GAP_SECONDS).
export const FIRST_ENTRIES_SPACED = "spacing the first minute's entries";
// The list check (Michael's answer 13 of 2026-12-13: "Add the gate check that refuses any name not on the current list."; piece 2b).
export const NOT_ON_LIST = "not on the current list";

// Whether the position cap applies now: on a normal day only, for now (section 5: "the cap does not apply there for now" on load days and in the
// afternoon load window; Michael's answers 8 and 14 move them later, piece 7, after his reading R1).
export function openCapApplies(day: Parameters<typeof isLoadDay>[0] & Parameters<typeof inAfternoonLoad>[0], now: Date): boolean {
  return !isLoadDay(day) && !inAfternoonLoad(day, now);
}

// The position cap's count: symbols held (the account view) or with an entry still working (the day's index: intent, submitted, or filled and not
// yet closed, so an entry the gate has just recorded counts at once, before the view shows it), not counting the signal's own symbol.
export function openSymbolCount(held: ReadonlySet<string>, working: ReadonlyArray<{ symbol: string }>, symbol: string): number {
  const open = new Set([...held, ...working.map((o) => o.symbol)]);
  open.delete(symbol);
  return open.size;
}

export type GateResult =
  | { status: "sent"; clientOrderId: string; qty: number; acceptMs: number }
  | { status: "refused"; reason: string }
  | { status: "error"; reason: string };

export interface GateDeps {
  broker: GateBroker;
  store: Store;
  view: BrokerView;
  governor: Governor;
  now: () => Date;
  say: (channel: "commands" | "trading" | "alerts", text: string) => Promise<boolean>;
  // Adds a line to the trade digest. Instant; never waits.
  note: (line: string, kind?: "entry" | "refused") => void;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // A signal that waited longer than this in the queue is dropped (default 5 seconds).
  maxQueueMs?: number;
  clockMs?: () => number;
  // Why entries are blocked although nothing else forbids them (the worker: Michael's commands are not being read), or null.
  entryBlock?: () => string | null;
  // Protect-first (Michael's night build request of 2026-11-16, item 2; protect-first.ts): while a held position lacks a confirmed stop,
  // the reason no entry may go now (its first 30 s: none; after: one every 2 s), or null. `recheck`, just before sending: only the pause
  // refuses. `entryAdmitted`: an entry passed the governor (it takes the reduced rate's slot). (Switched off: see the constant, PROTECT_FIRST.)
  protectFirst?: { entryRefusal(recheck?: boolean): string | null; entryAdmitted(): void };
  // The speed release (decision 4): told about each 1-share limit entry Alpaca accepted, so the worker can cancel it if it has not
  // filled within the load day's wait (entry-expiry.ts). Never waits. Capped entries (Michael's answers of 2026-12-03, capped.ts): told too,
  // with `capped` (the limit price, the signal price and the cushion), for their own 5 second wait, of any number of shares.
  onLimitEntrySent?: (e: { clientOrderId: string; alpacaOrderId: string; symbol: string; qty: number; capped?: { limitPrice: number; signalPrice: number; pct: number } }) => void;
  // Michael's decision of 2026-12-02: the first entry on a normal day, in minutes after the open (the FIRST_ENTRY_MINUTES_AFTER_OPEN setting;
  // first-entry.ts). Not given: the gate's old floor of 5 minutes.
  firstEntryMinutesAfterOpen?: number;
  // The position cap (MAX_OPEN_POSITIONS): a whole number, or null or not given for off (the shipped value).
  maxOpenPositions?: number | null;
  // The gap between the first minute's entries, in seconds (FIRST_ENTRIES_GAP_SECONDS): null or not given is off.
  firstEntriesGapSeconds?: number | null;
  // The list check (LIST_CHECK): true is on; false or not given is off (the shipped value).
  listCheck?: boolean;
}

// The speed release (Michael's decision 5, 2026-11-05), on a load day: after Alpaca refuses an entry, that symbol waits a few seconds before the next
// try, not a minute: REFUSAL_BACKOFF_BASE_MS after the first refusal, doubling for each further refusal of the same symbol within the
// last REFUSAL_WINDOW_MS, never more than REFUSAL_BACKOFF_CAP_MS (3, 6, 12, 24, then 30 seconds). Chosen from 2026-11-05's data (the
// C2 log, "Speed release"): IEX changed a symbol's price about every 1.5 seconds, and an order 2 to 5 seconds after a "price above
// the print" order was no likelier to meet it again than any other order. It is read from the stored refusals, so a restart keeps it.
// Every refused order still took its slot under the trades-a-minute ceiling (the governor counts it when it is sent).
export const REFUSAL_BACKOFF_BASE_MS = 3_000;
export const REFUSAL_BACKOFF_CAP_MS = 30_000;
export const REFUSAL_WINDOW_MS = 60_000;

// How long this symbol must still wait after Alpaca's refusals (0: no wait).
export function refusalWaitMs(rows: OrderRecord[], symbol: string, nowMs: number): number {
  const times = rows
    .filter((o) => o.symbol === symbol && o.status === "failed" && o.createdAt)
    .map((o) => Math.min(nowMs, new Date(o.createdAt!).getTime()))
    .filter((t) => nowMs - t < REFUSAL_WINDOW_MS);
  if (times.length === 0) return 0;
  const wait = Math.min(REFUSAL_BACKOFF_CAP_MS, REFUSAL_BACKOFF_BASE_MS * 2 ** (times.length - 1));
  return Math.max(0, Math.max(...times) + wait - nowMs);
}

export const peakKey = (date: string) => `peak_exposure:${date}`;

export function clientOrderIdFor(date: string, symbol: string, n: number): string {
  return `cyrus-${date.replaceAll("-", "")}-${symbol}-${n}`;
}

// Refusals that are normal flow control at volume (a full minute, a held name). They are counted and written down
// as one line per reason per minute, not one row each.
const FLOW_REASONS = [/^the list for this session is not built yet \(list pending\)$/, /^open positions cap reached$/, /^spacing the first minute's entries$/, /^not on the current list$/, /^load day: entries start/, /^my commands /, /^trades-per-minute/, /^holding back for safety/, /^already holding/, /^an entry for this symbol is still working/, /^the signal waited/, /^Alpaca refused this symbol a moment ago/, /^too close to the close for a new entry/, /^protecting positions first/];

const isActive = isActiveOrder;

export class OrderGate {
  private readonly d: GateDeps;
  private chain: Promise<unknown> = Promise.resolve();

  // Piece 3 (group 1 round 1, B1): resolves once every entry already queued has finished its run; never waits for one queued later. Reads
  // nothing and decides nothing.
  queueDrained(): Promise<void> {
    return this.chain.then(() => undefined);
  }
  private readonly writes = new Set<Promise<unknown>>();
  private readonly flow = new Map<string, { date: string; reason: string; count: number }>();
  private peak: { date: string; exposureUsd: number; equity: number } | null = null;
  private readonly clockMs: () => number;
  private primed = false;
  private lastSnapshotFailure = 0;
  private lastEntryMs: number | null = null; // when the last entry left (this run), for the first minute's gap

  constructor(deps: GateDeps) {
    this.d = deps;
    this.clockMs = deps.clockMs ?? (() => performance.now());
  }

  // One entry at a time, so two signals cannot both pass the same check.
  enter(signal: Signal): Promise<GateResult> {
    const queuedAt = this.d.now().getTime();
    const t0 = this.clockMs(); // the time to accept runs from the moment the signal reaches the gate, queue included
    const run = this.chain.then(() => {
      const started = this.clockMs();
      return this.run(signal, queuedAt, t0).finally(() => this.noteTime(started - t0, this.clockMs() - started));
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  // Self-monitoring (Michael's approval of 2026-11-11), measurement only: each decision's own time (from its start to its answer) and
  // its wait in the queue, and the day's stored orders the last decision read. Taken once a minute by the worker.
  private times: Array<{ runMs: number; queueMs: number }> = [];
  private timesDropped = 0;
  private storedOrders: number | null = null;
  private noteTime(queueMs: number, runMs: number): void {
    if (this.times.length < 20_000) this.times.push({ runMs, queueMs });
    else this.timesDropped++; // full (no sample for a long time): counted, not kept
  }
  takeDecisionTimes(): { times: Array<{ runMs: number; queueMs: number }>; storedOrders: number | null; dropped: number } {
    const t = this.times;
    const dropped = this.timesDropped;
    this.times = [];
    this.timesDropped = 0;
    return { times: t, storedOrders: this.storedOrders, dropped };
  }

  // Resolves when every background write the gate started (the record update after a send) has finished.
  async settled(): Promise<void> {
    while (this.writes.size > 0) await Promise.allSettled([...this.writes]);
  }

  private background(p: Promise<unknown>): void {
    const tracked = p.catch(() => undefined).finally(() => this.writes.delete(tracked));
    this.writes.add(tracked);
  }

  private fire(channel: "commands" | "trading" | "alerts", text: string): void {
    void this.d.say(channel, text).catch(() => undefined);
  }

  private async refuse(date: string, symbol: string, reason: string, detail?: Record<string, unknown>, record = true): Promise<GateResult> {
    this.d.log?.("entry_refused", { symbol, reason, ...detail });
    if (FLOW_REASONS.some((re) => re.test(reason))) {
      const key = `${date}|${reason}`;
      const cur = this.flow.get(key);
      if (cur) cur.count++;
      else this.flow.set(key, { date, reason, count: 1 });
    } else if (record) {
      try {
        await this.d.store.addRefusal({ tradeDate: date, symbol, reason, detail });
      } catch {
        /* the refusal still stands even if it cannot be written down */
      }
    }
    return { status: "refused", reason };
  }

  // Writes the counted flow-control refusals as single rows ("reason, count"), and the day's peak exposure.
  async flush(): Promise<void> {
    const rows = [...this.flow.values()];
    this.flow.clear();
    for (const r of rows) await this.d.store.addRefusal({ tradeDate: r.date, symbol: "(many)", reason: r.reason, detail: { count: r.count } }).catch(() => undefined);
    if (this.peak) {
      const p = this.peak;
      const prev = await this.d.store.getControl<{ exposureUsd: number }>(peakKey(p.date)).catch(() => null);
      if (!prev || p.exposureUsd > prev.exposureUsd) await this.d.store.setControl(peakKey(p.date), { exposureUsd: p.exposureUsd, equity: p.equity, ratio: p.exposureUsd / p.equity }).catch(() => undefined);
    }
  }

  // Records that Alpaca has the order. Never moves a row backwards: if the order sync already recorded a fill or a close, only
  // the Alpaca id and the time to accept are added.
  private async markSubmitted(clientOrderId: string, alpacaOrderId: string, acceptMs: number): Promise<void> {
    const row = await this.d.store.getOrder(clientOrderId);
    if (row && row.status !== "intent") await this.d.store.updateOrder(clientOrderId, { alpacaOrderId: row.alpacaOrderId ?? alpacaOrderId, acceptMs });
    else await this.d.store.updateOrder(clientOrderId, { status: "submitted", alpacaOrderId, acceptMs });
  }

  private async run(signal: Signal, queuedAt: number, t0: number): Promise<GateResult> {
    const now = this.d.now();
    const date = etDate(now);
    const symbol = signal.symbol;
    const maxQueue = this.d.maxQueueMs ?? 5_000;
    if (now.getTime() - queuedAt > maxQueue) return this.refuse(date, symbol, `the signal waited more than ${maxQueue / 1000} seconds in the queue, so it is stale`);

    let stop: StopFlag | null;
    let notFlat: NotFlatState | null;
    let pause: MiddayPause | null;
    let pause2: MiddayPause | null;
    let day;
    try {
      stop = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
      notFlat = await this.d.store.getControl<NotFlatState>(CONTROL_NOT_FLAT);
      pause = await readPause(this.d.store, date);
      pause2 = await readPause2(this.d.store, date);
      day = await this.d.store.getDay(date);
    } catch {
      return this.refuse(date, symbol, "database unavailable, so no entry", undefined, false);
    }
    const limits = day && day.status === "approved" ? day.limits : null;
    if (!day || !day.openAt || !day.closeAt) {
      return this.refuse(date, symbol, limits ? "no session times for today" : "no limits approved for today");
    }
    // Approved but not armed (the cap and long only were not confirmed at Alpaca): fail closed. The stop flag
    // and the approval are still reported first, because checkEntry below puts them first.
    const unarmed = limits !== null && !stop?.on && !day.phases.armed;
    if (unarmed) return this.refuse(date, symbol, "the day is not armed yet (borrowing cap and long only not confirmed at Alpaca)");
    if (notFlat?.on && !stop?.on && limits) return this.refuse(date, symbol, "the account was not flat after the last close-out");
    if (stop?.on) return this.refuse(date, symbol, "stop flag is set");
    if (!limits) return this.refuse(date, symbol, "no limits approved for today");
    // The mid-day cycle (Michael, 2026-11-09): from 10:30 AM Central until a deploy or `go` ends it, no new entry. Before any request.
    if (pause?.on) return this.refuse(date, symbol, MIDDAY_PAUSED);
    // The second mid-day pause (Michael's request A of 2026-12-06), the same way: from the moment the worker writes it on (as the first, by
    // its flag alone) until a deploy or `go` ends it. `pause` above stays the first pause's record (it also feeds loadRulesApply below).
    if (pause2?.on) return this.refuse(date, symbol, MIDDAY_PAUSED_2);
    // Michael, 2026-11-12 (afternoon): once the afternoon load window's 30 minutes are up, no entry until its close-out has finished
    // flat, by the clock alone, so entries stop even before the worker's pass writes the pause back on (group 1, round 1).
    if (afternoonCloseoutPending(day, now)) return this.refuse(date, symbol, AFTERNOON_WINDOW_ENDED);
    // The "list pending" hold (piece 3, G2; list-hold.ts): written at Armed when the after-open list is switched on, cleared only by a written
    // list. Read from the gate's own read of the day, so it fails closed with the database. Never written with LIVE_LIST_TIME "off".
    if (listHoldOn(day)) return this.refuse(date, symbol, LIST_PENDING);
    // The list check (piece 2b), when switched on: the name must be on the day record's current list (the 8:15 list, a load day's list, a
    // re-screen's or the afternoon load window's, whichever was written last). No list, or a list that is not an array, refuses (fails closed).
    if (this.d.listCheck === true && !(Array.isArray(day.liveList) && day.liveList.includes(symbol))) return this.refuse(date, symbol, NOT_ON_LIST);
    const blocked = this.d.entryBlock?.();
    if (blocked) return this.refuse(date, symbol, blocked);
    // Protect-first: before any request.
    const protecting = this.d.protectFirst?.entryRefusal() ?? null;
    if (protecting) return this.refuse(date, symbol, protecting);
    // Load day (load-mode.ts): no entries before the load window, and at most 75 dollars an entry until the mid-day pause; from the
    // pause on, a normal day (Michael's decision of 2026-11-10).
    if (beforeLoadWindow(day, now)) return this.refuse(date, symbol, `load day: entries start at ${centralTime(loadWindow(day)!.start)} Central`);
    const loadRules = loadRulesApply(day, now, Boolean(pause?.since));
    // The afternoon load window (Michael's ruling of 2026-11-11): up to 150 orders a minute even above the day's approved limit, only
    // while that window is on. The ceiling below is 150 then too, so this never goes past MAX_TRADES_PER_MINUTE_LOAD_DAY.
    const tradesPerMinute = inAfternoonLoad(day, now) ? MAX_TRADES_PER_MINUTE_LOAD_DAY : limits.maxTradesPerMinute;
    const dayLimits = { ...limits, maxTradesPerMinute: tradesPerMinute, ...(loadRules ? { maxPositionUsd: Math.min(limits.maxPositionUsd, LOAD_MAX_POSITION_USD) } : {}) };
    // Michael's ruling of 2026-11-06: the ceiling is 150 orders a minute only while a load day's window is switched on, else 100; since
    // his decision of 2026-11-10, only until the mid-day pause.
    const ceiling = tradesCeiling(loadCeilingOn(day, now));
    // Capped entries (Michael's answers of 2026-12-03, capped.ts): decided from the gate's own read of the day (switch on, a normal day, no
    // load window, a bracket set), with the limit recomputed from the signal price and its cushion and the hard 1% ceiling checked again;
    // Alpaca's rule for the exits around the limit is checked too. Any doubt refuses the entry with a stored reason, before any request, the
    // governor's slot or the record: it never goes out as a market buy instead. A signal without `capped` is not affected.
    let cappedLimit: number | undefined;
    if (signal.capped) {
      const why = cappedRefusal(signal, cappedAt(day, now));
      if (why) return this.refuse(date, symbol, why, { price: signal.price, limitPrice: signal.limitPrice ?? null, cushionPct: signal.capped.pct });
      cappedLimit = signal.limitPrice!;
    }

    // Strategy work never spends Alpaca's last request headroom: if the snapshot would have to ask Alpaca for something
    // and the budget is down to the safety reserve, refuse before any request is made. After a failed refresh, wait a
    // few seconds before trying again, so a queue of signals cannot hammer a struggling broker.
    const VIEW = { fastMs: 15_000, configMs: 120_000, clockMs: 20_000 };
    if (this.d.view.stale(VIEW)) {
      if (!this.d.governor.canSpend()) return this.refuse(date, symbol, `holding back for safety: Alpaca's request budget is down to ${Math.floor(this.d.governor.budget())} and my view of the account is too old to trade on`);
      if (now.getTime() - this.lastSnapshotFailure < 3_000) return this.refuse(date, symbol, "broker or database unavailable, so no entry", undefined, false);
    }
    // Michael's approval C of 2026-11-12: the day's orders through the index (by symbol, still working), never a full sorted copy.
    let snap, idx;
    try {
      snap = await this.d.view.snapshot(VIEW);
      idx = await dayOrderIndex(this.d.store, date);
    } catch {
      this.lastSnapshotFailure = now.getTime();
      return this.refuse(date, symbol, "broker or database unavailable, so no entry", undefined, false);
    }
    this.storedOrders = idx.size;
    // After a restart, tell the governor about the entries sent in the last minute (once).
    if (!this.primed) {
      this.d.governor.prime(idx.all().filter((o) => o.status !== "failed" && o.createdAt && now.getTime() - new Date(o.createdAt).getTime() < 60_000).map((o) => Math.min(now.getTime(), new Date(o.createdAt!).getTime())));
      this.primed = true;
    }
    const { account, positions, config, clock } = snap;

    // Fail closed on its own, whatever the worker's carried-position scan has or has not done yet: a held symbol
    // with no stored order from today is a position this worker did not enter today (every entry is written down
    // before it is sent), so no entry goes out beside it.
    const carried = positions.map((p) => p.symbol).filter((sym) => !idx.hasSymbol(sym));
    if (carried.length > 0 && limits) {
      return this.refuse(date, symbol, `a held position has no order from today (${carried.join(", ")}), so it is carried over: no entry`);
    }
    const held = new Set(positions.map((p) => p.symbol));
    const mine = idx.forSymbol(symbol);
    if (mine.some((o) => isActive(o) && !held.has(symbol))) return this.refuse(date, symbol, "an entry for this symbol is still working");
    // Decision 5's short backoff on a load day; a normal day keeps the minute (the proposal's item 7: normal days unchanged).
    if (loadRules) {
      if (refusalWaitMs(mine, symbol, now.getTime()) > 0) return this.refuse(date, symbol, "Alpaca refused this symbol a moment ago, so I wait a few seconds before trying again");
    } else if (mine.some((o) => o.status === "failed" && o.createdAt && now.getTime() - new Date(o.createdAt).getTime() < 60_000)) return this.refuse(date, symbol, "Alpaca refused this symbol a moment ago, so I wait a minute before trying again");
    // Entries not yet in the (up to 15 seconds old) account view: sent but not filled, filled but not shown yet, or partly
    // filled. A symbol the view already shows is counted from its market value, plus any unfilled remainder.
    const working = idx.active();
    const pendingExposure = working.reduce((s, o) => {
        const filled = o.filledQty ?? 0;
        if (held.has(o.symbol)) return s + Math.max(0, o.qty - filled) * o.referencePrice;
        return s + (filled > 0 ? filled * (o.filledAvgPrice ?? o.referencePrice) + Math.max(0, o.qty - filled) * o.referencePrice : o.qty * o.referencePrice);
      }, 0);
    const ctx: EntryContext = {
      symbol,
      // Capped entries: sized at the limit price, the worst price the entry can fill at, so the day's largest position holds at any fill.
      price: cappedLimit ?? signal.price,
      limits: dayLimits,
      stopFlag: false,
      marketOpen: clock.isOpen,
      minutesSinceOpen: minutesBetween(day.openAt, now),
      firstEntryMinutes: firstEntryMinutes(day, this.d.firstEntryMinutesAfterOpen),
      minutesToClose: minutesBetween(now, day.closeAt),
      tradesLastMinute: this.d.governor.tradesInLastMinute(),
      tradesCeiling: ceiling,
      heldSymbols: held,
      dayStartEquity: day.dayStartEquity ?? account.lastEquity,
      equity: account.equity,
      grossExposure: positions.reduce((s, p) => s + Math.abs(p.marketValue), 0) + pendingExposure,
      priceAgeSeconds: (now.getTime() - signal.tradeTime.getTime()) / 1000,
    };
    const checked = checkEntry(ctx);
    if (!checked.ok) return this.refuse(date, symbol, checked.reason, { price: signal.price });
    // Release B: a signal made in the load window is 1 share (never more than the checks above allow). A 1-share order cannot
    // partly fill, so it never leaves a remainder without its stop.
    const qty = signal.load && hasLoadEntries(day) ? Math.min(checked.qty, LOAD_WINDOW_SHARES) : checked.qty;
    const decision = { ok: true as const, qty, notional: qty * signal.price };
    // The position cap (piece 2), when switched on and on a normal day: no new symbol while the count is at the cap. When a slot frees, the
    // first signal to reach the gate takes it; calls are handled one at a time, and an entry is recorded (as "intent") before the next call
    // runs, so two signals cannot both take the last slot. Counted, one row a minute (FLOW_REASONS), not one row each.
    const openCap = this.d.maxOpenPositions;
    if (typeof openCap === "number" && openCapApplies(day, now)) {
      const open = openSymbolCount(held, working, symbol);
      if (!(open < openCap)) return this.refuse(date, symbol, OPEN_CAP_REACHED, { open, cap: openCap });
    }
    // The 9:00 split (option A), when switched on and on a normal day: in the first minute no entry within the gap after the last one. After the cap,
    // so a full account still says so; before the governor's slot and the record, so a refused signal starts no gap. The last entry is this run's
    // own, or (after a restart) the latest one stored today that Alpaca did not refuse. Counted, one row a minute (FLOW_REASONS). No request.
    if (typeof this.d.firstEntriesGapSeconds === "number" && openCapApplies(day, now)) {
      const stored = idx.all().reduce((m, o) => (o.status !== "failed" && o.createdAt ? Math.max(m, new Date(o.createdAt).getTime()) : m), -Infinity);
      const last = Math.max(stored, this.lastEntryMs ?? -Infinity);
      const leftMs = firstEntriesGapLeftMs(day, { now, firstEntryMinutes: this.d.firstEntryMinutesAfterOpen, gapSeconds: this.d.firstEntriesGapSeconds, lastEntryMs: Number.isFinite(last) ? last : null });
      if (leftMs > 0) return this.refuse(date, symbol, FIRST_ENTRIES_SPACED, { leftMs });
    }

    // The broker's own switches must match what Michael approved: long only, cap no higher than approved.
    if (account.status !== "ACTIVE" || account.tradingBlocked || account.accountBlocked || config.suspendTrade) {
      return this.refuse(date, symbol, "the Alpaca account is not active for trading");
    }
    if (!config.noShorting || config.maxMarginMultiplier > limits!.borrowingCap) {
      if (!this.d.governor.canSpend()) return this.refuse(date, symbol, "holding back for safety: the broker settings need repair and Alpaca's request budget is at the safety reserve");
      try {
        await this.d.broker.setAccountConfig({ noShorting: true, maxMarginMultiplier: limits!.borrowingCap });
        this.d.view.invalidate();
      } catch {
        return this.refuse(date, symbol, "could not set long only and the approved borrowing cap at Alpaca");
      }
    }
    // A limit entry (the load window) is checked against its own limit price, at most 1 cent above the price seen since Michael's ruling 3
    // of 2026-11-16 (LOAD_ENTRY_ABOVE_CENTS, below): Alpaca checks its exits against that limit price too.
    // A capped entry's limit (checked above) is its own case; the load window's check below is unchanged for load entries.
    const loadLimit = !signal.capped && signal.limitPrice !== undefined && signal.load && hasLoadEntries(day) && decision.qty === 1 ? signal.limitPrice : undefined;
    const limitPrice = cappedLimit ?? loadLimit;
    if (signal.limitPrice !== undefined && limitPrice === undefined) return this.refuse(date, symbol, "a limit entry is only sent in the load window, 1 share");
    const base = limitPrice ?? signal.price;
    // Michael's ruling 3 of 2026-11-16: at most LOAD_ENTRY_ABOVE_CENTS above the price seen (before: at or below it).
    if (loadLimit !== undefined && !(loadLimit > 0 && loadLimit <= signal.price + LOAD_ENTRY_ABOVE_CENTS / 100 + 1e-9)) return this.refuse(date, symbol, "the limit price is more than 1 cent above the price seen");
    if (!(signal.stopPrice > 0 && signal.stopPrice < base && signal.takeProfitPrice > base && signal.stopPrice < signal.price && signal.takeProfitPrice > signal.price)) return this.refuse(date, symbol, "the exits are not on the right sides of the price");

    // Decision 7: the governor's reserve scales with the symbols open (held, or with an entry working), counting this entry.
    this.d.governor.setOpenSymbols(new Set([...held, ...working.map((o) => o.symbol), symbol]).size);
    // The governor: a slot under the per-minute cap (never above the ceiling in force) and headroom under Alpaca's limit.
    const slot = this.d.governor.admitTrade(tradesPerMinute, ceiling);
    if (!slot.ok) return this.refuse(date, symbol, slot.reason);
    this.d.protectFirst?.entryAdmitted();

    const n = mine.length + 1;
    const clientOrderId = clientOrderIdFor(date, symbol, n);
    const record: OrderRecord = { clientOrderId, tradeDate: date, symbol, qty: decision.qty, referencePrice: signal.price, stopPrice: signal.stopPrice, takeProfitPrice: signal.takeProfitPrice, status: "intent", alpacaOrderId: null, filledQty: null, filledAvgPrice: null, note: null, createdAt: now.toISOString() };
    let inserted: boolean;
    try {
      inserted = await this.d.store.insertOrder(record);
    } catch {
      return this.refuse(date, symbol, "database unavailable, so no entry", undefined, false);
    }
    if (!inserted) return this.refuse(date, symbol, "already decided this entry", undefined, false);

    // Last look at the stop flag before the order leaves (in memory: a stop command sets it before it does anything else).
    try {
      const again = await this.d.store.getControl<StopFlag>(CONTROL_STOP);
      if (again?.on) {
        await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: "stop flag set before sending" });
        return this.refuse(date, symbol, "stop flag is set");
      }
      // The mid-day pause, looked at again just before the order leaves (the mid-day close-out sets it before it sells anything).
      if ((await readPause(this.d.store, date))?.on) {
        await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: "mid-day pause set before sending" });
        return this.refuse(date, symbol, MIDDAY_PAUSED);
      }
      if ((await readPause2(this.d.store, date))?.on) {
        await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: "second mid-day pause set before sending" });
        return this.refuse(date, symbol, MIDDAY_PAUSED_2);
      }
      if (afternoonCloseoutPending(day, this.d.now())) {
        await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: "afternoon load window ended before sending" });
        return this.refuse(date, symbol, AFTERNOON_WINDOW_ENDED);
      }
      const blockedNow = this.d.entryBlock?.();
      if (blockedNow) {
        await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: blockedNow === MIDDAY_NOT_FINISHED ? "mid-day close-out due before sending" : "commands unreadable before sending" });
        return this.refuse(date, symbol, blockedNow);
      }
      const protectingNow = this.d.protectFirst?.entryRefusal(true) ?? null;
      if (protectingNow) {
        await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: "protecting positions first before sending" });
        return this.refuse(date, symbol, protectingNow);
      }
    } catch {
      await this.d.store.updateOrder(clientOrderId, { status: "canceled", note: "database unavailable before sending" }).catch(() => undefined);
      return this.refuse(date, symbol, "database unavailable, so no entry", undefined, false);
    }

    let sent;
    this.lastEntryMs = this.d.now().getTime();
    try {
      // Tagged as an entry for the shared request budget's statistics (the redesign of 2026-11-14); limited by the governor, as before.
      sent = await inRequestScope({ tag: "entry" }, () => this.d.broker.submitEntry({ symbol, qty: decision.qty, stopPrice: signal.stopPrice, takeProfitPrice: signal.takeProfitPrice, referencePrice: signal.price, clientOrderId, ...(limitPrice !== undefined ? { limitPrice } : {}), ...(cappedLimit !== undefined ? { capped: true } : {}) }));
    } catch (err) {
      const reason = (err as Error).message.slice(0, 200);
      // Only a definite "no" from Alpaca (a local refusal, or a 4xx other than 429) means nothing was sent.
      // Anything else (a timeout, a 5xx, a failed lookup) may have landed: the row stays "intent", still counts
      // as a trade, and the order sync reconciles it by its id.
      // A "duplicate client_order_id" answer (422) means the order already exists at Alpaca, so it is unclear, not refused.
      const duplicate = err instanceof AlpacaError && err.status === 422 && /client_order_id/i.test(err.message);
      const definite = err instanceof AlpacaError && !duplicate && (err.status === 0 || (err.status >= 400 && err.status < 500 && err.status !== 429));
      if (definite) {
        await this.d.store.updateOrder(clientOrderId, { status: "failed", note: reason }).catch(() => undefined);
        this.d.note(`${centralTime(now)} ${symbol}: Alpaca refused the entry and it was not retried: ${reason.slice(0, 100)}`, "refused");
        return { status: "error", reason };
      }
      await this.d.store.updateOrder(clientOrderId, { note: `outcome unclear: ${reason}` }).catch(() => undefined);
      this.fire("commands", `Entry for ${symbol}: the outcome at Alpaca is unclear (${reason}). It is counted as sent and will be checked against Alpaca; check the dashboard if it matters.`);
      return { status: "error", reason: `outcome unclear: ${reason}` };
    }
    const acceptMs = Math.max(0, Math.round(this.clockMs() - t0));
    // The order is at Alpaca. From here on, a problem writing it down must not make it look like it failed, and
    // the write must not hold up the next entry: it runs in the background.
    this.background(
      this.markSubmitted(clientOrderId, sent.id, acceptMs).catch(() => {
        // The row stays "intent", which still counts, and the order sync fills it in by its id. Say so.
        this.d.log?.("order_record_update_failed", { symbol });
        this.fire("alerts", `The entry for ${symbol} was sent to Alpaca but its record could not be updated. It is still counted, and will be reconciled from Alpaca by its id.`);
      }),
    );
    if (limitPrice !== undefined) {
      try {
        this.d.onLimitEntrySent?.({ clientOrderId, alpacaOrderId: sent.id, symbol, qty: decision.qty, ...(cappedLimit !== undefined ? { capped: { limitPrice: cappedLimit, signalPrice: signal.price, pct: signal.capped!.pct } } : {}) });
      } catch {
        /* the cancel timer must never break the gate; the order sync and the close-out still see the entry */
      }
    }
    const exposure = ctx.grossExposure + decision.notional;
    if (!this.peak || this.peak.date !== date || exposure > this.peak.exposureUsd) this.peak = { date, exposureUsd: exposure, equity: account.equity };
    this.d.log?.("entry_sent", { symbol, qty: decision.qty, stop: signal.stopPrice, target: signal.takeProfitPrice, acceptMs });
    this.d.note(`${centralTime(now)} BUY ${decision.qty} ${symbol} ${limitPrice !== undefined ? `limit ${limitPrice.toFixed(2)}` : `at about ${signal.price.toFixed(2)}`}, target ${signal.takeProfitPrice.toFixed(2)}, stop ${signal.stopPrice.toFixed(2)} (both held at Alpaca), accepted in ${acceptMs} ms`, "entry");
    return { status: "sent", clientOrderId, qty: decision.qty, acceptMs };
  }
}
