// Where the money goes on every trade (Michael, 2026-12-30: "show where the money goes on every trade since 2026-12-18, so the strategy chat
// knows what a real strategy must earn to cover its costs. This is not for tuning the placeholder."). It prints the tables of
// builds/c2-analysis-2026-12-30-trade-costs.md from what trade-costs-fetch.mjs kept. It asks nothing of any service: no network, no database.
// Research input for a human decision, never an instruction to act. Paper trading only.
//
// Usage: node /Users/mtbanta/Projects/sib-tech/builds/session-tools/trade-costs.mjs FOLDER OUT_FILE "250 dollars=2026-12-18,2026-12-21,..." ["500 dollars=2026-12-31"] [market=2026-12-01,2026-12-02]
//   FOLDER: the folder in your scratch folder that trade-costs-fetch.mjs filled. OUT_FILE: a markdown file in it, for the tables.
//   Each quoted NAME=DAYS is a group with its own set of tables. Days at 500 dollars a position (from 2026-12-31) go in a group of their own.
//   The tables are not put in the report by themselves: paste OUT_FILE below the line "---" in the report (a new group goes after the older
//   ones), and write the part above it by hand.
//   market=DAYS: days of market-order entries (fetched with the word buys-only) for the entry comparison.
//
// A trade is one position: a stock from no shares held back to no shares held, matched from Alpaca's fills. The parts are contributions to the
// result: a minus sign means the part took money away. They add up to the result before fees exactly, in every trade, or the script stops.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { U, ctClock, matchPositions, median, midOf, quantile, resampleRatio, sellKind, splitPosition, stopGoneAt, spreadBp, toU, tUs } from "./trade-costs-core.mjs";

const [dir, out, ...rest] = process.argv.slice(2);
const inScratch = (p) => p && p.startsWith("/private/tmp/claude-501/s/") && p.includes("/scratchpad/") && !p.includes("..");
const groupsArg = rest.filter((a) => a.includes("=") && !a.startsWith("market=")).map((a) => ({ name: a.slice(0, a.indexOf("=")), days: a.slice(a.indexOf("=") + 1).split(",") }));
const marketDays = (rest.find((a) => a.startsWith("market=")) ?? "market=").slice(7).split(",").filter(Boolean);
if (!inScratch(dir) || !inScratch(out) || !groupsArg.length) { console.log('refused: give FOLDER, OUT_FILE (both in your own scratch folder) and at least one "NAME=DAY,DAY"'); process.exit(2); }

const cache = JSON.parse(readFileSync(`${dir}/cache.json`, "utf8"));
const quoteAt = (s, t) => cache.quotes[`${s} ${t}`] ?? null;
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const L = [];
const say = (s = "") => L.push(s);
const notes = [];

// Bands, fixed before any result was seen: the 2026-12-02 report's own edges.
const SPREADS = [["narrow, under 10 bp", 0, 10], ["medium, 10 to 25 bp", 10, 25], ["wide, 25 bp and over", 25, Infinity]];
const PRICES = [["under 20 dollars", 0, 20], ["20 to 50", 20, 50], ["50 to 100", 50, 100], ["100 and over", 100, Infinity]];
const band = (list, v) => list.find(([, a, b]) => v >= a && v < b)[0];

function loadDay(d) {
  const day = cache.days[d];
  const path = `${dir}/orders-${d}.json`;
  if (!day?.fills || !existsSync(path)) throw new Error(`${d}: not read yet (see trade-costs-fetch.mjs)`);
  const orders = JSON.parse(readFileSync(path, "utf8")).orders;
  const byId = new Map(orders.map((o) => [o.id, o]));
  const entries = new Map(day.entries.map((e) => [e.id, e]));
  return { d, day, orders, byId, entries };
}

