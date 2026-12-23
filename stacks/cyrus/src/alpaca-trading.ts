// Alpaca trading client, PAPER ONLY. Every request goes to the one fixed paper host. The address is built
// from a constant and checked again before each call, so no input can send a request to a live endpoint.
//
// Orders are safe to retry: each entry carries a client_order_id, and after any unclear failure the client
// asks Alpaca whether that id already exists before it sends again.
import { assertPaperHost, PAPER_TRADING_BASE_URL, type Settings } from "./config.ts";
import { chargeFromScope, retryAllowedInScope } from "./request-scope.ts";

// The bulk asset list's own time limit (the shadow watch, piece 1): measured 13.1 s on 2026-12-13.
export const ASSETS_TIMEOUT_MS = 30_000;

export class AlpacaError extends Error {
  readonly status: number;
  // The per-item answers of a bulk call, when there were any.
  items?: Array<Record<string, unknown>>;
  // Alpaca's whole answer text as it came (the response body), when Alpaca answered with an error (close-out speed, option P's record of a
  // refused replace, Michael's item a of 2026-12-07, night). Not set for errors raised before any request.
  body?: string;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AlpacaError";
    this.status = status;
  }
}

export interface Account {
  status: string;
  equity: number;
  lastEquity: number; // equity at the previous close: the day's starting point
  cash: number;
  buyingPower: number;
  multiplier: number;
  tradingBlocked: boolean;
  accountBlocked: boolean;
  shortingEnabled: boolean;
}

// One point of the account's equity during today's session (Alpaca's portfolio history, one point a minute).
export interface EquityPoint {
  atMs: number;
  equity: number;
}

export interface AccountConfig {
  maxMarginMultiplier: number;
  noShorting: boolean;
  suspendTrade: boolean;
}

export interface Clock {
  isOpen: boolean;
  timestamp: string;
  nextOpen: string;
  nextClose: string;
}

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  open: string; // HH:MM New York time
  close: string; // HH:MM New York time (earlier on half days)
}

export interface Position {
  symbol: string;
  qty: number;
  // Shares not held by open orders, if Alpaca reports it (null when it does not).
  qtyAvailable?: number | null;
  marketValue: number;
  avgEntryPrice: number;
  unrealizedPl: number;
}

export interface Order {
  id: string;
  clientOrderId: string;
  symbol: string;
  side: string;
  qty: number;
  filledQty: number;
  filledAvgPrice: number | null;
  status: string;
  orderClass: string;
  type: string;
  stopPrice: number | null;
  limitPrice: number | null;
  createdAt: string | null;
  filledAt: string | null;
  // When Alpaca cancelled the order, and when it last changed (release A: the time a bracket's stop was cancelled after a
  // partial take-profit). Optional so older test doubles need not set them.
  canceledAt?: string | null;
  updatedAt?: string | null;
  // Release B: Alpaca's group id. A bracket's entry and its two exit legs share it, which is how a live order update about an
  // exit leg (which carries no client id of ours) is tied back to its entry.
  groupId?: string | null;
  // When Alpaca submitted the order (its order listing's `after` and `until` filter on this). Optional so older test doubles need
  // not set it.
  submittedAt?: string | null;
  // The moved take-profit (Michael's decision of 2026-11-18): the id of the order this one replaced (Alpaca's `replaces`), when it is a
  // replacement. Optional so older test doubles need not set it.
  replaces?: string | null;
  // The trailing stop (2026-11-30): the id of the order that replaced this one (Alpaca's `replaced_by`), when Alpaca names it.
  replacedBy?: string | null;
  legs: Order[];
}

export interface EntryOrder {
  symbol: string;
  qty: number;
  stopPrice: number;
  referencePrice: number;
  clientOrderId: string;
  // With a take-profit price the entry is a bracket (two linked exits held at Alpaca, only one can fill);
  // without it, an OTO order with the protective stop only.
  takeProfitPrice?: number;
  // The speed release (the load window): a limit buy at this price, at most 1 cent above the reference price (Michael's ruling 3 of
  // 2026-11-16; before: at or below it), instead of a market buy.
  // Alpaca then checks the exits against this limit price.
  limitPrice?: number;
  // Capped entries (Michael's answers of 2026-12-03, capped.ts): the limit price is above the reference price and at most 1% above it (the
  // hard ceiling) instead of at most 1 cent above it. The body sent is the same limit bracket.
  capped?: boolean;
}

// The capped entry's hard ceiling as a fraction (capped.ts CAPPED_HARD_CEILING_PCT is 1 percent; a test checks the two agree). Repeated here so
// the client imports nothing from the strategy side.
export const CAPPED_LIMIT_CEILING_FRACTION = 0.01;

// The moved take-profit (Michael's decision of 2026-11-18): what a replace of a resting sell may change. Never the quantity (a replace
// keeps the order's shares, so it can never sell more than the order already could). Built to serve the stepped stop raise later
// (`stopPrice`), as Michael asked.
export interface ReplaceOrder {
  limitPrice?: number;
  stopPrice?: number;
  clientOrderId?: string;
}

