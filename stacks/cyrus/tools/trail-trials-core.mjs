// The working parts of tools/trail-trials.mjs: the trials, the pacing, the clean-up, the guards' rules and the verdicts. Everything that
// reaches outside (Alpaca, the database, the clock, the record file) is handed in, so the tests run every path against a fake broker with no
// network. The rules for pass, fail and not settled are written in trail-trials.mjs's header and are exactly `judgeRow` and `overall` below.
// Paper only. Research input for a human decision, never an instruction to act.
import { AlpacaTrading, parseOrder } from "../src/alpaca-trading.ts";
import { assertPaperHost, DATA_BASE_URL, PAPER_TRADING_BASE_URL } from "../src/config.ts";
import { pairBroken } from "../src/exit-pair.ts";
import { middayFlat } from "../src/midday.ts";
import { bareRemainder } from "../src/risk.ts";

// ---- fixed numbers ----
export const MAX_PER_MINUTE = 60; // Alpaca trading requests in any 60 s, the guards and clean-ups included
export const BODY_PER_MINUTE = 48; // a trial's own steps stop here, so a clean-up always has 12 requests of room
export const MIN_REMAINING = 100; // Alpaca's remaining under this stops the run
export const MAX_RUN_MS = 15 * 60_000;
export const CUTOFF = { hour: 11, minute: 13 }; // Central: no trial starts from here on
export const REQUEST_TIMEOUT_MS = 5_000;
export const CLEANUP_MS = 15_000; // the clean-up's share of each trial's limit (a clean-up may run over; it is never cut short by time)
export const CLEANUP_ROUNDS = 4;
export const CLEANUP_SALES = 3;
export const MIN_PRICE = 10;
export const MAX_PRICE = 500;
// Whole-trial limits (guards, buy, steps and clean-up), in ms.
export const LIMIT_MS = { K1: 85_000, K2: 60_000, K3: 60_000, K4: 75_000, K6: 60_000, K7: 60_000, K8: 60_000, K9: 60_000 };
// The trading requests a trial is expected to need. The wait for that much room comes before the trial, while the account is flat, so pacing does
// not hold a bought share up half way through (it still can, if a trial needs more; nothing then goes over the cap).
export const NEED = { K1: 44, K2: 30, K3: 20, K4: 27, K6: 29, K7: 28, K8: 34, K9: 32 };
export const NEED_REPEAT = { K1: 33, K4: 20, K8: 26 }; // a repeat reads less
export const needOf = (kind, run) => (run > 1 ? (NEED_REPEAT[kind] ?? NEED[kind]) : NEED[kind]);
// The plan, in priority order. The guaranteed slots (one each of K1, K2, K4; three of K8) are reserved time; the others run only if the time
// left covers them and every guaranteed slot not run yet.
export const PLAN = [
  { kind: "K1", guaranteed: true },
  { kind: "K1", guaranteed: false },
  { kind: "K2", guaranteed: true },
  { kind: "K2", guaranteed: false },
  { kind: "K3", guaranteed: false },
  { kind: "K4", guaranteed: true },
  { kind: "K6", guaranteed: false },
  { kind: "K7", guaranteed: false },
  { kind: "K8", guaranteed: true },
  { kind: "K8", guaranteed: true },
  { kind: "K8", guaranteed: true },
  { kind: "K9", guaranteed: false },
];
export const EXTRA_CAP = { K1: 2, K2: 2, K4: 8, K8: 2, K7: 1 };
export const EXTRA_MOST = 10;
export const GUARANTEED_MIN_MS = 30_000; // a guaranteed slot may start with this much left (its steps are still cut at the run's limit)
export const KEY_STEPS = ["K1", "K2", "K4"];

const EPS = 1e-9;
export const FINAL = new Set(["filled", "canceled", "expired", "rejected", "replaced", "done_for_day"]);
const IN_FORCE = new Set(["new", "accepted", "held", "partially_filled", "filled"]);
const LIVE = new Set(["new", "accepted", "held", "pending_new", "partially_filled", "pending_replace", "pending_cancel", "accepted_for_bidding", "calculated"]);
const floorCents = (x) => Math.floor(x * 100 + 1e-9) / 100;
const ceilCents = (x) => Math.ceil(x * 100 - 1e-9) / 100;
const money = (x) => floorCents(x).toFixed(2);
const iso = (t) => new Date(t).toISOString();
const when = (s) => (s ? Date.parse(s) : NaN);

// Paper trading host only, /v2/ paths only; market data from the one data host. Anything else throws before a request exists.
export function requestUrl(host, path) {
  if (!path.startsWith("/v2/")) throw new Error("refusing a path outside /v2/");
  const url = new URL((host === "data" ? DATA_BASE_URL : PAPER_TRADING_BASE_URL) + path);
  if (host === "data") {
    if (url.protocol !== "https:" || url.hostname !== "data.alpaca.markets" || url.port !== "") throw new Error("refusing a data address that is not Alpaca's");
  } else assertPaperHost(url.toString());
  return url;
}

// ---- order bodies, the same as the worker's client sends (pinned by a test) ----
export function entryBody({ symbol, qty, stopPrice, takeProfitPrice, clientOrderId }) {
  return {
    symbol,
    qty: String(qty),
    side: "buy",
    type: "market",
    time_in_force: "day",
    order_class: takeProfitPrice !== undefined ? "bracket" : "oto",
    stop_loss: { stop_price: money(stopPrice) },
    client_order_id: clientOrderId,
    ...(takeProfitPrice !== undefined ? { take_profit: { limit_price: ceilCents(takeProfitPrice).toFixed(2) } } : {}),
  };
}
const plainBuyBody = (symbol, qty, clientOrderId) => ({ symbol, qty: String(qty), side: "buy", type: "market", time_in_force: "day", client_order_id: clientOrderId });
export const sellBody = (symbol, qty, clientOrderId) => ({ symbol, qty: String(qty), side: "sell", type: "market", time_in_force: "day", client_order_id: clientOrderId });
export function replaceBody({ limitPrice, stopPrice, clientOrderId }) {
  return { ...(limitPrice !== undefined ? { limit_price: money(limitPrice) } : {}), ...(stopPrice !== undefined ? { stop_price: money(stopPrice) } : {}), ...(clientOrderId !== undefined ? { client_order_id: clientOrderId } : {}) };
}
export const testId = (date, kind, symbol, stamp) => `ptest-${date.replaceAll("-", "")}-${kind}-${symbol}-${stamp.toString(36)}`;
export const raiseId = (date, symbol, stamp) => `cyrus-t-${date.replaceAll("-", "")}-${symbol}-${stamp.toString(36)}`;

// ---- guards (rules only; the reads are handed in) ----
// `facts`: { nyDate, central: {hour, minute}, day: {is_trading_day, phases} | null, stop: {on, reason} | null, clockOpen, positions, open }.
export function guardProblems(facts, date) {
  const out = [];
  if (facts.nyDate !== date) out.push(`today is ${facts.nyDate}, not ${date}`);
  if (facts.central.hour * 60 + facts.central.minute >= CUTOFF.hour * 60 + CUTOFF.minute) out.push("it is 11:13 AM Central or later");
  if (!facts.day?.is_trading_day) out.push("not a trading day by the day record");
  else if (!middayFlat({ phases: facts.day.phases ?? {} })) out.push("the mid-day close-out has not finished flat");
  // Michael's own stop or flatten only, by the exact words the worker's commands store; the daily loss stop and anything else is refused.
  if (!facts.stop?.on) out.push("the stop flag is not on");
  else if (!["owner command (stop)", "owner command (flatten)"].includes(facts.stop.reason)) out.push("the stop flag is not Michael's own stop or flatten");
  if (facts.clockOpen !== true) out.push("Alpaca's clock does not say open");
  if (!Array.isArray(facts.positions)) out.push("Alpaca's positions could not be read");
  else if (facts.positions.length !== 0) out.push(`Alpaca is not flat (${facts.positions.length} position(s))`);
  if (!Array.isArray(facts.open)) out.push("Alpaca's open orders could not be read");
  else if (facts.open.length !== 0) out.push(`Alpaca has ${facts.open.length} open order(s)`);
  return out;
}
// The names the stack entered today, priced MIN_PRICE to MAX_PRICE by the stored entry. `traded`: rows { symbol, n, px }.
export const acceptedSymbols = (traded) => (traded ?? []).filter((r) => /^[A-Z]{1,5}$/.test(r.symbol) && Number(r.px) >= MIN_PRICE && Number(r.px) <= MAX_PRICE).map((r) => r.symbol);
// Ranked by the number of trades today on the feed, among names with a live two-sided quote and a narrow spread.
export function rankSymbols(accepted, snapshots, nowMs) {
  const out = [];
  for (const s of accepted) {
    const x = snapshots?.[s];
    const bid = Number(x?.latestQuote?.bp);
    const ask = Number(x?.latestQuote?.ap);
    const trade = Number(x?.latestTrade?.p);
    if (!(bid > 0 && ask >= bid && trade >= MIN_PRICE && trade <= MAX_PRICE)) continue;
    if (!(nowMs - when(x.latestTrade.t) <= 60_000 && nowMs - when(x.latestQuote.t) <= 60_000)) continue;
    if (ask - bid > Math.max(0.02, trade * 0.0015) + EPS) continue;
    out.push({ symbol: s, n: Number(x?.dailyBar?.n ?? 0) });
  }
  return out.sort((a, b) => b.n - a.n).map((r) => r.symbol);
}
// One usable price now: a trade at most 10 s old, with the bid when the bid agrees with it (within 0.3 percent); without one, the bid of a fresh
// narrow quote. Null when neither is fresh (then nothing is sent).
export function usablePrice(snap, nowMs) {
  const bid = Number(snap?.latestQuote?.bp);
  const ask = Number(snap?.latestQuote?.ap);
  const trade = Number(snap?.latestTrade?.p);
  const quoteAgeMs = nowMs - when(snap?.latestQuote?.t);
  const tradeAgeMs = nowMs - when(snap?.latestTrade?.t);
  const quoteOk = bid > 0 && ask >= bid && quoteAgeMs <= 10_000;
  const tradeOk = trade > 0 && tradeAgeMs <= 10_000;
  const near = quoteOk && tradeOk && Math.abs(bid - trade) <= trade * 0.003;
  const narrow = quoteOk && ask - bid <= Math.max(0.02, bid * 0.002) + EPS;
  const base = tradeOk ? (near ? bid : trade) : narrow ? bid : null;
  if (base === null || !(base >= MIN_PRICE && base <= MAX_PRICE)) return null;
  return { base, from: tradeOk ? (near ? "bid" : "trade") : "bid (no fresh trade)", bid: quoteOk ? bid : null, ask: quoteOk && ask > base && ask - base <= base * 0.003 ? ask : floorCents(base + 0.01), trade: tradeOk ? trade : null, quoteAgeMs, tradeAgeMs };
}