function tradesOf(d) {
  const { day, orders, byId, entries } = loadDay(d);
  const { positions, problems } = matchPositions(d, day.fills);
  for (const p of problems) notes.push(p);
  const stops = orders.filter((o) => o.type === "stop");
  const moveIds = new Map(day.moves.map((m) => [m.newId, m.reason]));
  // The posted fees of the day, shared by sale value; before they are posted, the worker's own formula (src/fees.ts) for sales until 2026-12-31.
  const posted = cache.fees.filter((f) => f.date === d);
  const sellValue = sum(positions, (p) => sum(p.sells, (f) => f.qty * f.priceU));
  const shares = sum(day.fills, (f) => Number(f.qty));
  const feePosted = posted.some((f) => f.kind === "REG");
  if (!feePosted && d > "2026-12-31") throw new Error(`${d}: fees not posted, and the formula here is only right until 2026-12-31 (the FINRA fee returns)`);
  const fee = feePosted ? -sum(posted, (f) => toU(f.amount)) : (Math.ceil((sellValue / U) * 0.0000206 * 100 - 1e-9) + Math.ceil(shares * 0.000003 * 100 - 1e-9)) * 10_000;
  const trades = positions.map((p) => {
    const eo = byId.get(p.entryOrderId);
    const e = entries.get(eo?.client_order_id);
    if (!eo || !e) { notes.push(`${d} ${p.symbol}: the entry's order or stored row is missing`); return null; }
    const s = splitPosition(p, { quoteAt, orderOf: (id) => byId.get(id) });
    if (!s.ok) { notes.push(`${d} ${p.symbol} ${eo.client_order_id}: cannot be priced (${s.missing.join(", ")})`); return null; }
    const kinds = new Map();
    for (const f of p.sells) { const k = sellKind(byId.get(f.orderId), e.stop); kinds.set(k, (kinds.get(k) ?? 0) + f.qty); }
    const exit = kinds.size === 1 ? [...kinds.keys()][0] : "more than one way";
    for (const f of p.sells) { const r = moveIds.get(f.orderId); if (r && !/close-out/.test(r)) notes.push(`${d} ${p.symbol}: a moved take-profit for "${r}"`); }
    const clock = ctClock(e.at);
    const session = clock < "10:30" ? 1 : clock < "12:30" ? 2 : 3;
    const avg = s.buyValue / s.buyQty;
    const sig = cache.signals[eo.client_order_id];
    const ref = toU(e.ref);
    const mids = s.buyValue - s.buyingSpread;
    const signal = sig?.quote ? { total: s.buyValue - s.buyQty * ref, spread: s.buyingSpread, move: mids - s.buyQty * midOf(sig.quote), print: s.buyQty * (midOf(sig.quote) - ref), bp: spreadBp(sig.quote) } : null;
    const bare = [];
    for (const f of p.sells) {
      if (byId.get(f.orderId)?.type === "stop") continue;
      const g = stopGoneAt(p, f, stops);
      if (!g) continue;
      const q0 = quoteAt(p.symbol, g.t);
      const q1 = quoteAt(p.symbol, f.t);
      bare.push({ qty: f.qty, gapMs: (f.us - g.us) / 1000, vsStop: f.qty * (f.priceU - g.stopU), drift: q0 && q1 ? f.qty * (midOf(q1) - midOf(q0)) : null, kind: sellKind(byId.get(f.orderId), e.stop) });
    }
    return { d, symbol: p.symbol, id: eo.client_order_id, clock, session, half: day.closeAt.slice(11, 13) === "18", exit, kinds: [...kinds.keys()], qty: s.buyQty, avg, firstBuy: p.buys[0].t, lastSale: p.sells[p.sells.length - 1].t, pieces: p.buys.length, sellPieces: p.sells.length, ...s, spreadBand: band(SPREADS, s.spreadBpAtBuy), priceBand: band(PRICES, avg / U), fee: (fee * s.sellValue) / sellValue, peak: cache.bars[p.entryOrderId]?.peak ?? null, signal, bare, raised: day.raises.some((r) => r.entry === eo.client_order_id && r.outcome === "in force"), dbQty: Number(e.dbqty ?? 0), entryStatus: eo.status };
  }).filter(Boolean);
  const cash = sum(day.fills, (f) => (f.side === "sell" ? 1 : -1) * Number(f.qty) * toU(f.price));
  if (cash !== sum(trades, (t) => t.result)) notes.push(`${d}: the trades add up to ${(sum(trades, (t) => t.result) / U).toFixed(6)}, the fills to ${(cash / U).toFixed(6)}`);
  return { trades, cash, fee, feePosted, fills: day.fills.length, entriesSent: day.entries.length };
}

