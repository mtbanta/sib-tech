// The review analysts' reader of Alpaca's order list (Michael's paging fix of 2026-12-15, part 1; his words are in the C2 log under
// "Michael's paging fix decision (Tuesday 2026-12-15, received about 10:36 AM CT by `date`), saved verbatim"). Every Alpaca order count
// in the reviews comes from this script. It pages through the shared helper the worker uses (stacks/cyrus/src/order-pages.ts): it keeps
// asking until a page brings no new order, never stopping because a page is under 500.
//
// Read only: GET requests to Alpaca's paper endpoint only, keys read by process.loadEnvFile from stacks/cyrus/.env.local and never
// printed. Requests at least 2 s apart; a failed request (network, 429 or 5xx) is tried at most 4 times, waiting 2, 4 and 8 s; each
// window is read in at most 50 pages and 300 s, with the helper's own backoff between pages.
//
// Usage (one plain call, literal paths):
//   node /Users/mtbanta/Projects/sib-tech/builds/session-tools/alpaca-orders.mjs FROM_ISO TO_ISO OUT_FILE [flat] [status=all|open|closed]
// FROM_ISO and TO_ISO bound the orders' submitted times (UTC, for example 2026-12-15T14:30:00Z). OUT_FILE must be inside your scratch
// folder (/private/tmp/claude-501/...). The range is read in one-hour windows (each from 1 ms before its start, duplicates dropped by
// order id). Default: nested (each entry or sell once, with its current exit legs; see the note before the output for leg rows and
// "replaced" rows). With `flat`, every order is its own row: entries, sells, legs and replaced legs. The file holds { from, to, nested,
// status, complete, requests, legRowsDropped, replacedRows, buys, windows: [...], orders: [...] }; it prints only counts. `complete` is
// true only when every window ended at a page that brought no new order. Count entries as rows with side "buy".
//
// Read these before counting (group 2 round 1's notes):
// - Sells: a leg whose parent was sent before FROM stays in the file as a row of its own (a sell with order_class "bracket", or an "oco"
//   sell with no legs); `legRowsUnmatched` counts them. To count the day's sells, start FROM at midnight Central (06:00Z) and leave such
//   rows out.
// - Open orders: `status=open` is bounded by FROM and TO like any other read, so open orders sent before FROM are not in it. For every open
//   order, give FROM 2000-01-01T00:00:00Z and TO now (the range cap below does not apply to status=open).
// - A failed read: a request that fails 4 times stops the script with an error and writes no file. That is "no figure", never zero: say
//   so beside the figure.
// - The range is at most 10 days (status=open excepted).
import { writeFileSync } from "node:fs";
import { pageOrders } from "../../stacks/cyrus/src/order-pages.ts";

const [from, to, ...rest] = process.argv.slice(2);
const out = rest.find((a) => a.startsWith("/"));
const flat = rest.includes("flat");
const status = (rest.find((a) => a.startsWith("status=")) ?? "status=all").slice(7);
const fail = (why) => {
  console.log(`refused: ${why}`);
  process.exit(2);
};
if (!from || !to || !Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to)) || Date.parse(to) <= Date.parse(from)) fail("give FROM_ISO and TO_ISO, FROM before TO");
if (!out || !out.startsWith("/private/tmp/claude-501/") || out.includes("..")) fail("OUT_FILE must be a literal path inside /private/tmp/claude-501/ (your scratch folder)");
if (!["all", "open", "closed"].includes(status)) fail("status must be all, open or closed");
if (status !== "open" && Date.parse(to) - Date.parse(from) > 10 * 86_400_000) fail("the range is at most 10 days");

process.loadEnvFile("/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local");
const BASE = "https://paper-api.alpaca.markets";
const headers = { "APCA-API-KEY-ID": process.env.ALPACA_PAPER_API_KEY_ID ?? "", "APCA-API-SECRET-KEY": process.env.ALPACA_PAPER_API_SECRET_KEY ?? "" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastSentAt = 0;
let requests = 0;
async function getOnce(url) {
  const gap = lastSentAt + 2000 - Date.now();
  if (gap > 0) await sleep(gap);
  lastSentAt = Date.now();
  requests++;
  return fetch(url, { method: "GET", headers, redirect: "error", signal: AbortSignal.timeout(20_000) });
}
async function page(after, until) {
  const url = new URL(BASE + "/v2/orders");
  const q = { status, limit: "500", direction: "asc", after, until, ...(flat ? {} : { nested: "true" }) };
  for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
  for (let attempt = 0; attempt < 4; attempt++) {
    let res = null;
    try {
      res = await getOnce(url);
    } catch {
      res = null;
    }
    if (res && res.ok) return res.json();
    const retryable = !res || res.status === 429 || res.status >= 500;
    if (!retryable || attempt === 3) throw new Error(`Alpaca GET /v2/orders answered ${res ? res.status : "no answer"}`);
    await sleep(2000 * 2 ** attempt);
  }
  throw new Error("unreachable");
}

const HOUR = 3_600_000;
const seen = new Map();
const windows = [];
for (let t = Date.parse(from); t < Date.parse(to); t += HOUR) {
  const start = new Date(t === Date.parse(from) ? t : t - 1).toISOString();
  const until = new Date(Math.min(t + HOUR, Date.parse(to))).toISOString();
  const r = await pageOrders({
    after: start,
    fetchPage: (after) => page(after, until),
    idOf: (o) => String(o.id),
    timeOf: (o) => o.submitted_at ?? o.created_at ?? null,
    maxPages: 50,
    timeLimitMs: 300_000,
    now: () => Date.now(),
    sleep,
  });
  for (const o of r.orders) seen.set(String(o.id), o);
  windows.push({ after: start, until, pages: r.pages, orders: r.orders.length, complete: r.complete, stoppedBy: r.stoppedBy });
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
// Legs whose parent is not in the file (sent before FROM): a bracket's legs are sells with order_class "bracket" (its parent is a buy), and
// an exit pair's stop is an "oco" sell with no legs of its own (its parent, the pair's limit, carries it as a leg). Replaced rows are counted apart.
const legRowsUnmatched = flat ? 0 : orders.filter((o) => o.side === "sell" && o.status !== "replaced" && (o.order_class === "bracket" || (o.order_class === "oco" && (o.legs ?? []).length === 0))).length;
const buys = orders.filter((o) => o.side === "buy").length;
const complete = windows.every((w) => w.complete);
writeFileSync(out, JSON.stringify({ from, to, nested: !flat, status, complete, requests, legRowsDropped, legRowsUnmatched, replacedRows, buys, windows, orders }));
const short = windows.filter((w) => !w.complete);
console.log(`rows ${orders.length} (${flat ? "flat: every order and leg" : `nested: parents with their current legs, ${legRowsDropped} leg rows dropped`}; buys ${buys}; replaced rows ${replacedRows}; leg rows without their parent ${legRowsUnmatched}), windows ${windows.length}, requests ${requests}, complete ${complete}${short.length ? `; incomplete windows: ${short.map((w) => `${w.after} (${w.stoppedBy})`).join(", ")}` : ""}`);
