// The working part of builds/session-tools/trade-costs.mjs (Michael, 2026-12-30: "show where the money goes on every trade"): matching buys
// to sells, and splitting each trade into parts that add up exactly to its result. It reaches nothing itself: no network, no database, no file.
// Research input for a human decision, never an instruction to act. Paper trading only.
//
// Money is held as whole millionths of a dollar (integers), so every sum is exact. Shares are whole numbers.

export const U = 1_000_000; // one dollar

export function toU(price) {
  const v = Math.round(Number(price) * U);
  if (!Number.isFinite(v) || Math.abs(v / U - Number(price)) > 5e-9) throw new Error(`price ${price} has more than 6 decimals`);
  return v;
}

// An ISO time to whole microseconds (Alpaca writes 0 to 9 decimals; Date.parse keeps only 3).
export function tUs(iso) {
  const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d+))?Z$/.exec(iso);
  if (!m) throw new Error(`not a UTC time: ${iso}`);
  return Date.parse(`${m[1]}Z`) * 1000 + Number((m[2] ?? "").padEnd(6, "0").slice(0, 6));
}

const CT = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
export const ctClock = (iso) => CT.format(new Date(iso));

// The last usable quote at or before a time, from quotes in any order: both sides there, and not crossed.
export function lastGoodQuote(quotes, atUs) {
  let best = null;
  for (const q of quotes ?? []) {
    if (!(q.bp > 0) || !(q.ap > 0) || q.ap < q.bp) continue;
    const t = tUs(q.t);
    if (t > atUs) continue;
    if (best === null || t > best.t) best = { t, bid: toU(q.bp), ask: toU(q.ap) };
  }
  return best;
}
// The middle, in millionths. A half cent is exact; bid plus ask is always even at this scale because prices have at most 4 decimals.
export const midOf = (q) => (q.bid + q.ask) / 2;
export const spreadBp = (q) => ((q.ask - q.bid) / midOf(q)) * 10_000;

// Fills of one day, oldest first, to positions: each symbol from flat back to flat. A buy that arrives while shares are held joins the same
// position only when it belongs to the same entry order; otherwise it is listed as a problem.
export function matchPositions(date, fills) {
  const open = new Map();
  const done = [];
  const problems = [];
  const sorted = fills.map((f, i) => ({ ...f, i, qty: Number(f.qty), priceU: toU(f.price), us: tUs(f.t) })).sort((a, b) => a.us - b.us || a.i - b.i);
  for (const f of sorted) {
    if (!Number.isInteger(f.qty) || f.qty <= 0) { problems.push(`${date} ${f.symbol}: a fill of ${f.qty} shares`); continue; }
    let p = open.get(f.symbol);
    if (f.side === "buy") {
      if (!p) { p = { date, symbol: f.symbol, entryOrderId: f.orderId, buys: [], sells: [], held: 0 }; open.set(f.symbol, p); }
      else if (p.entryOrderId !== f.orderId) problems.push(`${date} ${f.symbol}: a second entry filled while shares were held`);
      p.buys.push(f);
      p.held += f.qty;
    } else {
      if (!p || p.held < f.qty) { problems.push(`${date} ${f.symbol}: a sale of ${f.qty} with ${p?.held ?? 0} held`); continue; }
      p.sells.push(f);
      p.held -= f.qty;
      if (p.held === 0) { done.push(p); open.delete(f.symbol); }
    }
  }
  for (const p of open.values()) problems.push(`${date} ${p.symbol}: ${p.held} shares never sold`);
  return { positions: done, problems };
}

const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