export interface SellOrder {
  symbol: string;
  qty: number;
  clientOrderId: string;
  // A4 of the proposal of 2026-11-12 (Michael's approval): a plain stop sell at this price instead of a market sell. It protects a
  // remainder after a partial take-profit; it fills only if the price falls to it.
  stopPrice?: number;
  // The exit pair (Michael's approval of 2026-11-21): with `stopPrice`, an exit pair instead of the plain stop: one OCO ("one cancels other")
  // order of two sells on the same shares, a limit at this take-profit price and a stop at `stopPrice`; when one fills Alpaca cancels the
  // other. Alpaca's documentation (read 2026-11-21): order_class "oco", type "limit", take_profit.limit_price and stop_loss.stop_price,
  // exit orders only, the stop at least 1 cent below the take-profit's limit.
  takeProfitPrice?: number;
}

// What the rate-limit headers on a response said. Alpaca counts the account, order and position calls in one
// bucket (limit 200); the clock and calendar have their own (limit 1000).
export interface RateInfo {
  path: string;
  status: number;
  limit: number | null;
  remaining: number | null;
  reset: number | null;
}

type Json = Record<string, unknown>;
const num = (v: unknown): number => (typeof v === "string" || typeof v === "number" ? Number(v) : NaN);
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : num(v));

