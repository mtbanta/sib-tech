// The working part of builds/session-tools/closeout-compare.mjs (Michael's request of 2026-12-22, evening: the 2:30 close-out days against the
// 2:45 days). It reaches nothing itself: it is handed the stored rows and Alpaca's orders, so the tests run it with made-up ones
// (stacks/cyrus/test/closeout-compare-core.test.ts). Reviews only: no trading code uses it. The measures are those of
// builds/daily-review-brief.md, "Close-out times" (time without a stop, leftovers, market sales, time to last sale, time to confirmed flat).

const ms = (t) => (t == null ? null : t instanceof Date ? t.getTime() : Date.parse(t));
const num = (v) => (v == null ? 0 : Number(v));
const END_SLACK_MS = 2_000; // fills are on Alpaca's clock, the close-out's row on the database's: the gap between them is not measured
const RETRY_WITHIN_MS = 30 * 60_000;

// One entry per close-out from the day's `closeout_result` rows, oldest first. A retry has no due time and is joined to the scheduled
// close-out before it when that one had not ended flat. Any other row without a due time (an emergency or a carried close-out) is one of its
// own, timed from when it was triggered. A `flatten` and the daily loss stop store no such row: they are not listed.
export function groupCloseouts(rows) {
  const out = [];
  for (const r of [...rows].sort((a, b) => ms(a.at) - ms(b.at))) {
    const due = ms(r.data?.timing?.dueAt ?? null);
    const prev = out[out.length - 1];
    if (due === null && prev && !prev.flat && ms(r.at) - prev.endMs <= RETRY_WITHIN_MS) {
      prev.retries++;
      prev.endMs = ms(r.at);
      prev.flat = r.data?.flat === true;
      prev.remaining = r.data?.remaining ?? [];
      continue;
    }
    const start = due ?? ms(r.data?.timing?.triggeredAt ?? null);
    out.push({ path: r.data?.path ?? null, startMs: start, fromDue: due !== null, endMs: ms(r.at), flat: r.data?.flat === true, remaining: r.data?.remaining ?? [], retries: 0 });
  }
  return out;
}

// When an order's shares were filled: Alpaca's `filled_at`; for a partly filled order that was then cancelled or replaced it can be missing,
// and then its end is used (only to place it in a session, never as a sale time).
const fillMs = (o) => ms(o.filled_at) ?? ms(o.canceled_at) ?? ms(o.replaced_at) ?? ms(o.updated_at);
const filled = (o) => num(o.filled_qty) > 0;
const names = (list) => (list ?? []).map((x) => (typeof x === "string" ? x : (x?.symbol ?? "?")));

