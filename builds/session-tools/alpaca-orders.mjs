// The review analysts' reader of Alpaca's order list (Michael's paging fix of 2026-12-15, part 1; his words are in the C2 log under
// "Michael's paging fix decision (Tuesday 2026-12-15, received about 10:36 AM CT by `date`), saved verbatim"). Every Alpaca order count
// in the reviews comes from this script. It pages through the one shared helper (stacks/cyrus/src/order-pages.ts): it keeps asking until a
// page brings no new order, never stopping because a page is under 500. Its windows and counts are in alpaca-orders-core.mjs (tested).
//
// Read only: GET requests to Alpaca's paper endpoint only, keys read by process.loadEnvFile from stacks/cyrus/.env.local and never
// printed. Requests at least 2 s apart (at most 30 a minute, from the same Alpaca account the worker trades on: while the stack trades,
// run it only when a figure needs it); a failed request (network, 429 or 5xx) is tried at most 4 times, waiting 2, 4 and 8 s; each window
// is read in at most 50 pages and 300 s, with the helper's own backoff between pages.
//
// Usage (one plain call, literal paths):
//   node /Users/mtbanta/Projects/sib-tech/builds/session-tools/alpaca-orders.mjs FROM_ISO TO_ISO OUT_FILE [flat] [status=all|open|closed]
// FROM_ISO and TO_ISO bound the orders' submitted times (UTC, for example 2026-12-15T14:30:00Z). OUT_FILE must be inside your own scratch
// folder (/private/tmp/claude-501/s/.../scratchpad/...). Orders of every status are read in one-hour windows (each from 1 ms before its
// start, duplicates dropped by order id); open orders in one window, FROM to TO. Default: nested (each entry or sell once, with its current
// exit legs; see alpaca-orders-core.mjs for leg rows and "replaced" rows). With `flat`, every order is its own row: entries, sells, legs and
// replaced legs. The file holds { from, to, nested, status, complete, requests, legRowsDropped, legRowsUnmatched, replacedRows, buys,
// windows: [...], orders: [...] }; it prints only counts. `complete` is true only when every window ended at a page that brought no new
// order. Count entries as rows with side "buy".
//
// Read these before counting (group 2's notes):
// - Sells: a leg whose parent was sent before FROM stays in the file as a row of its own, marked `legWithoutParent: true` (counted in
//   `legRowsUnmatched`). To count the day's sells, start FROM at midnight Central (06:00Z in standard time, 05:00Z in daylight time) and
//   leave the marked rows out.
// - Open orders: `status=open` is bounded by FROM and TO like any other read, so open orders sent before FROM are not in it. For every open
//   order, give `status=open`, FROM 2000-01-01T00:00:00Z and TO now: one window, the 10-day cap does not apply to it. In an open read the
//   exit legs of a filled entry come as rows of their own (the entry is no longer open) and are marked `legWithoutParent` too: there,
//   count every row as one open order (measured 2026-12-15 at 11:54 AM CT: 25 open rows, all such legs, 2 requests).
// - A failed read: a request that fails 4 times stops the script with an error and writes no file. That is "no figure", never zero: say
//   so beside the figure.
// - The range is at most 10 days (status=open excepted).
import { writeFileSync } from "node:fs";
import { argsProblem, readOrders } from "./alpaca-orders-core.mjs";

const [from, to, ...rest] = process.argv.slice(2);
const out = rest.find((a) => a.startsWith("/"));
const flat = rest.includes("flat");
const status = (rest.find((a) => a.startsWith("status=")) ?? "status=all").slice(7);
const problem = argsProblem({ from, to, out, status });
if (problem) {
  console.log(`refused: ${problem}`);
  process.exit(2);
}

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
async function getPage(after, until) {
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

const r = await readOrders({ from, to, flat, status, getPage, now: () => Date.now(), sleep });
writeFileSync(out, JSON.stringify({ ...r, requests }));
const short = r.windows.filter((w) => !w.complete);
console.log(`rows ${r.orders.length} (${flat ? "flat: every order and leg" : `nested: parents with their current legs, ${r.legRowsDropped} leg rows dropped`}; buys ${r.buys}; replaced rows ${r.replacedRows}; leg rows without their parent ${r.legRowsUnmatched}), windows ${r.windows.length}, requests ${requests}, complete ${r.complete}${short.length ? `; incomplete windows: ${short.map((w) => `${w.after} (${w.stoppedBy})`).join(", ")}` : ""}`);
