// ALPACA'S ORDER LIST, PAGED TO THE END: the one shared helper. Michael's decision of 2026-12-15 (about 10:36 AM CT), word for word in
// the C2 log under "Michael's paging fix decision (Tuesday 2026-12-15, received about 10:36 AM CT by `date`), saved verbatim":
//   "Every reader of Alpaca's order list keeps paging until a page comes back empty, never stopping because a page is under 500. One
//   shared helper, used everywhere."
// and "Every loop keeps a limit and a backoff (for example at most 50 pages and a time limit)."
//
// Why (measured on 2026-12-15, the C2 log's "The paging finding" and "The paging fix" entries): with `nested=true` Alpaca applies its 500
// limit to the orders counting their exit legs and then returns only the parent orders, so a page can hold far fewer than 500 while more
// remain. Stopping at "fewer than 500" then misses the newest orders and calls the list complete.
//
// "Empty" here means a page that brings no order not already read. Measured the same morning: when asked for orders after the last
// order's own time, Alpaca sends that last order again (one order, already read), so a page with nothing at all never comes; a page of
// only already-read orders is the end. An empty page ends it the same way.
//
// Pure: it sends nothing itself. `fetchPage(after)` asks Alpaca for one page of orders after `after` (oldest first); the caller decides
// the rest of the query (status, nested, until), and must ask for the oldest first (`direction=asc`): the next page starts after the page's
// latest order, so a newest-first list would skip the older ones. Read only; nothing here can send, cancel or size an order.

// The hard ceiling on pages for any one read (Michael's example: "at most 50 pages"); a caller may ask for fewer, never more.
export const MAX_ORDER_PAGES = 50;
// The time limit for one read, checked before each page after the first (a page already asked for is never cut off; each request has
// its own timeout and retries in the client).
export const ORDER_PAGES_TIME_LIMIT_MS = 30_000;
// The backoff: no wait before the first two pages (a normal read is one page of orders and one page that brings nothing new); from the
// third page on, a wait before each page, 250 ms, doubling, at most 2 s.
export const ORDER_PAGE_WAIT_FIRST_MS = 250;
export const ORDER_PAGE_WAIT_MAX_MS = 2_000;

export type PagesStoppedBy = "end" | "page limit" | "time limit" | "cursor stuck";

export interface PagedOrders<T> {
  orders: T[];
  // True only when a page brought no new order (the end of the list). Every other stop is incomplete.
  complete: boolean;
  pages: number;
  stoppedBy: PagesStoppedBy;
}

export interface PageOrdersOptions<T> {
  // The first page's `after` (exclusive at Alpaca, which still sends an order at exactly that time).
  after: string;
  // One page of orders after `after`, OLDEST FIRST (Alpaca's `direction=asc`).
  fetchPage: (after: string) => Promise<T[]>;
  idOf: (o: T) => string;
  // The time the next page starts after: the order's submitted time (Alpaca's `after` is on the submitted time), or its created time
  // when it has none.
  timeOf: (o: T) => string | null | undefined;
  // At most this many pages (whole number, 1 to MAX_ORDER_PAGES; anything else is held to that range).
  maxPages?: number;
  timeLimitMs?: number;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}

// The wait before page number `pageNo` (1 for the first): none for pages 1 and 2, then 250 ms doubling to at most 2 s.
export function orderPageWaitMs(pageNo: number): number {
  if (pageNo <= 2) return 0;
  return Math.min(ORDER_PAGE_WAIT_MAX_MS, ORDER_PAGE_WAIT_FIRST_MS * 2 ** (pageNo - 3));
}

// A time as a key that sorts in time order to the microsecond and beyond (Alpaca's times carry microseconds, which Date.parse drops):
// "YYYY-MM-DDTHH:MM:SS" and nine fraction digits, in UTC. Null when the text is not a time.
export function orderTimeKey(t: string | null | undefined): string | null {
  if (!t) return null;
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d+))?Z$/.exec(t);
  if (m) return `${m[1]}.${(m[2] ?? "").padEnd(9, "0").slice(0, 9)}`;
  const ms = Date.parse(t);
  if (!Number.isFinite(ms)) return null;
  const iso = new Date(ms).toISOString(); // UTC, milliseconds
  return `${iso.slice(0, 19)}.${iso.slice(20, 23)}000000`;
}

export async function pageOrders<T>(o: PageOrdersOptions<T>): Promise<PagedOrders<T>> {
  const asked = Number.isFinite(o.maxPages) ? Math.floor(o.maxPages as number) : MAX_ORDER_PAGES;
  const maxPages = Math.min(MAX_ORDER_PAGES, Math.max(1, asked));
  const timeLimitMs = o.timeLimitMs !== undefined && Number.isFinite(o.timeLimitMs) && o.timeLimitMs > 0 ? o.timeLimitMs : ORDER_PAGES_TIME_LIMIT_MS;
  const seen = new Map<string, T>();
  const startedAt = o.now();
  let cursor = o.after;
  let pages = 0;
  const done = (complete: boolean, stoppedBy: PagesStoppedBy): PagedOrders<T> => ({ orders: [...seen.values()], complete, pages, stoppedBy });
  for (;;) {
    if (pages >= maxPages) return done(false, "page limit");
    if (pages > 0 && o.now() - startedAt >= timeLimitMs) return done(false, "time limit");
    const wait = orderPageWaitMs(pages + 1);
    if (wait > 0) await o.sleep(wait);
    const page = await o.fetchPage(cursor);
    pages++;
    let fresh = 0;
    for (const x of page) {
      const id = o.idOf(x);
      if (!seen.has(id)) fresh++;
      seen.set(id, x);
    }
    if (fresh === 0) return done(true, "end");
    // The next page starts after the page's latest order (round 1's note 4: not simply its last row, so a cursor can never go back). A page
    // whose latest time is missing or not later than the cursor stops the read as incomplete (never a loop, never "complete" by mistake).
    let latest: string | null = null;
    let latestKey: string | null = null;
    for (const x of page) {
      const t = o.timeOf(x);
      const k = orderTimeKey(t);
      if (k !== null && (latestKey === null || k > latestKey)) {
        latest = t as string;
        latestKey = k;
      }
    }
    const cursorKey = orderTimeKey(cursor);
    if (latest === null || latestKey === null || (cursorKey !== null && latestKey <= cursorKey)) return done(false, "cursor stuck");
    cursor = latest;
  }
}