const usd = (u, dp = 2) => { const v = (u / U).toFixed(dp); return Number(v) === 0 ? (0).toFixed(dp) : v; };
const cents = (u, dp = 1) => { const v = ((u / U) * 100).toFixed(dp); return Number(v) === 0 ? (0).toFixed(dp) : v; };
const pct = (x, dp = 3) => { if (x === null) return "none"; const v = (x * 100).toFixed(dp); return `${Number(v) === 0 ? (0).toFixed(dp) : v}%`; };

const PARTS = [
  ["Buying spread", (t) => -t.buyingSpread],
  ["Price movement", (t) => t.movement],
  ["Selling spread", (t) => -t.sellingSpread],
  ["Stop slippage", (t) => -t.stopSlippage],
  ["Result before fees", (t) => t.result],
  ["Fees", (t) => -t.fee],
  ["Result after fees", (t) => t.result - t.fee],
];
const costA = (t) => t.buyingSpread + t.sellingSpread + t.stopSlippage + t.fee;
const costB = (t) => t.buyingSpread + t.fullSellSpread + t.fee;

function partRow(label, f, ts) {
  const n = ts.length;
  const total = sum(ts, f);
  const money = sum(ts, (t) => t.buyValue);
  return `| ${label} | ${usd(total)} | ${cents(total / n)} | ${cents(median(ts.map(f)))} | ${pct(total / money)} | ${pct(median(ts.map((t) => f(t) / t.buyValue)))} |`;
}
const HEAD = "| Part | Dollars | Cents a trade, average | Cents a trade, median | Percent of the money traded | Percent, median trade |\n|---|---:|---:|---:|---:|---:|";

function compact(title, rows) {
  say(`\n### ${title}\n`);
  say("| | Trades | Money traded ($) | Buying spread | Price movement | Selling spread | Stop slippage | Result before fees | Fees | Round-trip cost |");
  say("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const [name, ts] of rows) {
    if (!ts.length) { say(`| ${name} | 0 | | | | | | | | |`); continue; }
    const m = sum(ts, (t) => t.buyValue);
    const cell = (f) => `${usd(sum(ts, f))} (${pct(sum(ts, f) / m)})`;
    say(`| ${name} | ${ts.length} | ${usd(m, 0)} | ${PARTS.slice(0, 6).map(([, f]) => cell(f)).join(" | ")} | ${cell((t) => -costA(t))} |`);
  }
}
const full = [];
const breakdown = (title, rows) => { compact(title, rows); full.push([title, rows]); };

