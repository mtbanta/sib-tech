// The working part of builds/session-tools/alpaca-orders.mjs (the review analysts' reader of Alpaca's order list, Michael's paging fix of
// 2026-12-15): the windows, the paging through the shared helper, and the counts. It reaches nothing itself: each page is read by the
// `getPage` it is handed, so the tests run it against a fake with no network (stacks/cyrus/test/alpaca-orders-core.test.ts). Read only.
import { pageOrders } from "../../stacks/cyrus/src/order-pages.ts";

export const HOUR_MS = 3_600_000;
export const MAX_RANGE_MS = 10 * 86_400_000;
export const WINDOW_PAGES = 50;
export const WINDOW_TIME_LIMIT_MS = 300_000;

// The arguments' checks. Null when they are fine, otherwise why not.
export function argsProblem({ from, to, out, status }) {
  const f = Date.parse(from ?? "");
  const t = Date.parse(to ?? "");
  if (!Number.isFinite(f) || !Number.isFinite(t) || t <= f) return "give FROM_ISO and TO_ISO, FROM before TO";
  if (!out || !out.startsWith("/private/tmp/claude-501/s/") || !out.includes("/scratchpad/") || out.includes("..")) return "OUT_FILE must be a literal path inside your own scratch folder (/private/tmp/claude-501/s/.../scratchpad/...)";
  if (!["all", "open", "closed"].includes(status)) return "status must be all, open or closed";
  if (status !== "open" && t - f > MAX_RANGE_MS) return "the range is at most 10 days";
  return null;
}

// The windows a read walks. Orders of every status: one hour each (each from 1 ms before its start, so an order at a window's edge is
// not lost; duplicates are dropped by id). Open orders: one window, FROM to TO (group 2 round 2's finding: a range from 2000 in hours would
// be over 236,000 windows); at most 51 have been open at once (measured), so it is well inside one window's 50 pages.
export function windowsFor(from, to, status) {
  const f = Date.parse(from);
  const t = Date.parse(to);
  if (status === "open") return [{ after: new Date(f).toISOString(), until: new Date(t).toISOString() }];
  const out = [];
  for (let s = f; s < t; s += HOUR_MS) out.push({ after: new Date(s === f ? s : s - 1).toISOString(), until: new Date(Math.min(s + HOUR_MS, t)).toISOString() });
  return out;
}

// Reads the range and counts it. `getPage(after, until)` returns one page (an array), oldest first, or throws.
export async function readOrders({ from, to, flat, status, getPage, now, sleep }) {
  const seen = new Map();
  const windows = [];
  for (const w of windowsFor(from, to, status)) {
    const r = await pageOrders({
      after: w.after,
      fetchPage: (after) => getPage(after, w.until),
      idOf: (o) => String(o.id),
      timeOf: (o) => o.submitted_at ?? o.created_at ?? null,
      maxPages: WINDOW_PAGES,
      timeLimitMs: WINDOW_TIME_LIMIT_MS,
      now,
      sleep,
    });
    for (const o of r.orders) seen.set(String(o.id), o);
    windows.push({ after: w.after, until: w.until, pages: r.pages, orders: r.orders.length, complete: r.complete, stoppedBy: r.stoppedBy });
  }
  // Nested only (measured on 2026-12-10): Alpaca's nested list also returns some exit legs as rows of their own, beside their parent
  // (52 that day in one whole-day read), and a leg whose parent was sent in an earlier window comes back in its own window. A row that is
  // also a leg of a parent read here is dropped (`legRowsDropped`), so the file holds each parent once with its current legs. Rows with
  // status "replaced" are the history of a moved stop or take-profit (the trailing stop), not orders of their own; they are kept and
  // counted in `replacedRows`, and every count of orders leaves them out unless it is about the moves themselves.
  const legIds = new Set();
  if (!flat) for (const o of seen.values()) for (const l of o.legs ?? []) legIds.add(String(l.id));
  let legRowsDropped = 0;
  for (const id of [...seen.keys()]) if (legIds.has(id)) { seen.delete(id); legRowsDropped++; }
  const orders = [...seen.values()].sort((a, b) => Date.parse(a.submitted_at ?? a.created_at) - Date.parse(b.submitted_at ?? b.created_at));
  const replacedRows = orders.filter((o) => o.status === "replaced").length;
  // Legs whose parent is not in the file (sent before FROM): a bracket's legs are sells with order_class "bracket" (its parent is a buy),
  // and an exit pair's stop is an "oco" sell with no legs of its own (its parent, the pair's limit, carries it as a leg). Replaced rows are
  // counted apart. Each such row is marked `legWithoutParent: true` (nested only), so a count of sells can leave them out by the mark.
  let legRowsUnmatched = 0;
  if (!flat) {
    for (const o of orders) {
      if (o.side === "sell" && o.status !== "replaced" && (o.order_class === "bracket" || (o.order_class === "oco" && (o.legs ?? []).length === 0))) {
        o.legWithoutParent = true;
        legRowsUnmatched++;
      }
    }
  }
  const buys = orders.filter((o) => o.side === "buy").length;
  const complete = windows.every((w) => w.complete);
  return { from, to, nested: !flat, status, complete, legRowsDropped, legRowsUnmatched, replacedRows, buys, windows, orders };
}
