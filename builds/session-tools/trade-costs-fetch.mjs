// Reads what builds/session-tools/trade-costs.mjs needs for one or more days, and keeps it in your scratch folder (Michael, 2026-12-30: "show
// where the money goes on every trade since 2026-12-18"). Research input for a human decision, never an instruction to act. Paper trading only.
//
// Read only: GET requests to Alpaca (the paper account's fills and fees, historical market data), and select statements in a read-only
// transaction. Of a fill it keeps only the order id, symbol, side, quantity, price and time; of a fee only its kind, date and amount. It never
// keeps or prints an account field, an activity's description or a key.
//
// Limits: it refuses to run, and stops by itself, from 7:30 AM to 3:30 PM CT on weekdays. Market-data requests start at least 350 ms apart
// (the free plan allows 200 a minute), account requests 2 s apart. A failed request (network, 429 or 5xx) is tried at most 4 times, waiting 2, 4
// and 8 s. Each list is read in at most 50 pages. The whole run stops after 45 minutes; run it again and it goes on from what it kept.
// Consolidated ("sip") history older than 15 minutes is free on Alpaca's Basic plan; if Alpaca refuses it (403) the run stops and says so.
//
// How to add a day (after its close, about 7:30 PM CT, once the day's fees are posted):
//  1. The day's orders, flat, in the same folder:
//       node /Users/mtbanta/Projects/sib-tech/builds/session-tools/alpaca-orders.mjs 2026-12-31T14:00:00Z 2026-12-31T22:00:00Z /private/tmp/claude-501/s/.../scratchpad/tc/orders-2026-12-31.json flat
//  2. node /Users/mtbanta/Projects/sib-tech/builds/session-tools/trade-costs-fetch.mjs /private/tmp/claude-501/s/.../scratchpad/tc 2026-12-31
//     (add the word buys-only to read only what the entry comparison needs)
//  3. node /Users/mtbanta/Projects/sib-tech/builds/session-tools/trade-costs.mjs (see its own header)
// cache.json and the order files live only in the scratch folder. If they are gone, a later session either reports only the new day, or reads
// the older days again (steps 1 and 2 for each; 2026-12-01 and 2026-12-02 with buys-only), about 2 minutes a day.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { countsForHigh, lastGoodQuote, matchPositions, stopGoneAt, toU, tUs } from "./trade-costs-core.mjs";

const [dir, ...rest] = process.argv.slice(2);
const buysOnly = rest.includes("buys-only");
const days = rest.filter((a) => /^\d{4}-\d\d-\d\d$/.test(a));
if (!dir || !dir.startsWith("/private/tmp/claude-501/s/") || !dir.includes("/scratchpad/") || dir.includes("..") || !days.length) {
  console.log("refused: give a folder inside your own scratch folder, then one or more days (YYYY-MM-DD)");
  process.exit(2);
}
function quietHours() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const m = Number(p.hour) * 60 + Number(p.minute);
  return !["Sat", "Sun"].includes(p.weekday) && m >= 7 * 60 + 30 && m < 15 * 60 + 30;
}
if (quietHours()) { console.log("refused: no reads from 7:30 AM to 3:30 PM CT on a weekday"); process.exit(3); }

const repo = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus";
process.loadEnvFile(`${repo}/.env.local`);
const headers = { "APCA-API-KEY-ID": process.env.ALPACA_PAPER_API_KEY_ID ?? "", "APCA-API-SECRET-KEY": process.env.ALPACA_PAPER_API_SECRET_KEY ?? "" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const startedAt = Date.now();
let requests = 0;
let retries = 0;
const slot = { data: 0, account: 0 };
async function get(kind, url) {
  const gapMs = kind === "data" ? 350 : 2000;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (quietHours()) throw new Error("stopped: it is 7:30 AM CT or later on a weekday");
    if (Date.now() - startedAt > 45 * 60_000) throw new Error("stopped: the 45 minute limit; run it again to go on");
    const at = Math.max(Date.now(), slot[kind] + gapMs);
    slot[kind] = at;
    await sleep(at - Date.now());
    requests++;
    let res = null;
    try { res = await fetch(url, { method: "GET", headers, redirect: "error", signal: AbortSignal.timeout(20_000) }); } catch { res = null; }
    if (res?.ok) return res.json();
    if (res && res.status !== 429 && res.status < 500) throw new Error(`Alpaca answered ${res.status} to ${new URL(url).pathname}${res.status === 403 ? " (consolidated data refused: check the plan)" : ""}`);
    if (attempt === 3) throw new Error(`no good answer after 4 tries: ${new URL(url).pathname}`);
    retries++;
    await sleep(2000 * 2 ** attempt);
  }
  throw new Error("unreachable");
}
// Up to 6 requests in flight; the pace above still holds. When one fails for good no new item starts, the ones in flight finish (and are
// kept), and then the run stops with that error.
async function pool(items, work) {
  let i = 0;
  let failed = null;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (!failed && i < items.length) { try { await work(items[i++]); } catch (e) { failed ??= e; } }
  }));
  if (failed) throw failed;
}
const DATA = "https://data.alpaca.markets/v2/stocks";
const ACT = "https://paper-api.alpaca.markets/v2/account/activities";
const q = (base, params) => { const u = new URL(base); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v); return u.href; };
const before = (iso, s) => new Date(Date.parse(iso) - s * 1000).toISOString();