// One position's parts, in millionths of a dollar. `quoteAt(symbol, iso)` gives the consolidated quote at a fill (null: cannot be priced);
// `orderOf(id)` gives the Alpaca order (its type and stop price). A sale by a stop order is measured to that order's own stop price.
//   result = - buyingSpread + movement - sellingSpread - stopSlippage   (costs are positive numbers)
export function splitPosition(p, { quoteAt, orderOf }) {
  const missing = [];
  const buyQty = sum(p.buys, (f) => f.qty);
  const buyValue = sum(p.buys, (f) => f.qty * f.priceU);
  let midBuyValue = 0;
  let spreadAtBuy = 0;
  let buyOnAsk = 0;
  for (const f of p.buys) {
    const q = quoteAt(f.symbol, f.t);
    if (!q) { missing.push(`buy ${f.t}`); continue; }
    midBuyValue += f.qty * midOf(q);
    spreadAtBuy += f.qty * (q.ask - q.bid);
    if (f.priceU === q.ask) buyOnAsk += f.qty;
  }
  let refValue = 0;
  let sellingSpread = 0;
  let stopSlippage = 0;
  let slipSpread = 0;
  let slipMove = 0;
  let slipBeforeTrigger = null;
  let stopQty = 0;
  let sellOnBid = 0;
  let fullSellSpread = 0;
  const sellValue = sum(p.sells, (f) => f.qty * f.priceU);
  for (const f of p.sells) {
    const q = quoteAt(f.symbol, f.t);
    if (!q) { missing.push(`sale ${f.t}`); continue; }
    const mid = midOf(q);
    if (f.priceU === q.bid) sellOnBid += f.qty;
    fullSellSpread += f.qty * (mid - f.priceU);
    const o = orderOf(f.orderId);
    if (!o) { missing.push(`order of sale ${f.t}`); continue; }
    if (o.type === "stop") {
      const stop = toU(o.stop_price);
      refValue += f.qty * stop;
      stopSlippage += f.qty * (stop - f.priceU);
      slipSpread += f.qty * (mid - f.priceU);
      slipMove += f.qty * (stop - mid);
      stopQty += f.qty;
      // Alpaca writes a new submitted_at on a stop when it triggers: the mid then splits the move into before and after the trigger.
      const tq = quoteAt(f.symbol, o.submitted_at);
      if (tq && tUs(o.submitted_at) <= f.us) slipBeforeTrigger = (slipBeforeTrigger ?? 0) + f.qty * (stop - midOf(tq));
    } else {
      refValue += f.qty * mid;
      sellingSpread += f.qty * (mid - f.priceU);
    }
  }
  const result = sellValue - buyValue;
  const parts = { buyingSpread: buyValue - midBuyValue, movement: refValue - midBuyValue, sellingSpread, stopSlippage, slipSpread, slipMove };
  const ok = missing.length === 0;
  if (ok && -parts.buyingSpread + parts.movement - sellingSpread - stopSlippage !== result) throw new Error(`${p.date} ${p.symbol}: the parts do not add up`);
  if (ok && slipSpread + slipMove !== stopSlippage) throw new Error(`${p.date} ${p.symbol}: the stop slippage parts do not add up`);
  return { ok, missing, buyQty, buyValue, sellValue, result, ...parts, slipBeforeTrigger, stopQty, fullSellSpread, movementToMid: refValue - slipMove - midBuyValue, spreadBpAtBuy: ok ? (spreadAtBuy / midBuyValue) * 10_000 : null, buyOnAsk, sellOnBid };
}

// How a sale's shares went, from the order itself. `firstStop` is the entry's own stop price.
export function sellKind(o, firstStop) {
  if (!o) return "unknown";
  const id = String(o.client_order_id ?? "");
  if (o.type === "stop") {
    if (id.startsWith("cyrus-t-")) return "raised stop";
    if (toU(o.stop_price) === toU(firstStop)) return "first stop";
    return "other stop";
  }
  if (id.startsWith("cyrus-m-")) return "close-out";
  if (o.type === "market") return "market sale";
  return "take-profit";
}

export const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const quantile = (a, q) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};

// A fixed-seed generator, so a resample gives the same answer each time.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The middle 95% of a ratio (sum of num over sum of den) when whole groups (days, or a day's trades in one stock) are drawn again with replacement.
export function resampleRatio(groups, num, den, draws = 4000, seed = 20261230) {
  const g = groups.map((xs) => [sum(xs, num), sum(xs, den)]);
  if (g.length < 2) return null;
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < draws; i++) {
    let n = 0;
    let d = 0;
    for (let k = 0; k < g.length; k++) {
      const x = g[Math.floor(r() * g.length)];
      n += x[0];
      d += x[1];
    }
    if (d) out.push(n / d);
  }
  return [quantile(out, 0.025), quantile(out, 0.975)];
}

// Trade conditions left out of the "was it ever up" check: odd lots, average price, out of sequence, contingent and the like. This is the
// builder's cautious list, not the tape's official one: a few of them (perhaps Z, G, 4 and P) may count toward the official high, and so may be
// in the bars. It touches only the first and last minute of a trade, and can only make a peak lower.
const NOT_HIGH = new Set(["I", "B", "W", "C", "H", "M", "Q", "N", "P", "R", "T", "U", "V", "Z", "4", "7", "G"]);
export const countsForHigh = (t) => !(t.c ?? []).some((c) => NOT_HIGH.has(c));

// Was a stop resting when a sale filled? Looks at every stop order of the stock made during the position's life. A stop counts as resting from
// its creation until Alpaca cancelled, replaced or filled it. Null when one was resting; otherwise the stop that had been there last and when it
// ended. (`submitted_at` is not used: Alpaca rewrites it when a stop triggers.)
export function stopGoneAt(p, fill, stops) {
  const from = p.buys[0].us - 120_000_000;
  const mine = stops.filter((o) => o.symbol === p.symbol && o.type === "stop" && tUs(o.created_at) >= from && tUs(o.created_at) <= fill.us);
  let last = null;
  for (const o of mine) {
    const ends = [o.canceled_at, o.replaced_at, o.filled_at].filter(Boolean).map((t) => ({ t, us: tUs(t) })).sort((a, b) => a.us - b.us)[0];
    if (!ends || ends.us >= fill.us) return null;
    if (last === null || ends.us > last.us) last = { us: ends.us, t: ends.t, stopU: toU(o.stop_price) };
  }
  return last;
}