export function parseOrder(raw: Json): Order {
  const legs = Array.isArray(raw.legs) ? (raw.legs as Json[]).map(parseOrder) : [];
  return {
    id: String(raw.id),
    clientOrderId: String(raw.client_order_id),
    symbol: String(raw.symbol),
    side: String(raw.side),
    qty: num(raw.qty),
    filledQty: num(raw.filled_qty ?? 0),
    filledAvgPrice: numOrNull(raw.filled_avg_price),
    status: String(raw.status),
    orderClass: String(raw.order_class ?? ""),
    type: String(raw.type ?? raw.order_type ?? ""),
    stopPrice: numOrNull(raw.stop_price),
    limitPrice: numOrNull(raw.limit_price),
    createdAt: raw.created_at ? String(raw.created_at) : null,
    filledAt: raw.filled_at ? String(raw.filled_at) : null,
    canceledAt: raw.canceled_at ? String(raw.canceled_at) : null,
    updatedAt: raw.updated_at ? String(raw.updated_at) : null,
    groupId: raw.group_id ? String(raw.group_id) : null,
    submittedAt: raw.submitted_at ? String(raw.submitted_at) : null,
    replaces: raw.replaces ? String(raw.replaces) : null,
    ...(raw.replaced_by ? { replacedBy: String(raw.replaced_by) } : {}),
    legs,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// B1 of 2026-12-10 (Michael's decision, records only): what one read did, for the order sync's lookup record (`sync_lookups`). `tries` is
// the number of tries sent (1 when no retry), `failed` each failed try's answer in order (its HTTP status, 0 for a request this client
// refused to send, or "network" for no answer). A 404 counts as a failed try: the lookup then returns null, not found, as before.
export interface ReadNote {
  tries: number;
  failed: (number | "network")[];
}

// Michael's item 3 of 2026-12-14, evening (records only): "a row when the Alpaca client's own retries ride through a stall of about 20 s or
// more". A read made through `read()` that is answered on its second or third try, RIDDEN_STALL_MS or more after its first try began, is
// told to `onRiddenStall` (stall-log.ts keeps and writes the rows). `startedAt`: the clock just before the first try was sent (before its
// request was charged and counted); `answeredAt`: the clock once the answering try's body was read and parsed; `lengthMs`: the difference
// (the earlier tries, the client's waits between them and the answering try; nothing the caller did before or after). `tries`: the tries
// sent (2 or 3); `failed`: each failed try's answer in order, as ReadNote (its HTTP status, 0 for a request this client refused to send,
// or "network" for no answer). Writes (an order send's own 429 waits included) and the cancel loops are not watched; a lookup an order send
// makes through `read()` after an unclear answer is a read like any other.
export const RIDDEN_STALL_MS = 20_000;
export interface RiddenStall {
  path: string;
  startedAt: number;
  answeredAt: number;
  lengthMs: number;
  tries: number;
  failed: (number | "network")[];
}

// THE OPEN-ORDERS PAGE GUARD (Michael's decision of 2026-12-21, night; records and an alert only; open-orders-guard.ts). His words: "The guard
// alerts at 400 counted legs (parents plus the exits returned with them), not 500, to leave room for exits Alpaca may count but not return.
// Store the count on every alert." Every page of an open-orders read ("open") is counted here, where it comes back, so no such read is
// missed; a page of OPEN_ORDERS_ALERT_LEGS or more is told to `onLargeOpenPage`. The request itself still asks for at most
// ALPACA_ORDERS_PAGE_LIMIT (500) orders.
// What the count is: the parent orders returned plus the exit legs nested under them. Alpaca was measured (2026-12-15) to apply its limit to
// orders counting their legs, for status "all"; for status "open" what it counts is NOT measured, and exit legs it holds back may be counted
// without being returned. So a page can have been cut short below 400 here, and this guard would not see it.
export const ALPACA_ORDERS_PAGE_LIMIT = 500;
export const OPEN_ORDERS_ALERT_LEGS = 400;
export const UNNAMED_OPEN_READ = "an open-orders read with no name";
export interface LargeOpenPage {
  read: string; // which read it was, in plain words
  parents: number;
  legs: number;
  total: number; // parents plus legs
  page: number; // 1 for the first page of the read
}

export interface TradingClientOptions {
  fetchImpl?: typeof fetch;
  // Pause between retries of a read. Tests set this to 0.
  retryDelayMs?: number;
  // Told about the rate-limit headers of every response (the governor listens).
  onRate?: (info: RateInfo) => void;
  // The redesign of 2026-11-14, part 1 (statistics only): told just before every request is sent, with its path (the shared request
  // budget counts requests per tag). Must not throw; an error in it is caught and ignored.
  onSend?: (path: string) => void;
  // Item 3 of 2026-12-14, evening (records only; see RiddenStall): told, synchronously and never awaited, just before such a read returns
  // its answer. An error in it (or a promise it returns that rejects) is caught and ignored; the read's tries, waits, answer and errors are
  // the same with it or without it.
  onRiddenStall?: (info: RiddenStall) => void;
  // The open-orders page guard (see LargeOpenPage): told, synchronously and never awaited, just before such a read's page is returned. An error
  // in it (or a promise it returns that rejects) is caught and ignored; the read is the same with it or without it.
  onLargeOpenPage?: (info: LargeOpenPage) => void;
  // The clock RiddenStall's times are read from (milliseconds). Tests set it; the worker uses Date.now. Used for nothing else.
  nowMs?: () => number;
}

export class AlpacaTrading {
  private readonly keyId: string;
  private readonly secretKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly retryDelayMs: number;
  private readonly onRate: ((info: RateInfo) => void) | undefined;
  private readonly onSend: ((path: string) => void) | undefined;
  private readonly onRiddenStall: ((info: RiddenStall) => void) | undefined;
  private readonly onLargeOpenPage: ((info: LargeOpenPage) => void) | undefined;
  private readonly nowMs: () => number;

  constructor(settings: Settings, options: TradingClientOptions = {}) {
    assertPaperHost(PAPER_TRADING_BASE_URL);
    this.keyId = settings.alpaca.keyId;
    this.secretKey = settings.alpaca.secretKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.retryDelayMs = options.retryDelayMs ?? 500;
    this.onRate = options.onRate;
    this.onSend = options.onSend;
    this.onRiddenStall = options.onRiddenStall;
    this.onLargeOpenPage = options.onLargeOpenPage;
    this.nowMs = options.nowMs ?? Date.now;
  }

  // One HTTP call. No retry here.
  private async once(method: string, path: string, query?: Record<string, string>, body?: Json, timeoutMs = 10_000): Promise<unknown> {
    if (!path.startsWith("/v2/")) throw new AlpacaError("Refusing a path outside /v2/", 0);
    const url = new URL(PAPER_TRADING_BASE_URL + path);
    assertPaperHost(url.toString());
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
    // The redesign of 2026-11-14, part 1: every request is charged to whoever asked (the reservation of the scope it is made in), at the
    // moment it is sent: every attempt, this client's own retries included.
    chargeFromScope(path);
    try {
      this.onSend?.(path);
    } catch {
      /* statistics must never break a request */
    }
    const res = await this.fetchImpl(url, {
      method,
      headers: {
        "APCA-API-KEY-ID": this.keyId,
        "APCA-API-SECRET-KEY": this.secretKey,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error", // never follow a redirect with the key headers attached
    });
    const text = await res.text();
    if (this.onRate) {
      const h = (name: string) => (res.headers.get(name) === null ? null : Number(res.headers.get(name)));
      try {
        this.onRate({ path, status: res.status, limit: h("x-ratelimit-limit"), remaining: h("x-ratelimit-remaining"), reset: h("x-ratelimit-reset") });
      } catch {
        /* a listener must never break a request */
      }
    }
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const message = parsed && typeof parsed === "object" && "message" in parsed ? String((parsed as Json).message) : text.slice(0, 200);
      const err = new AlpacaError(`Alpaca ${method} ${path} answered ${res.status}: ${message}`, res.status);
      err.items = Array.isArray(parsed) ? (parsed as Json[]) : undefined;
      err.body = text;
      throw err;
    }
    return parsed;
  }

  // Reads retry on network errors, 429 and 5xx. Writes never retry here.
  // B1 of 2026-12-10 (Michael's decision, records only): a caller may hand in a note, which this fills in with the number of tries sent
  // and each failed try's answer. The note changes nothing about the read: the same tries, the same waits, the same answer or error.
  // Item 3 of 2026-12-14, evening (records only): the lines marked "ridden stall" only note the time and the failed answers for
  // `onRiddenStall` and tell it (tellRidden, which never throws); they change nothing the read sends, waits, returns or throws.
  private async read(path: string, query?: Record<string, string>, note?: ReadNote): Promise<unknown> {
    let last: unknown;
    const ridden = this.onRiddenStall ? { startedAt: this.clock(), failed: [] as (number | "network")[] } : null; // ridden stall
    for (let attempt = 0; attempt < 3; attempt++) {
      if (note) note.tries = attempt + 1;
      try {
        const value = await this.once("GET", path, query);
        if (ridden && attempt > 0) this.tellRidden(path, ridden.startedAt, attempt + 1, ridden.failed); // ridden stall
        return value;
      } catch (err) {
        last = err;
        if (note) note.failed.push(err instanceof AlpacaError ? err.status : "network");
        if (ridden) ridden.failed.push(err instanceof AlpacaError ? err.status : "network"); // ridden stall
        const retryable = !(err instanceof AlpacaError) || err.status === 429 || err.status >= 500;
        // Item 2 of 2026-11-13 and the redesign of 2026-11-14: inside a budgeted try, a retry is sent only while its reservation has room.
        if (!retryable || attempt === 2 || !retryAllowedInScope()) break;
        await sleep(this.retryDelayMs * 2 ** attempt);
      }
    }
    throw last;
  }

  // The clock for RiddenStall only; NaN if the clock throws (then nothing is told).
  private clock(): number {
    try {
      return this.nowMs();
    } catch {
      return NaN;
    }
  }

  // Records only, never throws, never awaited: tells `onRiddenStall` about a read answered after at least one failed try, when it took
  // RIDDEN_STALL_MS or more from its first try's start.
  private tellRidden(path: string, startedAt: number, tries: number, failed: (number | "network")[]): void {
    try {
      const answeredAt = this.clock();
      const lengthMs = answeredAt - startedAt;
      if (!(lengthMs >= RIDDEN_STALL_MS)) return;
      const r: unknown = this.onRiddenStall?.({ path, startedAt, answeredAt, lengthMs, tries, failed: [...failed] });
      if (r && typeof (r as { then?: unknown }).then === "function") (r as Promise<unknown>).then(undefined, () => undefined);
    } catch {
      /* records only: an observer must never break a read */
    }
  }

  async getAccount(): Promise<Account> {
    const a = (await this.read("/v2/account")) as Json;
    return {
      status: String(a.status),
      equity: num(a.equity),
      lastEquity: num(a.last_equity),
      cash: num(a.cash),
      buyingPower: num(a.buying_power),
      multiplier: num(a.multiplier),
      tradingBlocked: a.trading_blocked === true,
      accountBlocked: a.account_blocked === true,
      shortingEnabled: a.shorting_enabled === true,
    };
  }

  // `oneTryMs` (the check before a late close-out's sells, sells.ts closeCheck): one try with that time limit and no retry.
  async getClock(oneTryMs?: number): Promise<Clock> {
    const c = (oneTryMs === undefined ? await this.read("/v2/clock") : await this.once("GET", "/v2/clock", undefined, undefined, oneTryMs)) as Json;
    return { isOpen: c.is_open === true, timestamp: String(c.timestamp), nextOpen: String(c.next_open), nextClose: String(c.next_close) };
  }

  private parseConfig(c: Json): AccountConfig {
    return { maxMarginMultiplier: num(c.max_margin_multiplier), noShorting: c.no_shorting === true, suspendTrade: c.suspend_trade === true };
  }

  async getAccountConfig(): Promise<AccountConfig> {
    return this.parseConfig((await this.read("/v2/account/configurations")) as Json);
  }

  // Changes the broker side switches. The borrowing cap must be 1, 2 or 4. Raising it is a decision for the
  // caller to gate: this method only checks that the value is allowed by Alpaca.
  async setAccountConfig(patch: Partial<AccountConfig>): Promise<AccountConfig> {
    const body: Json = {};
    if (patch.maxMarginMultiplier !== undefined) {
      if (![1, 2, 4].includes(patch.maxMarginMultiplier)) throw new AlpacaError("Borrowing cap must be 1, 2 or 4", 0);
      body.max_margin_multiplier = String(patch.maxMarginMultiplier);
    }
    // Long only is not negotiable: this client can turn shorting off but never back on.
    if (patch.noShorting === false) throw new AlpacaError("Refusing to allow shorting: stack C is long only", 0);
    if (patch.noShorting === true) body.no_shorting = true;
    if (patch.suspendTrade !== undefined) body.suspend_trade = patch.suspendTrade;
    return this.parseConfig((await this.once("PATCH", "/v2/account/configurations", undefined, body)) as Json);
  }

  // Today's equity, one point a minute over the regular session (measured on paper 2026-11-02 after the close: 391
  // points from 9:30 to 16:00 New York, no empty values). Used after a restart to see whether the daily loss line was
  // crossed earlier in the day (review round 5). Points with no usable value are dropped.
  async getEquityHistoryToday(): Promise<EquityPoint[]> {
    const h = (await this.read("/v2/account/portfolio/history", { period: "1D", timeframe: "1Min", intraday_reporting: "market_hours" })) as Json;
    const ts = Array.isArray(h.timestamp) ? (h.timestamp as unknown[]) : [];
    const eq = Array.isArray(h.equity) ? (h.equity as unknown[]) : [];
    const out: EquityPoint[] = [];
    for (let i = 0; i < ts.length; i++) {
      const t = num(ts[i]);
      const e = eq[i] === null || eq[i] === undefined ? NaN : num(eq[i]);
      if (Number.isFinite(t) && Number.isFinite(e) && e > 0) out.push({ atMs: t * 1000, equity: e });
    }
    return out;
  }

  // The market's sessions between two dates, inclusive. A weekend or holiday is simply absent.
  async getCalendar(start: string, end: string): Promise<CalendarDay[]> {
    const rows = (await this.read("/v2/calendar", { start, end })) as Json[];
    return rows.map((r) => ({ date: String(r.date), open: String(r.open), close: String(r.close) }));
  }

  // Michael, 2026-11-12 (afternoon): is this symbol tradable at Alpaca (active and tradable)? False when Alpaca does not know it (404).
  // Throws on any other failure (the caller decides).
  async assetTradable(symbol: string): Promise<boolean> {
    try {
      const a = (await this.read(`/v2/assets/${encodeURIComponent(symbol)}`)) as Json;
      return a?.tradable === true && a?.status === "active";
    } catch (err) {
      if (err instanceof AlpacaError && err.status === 404) return false;
      throw err;
    }
  }

  // The shadow watch (piece 1; logging only): every symbol Alpaca marks active and tradable, in ONE request for the whole asset list (before the open).
  // Measured off hours on 2026-12-13 (step 0): 13.1 s and 6.5 MB for 14,491 assets, longer than the usual 10 s limit, so this one read has its own
  // limit (ASSETS_TIMEOUT_MS) and is tried once here; the shadow's pre-filter tries again at most twice (30 s, then 60 s later).
  async activeTradableSymbols(): Promise<Set<string>> {
    const list = (await this.once("GET", "/v2/assets", { status: "active", asset_class: "us_equity" }, undefined, ASSETS_TIMEOUT_MS)) as Json;
    const out = new Set<string>();
    for (const a of Array.isArray(list) ? list : []) if (a && a.tradable === true && a.status === "active" && typeof a.symbol === "string") out.add(a.symbol);
    return out;
  }

  async listPositions(): Promise<Position[]> {
    const rows = (await this.read("/v2/positions")) as Json[];
    return rows.map((p) => ({
      symbol: String(p.symbol),
      qty: num(p.qty),
      qtyAvailable: numOrNull(p.qty_available),
      marketValue: num(p.market_value),
      avgEntryPrice: num(p.avg_entry_price),
      unrealizedPl: num(p.unrealized_pl),
    }));
  }

  // `readName` and `page` are for the open-orders page guard only (its row and alert); they change nothing in the request or the answer.
  async listOrders(status: "open" | "closed" | "all", afterIso?: string, readName?: string, page = 1): Promise<Order[]> {
    const query: Record<string, string> = { status, limit: "500", nested: "true", direction: "asc" };
    if (afterIso) query.after = afterIso;
    const orders = ((await this.read("/v2/orders", query)) as Json[]).map(parseOrder);
    if (status === "open") this.tellLargeOpenPage(orders, readName, page);
    return orders;
  }

  // Records only, never throws, never awaited, changes nothing in `orders`: see LargeOpenPage.
  private tellLargeOpenPage(orders: readonly Order[], readName: string | undefined, page: number): void {
    try {
      let legs = 0;
      for (const o of orders) legs += o.legs.length;
      const total = orders.length + legs;
      if (total < OPEN_ORDERS_ALERT_LEGS) return;
      const r: unknown = this.onLargeOpenPage?.({ read: readName ?? UNNAMED_OPEN_READ, parents: orders.length, legs, total, page });
      if (r && typeof (r as { then?: unknown }).then === "function") (r as Promise<unknown>).then(undefined, () => undefined);
    } catch {
      /* records only: an observer must never break a read */
    }
  }

  // Every order since `afterIso`, page by page (Alpaca returns at most 500 at a time, oldest first). A day with
  // thousands of orders needs this: one call would show only the oldest 500 and hide the newest. Stops at
  // `maxPages` and says so, rather than looping for ever.
  async listOrdersPaged(status: "open" | "closed" | "all", afterIso: string, maxPages = 20, readName?: string): Promise<{ orders: Order[]; complete: boolean; pages: number }> {
    const seen = new Map<string, Order>();
    let cursor = afterIso;
    let pages = 0;
    let complete = false;
    while (pages < maxPages) {
      const page = await this.listOrders(status, cursor, readName, pages + 1);
      pages++;
      for (const o of page) seen.set(o.id, o);
      if (page.length < 500) {
        complete = true;
        break;
      }
      const last = page[page.length - 1]!.createdAt;
      if (!last || last === cursor) break; // cannot advance: do not claim completeness
      cursor = last;
    }
    return { orders: [...seen.values()], complete, pages };
  }

  // The daily summary only (fix of 2026-11-11): every order submitted inside one bounded window (`after` and `until`, both
  // exclusive at Alpaca), oldest first, 500 a page. On 2026-11-11 Alpaca took about 28 s to answer an open-ended listing of a day of
  // about 8,000 orders (past the 10 s limit, so the summary never posted) and then sent back a short page; a 5 minute window
  // answered in under a second with full pages. Read only. Stops at `maxPages` and says so.
  async listOrdersWindow(afterIso: string, untilIso: string, maxPages = 10): Promise<{ orders: Order[]; complete: boolean; pages: number }> {
    const seen = new Map<string, Order>();
    let cursor = afterIso;
    let pages = 0;
    let complete = false;
    while (pages < maxPages) {
      const page = ((await this.read("/v2/orders", { status: "all", limit: "500", nested: "true", direction: "asc", after: cursor, until: untilIso })) as Json[]).map(parseOrder);
      pages++;
      for (const o of page) seen.set(o.id, o);
      if (page.length < 500) {
        complete = true;
        break;
      }
      const lastOrder = page[page.length - 1]!;
      const last = lastOrder.submittedAt ?? lastOrder.createdAt;
      if (!last || last === cursor) break; // cannot advance: do not claim completeness
      cursor = last;
    }
    return { orders: [...seen.values()], complete, pages };
  }

  // B1 of 2026-12-10, records only: `note` (optional) is filled in by `read()` (tries sent, each failed try's answer); see ReadNote.
  async findOrderByClientId(clientOrderId: string, note?: ReadNote): Promise<Order | null> {
    try {
      const raw = (await this.read("/v2/orders:by_client_order_id", { client_order_id: clientOrderId }, note)) as Json;
      return parseOrder(raw);
    } catch (err) {
      if (err instanceof AlpacaError && err.status === 404) return null;
      throw err;
    }
  }

  // Michael's decision 2 of 2026-11-06 (the daily summary): one order by Alpaca's own id, with its exit legs. Null when Alpaca does not
  // know it. Read only.
  async getOrderById(orderId: string): Promise<Order | null> {
    if (!/^[0-9a-fA-F-]{8,64}$/.test(orderId)) return null;
    try {
      const raw = (await this.read(`/v2/orders/${orderId}`, { nested: "true" })) as Json;
      return parseOrder(raw);
    } catch (err) {
      if (err instanceof AlpacaError && err.status === 404) return null;
      throw err;
    }
  }

  // Decision 2 of 2026-11-06 (the daily summary): every fill of one trading day (Alpaca's account activities, oldest first, 100 a
  // page), so an order the order listing left out can still be found by the id its fill names. Read only. Stops at `maxPages` and
  // says so.
  async listFillsForDay(date: string, maxPages = 400, beforePage?: () => Promise<void>): Promise<{ fills: Array<{ id: string; orderId: string; symbol: string; side: string; qty: number; price: number; at: string }>; complete: boolean; pages: number }> {
    const fills: Array<{ id: string; orderId: string; symbol: string; side: string; qty: number; price: number; at: string }> = [];
    const seen = new Set<string>();
    let token: string | null = null;
    let pages = 0;
    let complete = false;
    while (pages < maxPages) {
      if (beforePage) await beforePage();
      const query: Record<string, string> = { date, direction: "asc", page_size: "100" };
      if (token) query.page_token = token;
      const page = (await this.read("/v2/account/activities/FILL", query)) as Json[];
      pages++;
      for (const f of page) {
        const id = String(f.id ?? "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        fills.push({ id, orderId: String(f.order_id ?? ""), symbol: String(f.symbol ?? ""), side: String(f.side ?? ""), qty: num(f.qty), price: num(f.price), at: String(f.transaction_time ?? "") });
      }
      if (page.length < 100) {
        complete = true;
        break;
      }
      const last = String(page[page.length - 1]!.id ?? "");
      if (!last || last === token) break; // cannot advance: do not claim completeness
      token = last;
    }
    return { fills, complete, pages };
  }

  private cents(x: number): string {
    return (Math.floor(x * 100 + 1e-9) / 100).toFixed(2);
  }

  // Sends an order body that carries a client_order_id, safely: after any unclear failure (network error, timeout,
  // 5xx, and 429 when `retry429` is set) it asks Alpaca whether that id exists before it sends again, so a retry
  // can never make a second order. A 429 means the request was refused, so for safety sells it is retried
  // with the SAME id after a pause.
  private async postOrder(body: Json, clientOrderId: string, retry429: boolean): Promise<Order> {
    let sent429 = 0;
    for (;;) {
      try {
        return parseOrder((await this.once("POST", "/v2/orders", undefined, body)) as Json);
      } catch (err) {
        const is429 = err instanceof AlpacaError && err.status === 429;
        if (is429 && retry429 && sent429 < 8 && retryAllowedInScope()) {
          sent429++;
          await sleep(Math.min(2000, 250 * 2 ** (sent429 - 1)));
          continue;
        }
        const unclear = !(err instanceof AlpacaError) || is429 || err.status >= 500;
        const duplicate = err instanceof AlpacaError && err.status === 422 && /client_order_id/i.test(err.message);
        if (!unclear && !duplicate) throw err;
        // From here the first send may have landed, so whatever goes wrong next is still "unclear" to the caller
        // (status 502), never a definite refusal: the caller keeps such an order counted and reconciles it by its id.
        const stillUnclear = (e: unknown): never => {
          throw new AlpacaError(`outcome of the first send is still unclear: ${(e as Error).message.slice(0, 160)}`, 502);
        };
        let existing: Order | null;
        if (!retryAllowedInScope()) return stillUnclear(err); // the lookup is one more request (item 2 of 2026-11-13)
        try {
          existing = await this.findOrderByClientId(clientOrderId);
        } catch (e) {
          return stillUnclear(e);
        }
        if (existing) return existing;
        if (duplicate) throw err;
        // Not there: the first send did not land. Sending again with the same id cannot create two orders. (Inside a timed-out stop's try
        // the second send is sent only while its reservation has room; without room the outcome stays unclear to the caller.)
        if (!retryAllowedInScope()) return stillUnclear(err);
        try {
          return parseOrder((await this.once("POST", "/v2/orders", undefined, body)) as Json);
        } catch (e) {
          const dup2 = e instanceof AlpacaError && e.status === 422 && /client_order_id/i.test(e.message);
          if (dup2) throw e;
          return stillUnclear(e);
        }
      }
    }
  }

  // The only way this client opens a position: a long, whole-share market buy (or, with `limitPrice`, a limit buy at most 1 cent above
  // the reference price, Michael's ruling 3 of 2026-11-16; a capped entry's at most 1% above it) that carries its exits held at Alpaca. With `takeProfitPrice` it is a bracket (a take-profit limit and a
  // protective stop, only one of which can fill); without it, an OTO order (the protective stop only).
  async submitEntry(entry: EntryOrder): Promise<Order> {
    if (!/^[A-Z.]{1,6}$/.test(entry.symbol)) throw new AlpacaError("Bad symbol", 0);
    if (!Number.isInteger(entry.qty) || entry.qty < 1) throw new AlpacaError("Quantity must be a whole number of shares, at least 1", 0);
    if (!(entry.stopPrice > 0) || !(entry.stopPrice < entry.referencePrice)) {
      throw new AlpacaError("Protective stop must be positive and below the reference price", 0);
    }
    if (entry.takeProfitPrice !== undefined && !(entry.takeProfitPrice > entry.referencePrice)) {
      throw new AlpacaError("Take-profit must be above the reference price", 0);
    }
    if (entry.capped && entry.limitPrice === undefined) throw new AlpacaError("A capped entry needs a limit price", 0);
    if (entry.limitPrice !== undefined) {
      if (entry.capped) {
        // Capped entries: above the reference price (the signal price), never more than 1% above it, whatever was asked.
        if (!Number.isFinite(entry.limitPrice) || !(entry.limitPrice > entry.referencePrice) || entry.limitPrice > entry.referencePrice * (1 + CAPPED_LIMIT_CEILING_FRACTION) + 1e-9) throw new AlpacaError("A capped limit price must be above the reference price and at most 1% above it", 0);
      }
      // Michael's ruling 3 of 2026-11-16: a load entry may be priced up to 1 cent above the price seen (the reference price), never more.
      else if (!(entry.limitPrice > 0) || !Number.isFinite(entry.limitPrice) || entry.limitPrice > entry.referencePrice + 0.01 + 1e-9) throw new AlpacaError("Limit price must be positive and at most 1 cent above the reference price", 0);
      if (!(entry.stopPrice < entry.limitPrice) || (entry.takeProfitPrice !== undefined && !(entry.takeProfitPrice > entry.limitPrice))) throw new AlpacaError("The exits must be on either side of the limit price", 0);
    }
    if (!/^[\w.-]{8,128}$/.test(entry.clientOrderId)) throw new AlpacaError("Bad client order id", 0);
    const body: Json = {
      symbol: entry.symbol,
      qty: String(entry.qty),
      side: "buy",
      type: entry.limitPrice !== undefined ? "limit" : "market",
      ...(entry.limitPrice !== undefined ? { limit_price: this.cents(entry.limitPrice) } : {}),
      time_in_force: "day",
      order_class: entry.takeProfitPrice !== undefined ? "bracket" : "oto",
      stop_loss: { stop_price: this.cents(entry.stopPrice) },
      client_order_id: entry.clientOrderId,
    };
    if (entry.takeProfitPrice !== undefined) body.take_profit = { limit_price: (Math.ceil(entry.takeProfitPrice * 100 - 1e-9) / 100).toFixed(2) };
    return this.postOrder(body, entry.clientOrderId, false);
  }

  // A plain market sell with an explicit quantity. Only the sell gate (sells.ts) may call this: it checks that the
  // quantity is not more than the shares held, counting sells already open. Safety sells wait out a 429 and retry
  // with the same id.
  async submitSell(sell: SellOrder): Promise<Order> {
    if (!/^[A-Z.]{1,6}$/.test(sell.symbol)) throw new AlpacaError("Bad symbol", 0);
    if (!(sell.qty > 0) || !Number.isFinite(sell.qty)) throw new AlpacaError("Sell quantity must be positive", 0);
    if (!/^[\w.-]{8,128}$/.test(sell.clientOrderId)) throw new AlpacaError("Bad client order id", 0);
    if (sell.stopPrice !== undefined && !(sell.stopPrice > 0 && Number.isFinite(sell.stopPrice))) throw new AlpacaError("Stop price must be positive", 0);
    if (sell.takeProfitPrice !== undefined) {
      // The exit pair: both prices rounded down to the cent as sent; the stop at least 1 cent below the limit (Alpaca's rule), checked here
      // so a pair Alpaca would refuse is never sent (status 0: not sent).
      if (sell.stopPrice === undefined) throw new AlpacaError("An exit pair needs a stop price", 0);
      if (!(sell.takeProfitPrice > 0 && Number.isFinite(sell.takeProfitPrice))) throw new AlpacaError("Take-profit price must be positive", 0);
      const limit = this.cents(sell.takeProfitPrice);
      const stop = this.cents(sell.stopPrice);
      if (!(Math.round(Number(limit) * 100) - Math.round(Number(stop) * 100) >= 1)) throw new AlpacaError("An exit pair's stop must be at least 1 cent below its take-profit", 0);
      return this.postOrder(exitPairBody(sell, limit, stop), sell.clientOrderId, true);
    }
    const body: Json = {
      symbol: sell.symbol,
      qty: Number.isInteger(sell.qty) ? String(sell.qty) : String(Number(sell.qty.toFixed(9))),
      side: "sell",
      type: sell.stopPrice !== undefined ? "stop" : "market",
      time_in_force: "day",
      client_order_id: sell.clientOrderId,
      ...(sell.stopPrice !== undefined ? { stop_price: this.cents(sell.stopPrice) } : {}),
    };
    return this.postOrder(body, sell.clientOrderId, true);
  }

  // Exposed for the trial runner (tools/pair-trials.mjs), so its trials send exactly the body the worker sends.
  static exitPairBody(sell: SellOrder, limit: string, stop: string): Json {
    return exitPairBody(sell, limit, stop);
  }

  // The moved take-profit (Michael's decision of 2026-11-18): replaces a resting sell (a bracket's take-profit leg, later its stop leg) with
  // a new price, by Alpaca's PATCH. Alpaca answers with a NEW order (a new id, its `replaces` naming the old one). Only the sell gate
  // (sells.ts) may call this. One send, never retried here (Michael: "no retry"): a refusal, a 429 or an unclear answer goes back to the
  // caller, whose fallback is today's cancel-and-sell. Sell prices are rounded down to the cent (a sell limit then sells sooner, never later).
  // `timeoutMs`: the moved take-profit sends 2 s (an answer took at most 0.24 s on paper on 2026-11-18); after it the outcome is unclear.
  async replaceOrder(orderId: string, change: ReplaceOrder, timeoutMs = 10_000): Promise<Order> {
    if (!/^[0-9a-f-]{36}$/.test(orderId)) throw new AlpacaError("Bad order id", 0);
    const price = (x: number | undefined, what: string): string | undefined => {
      if (x === undefined) return undefined;
      if (!(x >= 0.01) || !Number.isFinite(x)) throw new AlpacaError(`${what} must be at least 1 cent`, 0);
      return this.cents(x);
    };
    const limit = price(change.limitPrice, "Limit price");
    const stop = price(change.stopPrice, "Stop price");
    if (limit === undefined && stop === undefined) throw new AlpacaError("A replace must change a price", 0);
    if (change.clientOrderId !== undefined && !/^[\w.-]{8,128}$/.test(change.clientOrderId)) throw new AlpacaError("Bad client order id", 0);
    const body: Json = {
      ...(limit !== undefined ? { limit_price: limit } : {}),
      ...(stop !== undefined ? { stop_price: stop } : {}),
      ...(change.clientOrderId !== undefined ? { client_order_id: change.clientOrderId } : {}),
    };
    return parseOrder((await this.once("PATCH", `/v2/orders/${orderId}`, undefined, body, Math.max(500, Math.min(timeoutMs, 10_000)))) as Json);
  }

  // Cancels one order. Safe to repeat, so it waits out a 429 and tries again. An order that is already gone (404 or
  // 422 "already done") counts as cancelled.
  async cancelOrder(orderId: string): Promise<void> {
    if (!/^[0-9a-f-]{36}$/.test(orderId)) throw new AlpacaError("Bad order id", 0);
    for (let attempt = 0; ; attempt++) {
      try {
        await this.once("DELETE", `/v2/orders/${orderId}`);
        return;
      } catch (err) {
        if (err instanceof AlpacaError && (err.status === 404 || err.status === 422)) return;
        const retryable = !(err instanceof AlpacaError) || err.status === 429 || err.status >= 500;
        if (!retryable || attempt >= 5 || !retryAllowedInScope()) throw err;
        await sleep(Math.min(2000, 250 * 2 ** attempt));
      }
    }
  }

  // Cancels every open order in one request. Alpaca answers 207 with one result per order, so a 2xx does not
  // mean each one worked: the per-item answers come back, and the caller checks the orders afterwards.
  async cancelAllOrders(): Promise<{ attempted: number; failed: string[] }> {
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await this.once("DELETE", "/v2/orders");
        const items = Array.isArray(result) ? (result as Json[]) : [];
        const failed = items.filter((r) => num(r.status) >= 400).map((r) => `${String(r.id ?? "?")}: ${(r.body as Json | undefined)?.message ?? r.status}`);
        return { attempted: items.length, failed };
      } catch (err) {
        const retryable = !(err instanceof AlpacaError) || err.status === 429 || err.status >= 500;
        if (!retryable || attempt >= 5 || !retryAllowedInScope()) throw err;
        await sleep(Math.min(2000, 250 * 2 ** attempt));
      }
    }
  }
}

// The exit pair's order body (Michael's approval of 2026-11-21). `limit` and `stop` are already rounded down to the cent. Time in force "day",
// like the plain fresh stop (the account is flat at the close); Alpaca's OCO examples use "gtc", and "day" is checked by Monday's trial T1.
function exitPairBody(sell: SellOrder, limit: string, stop: string): Json {
  return {
    symbol: sell.symbol,
    qty: Number.isInteger(sell.qty) ? String(sell.qty) : String(Number(sell.qty.toFixed(9))),
    side: "sell",
    type: "limit",
    time_in_force: "day",
    order_class: "oco",
    client_order_id: sell.clientOrderId,
    take_profit: { limit_price: limit },
    stop_loss: { stop_price: stop },
  };
}