// ---- what a read shows of the stop leg ----
const pick = (o) =>
  o && typeof o === "object"
    ? { id: o.id, client_order_id: o.client_order_id, side: o.side, type: o.type, order_class: o.order_class, status: o.status, qty: o.qty, filled_qty: o.filled_qty, filled_avg_price: o.filled_avg_price, limit_price: o.limit_price, stop_price: o.stop_price, replaces: o.replaces ?? null, replaced_by: o.replaced_by ?? null, submitted_at: o.submitted_at ?? null, replaced_at: o.replaced_at ?? null, filled_at: o.filled_at ?? null, canceled_at: o.canceled_at ?? null, updated_at: o.updated_at ?? null }
    : null;
const walk = (o) => [o, ...(o?.legs ?? []).flatMap(walk)];
const isStop = (o) => /^stop/.test(String(o?.type ?? "")) && o?.side === "sell";
const isLimit = (o) => o?.type === "limit" && o?.side === "sell";
// `orders`: the read's orders (a list, or one order). The label says which stop the read shows: "new" (the raised one, in force), "old live",
// "new, not in force", "old replaced only" (the reading today's checks would take for a missing stop), "other" or "absent".
export function stopView(orders, { symbol, entryId, oldId, newId }) {
  const all = [...new Map((Array.isArray(orders) ? orders : [orders]).filter(Boolean).flatMap(walk).filter((o) => o?.symbol === symbol).map((o) => [o.id, o])).values()];
  const stops = all.filter(isStop);
  const isNew = (o) => newId !== null && newId !== undefined && o.id === newId;
  const label = stops.some((o) => isNew(o) && IN_FORCE.has(o.status))
    ? "new"
    : stops.some((o) => o.id === oldId && LIVE.has(o.status))
      ? "old live"
      : stops.some(isNew)
        ? "new, not in force"
        : stops.some((o) => o.id === oldId)
          ? "old replaced only"
          : stops.length
            ? "other"
            : "absent";
  return { label, parentListed: all.some((o) => o.id === entryId), stops: stops.map((o) => ({ which: isNew(o) ? "new" : o.id === oldId ? "old" : "other", id: o.id, status: o.status, stopPrice: o.stop_price })) };
}
// Whether today's worker code would read this entry (or pair) as having lost its stop. Null when the read does not show the entry.
export function workerMisreads(orders, entryId, pair) {
  const o = (Array.isArray(orders) ? orders : [orders]).filter(Boolean).find((x) => x.id === entryId);
  if (!o) return null;
  const p = parseOrder(o);
  return pair ? pairBroken(p) : bareRemainder(p) !== null;
}

// ---- verdicts: pure, from one recorded row (see the header of trail-trials.mjs for the rules in words) ----
const verdict = (checks) => {
  const v = Object.values(checks);
  return v.some((x) => x === false) ? "fail" : v.length > 0 && v.every((x) => x === true) ? "pass" : "not settled";
};
const accepted = (r) => (!r ? null : r.ok ? true : r.refused ? false : null);
const linkOf = (r) => {
  if (!r?.ok) return true; // judged by the other checks
  if (r.replaces !== r.oldId || !r.newId || r.newId === r.oldId) return false;
  const o = r.oldAfter;
  if (!o) return null;
  if (o.replaced_by !== null && o.replaced_by !== undefined && o.replaced_by !== r.newId) return false;
  return o.status === "replaced" ? true : LIVE.has(o.status) ? null : false;
};
const allLinked = (raises) => {
  if (!raises.some((r) => r.ok)) return null;
  const v = raises.map(linkOf);
  return v.includes(false) ? false : v.includes(null) ? null : true;
};
const inForce = (r) => (!r?.ok ? null : r.seenInForce ? true : r.newAtEnd && ["rejected", "expired"].includes(r.newAtEnd.status) ? false : null);
const cleared = (f) => (!f || typeof f.openLeft !== "number" || typeof f.held !== "number" ? null : f.openLeft === 0 && f.held === 0);
const ENDED_BADLY = ["rejected", "expired", "canceled"];
const entryOk = (e) => (e?.ok ? true : e?.refused && [400, 422].includes(e.http) ? false : null);
export function judgeRow(row) {
  const raises = row.raises ?? [];
  const f = row.final ?? null;
  const c = {};
  const full = (o) => Boolean(o && o.status === "filled" && Number(o.filled_qty) === row.qty);
  const ours = row.cancelsSentBeforeFinal !== 0; // this tool had sent a cancel: whatever ended was not shown to be Alpaca's doing
  const moveChecks = () => {
    c.moveAccepted = accepted((row.moves ?? [])[0]);
    if (full(f?.tp)) {
      c.moveFilled = true;
      c.raisedStopCancelledByAlpaca = !f.stop || ours ? null : f.stop.status === "canceled";
      c.nothingLeft = cleared(f);
    } else c.moveFilled = f?.tp && !ours && ENDED_BADLY.includes(f.tp.status) && f.stop?.status !== "filled" ? false : null;
  };
  switch (row.trial) {
    case "K1": {
      c.firstRaiseAccepted = accepted(raises[0]);
      c.idsLinked = allLinked(raises);
      c.firstRaiseInForce = inForce(raises[0]);
      const t = raises.slice(1).filter((r) => !r.alreadySelling);
      c.secondRaiseAccepted = t.some((r) => r.ok) ? true : t.some((r) => r.refused && !r.nearPrice) ? false : null;
      if (full(f?.stop) && raises.some((r) => r.ok && r.newId === f.stop.id)) {
        c.raisedStopSold = true;
        c.takeProfitCancelledByAlpaca = !f.tp || ours ? null : f.tp.status === "canceled";
        c.nothingLeft = cleared(f);
      } else c.raisedStopSold = f?.stop && !ours && ENDED_BADLY.includes(f.stop.status) && f.tp?.status !== "filled" && Number(f.held) > 0 ? false : null;
      break;
    }
    case "K2":
    case "K3":
    case "K6":
    case "K9": {
      if (row.trial === "K6") c.entryAcceptedAt20Percent = entryOk(row.entry);
      if (row.trial === "K9") c.pairAccepted = accepted(row.pair);
      c.raiseAccepted = accepted(raises[0]);
      c.idsLinked = allLinked(raises);
      if (row.trial !== "K3") c.raiseInForce = inForce(raises[0]);
      moveChecks();
      break;
    }
    case "K4": {
      c.raiseAccepted = accepted(raises[0]);
      c.raiseInForce = inForce(raises[0]);
      const p = judgePartial(row);
      c.partialSeen = p.partial ? true : null;
      c.raisedStopCancelledAtPartial = p.stop;
      break;
    }
    case "K7": {
      const k = row.k7;
      if (!k || k.raise?.unclear || k.cancel?.unclear || typeof k.liveStops !== "number" || k.soldMeanwhile) c.outcome = null;
      else c.outcome = k.liveStops === (k.cancel?.ok ? 0 : 1); // accepted: no stop may stay live; refused: exactly one must
      break;
    }
    case "K8": {
      c.entryAccepted = entryOk(row.entry);
      c.raiseAccepted = accepted(raises[0]);
      c.idsLinked = allLinked(raises.slice(0, 1));
      c.raiseInForce = inForce(raises[0]);
      break;
    }
    default:
      c.known = null;
  }
  return { verdict: verdict(c), checks: c };
}
// K4: from Alpaca's fill times of the take-profit and the raised stop's cancel time, and from what the reads showed together.
export function judgePartial(row) {
  const k = row.k4;
  if (!k) return { partial: false, stop: null };
  const fills = k.fills ?? [];
  const total = fills.reduce((n, x) => n + x.qty, 0);
  const first = fills[0] ?? null;
  if (!k.polledPartial && !(first && first.qty < row.qty - EPS)) return { partial: false, stop: null };
  const s = k.stopAfter ?? null;
  const cancelledAt = s?.status === "canceled" && row.cancelsSentBeforeFinal === 0 ? when(s.canceled_at) : NaN;
  const firstAt = first ? when(first.at) : when(k.polledPartialAt);
  const lastAt = total >= row.qty - EPS ? when(fills[fills.length - 1].at) : NaN; // NaN: the last fill was not seen
  // One look that showed the stop cancelled while the take-profit was still partly filled.
  const seenTogether = (k.steps ?? []).some((x) => x.stop?.status === "canceled" && x.takeProfit && Number(x.takeProfit.filled) > 0 && Number(x.takeProfit.filled) < row.qty);
  if (Number.isFinite(cancelledAt)) {
    if (seenTogether || (Number.isFinite(lastAt) && cancelledAt < lastAt)) return { partial: true, stop: true };
    return { partial: true, stop: Number.isFinite(lastAt) && lastAt - firstAt >= 5_000 ? false : null };
  }
  if (s && ["filled", "rejected", "expired"].includes(s.status)) return { partial: true, stop: false };
  const stillPartly = (k.steps ?? []).filter((x) => x.stop && LIVE.has(x.stop.status) && x.takeProfit && Number(x.takeProfit.filled) > 0 && Number(x.takeProfit.filled) < row.qty);
  const lastPartly = stillPartly.length ? when(stillPartly[stillPartly.length - 1].at) : NaN;
  return { partial: true, stop: lastPartly - firstAt >= 5_000 ? false : null };
}
// The K8 side question: did a raised stop-only stop trigger and sell?
export function judgeK8Trigger(row) {
  const t = (row.raises ?? []).slice(1).filter((r) => !r.alreadySelling);
  if (t.length === 0) return "not settled";
  const c = { secondRaise: t.some((r) => r.ok) ? true : t.some((r) => r.refused && !r.nearPrice) ? false : null };
  const s = row.final?.stop;
  if (s?.status === "filled" && (row.raises ?? []).some((r) => r.ok && r.newId === s.id)) {
    c.sold = true;
    c.nothingLeft = cleared(row.final);
  } else c.sold = null;
  return verdict(c);
}
export function judgeK5(row) {
  const r = (row.raises ?? [])[0];
  if (!r?.ok || !r.lookup) return "not settled";
  return verdict({ kept: r.clientIdKept, found: r.lookup.found === null ? null : r.lookup.found && r.lookup.id === r.newId });
}
// Over every recorded trial row.
export function overall(rows) {
  const trials = rows.filter((r) => r.event === "trial");
  const of = (k) => trials.filter((r) => r.trial === k);
  const step = (list, need, symbols = 0) => {
    const v = list.map((r) => ({ v: judgeRow(r).verdict, s: r.symbol }));
    const passes = v.filter((x) => x.v === "pass");
    const enough = passes.length >= need && new Set(passes.map((x) => x.s)).size >= symbols;
    return { verdict: v.some((x) => x.v === "fail") ? "fail" : enough ? "pass" : "not settled", passes: passes.length, runs: v.length, need };
  };
  const side = (v, need) => ({ verdict: v.includes("fail") ? "fail" : v.filter((x) => x === "pass").length >= need ? "pass" : "not settled", passes: v.filter((x) => x === "pass").length, runs: v.length, need });
  const out = {
    K1: step(of("K1"), 2, 2),
    K2: step(of("K2"), 2, 2),
    K3: step(of("K3"), 1),
    K4: step(of("K4"), 1),
    K5: side([...of("K1"), ...of("K2")].map(judgeK5), 2),
    K6: step(of("K6"), 1),
    K7: step(of("K7"), 1),
    K8: step(of("K8"), 3),
    "K8 trigger": side(of("K8").map(judgeK8Trigger), 1),
    K9: step(of("K9"), 1),
  };
  const bad = trials.some((r) => r.cleanup?.flat !== true || r.surprise);
  out.cleanups = { verdict: bad ? "fail" : trials.length ? "pass" : "not settled", passes: trials.filter((r) => r.cleanup?.flat === true && !r.surprise).length, runs: trials.length, need: trials.length };
  const keys = [...KEY_STEPS, "cleanups"].map((k) => out[k].verdict);
  // "pass" only when K1, K2, K4 and every clean-up pass. One "not settled" is never a pass.
  out.keySteps = { verdict: keys.includes("fail") ? "fail" : keys.every((v) => v === "pass") ? "pass" : "not settled" };
  return out;
}
// What the reads after each raise showed, for the trail's design (reported, never part of a verdict).
export function readSummary(rows) {
  const out = { raisesWatched: 0, oldReplacedOnly: 0, oldLive: 0, absentWhereShownBefore: 0, todaysChecksWouldMisread: 0, unread: 0, lastOddReadMs: null };
  for (const row of rows.filter((r) => r.event === "trial"))
    for (const r of row.raises ?? []) {
      if (!r.looks?.length || !r.ok) continue;
      out.raisesWatched++;
      for (const l of r.looks)
        for (const s of ["byId", "open", "all"]) {
          const v = l[s];
          if (!v) {
            out.unread++;
            continue;
          }
          const odd = [];
          if (v.label === "old replaced only") odd.push("oldReplacedOnly");
          if (v.label === "old live") odd.push("oldLive");
          if (v.label === "absent" && r.baseline?.[s] && r.baseline[s].label !== "absent") odd.push("absentWhereShownBefore");
          if (v.misread === true) odd.push("todaysChecksWouldMisread");
          for (const k of odd) out[k]++;
          if (odd.length) out.lastOddReadMs = Math.max(out.lastOddReadMs ?? 0, l.msAfterAnswer);
        }
    }
  return out;
}