export function measureCloseout(c, orders, liquidations) {
  if (c.startMs === null) return { ...c, measured: false, why: "no due time and no trigger time stored" };
  const until = c.endMs + END_SLACK_MS;
  const sells = orders.filter((o) => o.side === "sell" && filled(o) && fillMs(o) >= c.startMs && fillMs(o) <= until);
  // A stock still held at the end is a position too, whether or not any of it was sold: it is never left out of a measure.
  const stillHeld = names(c.remaining);
  const symbols = [...new Set([...sells.map((o) => o.symbol), ...stillHeld])].sort();
  const positions = symbols.map((symbol) => {
    const mine = sells.filter((o) => o.symbol === symbol);
    const timed = mine.filter((o) => o.filled_at != null);
    const lastSoldMs = timed.length ? Math.max(...timed.map((o) => ms(o.filled_at))) : null;
    const stops = orders.filter((o) => o.symbol === symbol && o.side === "sell" && o.stop_price != null && o.status !== "replaced");
    const ownStop = mine.some((o) => o.stop_price != null && o.status === "filled");
    const cancelled = stops.filter((o) => o.canceled_at != null && ms(o.canceled_at) >= c.startMs && ms(o.canceled_at) <= until);
    const stopLeftMs = cancelled.length ? Math.min(...cancelled.map((o) => ms(o.canceled_at))) : null;
    // One piece: the stop leaves when its sibling fills, so 0. No stop seen leaving and none filled: not measured, never 0.
    // Still held: its time without a stop had not ended at the close-out's last row, so this is the least it can be.
    const held = stillHeld.includes(symbol);
    const noStopMs = held ? (stopLeftMs === null ? null : Math.max(0, c.endMs - stopLeftMs)) : ownStop && stopLeftMs === null ? 0 : stopLeftMs === null || lastSoldMs === null ? null : Math.max(0, lastSoldMs - stopLeftMs);
    const stopPrice = cancelled.length ? Math.max(...cancelled.map((o) => num(o.stop_price))) : null;
    const market = mine.filter((o) => (o.type ?? o.order_type) === "market");
    const marketQty = market.reduce((s, o) => s + num(o.filled_qty), 0);
    const below = stopPrice === null ? [] : market.filter((o) => num(o.filled_avg_price) < stopPrice);
    return {
      symbol,
      qty: mine.reduce((s, o) => s + num(o.filled_qty), 0),
      lastSoldMs,
      noStopMs,
      stillHeld: held,
      marketQty,
      belowQty: below.reduce((s, o) => s + num(o.filled_qty), 0),
      belowUsd: below.reduce((s, o) => s + num(o.filled_qty) * (stopPrice - num(o.filled_avg_price)), 0),
    };
  });
  const sold = positions.map((p) => p.lastSoldMs).filter((t) => t !== null);
  // The whole-account sale's own row with `flat: true`; without one, or after a retry, the close-out's own row (the brief's line 5).
  const liq = c.retries > 0 ? null : liquidations.filter((l) => l.data?.flat === true && /close-out$/.test(l.data?.reason ?? "") && ms(l.at) >= c.startMs && ms(l.at) <= until).sort((a, b) => ms(a.at) - ms(b.at))[0] ?? null;
  const measured = positions.filter((p) => p.noStopMs !== null);
  const worst = measured.reduce((w, p) => (w === null || p.noStopMs > w.noStopMs ? p : w), null);
  return {
    ...c,
    measured: true,
    positions,
    lastSaleMs: sold.length ? Math.max(...sold) - c.startMs : null,
    flatMs: c.flat ? (liq ? ms(liq.at) : c.endMs) - c.startMs : null,
    flatFrom: c.flat ? (liq ? "liquidation_result" : "closeout_result") : null,
    worstNoStop: worst ? { symbol: worst.symbol, ms: worst.noStopMs, atLeast: worst.stillHeld } : null,
    totalNoStopMs: measured.reduce((s, p) => s + p.noStopMs, 0),
    noStopUnknown: positions.filter((p) => p.noStopMs === null).map((p) => p.symbol),
    leftovers: positions.filter((p) => p.marketQty > 0).map((p) => ({ symbol: p.symbol, qty: p.marketQty })),
    stillHeld,
    // Nothing held: nothing sold, nothing left, and the account flat. A close-out that sold nothing and is not flat is never this.
    nothingHeld: positions.length === 0 && c.flat,
    marketSales: { positions: positions.filter((p) => p.marketQty > 0).length, qty: positions.reduce((s, p) => s + p.marketQty, 0) },
    belowStop: { qty: positions.reduce((s, p) => s + p.belowQty, 0), usd: positions.reduce((s, p) => s + p.belowUsd, 0) },
  };
}

// A session's result: what was sold less what was bought, in paper dollars, for the fills after `fromMs` and up to `toMs`. It is a true
// result only when every share bought was sold in the session: `unbalanced` names the symbols where that is not so.
export function sessionResult(orders, fromMs, toMs) {
  const mine = orders.filter((o) => filled(o) && fillMs(o) > fromMs && fillMs(o) <= toMs);
  const net = new Map();
  let usd = 0;
  for (const o of mine) {
    const q = num(o.filled_qty);
    const sign = o.side === "sell" ? 1 : -1;
    usd += sign * q * num(o.filled_avg_price);
    net.set(o.symbol, (net.get(o.symbol) ?? 0) - sign * q);
  }
  return { usd, entries: mine.filter((o) => o.side === "buy").length, boughtUsd: mine.filter((o) => o.side === "buy").reduce((s, o) => s + num(o.filled_qty) * num(o.filled_avg_price), 0), unbalanced: [...net].filter(([, q]) => Math.abs(q) > 1e-6).map(([s]) => s).sort() };
}