async function activities(type, params, keep) {
  const out = [];
  let token = null;
  for (let page = 0; page < 50; page++) {
    const rows = await get("account", q(`${ACT}/${type}`, { ...params, direction: "asc", page_size: "100", ...(token ? { page_token: token } : {}) }));
    if (!Array.isArray(rows)) throw new Error("activities: not a list");
    if (rows.length === 0) return out;
    for (const r of rows) out.push(keep(r));
    token = rows[rows.length - 1].id;
  }
  throw new Error("activities: more than 50 pages");
}
async function quoteAt(symbol, iso) {
  for (const back of [60, 600, 3600]) {
    const r = await get("data", q(`${DATA}/${symbol}/quotes`, { start: before(iso, back), end: iso, feed: "sip", limit: "20", sort: "desc" }));
    const good = lastGoodQuote(r.quotes ?? [], tUs(iso));
    if (good) return good;
  }
  return null;
}

const file = `${dir}/cache.json`;
const cache = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { days: {}, quotes: {}, signals: {}, bars: {}, edges: {}, fees: [] };
const save = () => writeFileSync(file, JSON.stringify(cache));
const pg = createRequire(`${repo}/package.json`)("pg");
const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, connectionTimeoutMillis: 10_000, statement_timeout: 20_000, query_timeout: 25_000 });
try {
  await db.connect();
  await db.query("begin read only");
  for (const d of days) {
    const orders = (await db.query("select client_order_id id, symbol, qty, reference_price::text ref, stop_price::text stop, status, filled_qty::text dbqty, created_at at from orders where trade_date = $1 order by created_at", [d])).rows;
    const [day] = (await db.query("select open_at, close_at, limits, phases->'bracket' bracket, phases->'trail' trail, phases->'capped' capped from trading_days where trade_date = $1", [d])).rows;
    if (!day?.open_at) throw new Error(`${d} is not a trading day`);
    const ev = (await db.query("select at, event, data from events where event in ('closeout_result','take_profit_moved','capped_entry','stop_raise','lost_exit_fast','protective_sale_checks','capped_partial_final','capped_partial_crossed') and at >= $1 and at < $2 order by at", [day.open_at, new Date(day.close_at.getTime() + 3_600_000)])).rows;
    cache.days[d] = { ...(cache.days[d] ?? {}), openAt: day.open_at, closeAt: day.close_at, positionUsd: day.limits?.maxPositionUsd, bracket: day.bracket, trail: day.trail, capped: day.capped, entries: orders,
      closeouts: ev.filter((e) => e.event === "closeout_result").map((e) => ({ at: e.at, path: e.data?.path, flat: e.data?.flat })),
      moves: ev.filter((e) => e.event === "take_profit_moved").map((e) => ({ symbol: e.data?.symbol, reason: e.data?.reason, newId: e.data?.newId, sentAtMs: e.data?.sentAtMs })),
      capped_entry: ev.filter((e) => e.event === "capped_entry").map((e) => ({ id: e.data?.clientOrderId, outcome: e.data?.outcome, qty: e.data?.qty, filledQty: e.data?.filledQty, limit: e.data?.limitPrice })),
      raises: ev.filter((e) => e.event === "stop_raise").map((e) => ({ entry: e.data?.entry, outcome: e.data?.outcome })),
      other: ev.filter((e) => /lost_exit|protective|capped_partial/.test(e.event)).map((e) => ({ at: e.at, event: e.event, symbol: e.data?.symbol, reason: e.data?.reason ?? null })) };
  }
  await db.query("rollback");
  save();
  cache.fees = await activities("FEE", { after: "2026-12-01T00:00:00Z" }, (r) => ({ kind: r.activity_sub_type ?? null, date: r.date, amount: r.net_amount }));
  save();

  for (const d of days) {
    const day = cache.days[d];
    if (!day.fills) {
      day.fills = await activities("FILL", { date: d }, (r) => ({ orderId: r.order_id, symbol: r.symbol, side: r.side, qty: r.qty, price: r.price, t: r.transaction_time }));
      save();
    }
    const path = `${dir}/orders-${d}.json`;
    if (!existsSync(path)) throw new Error(`no ${path}: read the day's orders first (step 1 in this file's header)`);
    const of = JSON.parse(readFileSync(path, "utf8"));
    if (!of.complete || of.nested) throw new Error(`${path} is not complete, or was not read with the word flat`);
    const orders = new Map(of.orders.map((o) => [o.id, o]));

    const want = new Map();
    const add = (s, t) => { if (t && !(`${s} ${t}` in cache.quotes)) want.set(`${s} ${t}`, [s, t]); };
    for (const f of day.fills) {
      if (buysOnly && f.side !== "buy") continue;
      add(f.symbol, f.t);
      const o = orders.get(f.orderId);
      if (f.side === "sell" && o?.type === "stop") add(f.symbol, o.submitted_at);
    }
    // For shares sold while no stop was resting: the quote at the moment the last stop ended.
    if (!buysOnly) {
      const stops = of.orders.filter((o) => o.type === "stop");
      for (const p of matchPositions(d, day.fills).positions) {
        for (const f of p.sells) {
          if (orders.get(f.orderId)?.type === "stop") continue;
          const gone = stopGoneAt(p, f, stops);
          if (gone) add(p.symbol, gone.t);
        }
      }
    }
    await pool([...want.values()], async ([s, t]) => { cache.quotes[`${s} ${t}`] = await quoteAt(s, t); });
    save();
    console.log(`${d}: fills ${day.fills.length}, quotes read ${want.size}, requests so far ${requests}, retries ${retries}`);

    // The signal: the last IEX trade at the signal's price in the 2 minutes before the entry was stored, and the consolidated quote then.
    const bought = new Set(day.fills.filter((f) => f.side === "buy").map((f) => orders.get(f.orderId)?.client_order_id));
    await pool(day.entries.filter((e) => !(e.id in cache.signals) && bought.has(e.id)), async (e) => {
      const at = new Date(e.at).toISOString();
      const r = await get("data", q(`${DATA}/${e.symbol}/trades`, { start: before(at, 120), end: at, feed: "iex", limit: "1000", sort: "desc" }));
      const hit = (r.trades ?? []).find((t) => toU(t.p) === toU(e.ref));
      cache.signals[e.id] = hit ? { t: hit.t, quote: await quoteAt(e.symbol, hit.t) } : null;
    });
    save();
    if (buysOnly) continue;

    // Was it ever up: whole minutes from one-minute bars, the first and last minute from trades only when their bar could change the answer.
    const { positions } = matchPositions(d, day.fills);
    await pool(positions.filter((p) => !(`${p.entryOrderId}` in cache.bars)), async (p) => {
      const from = p.buys[0].us;
      const to = p.sells[p.sells.length - 1].us;
      const minute = 60_000_000;
      const r = await get("data", q(`${DATA}/${p.symbol}/bars`, { timeframe: "1Min", start: new Date(Math.floor(from / minute) * 60_000).toISOString(), end: new Date(to / 1000).toISOString(), feed: "sip", adjustment: "raw", limit: "1000" }));
      let whole = 0;
      const edge = [];
      for (const b of r.bars ?? []) {
        const s = tUs(b.t);
        if (s >= from && s + minute <= to) whole = Math.max(whole, toU(b.h));
        else edge.push({ s, h: toU(b.h) });
      }
      let peak = whole;
      for (const e of edge.filter((x) => x.h > whole)) {
        const a = Math.max(e.s, from);
        const z = Math.min(e.s + minute - 1, to);
        let token = null;
        for (let page = 0; page < 50; page++) {
          const tr = await get("data", q(`${DATA}/${p.symbol}/trades`, { start: `${new Date(Math.floor(a / 1e6) * 1000).toISOString().slice(0, 19)}.${String(a % 1e6).padStart(6, "0")}Z`, end: `${new Date(Math.floor(z / 1e6) * 1000).toISOString().slice(0, 19)}.${String(z % 1e6).padStart(6, "0")}Z`, feed: "sip", limit: "10000", ...(token ? { page_token: token } : {}) }));
          for (const t of tr.trades ?? []) if (countsForHigh(t)) peak = Math.max(peak, toU(t.p));
          token = tr.next_page_token;
          if (!token) break;
          if (page === 49) throw new Error(`${p.symbol}: more than 50 pages of trades in one minute`);
        }
      }
      cache.bars[p.entryOrderId] = { peak };
    });
    save();
    console.log(`${d}: positions ${positions.length}, done, requests so far ${requests}, retries ${retries}`);
  }
  console.log("complete");
} catch (e) {
  save();
  console.log("failed:", String(e?.message ?? e).replace(/postgres\S*|\S*supabase\S*/gi, "[hidden]").slice(0, 200));
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