// ---- which trial next (pure) ----
// `pending`: the plan's slots not run yet. `leftMs`: time left of the run. Returns the slot to run, or null when nothing fits.
export function nextSlot(pending, leftMs) {
  for (const s of pending) {
    const reserved = pending.filter((x) => x.guaranteed && x !== s).reduce((n, x) => n + LIMIT_MS[x.kind], 0);
    if (s.guaranteed ? leftMs >= GUARANTEED_MIN_MS : leftMs >= LIMIT_MS[s.kind] + reserved) return s;
  }
  return null;
}
// After the plan: repeats of what is not settled, most important first.
export function extraKind(rows, extras, leftMs) {
  if (Object.values(extras).reduce((a, b) => a + b, 0) >= EXTRA_MOST) return null;
  const o = overall(rows);
  const want = [...["K1", "K2", "K8", "K4"].filter((k) => o[k].verdict === "not settled"), "K7"];
  return want.find((k) => (extras[k] ?? 0) < EXTRA_CAP[k] && leftMs >= LIMIT_MS[k]) ?? null;
}

class TrialEnd extends Error {}

// ---- the runner ----
// d: { http, clock: {now, sleep}, readDb, facts: {nyDate(nowMs), central(nowMs)}, record, say, scrub, date, maxMs, chosen }.
// http({ host, method, path, body, timeoutMs }) answers { status, json, remaining } or throws (no answer).
export class TrailRunner {
  constructor(d) {
    this.d = d;
    this.total = 0; // trading requests sent in the whole run
    this.sent = []; // when each trading request was sent, for the last 60 s
    this.used = new Map(); // sends per order: POST and PATCH once, DELETE at most twice
    this.refusedPatch = new Map(); // order path: the prices of a replace Alpaca refused
    this.stopReason = null;
    this.firstBuyAt = null;
    this.lowestRemaining = null;
    this.rows = [];
    this.symbols = [];
    this.ctx = null;
    this.n = 0;
  }
  now() {
    return this.d.clock.now();
  }
  // Used in client ids: never the same twice in one run.
  stamp() {
    this.n++;
    return this.now() * 100 + (this.n % 100);
  }
  leftMs() {
    return this.firstBuyAt === null ? this.d.maxMs : this.firstBuyAt + this.d.maxMs - this.now();
  }
  stop(why) {
    this.stopReason ??= why;
  }
  // ---- requests ----
  async pace(cap, need = 1) {
    // Bounded: each turn waits exactly until enough of the oldest requests leave the 60 s window.
    for (let i = 0; i < 50; i++) {
      const t = this.now();
      while (this.sent.length && t - this.sent[0] > 60_000) this.sent.shift();
      const over = this.sent.length + need - cap;
      if (over <= 0) return;
      await this.d.clock.sleep(Math.max(5, this.sent[Math.min(over, this.sent.length) - 1] + 60_001 - t));
    }
    throw new Error("request pacing did not clear");
  }
  checkGo(ctx) {
    const why = this.stopReason ?? (this.leftMs() <= 0 ? "the run's time limit" : this.now() >= ctx.deadline ? "the trial's time limit" : null);
    if (why) throw new TrialEnd(why);
  }
  // Every trading request goes through here, once: nothing is retried. With `ctx` (a trial's own step) it is refused once the trial or the run is over.
  // Answers { status, json, ok, refused, unclear, error, sentAt, ms }; an HTTP answer never throws.
  async req(method, path, body = null, o = {}) {
    const ctx = o.ctx ?? null;
    if (ctx) this.checkGo(ctx);
    await this.pace(ctx ? BODY_PER_MINUTE : MAX_PER_MINUTE);
    if (ctx) this.checkGo(ctx);
    const key = method === "POST" ? `POST ${body?.client_order_id}` : method === "GET" ? null : `${method} ${path}`;
    if (key) {
      const n = this.used.get(key) ?? 0;
      // A second replace of one order only with `otherPrice`, after Alpaca definitely refused the first (the trigger raise's one further try, K1 and K8).
      const again = method === "DELETE" || (method === "PATCH" && o.otherPrice && this.refusedPatch.get(path) !== undefined && this.refusedPatch.get(path) !== JSON.stringify([body?.stop_price, body?.limit_price]));
      if (n >= (again ? 2 : 1)) throw new Error(`refusing to send ${method} again for the same order`);
      this.used.set(key, n + 1);
    }
    if (o.firstBuy && this.firstBuyAt === null) this.firstBuyAt = this.now();
    const sentAt = this.now();
    this.sent.push(sentAt);
    this.total++;
    let out;
    try {
      const r = await this.d.http({ host: "trade", method, path, body, timeoutMs: REQUEST_TIMEOUT_MS });
      const ok = r.status >= 200 && r.status < 300;
      const refused = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429;
      out = { status: r.status, json: r.json, ok, refused, unclear: !ok && !refused, error: ok ? null : this.d.scrub(JSON.stringify(r.json ?? null)).slice(0, 300), sentAt, ms: this.now() - sentAt, remaining: r.remaining ?? null };
      if (typeof r.remaining === "number" && Number.isFinite(r.remaining)) {
        this.lowestRemaining = Math.min(this.lowestRemaining ?? Infinity, r.remaining);
        if (r.remaining < MIN_REMAINING) this.stop(`Alpaca's remaining requests fell to ${r.remaining}`);
      }
      if (method === "PATCH" && refused) this.refusedPatch.set(path, JSON.stringify([body?.stop_price, body?.limit_price]));
      if (r.status === 429) this.stop("Alpaca answered 429 (rate limit)");
    } catch (err) {
      out = { status: 0, json: null, ok: false, refused: false, unclear: true, error: this.d.scrub(err?.message ?? "no answer").slice(0, 200), sentAt, ms: this.now() - sentAt, remaining: null };
    }
    if (method !== "GET" && this.ctx) this.ctx.row.sends.push({ method, path: path.slice(0, 60), clientOrderId: body?.client_order_id ?? null, sentAt: iso(sentAt), answeredAt: iso(sentAt + out.ms), ms: out.ms, http: out.status, error: out.error, remaining: out.remaining });
    return out;
  }
  async data(path) {
    try {
      const r = await this.d.http({ host: "data", method: "GET", path, body: null, timeoutMs: 3_000 });
      // The snapshots come keyed by symbol, or under `snapshots` (the worker's client reads both).
      return r.status === 200 ? (r.json?.snapshots ?? r.json) : null;
    } catch {
      return null;
    }
  }
  async price(symbol) {
    const s = await this.data(`/v2/stocks/snapshots?symbols=${symbol}&feed=iex`);
    return s ? usablePrice(s[symbol], this.now()) : null;
  }
  async mustPrice(ctx) {
    this.checkGo(ctx);
    const p = await this.price(ctx.symbol);
    if (!p) throw new TrialEnd("no fresh price");
    return p;
  }
  // Waits until `check` answers something truthy: at most `limitMs`, gaps growing from `firstMs` (doubling, at most 2 s).
  async until(check, limitMs, firstMs, ctx = null) {
    const t0 = this.now();
    let gap = firstMs;
    for (;;) {
      if (ctx) this.checkGo(ctx);
      const v = await check();
      if (v) return v;
      const left = limitMs - (this.now() - t0);
      if (left <= 0) return null;
      await this.d.clock.sleep(Math.min(gap, left));
      gap = Math.min(gap * 2, 2_000);
    }
  }
  // Room for a burst, so pacing never falls inside a timed step.
  async room(ctx, n) {
    this.checkGo(ctx);
    await this.pace(BODY_PER_MINUTE, n);
    this.checkGo(ctx);
  }
  // ---- guards ----
  // The account's positions and open orders; a list can lag just after a clean-up (measured 2026-11-18), so up to `looks` looks, 0.5, 1, 2 and 2 s apart.
  async account(looks) {
    let a = { positions: null, open: null };
    for (let i = 0; i < looks; i++) {
      if (i) await this.d.clock.sleep(Math.min(2_000, 250 * 2 ** i));
      const p = await this.req("GET", "/v2/positions");
      const o = await this.req("GET", "/v2/orders?status=open&limit=500&nested=true");
      a = { positions: p.ok && Array.isArray(p.json) ? p.json : null, open: o.ok && Array.isArray(o.json) ? o.json : null };
      if (a.positions?.length === 0 && a.open?.length === 0) return { ...a, flat: true, looks: i + 1 };
    }
    return { ...a, flat: false, looks };
  }
  async guards() {
    const facts = { nyDate: null, central: null, day: null, stop: null, clockOpen: null, positions: null, open: null };
    let db;
    try {
      db = await this.d.readDb();
    } catch (err) {
      return { problems: [`the database could not be read: ${this.d.scrub(err?.message ?? "").slice(0, 160)}`], accepted: [] };
    }
    facts.day = db.day;
    facts.stop = db.stop;
    const c = await this.req("GET", "/v2/clock");
    facts.clockOpen = c.ok ? c.json?.is_open === true : null;
    const a = await this.account(4);
    facts.positions = a.positions;
    facts.open = a.open;
    facts.nyDate = this.d.facts.nyDate(this.now());
    facts.central = this.d.facts.central(this.now());
    const problems = guardProblems(facts, this.d.date);
    const names = acceptedSymbols(db.traded);
    if (this.d.chosen) {
      const bad = this.d.chosen.filter((x) => !names.includes(x));
      if (bad.length) problems.push(`not entered by the stack today at ${MIN_PRICE} to ${MAX_PRICE} dollars: ${bad.join(", ")}`);
    } else if (names.length < 2) problems.push("fewer than 2 symbols entered by the stack today in the price range");
    if (this.stopReason) problems.push(this.stopReason);
    return { problems, accepted: this.d.chosen ?? names };
  }
  async rank(names) {
    const s = await this.data(`/v2/stocks/snapshots?symbols=${names.slice(0, 40).join(",")}&feed=iex`);
    const ranked = rankSymbols(names.slice(0, 40), s, this.now());
    // Chosen names keep their order; each still needs a fresh price at its own trial.
    return this.d.chosen ? [...this.d.chosen] : ranked.slice(0, 8);
  }
  // ---- order records ----
  track(ctx, o) {
    if (!o || typeof o !== "object" || !o.id) return;
    for (const x of walk(o)) if (x?.id) ctx.known.set(x.id, pick(x));
  }
  async get(ctx, id) {
    const r = await this.req("GET", `/v2/orders/${id}?nested=true`, null, { ctx });
    if (!r.ok || !r.json?.id) return null;
    this.track(ctx, r.json);
    return r.json;
  }
  // The order, or the one that replaced it (at most 5 steps). Null when nothing could be read.
  async chase(ctx, id) {
    let cur = id;
    let last = null;
    for (let i = 0; i < 5; i++) {
      const o = await this.get(ctx, cur);
      if (!o) return i === 0 ? null : last;
      last = o;
      if (o.status !== "replaced" || !o.replaced_by || o.replaced_by === cur) break;
      cur = o.replaced_by;
    }
    return last;
  }
  async openFor(ctx) {
    const r = await this.req("GET", "/v2/orders?status=open&limit=500&nested=true", null, { ctx });
    return r.ok && Array.isArray(r.json) ? r.json : null;
  }
  async held(ctx, body = true) {
    const r = await this.req("GET", `/v2/positions/${ctx.symbol}`, null, body ? { ctx } : {});
    if (r.status === 404) return { qty: 0, available: 0 };
    const qty = r.ok ? Number(r.json?.qty ?? NaN) : NaN;
    if (!Number.isFinite(qty)) return null;
    const a = r.json?.qty_available === null || r.json?.qty_available === undefined ? NaN : Number(r.json.qty_available);
    return { qty, available: Number.isFinite(a) ? a : null };
  }
  // ---- trial steps ----
  async buy(ctx, body) {
    // The worker, its stop on, cancels any buy that has not filled; an entry that ends that way is "not run" and is never sent again.
    const r = await this.req("POST", "/v2/orders", body, { ctx, firstBuy: true });
    ctx.row.entry = { clientOrderId: body.client_order_id, orderClass: body.order_class ?? "simple", qty: body.qty, stop: body.stop_loss?.stop_price ?? null, takeProfit: body.take_profit?.limit_price ?? null, sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), http: r.status, ok: r.ok, refused: r.refused, error: r.error, id: r.json?.id ?? null };
    if (r.ok && r.json?.id) this.track(ctx, r.json);
    else {
      if (!r.refused) ctx.unclear.add(body.client_order_id);
      throw new TrialEnd(r.refused ? "the entry was refused" : "the entry's answer was unclear");
    }
    ctx.entryId = r.json.id;
    const f = await this.until(
      async () => {
        const o = await this.get(ctx, r.json.id);
        return o && (o.status === "filled" || ENDED_BADLY.includes(o.status)) ? o : null;
      },
      8_000,
      300,
      ctx,
    );
    if (f?.status !== "filled") throw new TrialEnd(f ? `the entry ended ${f.status} (not run)` : "the entry did not fill within 8 s (not run)");
    ctx.row.entry.fillPrice = Number(f.filled_avg_price);
    ctx.row.entry.filledAt = f.filled_at ?? null;
    return f;
  }
  // A bracket (or, without takeProfitPct, a stop-only OTO) bought at market, its exits live.
  async enter(ctx, { qty, takeProfitPct }) {
    const p = await this.mustPrice(ctx);
    ctx.row.priceAtEntry = p;
    const takeProfitPrice = takeProfitPct === undefined ? undefined : ceilCents(p.base * (1 + takeProfitPct));
    const f = await this.buy(ctx, entryBody({ symbol: ctx.symbol, qty, stopPrice: floorCents(p.base * 0.98), takeProfitPrice, clientOrderId: testId(this.d.date, "e", ctx.symbol, this.stamp()) }));
    const legs = (o) => ({ stop: (o?.legs ?? []).find(isStop), tp: (o?.legs ?? []).find(isLimit) });
    const ready = (o) => {
      const l = legs(o);
      return l.stop && IN_FORCE.has(l.stop.status) && (takeProfitPct === undefined || (l.tp && IN_FORCE.has(l.tp.status))) ? o : null;
    };
    const o = ready(f) ?? (await this.until(async () => ready(await this.get(ctx, f.id)), 4_000, 400, ctx));
    if (!o) throw new TrialEnd("the exits did not show live within 4 s");
    const l = legs(o);
    ctx.stopId = l.stop.id;
    ctx.stopPrice = Number(l.stop.stop_price);
    ctx.tpId = l.tp?.id ?? null;
    ctx.tpPrice = l.tp ? Number(l.tp.limit_price) : null;
    ctx.row.legsBefore = o.legs.map(pick);
  }
  // One look at the stop leg three ways: the order by id, the nested open list, the nested all list (as the worker's order sync reads it).
  async look(ctx, ids) {
    const at = this.now();
    const one = await this.get(ctx, ctx.entryId);
    const open = await this.openFor(ctx);
    const r = await this.req("GET", `/v2/orders?status=all&limit=500&nested=true&direction=asc&after=${encodeURIComponent(ctx.listAfter)}`, null, { ctx });
    const all = r.ok && Array.isArray(r.json) ? r.json : null;
    const view = (x) => (x === null ? null : { ...stopView(x, { symbol: ctx.symbol, entryId: ctx.entryId, ...ids }), misread: workerMisreads(x, ctx.entryId, ctx.pair) });
    return { at: iso(at), byId: view(one), open: view(open), all: view(all) };
  }
  // Raises the stop by one replace (never sent again), then, when asked, watches what the reads show.
  async raise(ctx, label, newStop, looks, otherPrice = false) {
    const target = floorCents(newStop);
    const row = { label, oldId: ctx.stopId, oldStop: ctx.stopPrice, newStop: target, clientIdAsked: raiseId(this.d.date, ctx.symbol, this.stamp()) };
    if (!(target >= ctx.stopPrice + 0.01 - EPS)) throw new TrialEnd("the new stop would not be above the old one");
    if (ctx.tpPrice !== null && !(target <= ctx.tpPrice - 0.03 + EPS)) throw new TrialEnd("the new stop would be too close to the take-profit");
    if (looks) {
      await this.room(ctx, 7);
      row.baseline = await this.look(ctx, { oldId: ctx.stopId, newId: null });
    }
    const r = await this.req("PATCH", `/v2/orders/${ctx.stopId}`, replaceBody({ stopPrice: target, clientOrderId: row.clientIdAsked }), { ctx, otherPrice });
    Object.assign(row, { sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), ms: r.ms, http: r.status, ok: r.ok && Boolean(r.json?.id), refused: r.refused, unclear: r.unclear || (r.ok && !r.json?.id), error: r.error });
    ctx.row.raises.push(row);
    if (row.unclear) {
      // Nothing more is sent: one look at what is in force, then the clean-up.
      ctx.unclear.add(row.clientIdAsked);
      row.looks = [{ msAfterAnswer: 0, ...(await this.look(ctx, { oldId: row.oldId, newId: null })) }];
      throw new TrialEnd("a raise's answer was unclear");
    }
    if (!row.ok) return row;
    this.track(ctx, r.json);
    Object.assign(row, { newId: r.json.id, replaces: r.json.replaces ?? null, clientIdGot: r.json.client_order_id ?? null, clientIdKept: r.json.client_order_id === row.clientIdAsked, statusAnswered: r.json.status, seenInForce: false });
    ctx.stopId = r.json.id;
    ctx.stopPrice = target;
    ctx.lastAnsweredAt = this.now();
    if (looks) {
      row.looks = [];
      const at = [...looks];
      for (let i = 0; i < at.length; i++) {
        const wait = ctx.lastAnsweredAt + at[i] - this.now();
        if (wait > 0) await this.d.clock.sleep(wait);
        const l = await this.watchLook(ctx, row);
        // Still not showing the raised stop at the last look: at most two more, 2 s and then 4 s later.
        const odd = [l.byId, l.all].some((v) => v && v.label !== "new");
        if (i === at.length - 1 && odd && at.length < looks.length + 2) at.push(at[i] + (at.length === looks.length ? 2_000 : 4_000));
      }
      row.oldAfter = pick(await this.get(ctx, row.oldId));
    }
    return row;
  }
  async watchLook(ctx, row) {
    const l = { msAfterAnswer: this.now() - ctx.lastAnsweredAt, ...(await this.look(ctx, { oldId: row.oldId, newId: row.newId })) };
    (row.looks ??= []).push(l);
    if ([l.byId, l.all].some((v) => v?.label === "new")) row.seenInForce = true;
    return l;
  }
  // K5: found by the client id asked for; at most 2 looks, 0.5 s apart.
  async lookup(ctx, row) {
    row.lookup = { found: null, id: null };
    for (let i = 0; i < 2; i++) {
      if (i) await this.d.clock.sleep(500);
      const r = await this.req("GET", `/v2/orders:by_client_order_id?client_order_id=${encodeURIComponent(row.clientIdAsked)}`, null, { ctx });
      if (r.ok) row.lookup = { found: true, id: r.json?.id ?? null, status: r.json?.status ?? null };
      else if (r.status === 404) row.lookup = { found: false, id: null };
      if (row.lookup.found) return;
    }
  }
  // A close-out move: the take-profit (or the pair's limit) to the price less 1 cent, as the stack's moved take-profit does; one replace.
  async move(ctx, label, price, limitPrice = floorCents(price.base - 0.01)) {
    if (!(limitPrice >= ctx.stopPrice + 0.02 - EPS)) throw new TrialEnd("the price fell to the stop, so no move was possible");
    if (!(limitPrice < ctx.tpPrice - EPS)) throw new TrialEnd("the price is at the take-profit, so no move was possible");
    const clientOrderId = testId(this.d.date, "m", ctx.symbol, this.stamp());
    const row = { label, oldId: ctx.tpId, oldLimit: ctx.tpPrice, newLimit: limitPrice, price, clientIdAsked: clientOrderId, msAfterRaiseAnswer: ctx.lastAnsweredAt === null ? null : this.now() - ctx.lastAnsweredAt };
    const r = await this.req("PATCH", `/v2/orders/${ctx.tpId}`, replaceBody({ limitPrice, clientOrderId }), { ctx });
    Object.assign(row, { sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), ms: r.ms, http: r.status, ok: r.ok && Boolean(r.json?.id), refused: r.refused, unclear: r.unclear || (r.ok && !r.json?.id), error: r.error });
    ctx.row.moves.push(row);
    if (row.unclear) {
      ctx.unclear.add(clientOrderId);
      throw new TrialEnd("a move's answer was unclear");
    }
    if (!row.ok) return row;
    this.track(ctx, r.json);
    Object.assign(row, { newId: r.json.id, replaces: r.json.replaces ?? null, clientIdKept: r.json.client_order_id === clientOrderId, statusAnswered: r.json.status });
    ctx.tpId = r.json.id;
    ctx.tpPrice = limitPrice;
    return row;
  }
  async fillOf(ctx, row, limitMs) {
    const f = await this.until(
      async () => {
        const o = await this.get(ctx, ctx.tpId);
        return o && FINAL.has(o.status) ? o : null;
      },
      limitMs,
      300,
      ctx,
    );
    if (f?.status === "filled") Object.assign(row, { filledAt: f.filled_at ?? null, fillPrice: Number(f.filled_avg_price), alpacaFillMs: when(f.filled_at) - when(f.submitted_at), fillMsFromSend: when(f.filled_at) - when(row.sentAt) });
    return f;
  }
  // The move, and (not filled: the price moved away) one second move at a fresh price, which is a new price and never a repeat of the first.
  async moveUntilFilled(ctx, label, price) {
    const m = await this.move(ctx, label, price);
    if (!m.ok || (await this.fillOf(ctx, m, 5_000))) return;
    const p = await this.price(ctx.symbol);
    if (!p || Math.abs(floorCents(p.base - 0.01) - ctx.tpPrice) < 0.005) return;
    if (!(floorCents(p.base - 0.01) >= ctx.stopPrice + 0.02 - EPS) || !(floorCents(p.base - 0.01) < ctx.tpPrice)) return;
    const m2 = await this.move(ctx, "second move", p);
    if (m2.ok) await this.fillOf(ctx, m2, 6_000);
  }
  // Every leg's state as Alpaca gives it once the sale is done; at most about 5 s.
  async finalState(ctx) {
    await this.until(
      async () => {
        const tp = ctx.tpId ? await this.chase(ctx, ctx.tpId) : null;
        let stop = await this.chase(ctx, ctx.stopId);
        // A pair's own move may give its stop leg a new id: follow the leg Alpaca shows under the moved order.
        const leg = ctx.pair && tp ? (tp.legs ?? []).find(isStop) : null;
        if (leg && stop && stop.status === "replaced" && leg.id !== stop.id) stop = leg;
        const open = await this.openFor(ctx);
        const held = await this.held(ctx);
        const mine = open === null ? null : open.filter((o) => o.symbol === ctx.symbol);
        ctx.row.final = { at: iso(this.now()), stop: pick(stop), tp: pick(tp), openLeft: mine === null ? null : mine.length, openShown: (mine ?? []).map((o) => ({ id: o.id, status: o.status, type: o.type })), held: held === null ? null : held.qty };
        ctx.row.cancelsSentBeforeFinal = ctx.cancelsSent;
        const done = (x) => x !== null && FINAL.has(x.status);
        return done(ctx.row.final.stop) && (!ctx.tpId || done(ctx.row.final.tp)) && ctx.row.final.openLeft === 0 && ctx.row.final.held === 0;
      },
      5_000,
      600,
      ctx,
    );
    await this.endOfRaises(ctx);
  }
  // Each accepted raise's old order (a replace can still be settling when first read) and new order, as they stand at the end.
  async endOfRaises(ctx) {
    for (const r of ctx.row.raises) {
      if (!r.ok) continue;
      if (r.oldAfter?.status !== "replaced") r.oldAfter = pick(await this.get(ctx, r.oldId)) ?? r.oldAfter ?? null;
      r.newAtEnd = ctx.known.has(r.newId) && FINAL.has(ctx.known.get(r.newId).status) ? ctx.known.get(r.newId) : pick(await this.get(ctx, r.newId));
      if (r.newAtEnd && IN_FORCE.has(r.newAtEnd.status)) r.seenInForce = true;
    }
  }
  // Raises the stop to just under the price until it sells: at most 3 raises (each to a new, higher price), 10 s of watching after each.
  async trigger(ctx) {
    let refusedNear = false;
    for (let i = 0; i < 3; i++) {
      const p = await this.price(ctx.symbol);
      let target = p ? floorCents(refusedNear ? p.base * 0.997 : p.base - 0.01) : 0;
      if (ctx.tpPrice !== null) target = Math.min(target, floorCents(ctx.tpPrice - 0.03));
      if (p && target >= ctx.stopPrice + 0.01 - EPS) {
        await this.room(ctx, 4);
        const r = await this.raise(ctx, `trigger ${i + 1}`, target, null, refusedNear);
        r.price = p;
        // Within 0.2 percent of the price seen: a refusal there can be the price itself (a stop must sit under the market), so it settles nothing.
        r.nearPrice = target > p.base * 0.998;
        if (!r.ok) {
          // Refused because it had already triggered? Then the earlier raised stop is selling, and that is judged by its own fill.
          const s = await this.get(ctx, r.oldId);
          r.oldAfter = pick(s);
          r.alreadySelling = Boolean(s && (["filled", "partially_filled"].includes(s.status) || Number(s.filled_qty) > 0));
          if (!r.alreadySelling) {
            // One more, 0.3 percent under a fresh price (a new price, not a repeat): a refusal there is a fail.
            if (!r.nearPrice || !s || FINAL.has(s.status)) return;
            refusedNear = true;
            continue;
          }
          refusedNear = false;
        } else refusedNear = false;
        if (r.ok && i === 0) await this.watchLook(ctx, r);
      }
      const done = await this.until(
        async () => {
          const o = await this.get(ctx, ctx.stopId);
          return o && FINAL.has(o.status) ? o : null;
        },
        10_000,
        500,
        ctx,
      );
      if (done) return;
    }
  }
  // ---- the trials ----
  async body(ctx, opts) {
    const LOOKS = [0, 1_500];
    // 1 percent under the lower of the entry's price and a fresh one, so a dip cannot put the first raise near the market.
    const onePercentUnder = async () => floorCents(Math.min(ctx.row.priceAtEntry.base, (await this.price(ctx.symbol))?.base ?? Infinity) * 0.99);
    switch (ctx.kind) {
      case "K1": {
        await this.enter(ctx, { qty: 1, takeProfitPct: 0.02 });
        const r = await this.raise(ctx, "first", await onePercentUnder(), opts.run === 1 ? [0, 1_000, 4_000] : LOOKS);
        if (!r.ok) return;
        await this.lookup(ctx, r);
        await this.trigger(ctx);
        return this.finalState(ctx);
      }
      case "K2":
      case "K6": {
        await this.enter(ctx, { qty: 1, takeProfitPct: ctx.kind === "K6" ? 0.2 : 0.02 });
        const r = await this.raise(ctx, "first", await onePercentUnder(), LOOKS);
        if (!r.ok) return;
        if (ctx.kind === "K2") await this.lookup(ctx, r);
        await this.moveUntilFilled(ctx, "move", await this.mustPrice(ctx));
        return this.finalState(ctx);
      }
      case "K3": {
        await this.enter(ctx, { qty: 1, takeProfitPct: 0.02 });
        await this.room(ctx, 4);
        const p = await this.mustPrice(ctx); // read before the raise, so nothing sits between its answer and the move
        const r = await this.raise(ctx, "first", await onePercentUnder(), null);
        if (!r.ok) return;
        await this.moveUntilFilled(ctx, "move sent at once", p);
        return this.finalState(ctx);
      }
      case "K4":
        return this.k4(ctx, onePercentUnder, opts.run);
      case "K7":
        return this.k7(ctx, onePercentUnder, opts.delayMs ?? 25);
      case "K8": {
        await this.enter(ctx, { qty: 1 });
        const r = await this.raise(ctx, "first", await onePercentUnder(), opts.run === 1 ? LOOKS : [1_500]);
        if (!r.ok) return;
        if (!opts.triggerToo) return this.endOfRaises(ctx);
        await this.trigger(ctx);
        return this.finalState(ctx);
      }
      case "K9":
        return this.k9(ctx, LOOKS);
      default:
        throw new TrialEnd("unknown trial");
    }
  }
  async k4(ctx, onePercentUnder, run) {
    await this.enter(ctx, { qty: 3, takeProfitPct: 0.02 });
    const r = await this.raise(ctx, "first", await onePercentUnder(), run === 1 ? [1_000] : null);
    if (!r.ok) return;
    if (!r.seenInForce) {
      // A repeat reads less, so that more of them fit: the raised stop by its own id.
      const n = await this.get(ctx, r.newId);
      if (n && IN_FORCE.has(n.status)) r.seenInForce = true;
    }
    const k = (ctx.row.k4 = { polledPartial: false, polledPartialAt: null, steps: [], fills: [], stopAfter: null });
    const tpIds = [ctx.tpId];
    let tp = null;
    // First at the ask (12 s), then at the bid (8 s): a resting sell near the market, which is where Alpaca fills parts.
    for (const step of ["ask", "bid"]) {
      const p = await this.mustPrice(ctx);
      const limit = step === "ask" ? floorCents(p.ask) : floorCents(p.base);
      if (Math.abs(limit - ctx.tpPrice) < 0.005 || limit >= ctx.tpPrice || limit < ctx.stopPrice + 0.02) continue;
      const m = await this.move(ctx, `take-profit to the ${step}`, p, limit);
      if (!m.ok) {
        // Refused because it had just filled?
        const o = await this.chase(ctx, ctx.tpId);
        if (Number(o?.filled_qty) > 0) tp = o;
        break;
      }
      tpIds.push(m.newId);
      tp = await this.until(
        async () => {
          const o = await this.get(ctx, ctx.tpId);
          return o && (Number(o.filled_qty) > 0 || FINAL.has(o.status)) ? o : null;
        },
        step === "ask" ? 12_000 : 8_000,
        300,
        ctx,
      );
      if (tp) break;
    }
    if (Number(tp?.filled_qty) > 0) {
      if (Number(tp.filled_qty) < 3) {
        k.polledPartial = true;
        k.polledPartialAt = iso(this.now());
        k.firstQty = Number(tp.filled_qty);
      }
      // What Alpaca does with the raised stop, for up to 7 s (or until it has ended).
      await this.until(
        async () => {
          const s = await this.chase(ctx, ctx.stopId);
          const t = await this.get(ctx, ctx.tpId);
          k.steps.push({ at: iso(this.now()), stop: s ? { id: s.id, status: s.status, qty: s.qty, canceledAt: s.canceled_at ?? null } : null, takeProfit: t ? { id: t.id, status: t.status, filled: t.filled_qty } : null });
          if (s) k.stopAfter = pick(s);
          if (t) tp = t;
          return s && FINAL.has(s.status);
        },
        7_000,
        300,
        ctx,
      );
      ctx.row.cancelsSentBeforeFinal = ctx.cancelsSent;
      // Alpaca's own fill times (a part can be too quick for a poll to see).
      const a = await this.req("GET", `/v2/account/activities/FILL?date=${this.d.date}&direction=desc&page_size=50`, null, { ctx });
      if (a.ok && Array.isArray(a.json))
        k.fills = a.json
          .filter((x) => tpIds.includes(x.order_id))
          .map((x) => ({ orderId: x.order_id, qty: Number(x.qty), at: x.transaction_time, type: x.type ?? null }))
          .sort((x, y) => when(x.at) - when(y.at));
    }
    await this.endOfRaises(ctx);
    ctx.row.final = { at: iso(this.now()), stop: k.stopAfter, tp: pick(tp), openLeft: null, held: null };
  }
  async k7(ctx, onePercentUnder, delayMs) {
    await this.enter(ctx, { qty: 1, takeProfitPct: 0.02 });
    const oldId = ctx.stopId;
    const target = await onePercentUnder();
    if (!(target >= ctx.stopPrice + 0.01 - EPS)) throw new TrialEnd("the new stop would not be above the old one");
    const clientIdAsked = raiseId(this.d.date, ctx.symbol, this.stamp());
    // Room for both sends first, so pacing cannot come between them; once the raise is out the cancel always goes too (so neither is stopped midway).
    await this.room(ctx, 2);
    const raising = this.req("PATCH", `/v2/orders/${oldId}`, replaceBody({ stopPrice: target, clientOrderId: clientIdAsked }));
    ctx.cancelsSent++;
    if (delayMs > 0) await this.d.clock.sleep(delayMs);
    const cancelling = this.req("DELETE", `/v2/orders/${oldId}`);
    const r = await raising;
    const c = await cancelling;
    const brief = (x) => ({ ok: x.ok, refused: x.refused, unclear: x.unclear, http: x.status, error: x.error, sentAt: iso(x.sentAt), answeredAt: iso(x.sentAt + x.ms) });
    const k = (ctx.row.k7 = { delayMs, oldId, newStop: target, clientIdAsked, raise: { ...brief(r), newId: r.json?.id ?? null }, cancel: brief(c), steps: [], liveStops: null, soldMeanwhile: null, winner: null });
    if (r.ok) this.track(ctx, r.json);
    else if (r.unclear) ctx.unclear.add(clientIdAsked);
    const read = async () => {
      const o = await this.get(ctx, ctx.entryId);
      const old = await this.get(ctx, oldId);
      if (!o || !old) return null;
      const nuId = (r.ok ? r.json?.id : null) ?? old.replaced_by ?? null;
      const nu = nuId ? await this.get(ctx, nuId) : null;
      if (nuId && !nu) return null;
      const stops = [...new Map([old, nu, ...(o.legs ?? []).filter(isStop)].filter(Boolean).map((x) => [x.id, x])).values()];
      const step = { at: iso(this.now()), stops: stops.map(pick), tp: pick((o.legs ?? []).find(isLimit)), misread: workerMisreads(o, ctx.entryId, false) };
      k.steps.push(step);
      k.liveStops = stops.filter((x) => LIVE.has(x.status)).length;
      k.soldMeanwhile = stops.some((x) => Number(x.filled_qty) > 0) || Number(step.tp?.filled_qty) > 0;
      k.winner = k.liveStops === 0 ? "cancel" : stops.some((x) => x.id === nuId && LIVE.has(x.status)) ? "raise" : "neither (the old stop is still live)";
      return stops.every((x) => FINAL.has(x.status) || ["new", "accepted", "held"].includes(x.status));
    };
    // Until every stop is in a definite state, and always one more look 2 s later (a cancel takes a moment); judged from that last look.
    await this.until(read, 6_000, 400, ctx);
    await this.d.clock.sleep(2_000);
    k.liveStops = null;
    await read();
  }
  async k9(ctx, looks) {
    ctx.row.priceAtEntry = await this.mustPrice(ctx);
    ctx.pair = true;
    await this.buy(ctx, plainBuyBody(ctx.symbol, 1, testId(this.d.date, "b", ctx.symbol, this.stamp())));
    const q = await this.mustPrice(ctx);
    const stop = floorCents(q.base * 0.98);
    const limit = floorCents(q.base * 1.02);
    const clientOrderId = testId(this.d.date, "p", ctx.symbol, this.stamp());
    const r = await this.req("POST", "/v2/orders", AlpacaTrading.exitPairBody({ symbol: ctx.symbol, qty: 1, clientOrderId }, money(limit), money(stop)), { ctx });
    ctx.row.pair = { clientOrderId, limit, stop, sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), http: r.status, ok: r.ok, refused: r.refused, error: r.error, id: r.json?.id ?? null };
    if (!r.ok || !r.json?.id) {
      if (!r.refused) ctx.unclear.add(clientOrderId);
      throw new TrialEnd(r.refused ? "the pair was refused" : "the pair's answer was unclear");
    }
    this.track(ctx, r.json);
    ctx.entryId = r.json.id;
    ctx.tpId = r.json.id;
    ctx.tpPrice = limit;
    const o = await this.until(
      async () => {
        const x = await this.get(ctx, r.json.id);
        const l = (x?.legs ?? []).find(isStop);
        return l && IN_FORCE.has(l.status) ? x : null;
      },
      4_000,
      400,
      ctx,
    );
    if (!o) throw new TrialEnd("the pair's stop leg did not show live within 4 s");
    const leg = o.legs.find(isStop);
    ctx.stopId = leg.id;
    ctx.stopPrice = Number(leg.stop_price);
    ctx.row.legsBefore = [o, ...o.legs].map(pick);
    const up = await this.raise(ctx, "first", floorCents(Math.min(q.base, (await this.price(ctx.symbol))?.base ?? Infinity) * 0.99), looks);
    if (!up.ok) return;
    await this.moveUntilFilled(ctx, "move", await this.mustPrice(ctx));
    return this.finalState(ctx);
  }
  // ---- clean-up: this trial's own orders and shares only; never more than held; never cut short by the run's limits ----
  ownNet(ctx) {
    // A replaced order's fills are counted in the order that replaced it (measured on paper, 2026-11-18).
    let n = 0;
    for (const o of ctx.known.values()) if (o.status !== "replaced") n += (o.side === "buy" ? 1 : -1) * Number(o.filled_qty ?? 0);
    return n;
  }
  // Reads every own order not yet final (by id, so a held stop the open list hides is seen), and whatever replaced it.
  async refreshOwn(ctx) {
    let unread = 0;
    for (const id of [...ctx.unclear]) {
      const r = await this.req("GET", `/v2/orders:by_client_order_id?client_order_id=${encodeURIComponent(id)}`);
      if (r.ok && r.json?.id) {
        this.track(ctx, r.json);
        ctx.unclear.delete(id);
      } else if (r.status === 404) {
        // Taken as never landed only when Alpaca has said so in 3 reads at least 1 s apart.
        const c = ctx.absent.get(id) ?? { n: 0, at: -Infinity };
        if (this.now() - c.at >= 1_000) ctx.absent.set(id, { n: c.n + 1, at: this.now() });
        if (ctx.absent.get(id).n >= 3) {
          ctx.unclear.delete(id);
          ctx.row.cleanupNotes.push(`${id}: Alpaca does not know it (3 reads), taken as never landed`);
        }
      }
    }
    const asked = new Set();
    for (let i = 0; i < 12; i++) {
      const o = [...ctx.known.values()].find((x) => !asked.has(x.id) && (!FINAL.has(x.status) || (x.status === "replaced" && x.replaced_by && !ctx.known.has(x.replaced_by))));
      if (!o) break;
      asked.add(o.id);
      const id = o.status === "replaced" ? o.replaced_by : o.id;
      asked.add(id);
      const r = await this.req("GET", `/v2/orders/${id}?nested=true`);
      if (r.ok && r.json?.id) this.track(ctx, r.json);
      else unread++;
    }
    return { unread, open: [...ctx.known.values()].filter((o) => !FINAL.has(o.status)) };
  }
  async cleanUp(ctx) {
    const notes = ctx.row.cleanupNotes;
    const sells = new Set(); // client ids of this clean-up's own sales
    const cancelled = new Map(); // order id: when its last cancel was sent
    let sales = 0;
    for (let round = 1; round <= CLEANUP_ROUNDS; round++) {
      if (round > 1) await this.d.clock.sleep(1_000 * 2 ** (round - 2));
      let own = await this.refreshOwn(ctx);
      const settled = async () => {
        own = await this.refreshOwn(ctx);
        return own.open.length === 0 && own.unread === 0 && ctx.unclear.size === 0;
      };
      const exits = own.open.filter((o) => o.side === "sell" && !sells.has(o.client_order_id));
      for (const o of own.open) {
        // Its own sale is never cancelled, only waited for; a cancel already on its way is not sent again; one order at most twice, 4 s apart.
        if (sells.has(o.client_order_id) || o.status === "pending_cancel") continue;
        if ((this.used.get(`DELETE /v2/orders/${o.id}`) ?? 0) >= 2 || this.now() - (cancelled.get(o.id) ?? -Infinity) < 4_000) continue;
        // One exit of a linked pair is enough: Alpaca ends the other, and the stop's own cancel goes only if it has not (a later round).
        if (round === 1 && isStop(o) && exits.some((x) => !isStop(x))) continue;
        cancelled.set(o.id, this.now());
        ctx.cancelsSent++;
        await this.req("DELETE", `/v2/orders/${o.id}`);
      }
      if (!(await this.until(settled, 6_000, 400))) {
        notes.push(`round ${round}: ${own.open.length} own order(s) not final, ${own.unread} unread, ${ctx.unclear.size} unclear; nothing sold`);
        continue;
      }
      const net = this.ownNet(ctx);
      if (net > EPS) {
        const h = await this.held(ctx, false);
        if (h === null) {
          notes.push(`round ${round}: the position could not be read; nothing sold`);
          continue;
        }
        if (h.qty > net + EPS) this.surprise(ctx, `${h.qty} ${ctx.symbol} held but this trial owns ${net}; only its own are sold`);
        const qty = Math.min(net, h.qty, h.available ?? h.qty);
        if (qty > EPS && sales < CLEANUP_SALES) {
          sales++;
          const id = testId(this.d.date, "x", ctx.symbol, this.stamp());
          sells.add(id);
          const s = await this.req("POST", "/v2/orders", sellBody(ctx.symbol, qty, id));
          notes.push(`round ${round}: sale of ${qty} sent (${s.status || "no answer"}${s.error ? ` ${s.error.slice(0, 80)}` : ""})`);
          if (s.ok && s.json?.id) this.track(ctx, s.json);
          else if (!s.refused) ctx.unclear.add(id);
          if (!(await this.until(settled, 8_000, 400))) {
            notes.push(`round ${round}: the sale is not final yet`);
            continue;
          }
          if (s.refused) continue;
        } else {
          notes.push(`round ${round}: ${net} own share(s) by the order records, ${h.qty} held, ${h.available ?? "unknown"} free; nothing sold`);
          // The position can lag the order records: only the last round takes "nothing held" as it is.
          if (round < CLEANUP_ROUNDS) continue;
        }
      }
      const a = await this.account(5);
      if (a.flat) {
        const left = this.ownNet(ctx);
        if (left > EPS) this.surprise(ctx, `${left} of this trial's shares were sold by something else`);
        else if (left < -EPS) this.surprise(ctx, `this trial sold more shares than it bought (${left})`);
        return { flat: true, rounds: round, sales, looks: a.looks };
      }
      notes.push(`round ${round}: not flat: ${JSON.stringify({ positions: a.positions?.map((x) => ({ symbol: x.symbol, qty: x.qty })) ?? null, open: a.open?.map((x) => ({ id: x.id, symbol: x.symbol, side: x.side, status: x.status })) ?? null }).slice(0, 300)}`);
    }
    return { flat: false, rounds: CLEANUP_ROUNDS, sales };
  }
  surprise(ctx, why) {
    ctx.row.surprise ??= why;
    this.stop(`surprise in ${ctx.kind}: ${why}`);
  }
  // ---- one trial: guards, steps, clean-up, record ----
  async trial(kind, run, opts = {}) {
    const started = this.now();
    const sentBefore = this.total;
    const g = await this.guards().catch((err) => ({ problems: [`could not check the guards: ${this.d.scrub(err?.message ?? "").slice(0, 160)}`], accepted: [] }));
    if (g.problems.length) {
      this.stop(`before ${kind}: ${g.problems.join("; ")}`);
      return null;
    }
    // The symbol: in rotation, one this trial has not used yet if there is one, with a fresh price now (at most 4 looks).
    const usedBy = new Set(this.rows.filter((r) => r.trial === kind && r.entry?.ok).map((r) => r.symbol));
    const pool = this.symbols.filter((s) => g.accepted.includes(s));
    const turn = pool.length ? this.rows.length % pool.length : 0;
    const rotated = [...pool.slice(turn), ...pool.slice(0, turn)];
    let symbol = null;
    for (const s of [...rotated.filter((x) => !usedBy.has(x)), ...rotated.filter((x) => usedBy.has(x))].slice(0, 4)) {
      if (await this.price(s)) {
        symbol = s;
        break;
      }
    }
    const row = { event: "trial", trial: kind, run, symbol, qty: kind === "K4" ? 3 : 1, startedAt: iso(started), raises: [], moves: [], sends: [], cleanupNotes: [], final: null, surprise: null, cancelsSentBeforeFinal: 0 };
    if (!symbol) {
      row.ended = "no symbol with a fresh price";
      row.cleanup = { flat: true, rounds: 0, sales: 0, nothingSent: true };
      return this.finish(row);
    }
    const ctx = (this.ctx = { kind, symbol, row, known: new Map(), unclear: new Set(), absent: new Map(), cancelsSent: 0, deadline: started + LIMIT_MS[kind] - CLEANUP_MS, entryId: null, stopId: null, tpId: null, stopPrice: null, tpPrice: null, pair: false, lastAnsweredAt: null, listAfter: iso(started - 2_000) });
    try {
      await this.body(ctx, { ...opts, run });
      row.ended = "complete";
    } catch (err) {
      row.ended = err instanceof TrialEnd ? err.message : `error: ${this.d.scrub(err?.message ?? "").slice(0, 200)}`;
    }
    const endedAt = this.now();
    row.bodyMs = endedAt - started;
    try {
      // With no send at all there is nothing to clean up.
      row.cleanup = row.sends.length ? await this.cleanUp(ctx) : { flat: true, rounds: 0, sales: 0, nothingSent: true };
    } catch (err) {
      row.cleanup = { flat: false, error: this.d.scrub(err?.message ?? "").slice(0, 200) };
    }
    row.cleanupMs = this.now() - endedAt;
    row.requests = this.total - sentBefore;
    row.orders = [...ctx.known.values()];
    if (!row.cleanup.flat) this.surprise(ctx, `not flat after the clean-up of ${symbol}`);
    this.ctx = null;
    return this.finish(row);
  }
  finish(row) {
    row.judged = judgeRow(row);
    this.rows.push(row);
    this.d.record(row);
    this.d.say(JSON.stringify({ trial: row.trial, run: row.run, symbol: row.symbol, verdict: row.judged.verdict, ended: row.ended, flat: row.cleanup.flat, bodyMs: row.bodyMs ?? 0, cleanupMs: row.cleanupMs ?? 0, surprise: row.surprise, lowestRemaining: this.lowestRemaining }));
    return row;
  }
  async run({ checkOnly = false } = {}) {
    const g = await this.guards().catch((err) => ({ problems: [`could not check the guards: ${this.d.scrub(err?.message ?? "").slice(0, 160)}`], accepted: [] }));
    const ranked = g.problems.length ? [] : await this.rank(g.accepted);
    if (!g.problems.length && ranked.length === 0) g.problems.push("no accepted symbol has a live two-sided quote now");
    this.d.say(JSON.stringify({ date: this.d.date, guards: g.problems, symbols: ranked }));
    this.d.record({ event: "start", guards: g.problems, symbols: ranked, checkOnly, maxMs: this.d.maxMs });
    if (g.problems.length) return { refused: g.problems };
    if (ranked.length < 2) this.d.say("note: only one symbol, so K1 and K2 cannot read pass (two symbols each are needed)");
    if (checkOnly) {
      this.d.say("all guards passed (check only; nothing sent)");
      return { refused: null, checked: true };
    }
    this.symbols = ranked;
    let pending = [...PLAN];
    const extras = {};
    const runsOf = (k) => this.rows.filter((r) => r.trial === k);
    // Bounded: at most the plan's slots plus EXTRA_MOST turns.
    for (let i = 0; i < PLAN.length + EXTRA_MOST && !this.stopReason; i++) {
      const choose = () => {
        const slot = nextSlot(pending, this.leftMs());
        return slot ? { slot, kind: slot.kind } : { slot: null, kind: pending.some((x) => x.guaranteed) ? null : extraKind(this.rows, extras, this.leftMs()) };
      };
      // Wait for room while flat, then choose again with the time that is left.
      const first = choose();
      if (!first.kind) break;
      await this.pace(BODY_PER_MINUTE, needOf(first.kind, runsOf(first.kind).length + 1));
      if (this.stopReason) break;
      const { slot, kind } = choose();
      if (!kind) break;
      if (slot) pending = pending.filter((x) => x !== slot);
      else extras[kind] = (extras[kind] ?? 0) + 1;
      const triggerToo = kind === "K8" && !runsOf("K8").some((r) => judgeK8Trigger(r) === "pass");
      await this.trial(kind, runsOf(kind).length + 1, { triggerToo, delayMs: [25, 0, 50][runsOf("K7").length % 3] });
    }
    const criteria = overall(this.rows);
    const notFlat = this.rows.some((r) => r.cleanup?.flat !== true);
    this.d.record({ event: "end", stopReason: this.stopReason, elapsedMs: this.firstBuyAt === null ? 0 : this.now() - this.firstBuyAt, lowestRemaining: this.lowestRemaining, notRun: pending.map((x) => x.kind), criteria, reads: readSummary(this.rows) });
    if (this.stopReason) this.d.say(`stopped early: ${this.stopReason}`);
    if (notFlat) this.d.say("NOT FLAT: a trial's shares or orders could not be cleared; tell Michael at once (his stop is on; this tool sends nothing more)");
    for (const line of criteriaLines(this.rows)) this.d.say(line);
    return { refused: null, notFlat, surprise: this.rows.some((r) => r.surprise), criteria };
  }
}