// One day: { date, openAt, closeAt, closeouts: closeout_result rows, liquidations: liquidation_result rows, file: the order file or null }.
export function measureDay(d) {
  const groups = groupCloseouts(d.closeouts ?? []);
  if (groups.length === 0) return { date: d.date, ready: false, why: "no close-out stored yet" };
  if (!d.file) return { date: d.date, ready: false, why: "no order file for the day" };
  const last = groups[groups.length - 1];
  if (d.file.nested) return { date: d.date, ready: false, why: "the order file is nested; read it again with `flat`" };
  if (!d.file.complete) return { date: d.date, ready: false, why: "the order file is not complete" };
  if (ms(d.file.from) > ms(d.openAt) || ms(d.file.to) < last.endMs) return { date: d.date, ready: false, why: "the order file does not cover the open to the last close-out" };
  let from = ms(d.openAt) - 1;
  const closeouts = groups.map((g) => {
    const m = measureCloseout(g, d.file.orders, d.liquidations ?? []);
    const to = g.endMs + END_SLACK_MS;
    const result = sessionResult(d.file.orders, from, to);
    from = to;
    // The regular close-out's minutes before the close, from its own stored due time: 30 on a 2:30 day, 15 on a 2:45 day.
    const minutesBeforeClose = g.path === "close-out" && g.fromDue ? Math.round((ms(d.closeAt) - g.startMs) / 60_000) : null;
    return { ...m, result, minutesBeforeClose };
  });
  return { date: d.date, ready: true, regular: closeouts.some((c) => c.minutesBeforeClose !== null), closeouts };
}

// The regular close-outs, 2:30 days (30 minutes before the close) against 2:45 days (15). A close-out with nothing to sell is counted but
// gives no times.
export function compareGroups(days) {
  const side = (minutes) => {
    const all = days.filter((d) => d.ready).flatMap((d) => d.closeouts.filter((c) => c.minutesBeforeClose === minutes).map((c) => ({ date: d.date, ...c })));
    const held = all.filter((c) => c.measured && !c.nothingHeld);
    const range = (vals) => {
      const v = vals.filter((x) => x !== null).sort((a, b) => a - b);
      if (v.length === 0) return null;
      const mid = v.length >> 1;
      return { n: v.length, lowest: v[0], median: v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2, highest: v[v.length - 1] };
    };
    return {
      days: all.map((c) => c.date),
      nothingHeld: all.filter((c) => c.measured && c.nothingHeld).map((c) => c.date),
      notFlat: all.filter((c) => !c.flat).map((c) => c.date),
      worstIsAtLeast: held.some((c) => c.worstNoStop?.atLeast),
      noStopUnknown: held.filter((c) => c.noStopUnknown.length > 0).map((c) => c.date),
      positions: range(held.map((c) => c.positions.length)),
      lastSaleMs: range(held.map((c) => c.lastSaleMs)),
      flatMs: range(held.map((c) => c.flatMs)),
      worstNoStopMs: range(held.map((c) => c.worstNoStop?.ms ?? null)),
      leftovers: held.reduce((s, c) => s + c.leftovers.length, 0),
      stillHeld: held.reduce((s, c) => s + c.stillHeld.length, 0),
      marketSales: held.reduce((s, c) => s + c.marketSales.positions, 0),
      belowStop: { qty: held.reduce((s, c) => s + c.belowStop.qty, 0), usd: held.reduce((s, c) => s + c.belowStop.usd, 0) },
      // A session with no entries has no result to compare.
      resultUsd: range(all.map((c) => (c.result.unbalanced.length || c.result.entries === 0 ? null : c.result.usd))),
    };
  };
  return { at230: side(30), at245: side(15) };
}