function report(name, days) {
  const byDay = days.map((d) => ({ d, ...tradesOf(d) }));
  const T = byDay.flatMap((x) => x.trades);
  const money = sum(T, (t) => t.buyValue);
  say(`# Group: ${name} (${days.join(", ")})\n`);
  say("## Check: each day's trades against the fills\n");
  say("| Day | Fills | Entries sent | Trades | Bought ($) | Result from the trades ($) | Fills' cash flow ($) | Fees ($) |\n|---|---:|---:|---:|---:|---:|---:|---:|");
  for (const x of byDay) say(`| ${x.d} | ${x.fills} | ${x.entriesSent} | ${x.trades.length} | ${usd(sum(x.trades, (t) => t.buyValue))} | ${usd(sum(x.trades, (t) => t.result), 4)} | ${usd(x.cash, 4)} | ${usd(x.fee)}${x.feePosted ? "" : " (estimated)"} |`);
  say(`| **All** | ${sum(byDay, (x) => x.fills)} | ${sum(byDay, (x) => x.entriesSent)} | ${T.length} | ${usd(money)} | ${usd(sum(T, (t) => t.result), 4)} | ${usd(sum(byDay, (x) => x.cash), 4)} | ${usd(sum(byDay, (x) => x.fee))} |`);

  say("\n## The parts, all trades\n");
  say(HEAD);
  for (const [l, f] of PARTS) say(partRow(l, f, T));
  say(partRow("Round-trip cost (both spreads, stop slippage, fees)", (t) => -costA(t), T));
  say(partRow("The same cost, middle to middle (see the note)", (t) => -costB(t), T));
  const won = T.filter((t) => t.result > 0).length;
  say(`\nWon ${won}, lost ${T.filter((t) => t.result < 0).length}, even ${T.filter((t) => t.result === 0).length}. Median trade: ${usd(median(T.map((t) => t.buyValue)))} dollars, ${median(T.map((t) => t.qty))} shares; ${T.filter((t) => t.qty === 1).length} trades of 1 share. Bought in pieces ${T.filter((t) => t.pieces > 1).length}, sold in pieces ${T.filter((t) => t.sellPieces > 1).length}. Median spread at the buy ${median(T.map((t) => t.spreadBpAtBuy)).toFixed(1)} bp.`);
  const st = T.filter((t) => t.stopQty > 0);
  const sv = sum(st, (t) => t.stopQty * t.avg);
  say(`\nStop slippage: ${st.length} trades, ${sum(st, (t) => t.stopQty)} shares. Total ${usd(-sum(st, (t) => t.stopSlippage))}; spread ${usd(-sum(st, (t) => t.slipSpread))}; the price moving ${usd(-sum(st, (t) => t.slipMove))}. As a percent of those shares' buy value (${usd(sv, 0)}): ${pct(-sum(st, (t) => t.stopSlippage) / sv)}, ${pct(-sum(st, (t) => t.slipSpread) / sv)}, ${pct(-sum(st, (t) => t.slipMove) / sv)}. Median a trade, cents: ${cents(-median(st.map((t) => t.stopSlippage)))}, ${cents(-median(st.map((t) => t.slipSpread)))}, ${cents(-median(st.map((t) => t.slipMove)))}.`);
  const trg = st.filter((t) => t.slipBeforeTrigger !== null);
  say(`Of the price moving, stop to middle at the trigger ${usd(-sum(trg, (t) => t.slipBeforeTrigger))}, and trigger to fill ${usd(-(sum(trg, (t) => t.slipMove) - sum(trg, (t) => t.slipBeforeTrigger)))} (${trg.length} trades with both).`);
  const worst = [...st].sort((a, b) => b.stopSlippage - a.stopSlippage).slice(0, 5);
  say(`Worst five: ${worst.map((t) => `${t.d.slice(5)} ${t.symbol} ${usd(-t.stopSlippage)}`).join("; ")}.`);

  say("\n## How sure: the middle 95% when whole days, or a day's trades in one stock, are drawn again\n");
  say("| Figure, percent of the money traded | Measured | Days drawn again | Day and stock drawn again | Lowest day | Highest day |\n|---|---:|---|---|---:|---:|");
  const g1 = byDay.map((x) => x.trades).filter((x) => x.length);
  const m2 = new Map();
  for (const t of T) { const k = `${t.d} ${t.symbol}`; m2.set(k, [...(m2.get(k) ?? []), t]); }
  const g2 = [...m2.values()];
  for (const [l, f] of [...PARTS, ["Round-trip cost", (t) => -costA(t)], ["Round-trip cost, middle to middle", (t) => -costB(t)]]) {
    const a = resampleRatio(g1, f, (t) => t.buyValue);
    const b = resampleRatio(g2, f, (t) => t.buyValue);
    const per = g1.map((ts) => sum(ts, f) / sum(ts, (t) => t.buyValue));
    say(`| ${l} | ${pct(sum(T, f) / money)} | ${a ? `${pct(a[0])} to ${pct(a[1])}` : "one day only"} | ${b ? `${pct(b[0])} to ${pct(b[1])}` : "none"} | ${pct(Math.min(...per))} | ${pct(Math.max(...per))} |`);
  }
  say(`\n${g1.length} days, ${g2.length} pairs of a day and a stock, ${new Set(T.map((t) => t.symbol)).size} stocks.`);

  const rs = T.map((t) => t.result / t.buyValue);
  const mean = sum(rs, (x) => x) / rs.length;
  const sd = Math.sqrt(sum(rs, (x) => (x - mean) ** 2) / (rs.length - 1));
  const need = (edge) => Math.ceil((2 * sd / edge) ** 2);
  say(`One trade's result varies by ${pct(sd, 2)} (standard deviation). If trades were independent, an average edge of 0.05% would take about ${need(0.0005)} trades to stand 2 standard errors from zero, 0.10% about ${need(0.001)}, 0.20% about ${need(0.002)} (estimated).`);
  const sharesSold = sum(T, (t) => t.buyQty);
  say(`Shares sold: ${sharesSold}. The FINRA fee, back from 2027-01-01 at 0.000195 dollars a share, would have added ${usd(sharesSold * 0.000195 * U)} dollars (${pct((sharesSold * 0.000195 * U) / money, 4)}; estimated).`);

  say("\n## Breakdowns\n\nEach cell: dollars, and in brackets the percent of that row's money traded.");
  const by = (f) => { const m = new Map(); for (const t of T) { const k = f(t); m.set(k, [...(m.get(k) ?? []), t]); } return m; };
  const rowsOf = (order, f) => { const m = by(f); return [...order.filter((k) => m.has(k)).map((k) => [k, m.get(k)]), ...[...m.keys()].filter((k) => !order.includes(k)).sort().map((k) => [k, m.get(k)])]; };
  breakdown("By day", rowsOf(days, (t) => t.d));
  breakdown("By session (by the time of the signal)", rowsOf([], (t) => `session ${t.session}`));
  breakdown("By day and session", rowsOf([], (t) => `${t.d}, session ${t.session}`));
  breakdown("By how it was sold", rowsOf(["first stop", "raised stop", "close-out", "market sale", "other stop", "take-profit", "more than one way"], (t) => t.exit));
  const s1 = T.filter((t) => t.session === 1);
  const early = (t) => t.clock >= "09:00:00" && t.clock < "09:02:00";
  breakdown("Session 1: the 9:00 and 9:01 minutes against the rest", [["9:00 and 9:01", s1.filter(early)], ["9:00 alone", s1.filter((t) => t.clock < "09:01:00")], ["9:01 alone", s1.filter((t) => early(t) && t.clock >= "09:01:00")], ["the rest of session 1", s1.filter((t) => !early(t))]]);
  breakdown("By the consolidated spread at the buy", rowsOf(SPREADS.map((x) => x[0]), (t) => t.spreadBand));
  breakdown("By share price", rowsOf(PRICES.map((x) => x[0]), (t) => t.priceBand));
  breakdown("By shares bought", [["1 share", T.filter((t) => t.qty === 1)], ["2 to 4", T.filter((t) => t.qty > 1 && t.qty < 5)], ["5 and over", T.filter((t) => t.qty >= 5)]]);

  say("\n## The buy price against the signal price (outside the sum)\n");
  const S = T.filter((t) => t.signal);
  const sm = sum(S, (t) => t.buyValue);
  say("| | Dollars | Cents a trade, average | Percent of the money traded | Percent, median trade |\n|---|---:|---:|---:|---:|");
  for (const [l, k] of [["Buy price above the signal price", "total"], ["of it, the buying spread", "spread"], ["of it, the middle price moving from the signal to the buy", "move"], ["of it, where the signal's print sat against the middle", "print"]]) say(`| ${l} | ${usd(sum(S, (t) => t.signal[k]))} | ${cents(sum(S, (t) => t.signal[k]) / S.length)} | ${pct(sum(S, (t) => t.signal[k]) / sm)} | ${pct(median(S.map((t) => t.signal[k] / t.buyValue)))} |`);
  const slips = S.map((t) => t.signal.total / t.buyValue);
  say(`\n${S.length} of ${T.length} trades have a matched signal print. Slip: 90th percentile ${pct(quantile(slips, 0.9))}, worst ${pct(Math.max(...slips))}, lowest ${pct(Math.min(...slips))}; ${slips.filter((x) => x > 0.005).length} over 0.5%.`);

  say("\n## Up, and still lost\n");
  say("| Up at least | Trades up that much | Of them lost | Their result before fees ($) | Their average loss ($) | Median loss (percent) | How they were sold |\n|---|---:|---:|---:|---:|---:|---|");
  for (const x of [0.0025, 0.005, 0.01, 0.02]) {
    const up = T.filter((t) => t.peak !== null && t.peak >= t.avg * (1 + x));
    const lost = up.filter((t) => t.result < 0);
    const how = new Map();
    for (const t of lost) how.set(t.exit, (how.get(t.exit) ?? 0) + 1);
    say(`| ${pct(x, 2)} | ${up.length} | ${lost.length} | ${usd(sum(lost, (t) => t.result))} | ${lost.length ? usd(sum(lost, (t) => t.result) / lost.length) : ""} | ${lost.length ? pct(median(lost.map((t) => t.result / t.buyValue))) : ""} | ${[...how].map(([k, n]) => `${k} ${n}`).join(", ")} |`);
  }
  const noPeak = T.filter((t) => t.peak === null).length;
  const odd = T.filter((t) => t.raised && t.peak !== null && t.peak < t.avg * 1.004);
  say(`\nTrades with no peak read: ${noPeak}. Trades whose stop was raised: ${T.filter((t) => t.raised).length}; of them with a peak under 0.4% above the buy price: ${odd.length}${odd.length ? ` (${odd.map((t) => `${t.d.slice(5)} ${t.symbol} ${pct(t.peak / t.avg - 1)}`).join(", ")})` : ""}.`);
  const all = T.filter((t) => t.peak !== null);
  say(`Median peak above the buy price: ${pct(median(all.map((t) => t.peak / t.avg - 1)))}. Losing trades that were never up 0.25%: ${all.filter((t) => t.result < 0 && t.peak < t.avg * 1.0025).length} of ${all.filter((t) => t.result < 0).length}.`);

  say("\n## Shares sold while no stop was in place\n");
  const B = T.flatMap((t) => t.bare.map((b) => ({ ...b, t })));
  say("| | Trades | Shares | Median time without a stop (s) | Longest (s) | Sale against the old stop, net ($) | Only shares sold below it ($) | Shares below it | Middle price, from the stop's end to the sale ($) |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  const bareRow = (l, b) => { if (!b.length) { say(`| ${l} | 0 | 0 | | | | | | |`); return; } const lo = b.filter((x) => x.vsStop < 0); say(`| ${l} | ${new Set(b.map((x) => x.t.id)).size} | ${sum(b, (x) => x.qty)} | ${(median(b.map((x) => x.gapMs)) / 1000).toFixed(2)} | ${(Math.max(...b.map((x) => x.gapMs)) / 1000).toFixed(2)} | ${usd(sum(b, (x) => x.vsStop))} | ${usd(sum(lo, (x) => x.vsStop))} | ${sum(lo, (x) => x.qty)} | ${usd(sum(b.filter((x) => x.drift !== null), (x) => x.drift))} |`); };
  bareRow("All", B);
  bareRow("Close-out moves", B.filter((x) => x.kind === "close-out"));
  bareRow("Market sales", B.filter((x) => x.kind === "market sale"));
  bareRow("Without a stop for 1 s or more", B.filter((x) => x.gapMs >= 1000));
  const low = B.filter((x) => x.vsStop < 0);
  say(`\nSold below the old stop: ${low.map((x) => `${x.t.d.slice(5)} ${x.t.symbol} ${x.qty} shares ${usd(x.vsStop)} after ${(x.gapMs / 1000).toFixed(2)} s (${x.kind})`).join("; ") || "none"}.`);
  say(`Fills without a stop whose middle price could not be read at the stop's end: ${B.filter((x) => x.drift === null).length}.`);

  say("\n## Do paper fills sit on the quote?\n");
  const bq = sum(T, (t) => t.buyQty);
  say(`Shares bought exactly at the consolidated ask at that moment: ${pct(sum(T, (t) => t.buyOnAsk) / bq, 0)}. Shares sold exactly at the bid: ${pct(sum(T, (t) => t.sellOnBid) / bq, 0)}. Trades whose buy was at or below the middle: ${T.filter((t) => t.buyingSpread <= 0).length} of ${T.length}. Buying spread as a share of half the quoted spread: ${pct(sum(T, (t) => t.buyingSpread) / sum(T, (t) => (t.spreadBpAtBuy / 20_000) * (t.buyValue - t.buyingSpread)), 0)}.`);
  const lead = (a, b) => (tUs(b) - tUs(a)) / 1e6;
  const waits = T.filter((t) => t.signal).map((t) => lead(cache.signals[t.id].t, t.firstBuy));
  say(`Signal print to first share bought: median ${median(waits).toFixed(2)} s, 90th percentile ${quantile(waits, 0.9).toFixed(2)} s.`);
  const mism = T.filter((t) => t.dbQty !== t.buyQty);
  say(`Stored filled quantity differs from Alpaca's fills: ${mism.length} (${mism.map((t) => `${t.id.slice(6)} stored ${t.dbQty}, bought ${t.buyQty}`).join("; ")}).`);
  const sent = byDay.flatMap((x) => cache.days[x.d].entries.map((e) => ({ d: x.d, ...e })));
  const got = new Set(T.map((t) => t.id));
  const unfilled = sent.filter((e) => !got.has(e.id));
  say(`Entries sent ${sent.length}, no share bought ${unfilled.length} (${unfilled.map((e) => `${e.d.slice(5)} ${e.symbol} ${ctClock(e.at)}`).join("; ")}); partly bought and the rest cancelled ${T.filter((t) => t.entryStatus === "canceled").length}.`);

  if (marketDays.length) entryComparison(T);
  say("\n## Every part for every group: dollars, cents a trade (average, median), percent (total, median)\n");
  for (const [title, rows] of full.splice(0)) {
    say(`\n### ${title}\n`);
    say("| Group | Part | Dollars | Cents, average | Cents, median | Percent | Percent, median |\n|---|---|---:|---:|---:|---:|---:|");
    for (const [n, ts] of rows) if (ts.length) for (const [l, f] of [...PARTS.slice(0, 6), ["Round-trip cost", (t) => -costA(t)]]) say(partRow(`${n} (${ts.length}) | ${l}`, f, ts));
  }
  say("\n## Every trade\n");
  say("Dollars; the four parts add up to the result before fees (rounded here to a hundredth of a cent, exact in the script). Time: the signal, CT. How sold: F first stop, R raised stop, C close-out, M market sale, + more than one way.\n");
  say("| Day | Time | Stock | Shares | Buy price | Buying spread | Movement | Selling spread | Stop slippage | Result | How | Spread bp | Peak |\n|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|");
  const code = { "first stop": "F", "raised stop": "R", "close-out": "C", "market sale": "M", "other stop": "O", "take-profit": "T", "more than one way": "+" };
  for (const t of [...T].sort((a, b) => (a.d + a.clock < b.d + b.clock ? -1 : 1))) say(`| ${t.d.slice(5)} | ${t.clock} | ${t.symbol} | ${t.qty} | ${usd(t.avg, 4)} | ${PARTS.slice(0, 5).map(([, f]) => usd(f(t), 4)).join(" | ")} | ${code[t.exit]} | ${t.spreadBpAtBuy.toFixed(1)} | ${t.peak ? pct(t.peak / t.avg - 1, 2) : ""} |`);
  return T;
}

// Capped entries against market orders: buys only. Slip is the buy price against the signal price; both in percent, because the days differ in size.
function entryComparison(T) {
  const M = [];
  for (const d of marketDays) {
    const { day, byId, entries } = loadDay(d);
    const m = new Map();
    for (const f of day.fills) if (f.side === "buy") m.set(f.orderId, [...(m.get(f.orderId) ?? []), f]);
    for (const [id, fs] of m) {
      const o = byId.get(id);
      const e = entries.get(o?.client_order_id);
      if (!e || o.type !== "market" || !fs.every((f) => quoteAt(f.symbol, f.t))) continue;
      const qty = sum(fs, (f) => Number(f.qty));
      const buyValue = sum(fs, (f) => Number(f.qty) * toU(f.price));
      const mid = sum(fs, (f) => Number(f.qty) * midOf(quoteAt(f.symbol, f.t)));
      const width = sum(fs, (f) => { const q = quoteAt(f.symbol, f.t); return Number(f.qty) * (q.ask - q.bid); });
      const sig = cache.signals[o.client_order_id];
      M.push({ d, symbol: o.symbol, clock: ctClock(e.at), buyValue, buyingSpread: buyValue - mid, spreadBpAtBuy: (width / mid) * 10_000, spreadBand: band(SPREADS, (width / mid) * 10_000), slip: buyValue - qty * toU(e.ref), move: sig?.quote ? mid - qty * midOf(sig.quote) : null });
    }
  }
  const C = T.filter((t) => t.signal).map((t) => ({ d: t.d, symbol: t.symbol, clock: t.clock, buyValue: t.buyValue, buyingSpread: t.buyingSpread, spreadBpAtBuy: t.spreadBpAtBuy, spreadBand: t.spreadBand, slip: t.signal.total, move: t.signal.move }));
  const late = M.filter((t) => t.clock >= "09:00:00");
  const top = new Map();
  for (const t of late) top.set(t.symbol, (top.get(t.symbol) ?? 0) + 1);
  const [name] = [...top].sort((a, b) => b[1] - a[1])[0];
  say(`\n## Capped entries against market orders (${marketDays.join(", ")}, entries from 9:00 AM CT on)\n`);
  say("| | Entries | Buy above signal, percent of money | Median | 90th percentile | Worst | Over 0.5% | Buying spread, percent of money | Median | Median quoted spread (bp) | Middle moving, signal to buy, percent of money |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  const row = (l, a) => { if (!a.length) { say(`| ${l} | 0 | | | | | | | | | |`); return; } const m = sum(a, (t) => t.buyValue); const mv = a.filter((t) => t.move !== null); const s = a.map((t) => t.slip / t.buyValue); say(`| ${l} | ${a.length} | ${pct(sum(a, (t) => t.slip) / m)} | ${pct(median(s))} | ${pct(quantile(s, 0.9))} | ${pct(Math.max(...s))} | ${s.filter((x) => x > 0.005).length} | ${pct(sum(a, (t) => t.buyingSpread) / m)} | ${pct(median(a.map((t) => t.buyingSpread / t.buyValue)))} | ${median(a.map((t) => t.spreadBpAtBuy)).toFixed(1)} | ${mv.length ? pct(sum(mv, (t) => t.move) / sum(mv, (t) => t.buyValue)) : ""} |`); };
  row("Capped, all", C);
  row("Market, from 9:00", late);
  row(`Market, from 9:00, without ${name}`, late.filter((t) => t.symbol !== name));
  for (const [b] of SPREADS) { row(`Capped, ${b}`, C.filter((t) => t.spreadBand === b)); row(`Market, ${b}`, late.filter((t) => t.spreadBand === b)); }
  say(`\nMarket orders by day: ${marketDays.map((d) => `${d} ${late.filter((t) => t.d === d).length}`).join(", ")}; ${name} is ${top.get(name)} of ${late.length}.`);
}

for (const g of groupsArg) { report(g.name, g.days); say(); }
say("## Trades that could not be matched or priced, and other notes\n");
say(notes.length ? notes.map((n) => `- ${n}`).join("\n") : "- None.");
writeFileSync(out, `${L.join("\n")}\n`);
console.log(`written: ${L.length} lines; notes: ${notes.length}`);