// The printed verdicts: one line a trial, then one a step, then the key steps.
export function criteriaLines(rows) {
  const trials = rows.filter((r) => r.event === "trial");
  const o = overall(trials);
  const lines = trials.map((r) => {
    const j = judgeRow(r);
    const bad = Object.entries(j.checks).filter(([, v]) => v !== true).map(([k, v]) => `${k}: ${v === false ? "FAILED" : "not seen"}`);
    const extra = r.trial === "K8" ? `; trigger: ${judgeK8Trigger(r)}` : r.trial === "K7" ? `; winner: ${r.k7?.winner ?? "unknown"}` : r.trial === "K1" || r.trial === "K2" ? `; K5: ${judgeK5(r)}` : "";
    return `${r.trial} run ${r.run} ${r.symbol ?? "(no symbol)"}: ${j.verdict}${bad.length ? ` (${bad.join(", ")})` : ""}${extra}; ended: ${r.ended}; flat after: ${r.cleanup?.flat ? "yes" : "NO"}`;
  });
  for (const [k, v] of Object.entries(o)) if (k !== "keySteps") lines.push(`${k}: ${v.verdict} (${v.passes} pass of ${v.runs} run, ${v.need} needed)`);
  lines.push(`KEY STEPS (K1, K2, K4 and every clean-up): ${o.keySteps.verdict}`);
  lines.push(`reads after raises (reported, not judged): ${JSON.stringify(readSummary(trials))}`);
  return lines;
}
