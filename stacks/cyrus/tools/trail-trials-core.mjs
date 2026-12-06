// The working parts of tools/trail-trials.mjs: the trials, the pacing, the clean-up, the guards' rules and the verdicts. Everything that
// reaches outside (Alpaca, the database, the clock, the record file) is handed in, so the tests run every path against a fake broker with no
// network. The verdicts are in trail-trials-judge.mjs, by the rules written in trail-trials.mjs's header.
// Paper only. Research input for a human decision, never an instruction to act.
import { AlpacaTrading, parseOrder } from "../src/alpaca-trading.ts";
export * from "./trail-trials-judge.mjs";
import { criteriaLines, judgeK8Trigger, judgeKC, judgeRow, kcShape, overall, overallKC, readSummary } from "./trail-trials-judge.mjs";
import { storedBracket } from "../src/bracket.ts";
import { assertPaperHost, DATA_BASE_URL, PAPER_TRADING_BASE_URL } from "../src/config.ts";
import { pairBroken } from "../src/exit-pair.ts";
import { isLoadDay } from "../src/load-mode.ts";
import { middayFlat } from "../src/midday.ts";
import { bareRemainder } from "../src/risk.ts";
import { STOP_FRACTION, TAKE_PROFIT_FRACTION } from "../src/strategy.ts";

// ---- fixed numbers ----
export const MAX_PER_MINUTE = 60; // Alpaca trading requests in any 60 s, the guards and clean-ups included
export const BODY_PER_MINUTE = 48; // a trial's own steps stop here, so a clean-up always has 12 requests of room
export const MIN_REMAINING = 100; // Alpaca's remaining under this stops the run
export const MAX_RUN_MS = 15 * 60_000;
export const CUTOFF = { hour: 11, minute: 13 }; // Central: no trial starts from here on
export const REQUEST_TIMEOUT_MS = 5_000;
export const FINAL_WAIT_MS = 8_000;
export const TRIGGER_WATCH_MS = 12_000; // how long a raised stop is watched to trigger (at most 3 raises)
export const SELL_WATCH_MS = 25_000; // and, once it has triggered, to sell (measured 2026-11-30: median 2.0 s, 9 in 10 within 4.2 s)
export const TRIGGER_LOOK_MS = 12_000; // a stop held after its take-profit's cancel is looked at until this long after it
export const FINAL_ROOM_MS = 11_000; // kept free of both for the final look
export const CLEANUP_MS = 15_000; // the clean-up's share of each trial's limit (a clean-up may run over; it is never cut short by time)
export const CLEANUP_ROUNDS = 4;
export const CLEANUP_SALES = 3;
export const MIN_PRICE = 10;
export const MAX_PRICE = 249; // one share with the margin below stays under a 250 dollar largest position; the day's own limit is checked before every buy
export const COST_MARGIN = 1.005; // a market buy is costed at the ask plus half a percent
export const UNCLEAR_BUY_MS = 15_000; // how long an unclear buy is looked for
export const ABSENT_READS = 4; // an unclear sale or replace is taken as never landed only after this many "not known" answers, at least 1 s apart, over ABSENT_MS
export const ABSENT_MS = 6_000;
// Whole-trial limits (guards, buy, steps and clean-up), in ms.
// KC (the option C trial): about 16 s of steps, 15 s of clean-up, the rest spare.
export const LIMIT_MS = { K1: 85_000, K2: 60_000, K3: 60_000, K4: 75_000, K6: 60_000, K7: 60_000, K8: 60_000, K9: 60_000, KC: 45_000 };
// The trading requests a trial is expected to need. The wait for that much room comes before the trial, while the account is flat, so pacing does
// not hold a bought share up half way through (it still can, if a trial needs more; nothing then goes over the cap).
// KC: the guards (about 6) and the room kept before its buy for the whole try (KC.burst, 47).
export const NEED = { K1: 41, K2: 32, K3: 22, K4: 33, K6: 31, K7: 29, K8: 36, K9: 33, KC: 53 };
export const NEED_REPEAT = { K1: 38, K4: 22, K8: 28 }; // a repeat reads less
export const needOf = (kind, run) => (run > 1 ? (NEED_REPEAT[kind] ?? NEED[kind]) : NEED[kind]);
// The plan, in priority order. The guaranteed slots (one each of K1, K2, K4; three of K8) must run; the second and third K1 (Michael's answer 4 of 5:50 PM:
// K3's time) are reserved too, and start only if every guaranteed slot not run yet still fits; the others start only if every guaranteed and reserved
// slot not run yet still fits. K3 (a move sent straight after a raise) is dropped from the plan; its code is kept, unused, for a later trial.
export const PLAN = [
  { kind: "K1", guaranteed: true },
  { kind: "K1", reserve: true },
  { kind: "K2", guaranteed: true },
  { kind: "K2" },
  { kind: "K4", guaranteed: true },
  { kind: "K1", reserve: true },
  { kind: "K6" },
  { kind: "K8", guaranteed: true },
  { kind: "K8", guaranteed: true },
  { kind: "K8", guaranteed: true },
  { kind: "K7" }, // K7 and K9 decide nothing: a K1 or K2 not settled is repeated before them
  { kind: "K9" },
];
export const EXTRA_CAP = { K1: 2, K2: 2, K4: 8, K8: 2, K7: 1 };
export const EXTRA_MOST = 10;
export const GUARANTEED_MIN_MS = 30_000; // a guaranteed slot may start with this much left (its steps are still cut at the run's limit)
// THE OPTION C TRIAL (KC, `--trials KC`; builds/c2-proposal-2026-12-03-option-c-trial.md, accepted by Michael on 2026-12-03, about 11:05 AM CT):
// its own numbers, from that plan. The trailing-stop plan above keeps its own (60 and 48 a minute, 11:13, 10 to 249 dollars), unchanged.
export const KC = {
  tries: 40, // at most 40 tries (new guard a)
  qty: 10, // 10 shares a try
  perMinute: 80, // at most 80 trading requests in any 60 s, the guards and clean-ups included
  bodyPerMinute: 64, // a try's own steps stop here, so a clean-up always has 16 requests of room
  cutoff: { hour: 11, minute: 15 }, // Central: no try starts from here on, and the guards refuse
  minPrice: 5, // the symbols: entered by the stack today, priced 5 to 60 dollars
  maxPrice: 60,
  enough: 3, // the run ends early after 3 informative tries (new guard b)
  watchReads: 12, // the entry, 4 reads a second for up to 3 s after Alpaca accepts it
  watchGapMs: 250,
  afterReads: 20, // after the cancel, one read every 0.5 s for up to 10 s
  afterGapMs: 500,
  // Room kept before the buy for the whole try at its most, so no pacing wait can fall anywhere between the buy and its clean-up (a wait there would
  // hold bought shares longer, or end the try by its time limit before its exits were read): the buy, 12 watch reads, the cancel, 20 reads after it,
  // each exit by its own id (at most 5 reads each, following replacements) and the position (at most 3 reads): 1 + 12 + 1 + 20 + 10 + 3.
  burst: 47,
  notRunInARow: 2, // the builder's guard: two tries in a row that could not be run end the run (nothing would change on a third)
};
const PLAN_BAND = { min: MIN_PRICE, max: MAX_PRICE };
const KC_BAND = { min: KC.minPrice, max: KC.maxPrice };
const cents = (x) => Math.round(x * 100) / 100; // as the strategy rounds a signal's exits (src/strategy.ts)
// KC's bracket, exactly as the worker prices a normal entry (src/strategy.ts, src/bracket.ts): the day's own `bracket` when one is stored and it is
// not a load day, else the defaults (0.4 percent down, 0.25 percent up); each at least 2 cents from the price.
export function kcBracket(day, price) {
  const own = day && !isLoadDay(day) ? storedBracket(day) : null;
  const stopFraction = own ? own.stopPct / 100 : STOP_FRACTION;
  const takeFraction = own ? own.takePct / 100 : TAKE_PROFIT_FRACTION;
  return { from: own ? "the day's bracket" : "the defaults", stopPct: Number((stopFraction * 100).toFixed(4)), takePct: Number((takeFraction * 100).toFixed(4)), stopPrice: Math.min(cents(price * (1 - stopFraction)), cents(price - 0.02)), takeProfitPrice: Math.max(cents(price * (1 + takeFraction)), cents(price + 0.02)) };
}
// KC's client ids start `trial-`, never `cyrus-`, so the worker never takes one of its orders for its own.
export const kcId = (date, part, symbol, stamp) => `trial-${date.replaceAll("-", "")}-${part}-${symbol}-${stamp.toString(36)}`;

const EPS = 1e-9;
const ENDED_BADLY = ["rejected", "expired", "canceled", "done_for_day"];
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
// `facts`: { nyDate, central: {hour, minute}, day: {is_trading_day, phases, limits, day_start_equity} | null, stop: {on, reason} | null,
// lossStopEvents (how many daily loss stops today's stored events hold), equity (the account's, now), noShorting, clockOpen, positions, open }.
const positive = (x) => (x === null || x === undefined || x === "" ? NaN : Number(x));
export const maxPositionOf = (day) => positive(day?.limits?.maxPositionUsd);
// `cutoff`: the trailing-stop plan's 11:13 AM, or KC's 11:15 AM (Central).
export function guardProblems(facts, date, cutoff = CUTOFF) {
  const out = [];
  if (facts.nyDate !== date) out.push(`today is ${facts.nyDate}, not ${date}`);
  if (facts.central.hour * 60 + facts.central.minute >= cutoff.hour * 60 + cutoff.minute) out.push(`it is ${cutoff.hour}:${String(cutoff.minute).padStart(2, "0")} AM Central or later`);
  if (!facts.day?.is_trading_day) out.push("not a trading day by the day record");
  else if (!middayFlat({ phases: facts.day.phases ?? {} })) out.push("the mid-day close-out has not finished flat");
  if (!(maxPositionOf(facts.day) > 0)) out.push("the day's largest position could not be read");
  // Michael's own stop or flatten only, by the exact words the worker's commands store; the daily loss stop and anything else is refused.
  if (!facts.stop?.on) out.push("the stop flag is not on");
  else if (!["owner command (stop)", "owner command (flatten)"].includes(facts.stop.reason)) out.push("the stop flag is not Michael's own stop or flatten");
  // The loss stop, by itself: Michael's own stop after it replaces the flag's reason, so the stored event and the loss itself are checked too.
  if (!Number.isInteger(facts.lossStopEvents)) out.push("today's stored events could not be read");
  else if (facts.lossStopEvents > 0) out.push("the daily loss stop was reached today");
  const start = positive(facts.day?.day_start_equity);
  const limit = positive(facts.day?.limits?.dailyLossStopUsd);
  const equity = positive(facts.equity);
  if (!(start > 0 && limit > 0)) out.push("the day's starting equity or loss stop could not be read");
  else if (!(equity > 0)) out.push("the account's equity could not be read");
  else if (start - equity >= limit) out.push("today's loss is at or past the daily loss stop");
  if (facts.noShorting !== true) out.push("Alpaca's no-shorting switch is not confirmed on");
  if (facts.clockOpen !== true) out.push("Alpaca's clock does not say open");
  if (!Array.isArray(facts.positions)) out.push("Alpaca's positions could not be read");
  else if (facts.positions.length !== 0) out.push(`Alpaca is not flat (${facts.positions.length} position(s))`);
  if (!Array.isArray(facts.open)) out.push("Alpaca's open orders could not be read");
  else if (facts.open.length !== 0) out.push(`Alpaca has ${facts.open.length} open order(s)`);
  return out;
}
// What a market buy could cost at most, for the day's largest position: the highest of the prices seen, plus half a percent, rounded up to the cent.
export const buyCost = (price, qty) => qty * ceilCents(Math.max(price.ask ?? 0, price.trade ?? 0, price.base) * COST_MARGIN);
// The names the stack entered today, priced MIN_PRICE to MAX_PRICE by the stored entry (KC: its own band, 5 to 60). `traded`: rows { symbol, n, px }.
export const acceptedSymbols = (traded, band = PLAN_BAND) => (traded ?? []).filter((r) => /^[A-Z]{1,5}$/.test(r.symbol) && Number(r.px) >= band.min && Number(r.px) <= band.max).map((r) => r.symbol);
// Ranked by the number of trades today on the feed, among names with a live two-sided quote and a narrow spread.
export function rankSymbols(accepted, snapshots, nowMs, band = PLAN_BAND) {
  const out = [];
  for (const s of accepted) {
    const x = snapshots?.[s];
    const bid = Number(x?.latestQuote?.bp);
    const ask = Number(x?.latestQuote?.ap);
    const trade = Number(x?.latestTrade?.p);
    if (!(bid > 0 && ask >= bid && trade >= band.min && trade <= band.max)) continue;
    if (!(nowMs - when(x.latestTrade.t) <= 60_000 && nowMs - when(x.latestQuote.t) <= 60_000)) continue;
    if (ask - bid > Math.max(0.02, trade * 0.0015) + EPS) continue;
    out.push({ symbol: s, n: Number(x?.dailyBar?.n ?? 0) });
  }
  return out.sort((a, b) => b.n - a.n).map((r) => r.symbol);
}
// One usable price now: a trade at most 10 s old, with the bid when the bid agrees with it (within 0.3 percent); without one, the bid of a fresh
// narrow quote. Null when neither is fresh (then nothing is sent).
export function usablePrice(snap, nowMs, band = PLAN_BAND) {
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
  if (base === null || !(base >= band.min && base <= band.max)) return null;
  return { base, from: tradeOk ? (near ? "bid" : "trade") : "bid (no fresh trade)", bid: quoteOk ? bid : null, ask: quoteOk && ask > base && ask - base <= base * 0.003 ? ask : floorCents(base + 0.01), trade: tradeOk ? trade : null, quoteAgeMs, tradeAgeMs, quoteAt: quoteOk ? (snap?.latestQuote?.t ?? null) : null };
}

// The price in K1's watch, for "no price fall": a trade only when its own time is after the raise's answer (CLOCK_MARGIN_MS more, as the two clocks can
// differ) and at most 10 s old; else the bid of a quote at most 10 s old and narrow, its own time after
// the raise's answer by the same margin, or the very quote the raise was priced from (still standing); else none. Never a price from before the raise.
export const CLOCK_MARGIN_MS = 1_000;
export function watchPrice(snap, nowMs, answeredAtMs, pricedQuoteAt = null) {
  const p = Number(snap?.latestTrade?.p);
  const at = when(snap?.latestTrade?.t);
  if (p > 0 && nowMs - at <= 10_000 && at > answeredAtMs + CLOCK_MARGIN_MS) return { price: p, from: "trade", at: iso(at) };
  const bid = Number(snap?.latestQuote?.bp);
  const ask = Number(snap?.latestQuote?.ap);
  const qAt = when(snap?.latestQuote?.t);
  if (bid > 0 && ask >= bid && nowMs - qAt <= 10_000 && ask - bid <= Math.max(0.02, bid * 0.002) + EPS && (qAt > answeredAtMs + CLOCK_MARGIN_MS || (pricedQuoteAt !== null && qAt === when(pricedQuoteAt)))) return { price: bid, from: "bid", at: iso(qAt) };
  return null;
}

// ---- what a read shows of the stop leg ----
const pick = (o) =>
  o && typeof o === "object"
    ? { id: o.id, client_order_id: o.client_order_id, side: o.side, type: o.type, order_class: o.order_class, status: o.status, qty: o.qty, filled_qty: o.filled_qty, filled_avg_price: o.filled_avg_price, limit_price: o.limit_price, stop_price: o.stop_price, replaces: o.replaces ?? null, replaced_by: o.replaced_by ?? null, created_at: o.created_at ?? null, submitted_at: o.submitted_at ?? null, replaced_at: o.replaced_at ?? null, filled_at: o.filled_at ?? null, canceled_at: o.canceled_at ?? null, updated_at: o.updated_at ?? null }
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

// ---- which trial next (pure) ----
// `pending`: the plan's slots not run yet. `leftMs`: time left of the run. Returns the slot to run, or null when nothing fits.
export function nextSlot(pending, leftMs) {
  for (const s of pending) {
    const reserved = pending.filter((x) => (x.guaranteed || (x.reserve && !s.reserve)) && x !== s).reduce((n, x) => n + LIMIT_MS[x.kind], 0);
    if (s.guaranteed ? leftMs >= GUARANTEED_MIN_MS : leftMs >= LIMIT_MS[s.kind] + reserved) return s;
  }
  return null;
}
// After the plan: repeats of what is not settled, most important first.
export function extraKind(rows, extras, leftMs, only = null) {
  if (Object.values(extras).reduce((a, b) => a + b, 0) >= EXTRA_MOST) return null;
  const o = overall(rows);
  const noFit = rows.some((r) => r.event === "trial" && r.trial === "K4" && r.notRun === NO_FIT);
  const want = [...["K1", "K2", "K8", "K4"].filter((k) => o[k].verdict === "not settled" && !(k === "K4" && noFit)), "K7"];
  return want.find((k) => (!only || only.includes(k)) && (extras[k] ?? 0) < EXTRA_CAP[k] && leftMs >= LIMIT_MS[k]) ?? null;
}

// The next trial: the plan's next slot that fits; once every must-run trial has run and only trials that decide nothing (K7, K9) are left to choose from the
// plan, a K1 or K2 not settled comes first; after the plan, the repeats. `slot` is null for a repeat; `kind` null when nothing fits.
export function chooseTrial(pending, rows, extras, leftMs) {
  const slot = nextSlot(pending, leftMs);
  const must = pending.some((x) => x.guaranteed);
  const key = slot && ["K7", "K9"].includes(slot.kind) && !must ? extraKind(rows, extras, leftMs, ["K1", "K2"]) : null;
  if (key) return { slot: null, kind: key };
  return slot ? { slot, kind: slot.kind } : { slot: null, kind: extraKind(rows, extras, leftMs) };
}

export const NO_FIT = "not run: no symbol fits the day's largest position";
class TrialEnd extends Error {}
// Ends a trial before anything was bought (nothing to judge, nothing to clean up).
class NotRun extends TrialEnd {}
// No move could be priced: the exits are still read to the end (they could have been dropped).
class PriceEnd extends TrialEnd {}

// ---- the runner ----
// d: { http, clock: {now, sleep}, readDb, facts: {nyDate(nowMs), central(nowMs)}, record, say, scrub, date, maxMs, chosen, trials }.
// http({ host, method, path, body, timeoutMs }) answers { status, json, remaining } or throws (no answer).
// `trials`: "KC" runs the option C trial alone, with its own numbers (KC above); anything else runs the trailing-stop plan, as before.
export class TrailRunner {
  constructor(d) {
    this.d = d;
    this.kcMode = d.trials === "KC";
    this.cap = this.kcMode ? KC.perMinute : MAX_PER_MINUTE;
    this.bodyCap = this.kcMode ? KC.bodyPerMinute : BODY_PER_MINUTE;
    this.cutoff = this.kcMode ? KC.cutoff : CUTOFF;
    this.band = this.kcMode ? KC_BAND : PLAN_BAND;
    this.day = null; // today's day record, as the guards last read it (KC prices its bracket from it)
    this.kcEnd = null; // why a KC run ended, when it ended by its own rules
    this.total = 0; // trading requests sent in the whole run
    this.sent = []; // when each trading request was sent, for the last 60 s
    this.used = new Map(); // sends per order: POST and PATCH once, DELETE at most twice
    this.refusedPatch = new Map(); // order path: the prices of a replace Alpaca refused
    this.stopReason = null;
    this.firstBuyAt = null;
    this.lowestRemaining = null;
    this.rows = [];
    this.symbols = [];
    this.seen = new Map(); // symbol: the price seen when the symbols were ranked
    this.maxPos = NaN; // today's largest position, read again before every trial
    this.noShorting = null; // read once, at the start
    this.all = []; // every recorded row, for the verdicts
    this.recordFailed = false;
    this.crashed = null;
    this.notFlatSeen = null; // what a guard found after a first buy
    this.guardUnread = false; // a guard after a first buy could not read the account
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
  // The time left for starting trials: the run's, and 11:13 AM Central (KC: 11:15; no trial starts from then on), whichever is shorter.
  startLeftMs() {
    const c = this.d.facts.central(this.now());
    const toCutoff = (this.cutoff.hour * 60 + this.cutoff.minute - (c.hour * 60 + c.minute)) * 60_000 - (this.now() % 60_000);
    return Math.min(this.leftMs(), toCutoff);
  }
  stop(why) {
    this.stopReason ??= why;
  }
  // Every row goes through here. A row that cannot be written stops the run, and the clean-ups are then never a pass.
  rec(row) {
    this.all.push(row);
    try {
      this.d.record(row);
      return true;
    } catch (err) {
      this.recordFailed = true;
      this.stop(`the record could not be written: ${this.d.scrub(err?.message ?? "").slice(0, 120)}`);
      return false;
    }
  }
  // ---- requests ----
  async pace(cap, need = 1, ctx = null) {
    // Bounded: each turn waits exactly until enough of the oldest requests leave the 60 s window.
    for (let i = 0; i < 50; i++) {
      const t = this.now();
      while (this.sent.length && t - this.sent[0] > 60_000) this.sent.shift();
      const over = this.sent.length + need - cap;
      if (over <= 0) return;
      const wait = Math.max(5, this.sent[Math.min(over, this.sent.length) - 1] + 60_001 - t);
      // A trial's own step never waits past the trial's limit: it ends the trial now, so the clean-up starts at once.
      if (ctx && t + wait >= ctx.deadline) throw new TrialEnd("the trial's time limit (waiting for request room)");
      await this.d.clock.sleep(wait);
      if (ctx) this.checkGo(ctx);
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
    await this.pace(ctx ? this.bodyCap : this.cap, 1, ctx);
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
      out = { status: r.status, json: r.json, ok, refused, unclear: !ok && !refused, error: ok ? null : path.startsWith("/v2/account") && !path.startsWith("/v2/account/activities") ? "(account answer not recorded)" : this.d.scrub(JSON.stringify(r.json ?? null)).slice(0, 300), sentAt, ms: this.now() - sentAt, remaining: r.remaining ?? null };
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
    return s ? usablePrice(s[symbol], this.now(), this.band) : null;
  }
  async mustPrice(ctx) {
    this.checkGo(ctx);
    const p = await this.price(ctx.symbol);
    if (!p) throw new PriceEnd("no fresh price");
    return p;
  }
  // Waits until `check` answers something truthy: at most `limitMs`, gaps growing from `firstMs` (doubling, at most `mostMs`, 2 s).
  async until(check, limitMs, firstMs, ctx = null, mostMs = 2_000) {
    const t0 = this.now();
    let gap = firstMs;
    for (;;) {
      if (ctx) this.checkGo(ctx);
      const v = await check();
      if (v) return v;
      const left = limitMs - (this.now() - t0);
      if (left <= 0) return null;
      await this.d.clock.sleep(Math.min(gap, left));
      gap = Math.min(gap * 2, mostMs);
    }
  }
  // Room for a burst, so pacing never falls inside a timed step.
  async room(ctx, n) {
    this.checkGo(ctx);
    await this.pace(this.bodyCap, n, ctx);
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
    const facts = { nyDate: null, central: null, day: null, stop: null, lossStopEvents: null, equity: null, noShorting: null, clockOpen: null, positions: null, open: null };
    let db;
    try {
      db = await this.d.readDb();
    } catch (err) {
      return { problems: [`the database could not be read: ${this.d.scrub(err?.message ?? "").slice(0, 160)}`], accepted: [] };
    }
    facts.day = db.day;
    facts.stop = db.stop;
    facts.lossStopEvents = db.lossStopEvents;
    const c = await this.req("GET", "/v2/clock");
    facts.clockOpen = c.ok ? c.json?.is_open === true : null;
    // Only the equity is kept from the account's answer; nothing else of it is recorded or printed.
    const acc = await this.req("GET", "/v2/account");
    facts.equity = acc.ok ? (acc.json?.equity ?? null) : null;
    if (this.noShorting === null) {
      const cfg = await this.req("GET", "/v2/account/configurations");
      this.noShorting = cfg.ok ? cfg.json?.no_shorting === true : null;
    }
    facts.noShorting = this.noShorting;
    const a = await this.account(4);
    facts.positions = a.positions;
    facts.open = a.open;
    facts.nyDate = this.d.facts.nyDate(this.now());
    facts.central = this.d.facts.central(this.now());
    this.maxPos = maxPositionOf(facts.day);
    this.day = facts.day;
    const problems = guardProblems(facts, this.d.date, this.cutoff);
    if (this.firstBuyAt !== null) {
      if (a.positions?.length || a.open?.length) this.notFlatSeen = this.describe(a);
      else if (!a.flat) this.guardUnread = true;
    }
    const names = acceptedSymbols(db.traded, this.band);
    if (this.d.chosen) {
      const bad = this.d.chosen.filter((x) => !names.includes(x));
      if (bad.length) problems.push(`not entered by the stack today at ${this.band.min} to ${this.band.max} dollars: ${bad.join(", ")}`);
    } else if (this.kcMode ? names.length < 1 : names.length < 2) problems.push(this.kcMode ? "no symbol entered by the stack today in the price range" : "fewer than 2 symbols entered by the stack today in the price range");
    if (this.stopReason) problems.push(this.stopReason);
    return { problems, accepted: this.d.chosen ?? names };
  }
  describe(a) {
    const p = (a.positions ?? []).map((x) => `${x.qty} ${x.symbol}`);
    const o = (a.open ?? []).map((x) => `${x.side ?? "?"} ${x.type ?? "order"} ${x.symbol} (${x.status ?? "?"})`);
    return `${p.length ? `shares: ${p.join(", ")}` : "no shares"}; ${o.length ? `open orders: ${o.join(", ")}` : "no open orders shown"}`;
  }
  async rank(names) {
    const s = await this.data(`/v2/stocks/snapshots?symbols=${names.slice(0, 40).join(",")}&feed=iex`);
    const ranked = rankSymbols(names.slice(0, 40), s, this.now(), this.band);
    for (const x of names.slice(0, 40)) this.seen.set(x, Number(s?.[x]?.latestTrade?.p));
    // Chosen names keep their order; each still needs a fresh price at its own trial.
    if (this.d.chosen) return [...this.d.chosen];
    // KC: the 8 most traded that fit 10 shares in the day's largest position (each try checks again with a fresh price).
    if (this.kcMode) return ranked.filter((x) => this.seen.get(x) * KC.qty * COST_MARGIN <= this.maxPos).slice(0, 8);
    // The 8 most traded, and up to 4 more that fit three shares (K4).
    const fits = ranked.filter((x) => this.seen.get(x) * 3 * COST_MARGIN <= this.maxPos);
    return [...new Set([...ranked.slice(0, 8), ...fits.slice(0, 4)])];
  }
  // ---- order records ----
  // How long Alpaca holds a raise (Michael, about 8:00 PM CT: "Tuesday's trial records how long Alpaca holds each raise"). Recording only, from the reads the
  // trial makes anyway; no request and no verdict depends on it. Times are this Mac's: "in force" when a read answered, "not yet in force" when it was sent.
  newHold(ctx, o) {
    const hold = { ...o, pendingReplaceReads: 0, pendingReplaceFirstAt: null, pendingReplaceLastAt: null, oldReplacedAt: null, readsNotInForce: 0, lastNotInForceMs: null, inForceAt: null, inForceMs: null };
    ctx.holds.push(hold);
    return hold;
  }
  // `sentAt`: when the read was sent. What it did not show in force yet is stamped then (the state can be no later shown than that); what it showed in force, when
  // it was answered.
  observe(ctx, orders, sentAt) {
    if (!ctx.holds?.length) return;
    const at = this.now();
    const all = orders.filter(Boolean).flatMap(walk);
    for (const h of ctx.holds) {
      const old = all.find((x) => x?.id === h.oldId);
      const nu = h.newId ? all.find((x) => x?.id === h.newId) : undefined;
      if (!old && !nu) continue;
      if (old?.replaced_at) h.oldReplacedAt = old.replaced_at;
      // On the new order only until a later raise replaces it in turn (that pending_replace is the later raise's).
      const later = ctx.holds.some((x) => x !== h && x.oldId === h.newId);
      if (old?.status === "pending_replace" || (nu?.status === "pending_replace" && !later)) {
        h.pendingReplaceReads++;
        h.pendingReplaceFirstAt ??= iso(sentAt);
        h.pendingReplaceLastAt = iso(sentAt);
      }
      if (h.inForceAt !== null) continue;
      // In force: the new order in force, or already replaced (or being replaced) by a later raise, which it must have been in force for.
      // Not in force yet: only a read that really shows it, the old order still standing or being replaced, or the new order still on its way. A read that
      // shows the old order replaced, or that does not hold the new order and could not, says nothing either way (Michael's figures rest on this).
      if (nu && (IN_FORCE.has(nu.status) || (later && ["replaced", "pending_replace"].includes(nu.status)))) {
        h.inForceAt = iso(at);
        h.inForceMs = at - Date.parse(h.answeredAt);
      } else if (old?.status !== "replaced" && ((old && LIVE.has(old.status)) || (nu && LIVE.has(nu.status)))) {
        h.readsNotInForce++;
        h.lastNotInForceMs = sentAt - Date.parse(h.answeredAt);
      }
    }
  }
  track(ctx, o, sentAt) {
    if (!o || typeof o !== "object" || !o.id) return;
    this.observe(ctx, [o], sentAt);
    for (const x of walk(o)) if (x?.id) ctx.known.set(x.id, pick(x));
  }
  async get(ctx, id) {
    const r = await this.req("GET", `/v2/orders/${id}?nested=true`, null, { ctx });
    if (!r.ok || !r.json?.id) return null;
    this.track(ctx, r.json, r.sentAt);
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
    if (r.ok && Array.isArray(r.json)) this.observe(ctx, r.json, r.sentAt);
    return r.ok && Array.isArray(r.json) ? r.json : null;
  }
  async held(ctx, body = true) {
    const r = await this.req("GET", `/v2/positions/${ctx.symbol}`, null, body ? { ctx } : {});
    // Only Alpaca's definite "no such position" counts as 0 shares; any other 404 is "not read".
    if (r.status === 404) return r.json?.code === 40410000 || /position does not exist/i.test(String(r.json?.message ?? "")) ? { qty: 0, available: 0 } : null;
    const qty = r.ok ? Number(r.json?.qty ?? NaN) : NaN;
    if (!Number.isFinite(qty)) return null;
    const a = r.json?.qty_available === null || r.json?.qty_available === undefined ? NaN : Number(r.json.qty_available);
    return { qty, available: Number.isFinite(a) ? a : null };
  }
  // ---- trial steps ----
  // The buy itself, sent once: the day's largest position checked with the price just seen, a "begin" row before it and an "ids" row after it.
  // A refusal ends the trial as not run; an unclear answer stops the run (the clean-up looks for the buy). Shared by the K trials and KC.
  async sendEntry(ctx, body, price) {
    // The day's largest position, with the price just seen.
    if (!(buyCost(price, Number(body.qty)) <= this.maxPos)) throw new NotRun(NO_FIT);
    // Written before the send, so a crash leaves a trace; no trace, no buy.
    if (!this.rec({ event: "begin", trial: ctx.kind, run: ctx.row.run, symbol: ctx.symbol, qty: Number(body.qty), clientOrderId: body.client_order_id, beganAt: iso(this.now()) })) throw new NotRun("not run: the record could not be written");
    // The worker, its stop on, cancels any buy that has not filled; an entry that ends that way is "not run" and is never sent again.
    const r = await this.req("POST", "/v2/orders", body, { ctx, firstBuy: true });
    ctx.row.entry = { clientOrderId: body.client_order_id, orderClass: body.order_class ?? "simple", qty: body.qty, stop: body.stop_loss?.stop_price ?? null, takeProfit: body.take_profit?.limit_price ?? null, sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), http: r.status, ok: r.ok && Boolean(r.json?.id), refused: r.refused, error: r.error, id: r.json?.id ?? null };
    this.rec({ event: "ids", trial: ctx.kind, run: ctx.row.run, symbol: ctx.symbol, clientOrderId: body.client_order_id, http: r.status, id: r.json?.id ?? null, legs: (r.json?.legs ?? []).map((l) => ({ id: l.id, type: l.type })) });
    if (r.ok && r.json?.id) this.track(ctx, r.json, r.sentAt);
    else if (r.refused) throw new NotRun("not run: the entry was refused");
    else {
      // Never assumed not to have landed: the run stops, and the clean-up looks for it for longer. (A 429 is Alpaca's definite "not taken".)
      ctx.unclear.add(body.client_order_id);
      ctx.unclearBuy = { id: body.client_order_id, qty: Number(body.qty), plain: !body.order_class, rateLimited: r.status === 429 };
      this.stop("a buy got no clear answer");
      throw new TrialEnd("the entry's answer was unclear");
    }
    ctx.entryId = r.json.id;
    return r;
  }
  async buy(ctx, body, price, firstLookMs = 300) {
    const r = await this.sendEntry(ctx, body, price);
    const f = await this.until(
      async () => {
        const o = await this.get(ctx, r.json.id);
        return o && (o.status === "filled" || ENDED_BADLY.includes(o.status)) ? o : null;
      },
      8_000,
      firstLookMs,
      ctx,
    );
    if (f?.status !== "filled") {
      // Partly filled by then: shares were bought, so it is not "not run".
      if (!(Number((f ?? ctx.known.get(r.json.id))?.filled_qty) > 0)) ctx.row.notRun = f ? `not run: the entry ended ${f.status}` : "not run: the entry did not fill within 8 s";
      throw new TrialEnd(f ? `the entry ended ${f.status}` : "the entry did not fill within 8 s");
    }
    ctx.row.entry.fillPrice = Number(f.filled_avg_price);
    ctx.row.entry.filledAt = f.filled_at ?? null;
    return f;
  }
  // A bracket (or, without takeProfitPct, a stop-only OTO) bought at market, its exits live.
  async enter(ctx, { qty, takeProfitPct }) {
    const p = await this.mustPrice(ctx);
    ctx.row.priceAtEntry = p;
    const takeProfitPrice = takeProfitPct === undefined ? undefined : ceilCents(p.base * (1 + takeProfitPct));
    const f = await this.buy(ctx, entryBody({ symbol: ctx.symbol, qty, stopPrice: floorCents(p.base * 0.98), takeProfitPrice, clientOrderId: testId(this.d.date, "e", ctx.symbol, this.stamp()) }), p);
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
    ctx.stopIds = [ctx.stopId];
    ctx.tpIds = ctx.tpId ? [ctx.tpId] : [];
    ctx.row.legsBefore = o.legs.map(pick);
  }
  // One look at the stop leg three ways: the order by id, the nested open list, the nested all list (as the worker's order sync reads it).
  async look(ctx, ids) {
    const view = (x, at) => (x === null ? null : { at: iso(at), ms: this.now() - at, ...stopView(x, { symbol: ctx.symbol, entryId: ctx.entryId, ...ids }), misread: workerMisreads(x, ctx.entryId, ctx.pair) });
    let t = this.now();
    const one = await this.get(ctx, ctx.entryId);
    const byId = view(one, t);
    t = this.now();
    const open = view(await this.openFor(ctx), t);
    t = this.now();
    const r = await this.req("GET", `/v2/orders?status=all&limit=500&nested=true&direction=asc&after=${encodeURIComponent(ctx.listAfter)}`, null, { ctx });
    if (r.ok && Array.isArray(r.json)) this.observe(ctx, r.json, r.sentAt);
    const all = view(r.ok && Array.isArray(r.json) ? r.json : null, t);
    return { look: { byId, open, all }, tp: one ? pick(ctx.pair ? one : (one.legs ?? []).find(isLimit)) : null };
  }
  // Raises the stop by one replace (never sent again), then, when asked, watches what the reads show.
  async raise(ctx, label, newStop, looks, otherPrice = false) {
    const target = floorCents(newStop);
    const row = { label, oldId: ctx.stopId, oldStop: ctx.stopPrice, newStop: target, clientIdAsked: raiseId(this.d.date, ctx.symbol, this.stamp()) };
    if (!(target >= ctx.stopPrice + 0.01 - EPS)) throw new TrialEnd("the new stop would not be above the old one");
    // The trial's own rule, 3 cents under the take-profit; the live trail stays further away (the larger of 10 cents or 0.5 percent, Michael 2026-11-30).
    if (ctx.tpPrice !== null && !(target <= ctx.tpPrice - 0.03 + EPS)) throw new TrialEnd("the new stop would be too close to the take-profit");
    if (looks) {
      await this.room(ctx, 7);
      row.baseline = (await this.look(ctx, { oldId: ctx.stopId, newId: null })).look;
    }
    const r = await this.req("PATCH", `/v2/orders/${ctx.stopId}`, replaceBody({ stopPrice: target, clientOrderId: row.clientIdAsked }), { ctx, otherPrice });
    Object.assign(row, { sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), ms: r.ms, http: r.status, ok: r.ok && Boolean(r.json?.id), refused: r.refused, unclear: r.unclear || (r.ok && !r.json?.id), error: r.error });
    ctx.row.raises.push(row);
    if (row.unclear) {
      // Nothing more is sent: one look at what is in force, then the clean-up.
      ctx.unclear.add(row.clientIdAsked);
      row.looks = [{ msAfterAnswer: 0, ...(await this.look(ctx, { oldId: row.oldId, newId: null })).look }];
      throw new TrialEnd("a raise's answer was unclear");
    }
    if (!row.ok) {
      // Refused: was the stop still waiting? (The take-profit first: it is cancelled before a triggered stop changes.)
      row.tpAtRefusal = ctx.tpId ? pick(await this.get(ctx, ctx.tpId)) : null;
      row.oldAfter = pick(await this.get(ctx, row.oldId));
      return row;
    }
    this.track(ctx, r.json, r.sentAt);
    Object.assign(row, { newId: r.json.id, replaces: r.json.replaces ?? null, clientIdGot: r.json.client_order_id ?? null, statusAnswered: r.json.status, seenInForce: false, tpAfter: null });
    ctx.stopId = r.json.id;
    ctx.stopIds.push(r.json.id);
    ctx.stopPrice = target;
    ctx.lastAnsweredAt = this.now();
    row.hold = this.newHold(ctx, { oldId: row.oldId, newId: row.newId, sentAt: row.sentAt, answeredAt: row.answeredAt, answerMs: row.ms, statusAnswered: row.statusAnswered });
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
    const msAfterAnswer = this.now() - ctx.lastAnsweredAt;
    const { look, tp } = await this.look(ctx, { oldId: row.oldId, newId: row.newId });
    const l = { msAfterAnswer, ...look };
    (row.looks ??= []).push(l);
    if (tp) row.tpAfter = tp;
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
    if (!(limitPrice >= ctx.stopPrice + 0.02 - EPS)) throw new PriceEnd("the price fell to the stop, so no move was possible");
    if (!(limitPrice < ctx.tpPrice - EPS)) throw new PriceEnd("the price is at the take-profit, so no move was possible");
    const clientOrderId = testId(this.d.date, "m", ctx.symbol, this.stamp());
    const row = { label, oldId: ctx.tpId, oldLimit: ctx.tpPrice, newLimit: limitPrice, price, clientIdAsked: clientOrderId, msAfterRaiseAnswer: ctx.lastAnsweredAt === null ? null : this.now() - ctx.lastAnsweredAt };
    const r = await this.req("PATCH", `/v2/orders/${ctx.tpId}`, replaceBody({ limitPrice, clientOrderId }), { ctx });
    Object.assign(row, { sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), ms: r.ms, http: r.status, ok: r.ok && Boolean(r.json?.id), refused: r.refused, unclear: r.unclear || (r.ok && !r.json?.id), error: r.error });
    ctx.row.moves.push(row);
    if (row.unclear) {
      ctx.unclear.add(clientOrderId);
      throw new TrialEnd("a move's answer was unclear");
    }
    if (!row.ok) {
      row.oldAfter = pick(await this.get(ctx, row.oldId)); // was it already ended or sold?
      return row;
    }
    this.track(ctx, r.json, r.sentAt);
    Object.assign(row, { newId: r.json.id, replaces: r.json.replaces ?? null, clientIdGot: r.json.client_order_id ?? null, statusAnswered: r.json.status });
    ctx.tpId = r.json.id;
    ctx.tpIds.push(r.json.id);
    ctx.tpPrice = limitPrice;
    return row;
  }
  // The one of these orders (newest first) that filled; else the newest that was not rejected; else the newest.
  async filledOf(ctx, ids) {
    const read = [];
    for (const id of [...ids].reverse()) {
      const o = await this.chase(ctx, id);
      if (o) read.push(o);
      if (o && Number(o.filled_qty) > 0) return o;
      if (o && o.status !== "rejected") break; // the newest one still standing: the ones before it were replaced by it
    }
    return read.find((o) => o.status !== "rejected") ?? read[0] ?? null;
  }
  async fillOf(ctx, row, limitMs) {
    const f = await this.until(
      async () => {
        // Any of its take-profit orders: a replace can be rejected because the order before it filled first.
        const o = await this.filledOf(ctx, ctx.tpIds);
        return o && FINAL.has(o.status) && o.status !== "replaced" ? o : null;
      },
      limitMs,
      300,
      ctx,
    );
    if (f?.status === "filled") Object.assign(row, { filledAt: f.filled_at ?? null, fillPrice: Number(f.filled_avg_price), alpacaFillMs: when(f.filled_at) - when(f.submitted_at), fillMsFromSend: when(f.filled_at) - when(row.sentAt) });
    return f;
  }
  // The move, and (not filled: the price moved away) one second move at a fresh price, which is a new price and never a repeat of the first.
  async priced(ctx, go) {
    try {
      return await go();
    } catch (err) {
      if (!(err instanceof PriceEnd)) throw err;
      ctx.row.noMove = err.message;
      return null;
    }
  }
  async moveUntilFilled(ctx, label, price) {
    const m = await this.move(ctx, label, price);
    if (!m.ok || (await this.fillOf(ctx, m, 5_000))) return;
    const p = await this.price(ctx.symbol);
    if (!p || Math.abs(floorCents(p.base - 0.01) - ctx.tpPrice) < 0.005) return;
    if (!(floorCents(p.base - 0.01) >= ctx.stopPrice + 0.02 - EPS) || !(floorCents(p.base - 0.01) < ctx.tpPrice)) return;
    await this.d.clock.sleep(1_000);
    const m2 = await this.move(ctx, "second move", p);
    if (m2.ok) await this.fillOf(ctx, m2, 6_000);
  }
  // Every leg's state as Alpaca gives it once the sale is done (lists and positions can lag by seconds).
  async finalState(ctx) {
    const f = (ctx.row.final = { complete: false, at: null, stop: null, tp: null, stopFromRaise: null, rejected: [], openLeft: null, openConfirmed: null, openShown: [], held: null });
    const ended = (x) => x !== null && FINAL.has(x.status) && x.status !== "replaced";
    let tp = null;
    let stop = null;
    await this.until(
      async () => {
        // Every time is stamped before its read, so a look is never taken to be later than it was.
        const at = this.now();
        if (ctx.tpIds.length && !ended(tp)) {
          f.tpReadAt = iso(this.now());
          tp = await this.filledOf(ctx, ctx.tpIds);
        }
        if (!ended(stop)) {
          f.stopReadAt = iso(this.now());
          stop = await this.filledOf(ctx, ctx.stopIds);
          // A pair's own move may give its stop leg a new id: follow the leg Alpaca shows under the moved order.
          const leg = ctx.pair && tp ? (tp.legs ?? []).find(isStop) : null;
          if (leg && stop && stop.status === "replaced" && leg.id !== stop.id) stop = (await this.get(ctx, leg.id)) ?? leg; // as it stands now, not as it stood in the pair's read
          f.stopFromRaise = stop ? await this.fromRaise(ctx, stop.id) : null;
        }
        const open = await this.openFor(ctx);
        const held = await this.held(ctx);
        const mine = open === null ? null : open.filter((o) => o.symbol === ctx.symbol);
        Object.assign(f, { at: iso(at), stop: pick(stop), tp: pick(tp), openLeft: mine === null ? null : mine.length, openShown: (mine ?? []).map((o) => ({ id: o.id, status: o.status, type: o.type })), held: held === null ? null : held.qty });
        ctx.row.cancelsSentBeforeFinal = ctx.cancelsSent;
        // K1 with nothing triggered: a waiting stop, a live take-profit and the share held is a whole look; there is nothing to wait for.
        if (ctx.kind === "K1" && stop?.status === "held" && tp && ["new", "accepted"].includes(tp.status) && f.held === ctx.row.qty && f.openLeft !== null) return true;
        return ended(stop) && (!ctx.tpIds.length || ended(tp)) && f.openLeft === 0 && f.held === 0;
      },
      FINAL_WAIT_MS,
      600,
      ctx,
    );
    // The stop was read after the take-profit: if it has ended and the take-profit had not, the take-profit is read once more (its sale may be what ended it).
    if (ended(stop) && ctx.tpIds.length && !ended(tp)) {
      f.tpReadAt = iso(this.now());
      tp = (await this.filledOf(ctx, ctx.tpIds)) ?? tp;
      f.tp = pick(tp);
    }
    // A take-profit cancelled with its stop still held can be the stop's trigger (measured: up to 7.7 s): looked at until 12 s after that cancel, inside the limit.
    const heldAfterCancel = () => tp?.status === "canceled" && stop?.status === "held";
    if (heldAfterCancel()) {
      const left = Math.min(when(tp.canceled_at) + TRIGGER_LOOK_MS - this.now(), ctx.deadline - this.now() - 4_000);
      if (left > 0)
        await this.until(
          async () => {
            const at = iso(this.now());
            stop = (await this.filledOf(ctx, ctx.stopIds)) ?? stop;
            Object.assign(f, { at, stopReadAt: at, stop: pick(stop) });
            return !heldAfterCancel();
          },
          left,
          2_000,
          ctx,
          4_000,
        );
      if (ended(stop)) {
        const open = await this.openFor(ctx);
        const mine = open === null ? null : open.filter((o) => o.symbol === ctx.symbol);
        const h = await this.held(ctx);
        Object.assign(f, { openLeft: mine === null ? null : mine.length, openShown: (mine ?? []).map((o) => ({ id: o.id, status: o.status, type: o.type })), held: h === null ? null : h.qty });
      }
    }
    // The lists lag; an order they still show counts as left open only when its own id says so.
    let live = 0;
    for (const o of f.openShown.slice(0, 4)) {
      const x = await this.get(ctx, o.id);
      // Steady live orders only: one on its way out (pending), or a triggered stop that is selling, is still settling.
      if (x && (isStop(x) ? ["held", "accepted"] : ["new", "accepted", "held", "partially_filled"]).includes(x.status)) live++;
    }
    f.openConfirmed = live;
    const span = (a, b) => (Number.isFinite(when(b) - when(a)) ? when(b) - when(a) : null);
    f.spread = { cancelToSubmittedMs: span(f.tp?.canceled_at, f.stop?.submitted_at), cancelToSoldMs: span(f.tp?.canceled_at, f.stop?.filled_at), submittedToSoldMs: span(f.stop?.submitted_at, f.stop?.filled_at) };
    f.rejected = [...ctx.known.values()].filter((o) => o.status === "rejected").map((o) => o.id);
    await this.endOfRaises(ctx);
    f.complete = true; // only here: a look cut short by a limit, a 429 or Ctrl-C never counts as the final state
  }
  // Whether Alpaca's own `replaces` links lead from this stop back to one a raise gave (at most 3 steps, reads already made first).
  async fromRaise(ctx, id) {
    const raised = new Set(ctx.row.raises.filter((r) => r.ok).map((r) => r.newId));
    let cur = id;
    for (let i = 0; i < 3; i++) {
      if (raised.has(cur)) return true;
      const o = ctx.known.get(cur) ?? (await this.get(ctx, cur));
      if (!o?.replaces) return false;
      cur = o.replaces;
    }
    return false;
  }
  // Each accepted raise's old order (a replace can still be settling when first read) and new order, as they stand at the end.
  async endOfRaises(ctx) {
    for (const r of ctx.row.raises) {
      if (!r.ok) continue;
      // The new order first, then the old one (unless it was already read ended or replaced): if its fill is why the new one was rejected, it shows.
      r.newAtEnd = ctx.known.has(r.newId) && FINAL.has(ctx.known.get(r.newId).status) ? ctx.known.get(r.newId) : pick(await this.get(ctx, r.newId));
      if (!r.oldAfter || !FINAL.has(r.oldAfter.status)) r.oldAfter = pick(await this.get(ctx, r.oldId)) ?? null;
      if (r.newAtEnd && IN_FORCE.has(r.newAtEnd.status)) r.seenInForce = true;
    }
  }
  // Raises the stop to just under the price until it sells: at most 3 raises (each to a new, higher price), 12 s of watching after each.
  async trigger(ctx) {
    let refusedNear = false;
    for (let i = 0; i < 3; i++) {
      const p = await this.price(ctx.symbol);
      let target = p ? floorCents(refusedNear ? p.base * 0.997 : p.base - 0.01) : 0;
      if (ctx.tpPrice !== null) target = Math.min(target, floorCents(ctx.tpPrice - 0.03));
      if (p && target >= ctx.stopPrice + 0.01 - EPS) {
        await this.room(ctx, 4);
        if (refusedNear) await this.d.clock.sleep(1_000); // a moment before the one further try
        const r = await this.raise(ctx, `trigger ${i + 1}`, target, null, refusedNear);
        r.price = p;
        if (r.ok) ctx.pricedQuoteAt = p.from.startsWith("bid") ? p.quoteAt : null;
        // Within 0.2 percent of the price seen: a refusal there can be the price itself (a stop must sit under the market), so it settles nothing.
        r.nearPrice = target > p.base * 0.998;
        if (!r.ok) {
          // Refused because it had already triggered? Then the earlier raised stop is selling, and that is judged by its own fill.
          const s = r.oldAfter;
          r.alreadySelling = Boolean(s && (["filled", "partially_filled"].includes(s.status) || Number(s.filled_qty) > 0));
          if (!r.alreadySelling) {
            // One more, 0.3 percent under a fresh price (a new price, not a repeat): a refusal there is a fail.
            // Not when the stop may have triggered (its take-profit ended, or it reads new on a bracket): that is watched below, as a sale.
            if (ctx.tpId !== null && (s?.status === "new" || (r.tpAtRefusal && FINAL.has(r.tpAtRefusal.status)))) {
              await this.until(
                async () => {
                  const at = this.now();
                  const o = await this.get(ctx, r.oldId);
                  if (o) ctx.row.watch.push({ at: iso(at), id: o.id, stop: o.status, stopPrice: ctx.stopPrice, price: null, priceFrom: null, priceAt: null });
                  return o && FINAL.has(o.status);
                },
                Math.min(SELL_WATCH_MS, Math.max(0, ctx.deadline - this.now() - FINAL_ROOM_MS)),
                2_000,
                ctx,
                4_000,
              );
              return;
            }
            if (!r.nearPrice || !s || FINAL.has(s.status)) return;
            refusedNear = true;
            continue;
          }
          refusedNear = false;
        } else refusedNear = false;
        if (r.ok && i === 0) await this.watchLook(ctx, r);
      }
      // Watched to trigger, and once triggered (a bracket's stop reads "new") to sell: no further raise is sent over a stop that is selling.
      let selling = false;
      const watch = (most) =>
        this.until(
          async () => {
            const at = this.now();
            const o = await this.filledOf(ctx, ctx.stopIds);
            // With the latest price (market data, outside the trading requests): how "the price never came" is told from a stop that did not act.
            const snap = await this.data(`/v2/stocks/snapshots?symbols=${ctx.symbol}&feed=iex`);
            const p = watchPrice(snap?.[ctx.symbol], this.now(), ctx.lastAnsweredAt, ctx.pricedQuoteAt);
            if (o) ctx.row.watch.push({ at: iso(at), id: o.id, stop: o.status, stopPrice: ctx.stopPrice, price: p?.price ?? null, priceFrom: p?.from ?? null, priceAt: p?.at ?? null });
            if (o && ctx.tpId !== null && ["new", "partially_filled"].includes(o.status)) selling = true;
            return o && FINAL.has(o.status) && o.status !== "replaced" ? o : selling && most === TRIGGER_WATCH_MS ? o : null;
          },
          Math.min(most, Math.max(0, ctx.deadline - this.now() - FINAL_ROOM_MS)),
          2_000,
          ctx,
          4_000,
        );
      const seen = await watch(TRIGGER_WATCH_MS);
      const done = seen && selling && !FINAL.has(seen.status) ? await watch(SELL_WATCH_MS) : seen;
      if (selling) return;
      if (ctx.deadline - this.now() <= FINAL_ROOM_MS) return;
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
        const r = await this.raise(ctx, "first", await onePercentUnder(), opts.run === 1 ? [0, 2_000] : [1_000]);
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
        await this.priced(ctx, async () => this.moveUntilFilled(ctx, "move", await this.mustPrice(ctx)));
        return this.finalState(ctx);
      }
      case "K3": {
        await this.enter(ctx, { qty: 1, takeProfitPct: 0.02 });
        await this.room(ctx, 4);
        const p = await this.mustPrice(ctx); // read before the raise, so nothing sits between its answer and the move
        const r = await this.raise(ctx, "first", await onePercentUnder(), null);
        if (!r.ok) return;
        await this.priced(ctx, () => this.moveUntilFilled(ctx, "move sent at once", p));
        return this.finalState(ctx);
      }
      case "K4":
        return this.k4(ctx, onePercentUnder, opts.run);
      case "K7":
        return this.k7(ctx, onePercentUnder, opts.delayMs ?? 25);
      case "K8": {
        await this.enter(ctx, { qty: 1 });
        const r = await this.raise(ctx, "first", await onePercentUnder(), opts.run === 1 ? LOOKS : [1_500]);
        if (!r.ok) {
          // On a stop-only entry `new` can be waiting or selling: looked at again until it has ended, or the time for a sale is up.
          await this.until(
            async () => {
              r.oldAfter = pick(await this.get(ctx, r.oldId)) ?? r.oldAfter;
              return r.oldAfter && FINAL.has(r.oldAfter.status);
            },
            Math.min(SELL_WATCH_MS, Math.max(0, ctx.deadline - this.now() - 1_000)),
            2_000,
            ctx,
            4_000,
          );
          return;
        }
        if (!opts.triggerToo) return this.endOfRaises(ctx);
        await this.trigger(ctx);
        return this.finalState(ctx);
      }
      case "K9":
        return this.k9(ctx, LOOKS);
      case "KC":
        return this.kc(ctx);
      default:
        throw new TrialEnd("unknown trial");
    }
  }
  async k4(ctx, onePercentUnder, run) {
    await this.enter(ctx, { qty: 3, takeProfitPct: 0.02 });
    const r = await this.raise(ctx, "first", await onePercentUnder(), run === 1 ? [1_000] : null);
    if (!r.ok) return;
    const k = (ctx.row.k4 = { complete: false, polledPartial: false, polledPartialAt: null, steps: [], fills: [], stopAfter: null, tpAfter: null });
    if (!r.seenInForce) {
      // A repeat reads less, so that more of them fit: the raised stop by its own id.
      r.seenInForce = Boolean(
        await this.until(
          async () => {
            const n = await this.get(ctx, r.newId);
            return n && IN_FORCE.has(n.status);
          },
          2_000,
          300,
          ctx,
        ),
      );
    }
    let tp = null;
    // First at the ask (12 s), then at the bid (8 s): a resting sell near the market, which is where Alpaca fills parts.
    for (const step of ["ask", "bid"]) {
      const p = await this.priced(ctx, () => this.mustPrice(ctx));
      if (!p) {
        // No price for this step: the exits are still read below. After an accepted first move that is not an early end.
        if (ctx.row.moves.some((m) => m.ok)) ctx.row.noMove = null;
        break;
      }
      const limit = step === "ask" ? floorCents(p.ask) : floorCents(p.base);
      if (Math.abs(limit - ctx.tpPrice) < 0.005 || limit >= ctx.tpPrice || limit < ctx.stopPrice + 0.02) continue;
      const m = await this.move(ctx, `take-profit to the ${step}`, p, limit);
      if (m.ok)
        tp = await this.until(
          async () => {
            const o = await this.filledOf(ctx, ctx.tpIds);
            return o && (Number(o.filled_qty) > 0 || (FINAL.has(o.status) && o.status !== "replaced")) ? o : null;
          },
          step === "ask" ? 12_000 : 8_000,
          300,
          ctx,
        );
      else tp = await this.filledOf(ctx, ctx.tpIds); // refused because it had just filled?
      if (!m.ok || tp) break;
    }
    if (Number(tp?.filled_qty) > 0 && Number(tp.filled_qty) < 3) {
      k.polledPartial = true;
      k.polledPartialAt = iso(this.now());
      k.firstQty = Number(tp.filled_qty);
      // What Alpaca does with the raised stop, for up to 8 s (or until it has ended).
      await this.until(
        async () => {
          const at = this.now();
          const x = await this.filledOf(ctx, ctx.stopIds);
          const t = await this.filledOf(ctx, ctx.tpIds);
          k.steps.push({ at: iso(at), stop: x ? { id: x.id, status: x.status, qty: x.qty, canceledAt: x.canceled_at ?? null } : null, takeProfit: t ? { id: t.id, status: t.status, filled: t.filled_qty } : null });
          if (x) Object.assign(k, { stopAfter: pick(x), stopReadAt: iso(at) });
          if (t) tp = t;
          return x && FINAL.has(x.status) && x.status !== "replaced";
        },
        8_000,
        300,
        ctx,
      );
    }
    ctx.row.cancelsSentBeforeFinal = ctx.cancelsSent;
    // Sold whole, or nothing sold: the raised stop as it stands.
    if (!k.stopAfter)
      await this.until(
        async () => {
          const at = iso(this.now());
          const x = await this.filledOf(ctx, ctx.stopIds);
          if (x) Object.assign(k, { stopAfter: pick(x), stopReadAt: at });
          return x;
        },
        3_000,
        500,
        ctx,
      );
    tp = (await this.filledOf(ctx, ctx.tpIds)) ?? tp;
    // The take-profit's last read shows a sale, and the stop was read before it: read the stop again (up to 3 s), so each is seen after the other's doing.
    const over = (o) => Boolean(o) && FINAL.has(o.status) && o.status !== "replaced";
    if (Number(tp?.filled_qty) > 0 && k.stopAfter && !over(k.stopAfter))
      await this.until(
        async () => {
          const at = iso(this.now());
          const x = await this.filledOf(ctx, ctx.stopIds);
          if (x) Object.assign(k, { stopAfter: pick(x), stopReadAt: at });
          return over(x);
        },
        3_000,
        500,
        ctx,
      );
    k.tpAfter = pick(tp);
    // The take-profit cancelled with nothing sold and the stop still held: perhaps its trigger. Looked at until 12 s after that cancel, inside the limit.
    if (tp?.status === "canceled" && Number(tp.filled_qty) === 0 && k.stopAfter?.status === "held") {
      const left = Math.min(when(tp.canceled_at) + TRIGGER_LOOK_MS - this.now(), ctx.deadline - this.now() - 4_000);
      if (left > 0)
        await this.until(
          async () => {
            const at = iso(this.now());
            const x = await this.filledOf(ctx, ctx.stopIds);
            if (x) Object.assign(k, { stopAfter: pick(x), stopReadAt: at });
            return k.stopAfter.status !== "held";
          },
          left,
          2_000,
          ctx,
          4_000,
        );
    }
    // Alpaca's own fill times (a part can be too quick for a poll to see); the records can come a moment late: at most 3 reads, 1 s and 2 s apart.
    if (Number(tp?.filled_qty) > 0)
      await this.until(
        async () => {
          const a = await this.req("GET", `/v2/account/activities/FILL?date=${this.d.date}&direction=desc&page_size=50`, null, { ctx });
          if (a.ok && Array.isArray(a.json))
            k.fills = a.json
              .filter((x) => ctx.tpIds.includes(x.order_id))
              .map((x) => ({ orderId: x.order_id, qty: Number(x.qty), at: x.transaction_time, type: x.type ?? null }))
              .sort((x, y) => when(x.at) - when(y.at));
          return k.fills.reduce((n, x) => n + x.qty, 0) >= Number(tp.filled_qty) - EPS;
        },
        3_000,
        1_000,
        ctx,
      );
    await this.endOfRaises(ctx);
    ctx.row.final = { complete: true, at: iso(this.now()), stop: k.stopAfter, tp: k.tpAfter, openLeft: null, openConfirmed: null, held: null };
    k.complete = true;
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
    // Limits of this trial: it cancels by the old id, while a whole-account sale uses one bulk cancel; and the gap is as sent from this Mac.
    const r = await raising;
    const c = await cancelling;
    const brief = (x) => ({ ok: x.ok, refused: x.refused, unclear: x.unclear, http: x.status, error: x.error, sentAt: iso(x.sentAt), answeredAt: iso(x.sentAt + x.ms) });
    const k = (ctx.row.k7 = { delayMs, oldId, newStop: target, clientIdAsked, raise: { ...brief(r), newId: r.json?.id ?? null }, cancel: brief(c), steps: [], settled: false, liveStops: null, soldMeanwhile: null, winner: null });
    if (r.ok) {
      this.track(ctx, r.json, r.sentAt);
      k.hold = this.newHold(ctx, { oldId, newId: r.json?.id ?? null, sentAt: k.raise.sentAt, answeredAt: k.raise.answeredAt, answerMs: r.ms, statusAnswered: r.json?.status ?? null });
    } else if (r.unclear) ctx.unclear.add(clientIdAsked);
    const read = async () => {
      const at = iso(this.now());
      const old = await this.get(ctx, oldId);
      if (!old) return null;
      const nuId = (r.ok ? r.json?.id : null) ?? old.replaced_by ?? null;
      const nu = nuId ? await this.get(ctx, nuId) : null;
      if (nuId && !nu) return null;
      const o = await this.get(ctx, ctx.entryId); // last, so a sale that ended a stop shows; its legs are the newest reads
      if (!o) return null;
      const stops = [...new Map([old, nu, ...(o.legs ?? []).filter(isStop)].filter(Boolean).map((x) => [x.id, x])).values()];
      const step = { at, stops: stops.map(pick), tp: pick((o.legs ?? []).find(isLimit)), misread: workerMisreads(o, ctx.entryId, false) };
      k.steps.push(step);
      k.liveStops = stops.filter((x) => LIVE.has(x.status)).length;
      k.soldMeanwhile = stops.some((x) => Number(x.filled_qty) > 0) || Number(step.tp?.filled_qty) > 0;
      k.winner = k.liveStops === 0 ? "cancel" : stops.some((x) => x.id === nuId && LIVE.has(x.status)) ? "raise" : "neither (the old stop is still live)";
      k.settled = stops.every((x) => FINAL.has(x.status) || ["new", "accepted", "held"].includes(x.status));
      return k.settled;
    };
    // Until every stop is in a definite state, and always one more look 2 s later (a cancel takes a moment); judged from that last look.
    await this.until(read, 6_000, 400, ctx);
    await this.d.clock.sleep(2_000);
    k.settled = false;
    await read();
  }
  async k9(ctx, looks) {
    // The plain buy has no stop until the pair is placed, so the pair goes straight after the fill, priced from it (no read in between); K9 is last in the plan.
    const p = await this.mustPrice(ctx);
    ctx.row.priceAtEntry = p;
    ctx.pair = true;
    await this.room(ctx, 6);
    const f = await this.buy(ctx, plainBuyBody(ctx.symbol, 1, testId(this.d.date, "b", ctx.symbol, this.stamp())), p, 200);
    const q = { base: ctx.row.entry.fillPrice };
    const stop = floorCents(q.base * 0.98);
    const limit = floorCents(q.base * 1.02);
    const clientOrderId = testId(this.d.date, "p", ctx.symbol, this.stamp());
    const r = await this.req("POST", "/v2/orders", AlpacaTrading.exitPairBody({ symbol: ctx.symbol, qty: 1, clientOrderId }, money(limit), money(stop)), { ctx });
    ctx.row.noStopMs = r.ok ? r.sentAt + r.ms - when(f.filled_at) : null; // from the fill to the pair's answer
    this.rec({ event: "ids", trial: ctx.kind, run: ctx.row.run, symbol: ctx.symbol, clientOrderId, http: r.status, id: r.json?.id ?? null, legs: (r.json?.legs ?? []).map((l) => ({ id: l.id, type: l.type })) });
    ctx.row.pair = { clientOrderId, limit, stop, sentAt: iso(r.sentAt), answeredAt: iso(r.sentAt + r.ms), http: r.status, ok: r.ok, refused: r.refused, error: r.error, id: r.json?.id ?? null };
    if (!r.ok || !r.json?.id) {
      if (!r.refused) ctx.unclear.add(clientOrderId);
      throw new TrialEnd(r.refused ? "the pair was refused" : "the pair's answer was unclear");
    }
    this.track(ctx, r.json, r.sentAt);
    ctx.entryId = r.json.id;
    ctx.tpId = r.json.id;
    ctx.tpPrice = limit;
    ctx.tpIds = [ctx.tpId];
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
    ctx.stopIds = [ctx.stopId];
    ctx.row.legsBefore = [o, ...o.legs].map(pick);
    const up = await this.raise(ctx, "first", floorCents(Math.min(q.base, (await this.price(ctx.symbol))?.base ?? Infinity) * 0.99), looks);
    if (!up.ok) return;
    await this.priced(ctx, async () => this.moveUntilFilled(ctx, "move", await this.mustPrice(ctx)));
    return this.finalState(ctx);
  }
  // ---- KC, the option C trial: one try (the plan's section 1) ----
  // Buys 10 shares as a market bracket priced as the worker would, watches the entry by its id 4 times a second for up to 3 s after Alpaca accepts it, and
  // at the first read that shows it partly filled sends ONE cancel to the entry. Then it reads the entry (its two exits come with it, nested) every 0.5 s
  // for the full 10 s (ending early only once both exits read cancelled or the entry filled whole), then each exit by its own id (following a
  // replacement) and the position. The clean-up (cleanUp, as for every trial) follows; just before it cancels anything, each exit is recorded as it stands
  // (beforeCleanup).
  // Bounds: the watch is at most 12 reads at fixed 0.25 s gaps; the reads after the cancel at most 20 at fixed 0.5 s gaps; the position at most 3 reads,
  // 0.5 s then 1 s apart; the exits at most 5 reads each (chase). Nothing is ever sent again: the buy and the cancel go once (req refuses a second
  // POST of one client id, and counts DELETEs), and only reads repeat, on those fixed schedules (Michael's rule of 2026-11-13: a limit and a backoff).
  async kc(ctx) {
    // Room for the whole try first, while flat, so no pacing wait can fall anywhere between the price read and the clean-up. A try whose wait for room
    // runs past its time limit (or past the run's end) sent nothing: it is not run, so the two-in-a-row and 40-try rules count it.
    try {
      await this.room(ctx, KC.burst);
    } catch (err) {
      if (err instanceof TrialEnd && !(err instanceof NotRun)) throw new NotRun(`not run: ${err.message}`);
      throw err;
    }
    // The price read just before the buy (market data, not counted against the trading cap), for the bracket and the largest-position check.
    const p = await this.price(ctx.symbol);
    if (!p) throw new NotRun("not run: no fresh price");
    ctx.row.priceAtEntry = p;
    const b = kcBracket(this.day, p.base);
    ctx.row.bracket = b;
    const body = entryBody({ symbol: ctx.symbol, qty: KC.qty, stopPrice: b.stopPrice, takeProfitPrice: b.takeProfitPrice, clientOrderId: kcId(this.d.date, "e", ctx.symbol, this.stamp()) });
    if (!(buyCost(p, KC.qty) <= this.maxPos)) throw new NotRun(NO_FIT);
    const k = (ctx.row.kc = { watch: [], watchEnd: null, partialSeen: false, partialQty: null, partialAt: null, otherEnd: null, cancel: null, after: [], final: null, beforeCleanup: null, exitUnread: false, complete: false });
    const r = await this.sendEntry(ctx, body, p);
    const ids = (ctx.kcIds = { tp: null, stop: null }); // also read by beforeCleanup
    const noteLegs = (o) => {
      ids.tp ??= (o?.legs ?? []).find(isLimit)?.id ?? null;
      ids.stop ??= (o?.legs ?? []).find(isStop)?.id ?? null;
    };
    noteLegs(r.json);
    // The watch: reads at fixed times from Alpaca's answer (0, 0.25, ... 2.75 s); a slow read only makes the next one come at once.
    const accepted = r.sentAt + r.ms;
    let partial = null;
    for (let i = 0; i < KC.watchReads && !partial; i++) {
      const wait = accepted + i * KC.watchGapMs - this.now();
      if (wait > 0) await this.d.clock.sleep(wait);
      const at = this.now();
      const o = await this.get(ctx, ctx.entryId);
      if (!o) {
        k.watch.push({ at: iso(at), msAfterAccepted: at - accepted, unread: true });
        k.watchEnd = "unread";
        continue;
      }
      k.watch.push({ at: iso(at), msAfterAccepted: at - accepted, status: o.status, filledQty: o.filled_qty });
      noteLegs(o);
      const filled = Number(o.filled_qty);
      if (filled > 0 && filled < KC.qty) {
        if (o.status === "partially_filled") {
          partial = o;
          k.watchEnd = "partial";
        } else {
          // A part bought and the entry already being ended, or ended, by something other than this tool, before it sent anything: no cancel of ours.
          k.otherEnd = o.status;
          k.final = { entry: pick(o) };
          break;
        }
      } else if (o.status === "filled") {
        k.watchEnd = "filled";
        break;
      } else if (ENDED_BADLY.includes(o.status)) {
        k.watchEnd = o.status; // ended with nothing bought (while the stop is on, the worker's sweep cancels a buy that has not started to fill)
        break;
      } else k.watchEnd = "no fill";
    }
    if (!partial) {
      k.complete = k.watchEnd !== "unread" && k.watchEnd !== null;
      return;
    }
    k.partialSeen = true;
    k.partialQty = Number(partial.filled_qty);
    k.partialAt = k.watch[k.watch.length - 1].at;
    try {
      // The one cancel. Never sent again by this step (the clean-up may cancel an order still open, at most once more, at least 4 s later).
      ctx.cancelsSent++;
      const c = await this.req("DELETE", `/v2/orders/${ctx.entryId}`, null, { ctx });
      k.cancel = { sentAt: iso(c.sentAt), answeredAt: iso(c.sentAt + c.ms), ms: c.ms, http: c.status, ok: c.ok, refused: c.refused, unclear: c.unclear, error: c.error };
      // The reads after it: at fixed times from its answer (0.5, 1.0, ... 10.0 s), ending early only once the answer cannot change (both exits
      // cancelled, or the entry filled whole). Outcomes 1 and 3 need the full 10 s: exits resized and live at first may still be cancelled after.
      const t0 = c.sentAt + c.ms;
      for (let i = 1; i <= KC.afterReads; i++) {
        const wait = t0 + i * KC.afterGapMs - this.now();
        if (wait > 0) await this.d.clock.sleep(wait);
        const at = this.now();
        const o = await this.get(ctx, ctx.entryId);
        if (!o) {
          k.after.push({ at: iso(at), msAfterCancel: at - t0, unread: true });
          continue;
        }
        noteLegs(o);
        const legs = Array.isArray(o.legs) ? o.legs.map(pick) : null;
        k.after.push({ at: iso(at), msAfterCancel: at - t0, entry: pick(o), legs });
        if (["2", "crossed"].includes(kcShape(pick(o), legs?.find(isLimit) ?? null, legs?.find(isStop) ?? null, KC.qty) ?? "")) break;
      }
      // Each exit by its own id (a replacement followed), then the position.
      const t1 = this.now();
      const tp = ids.tp ? await this.chase(ctx, ids.tp) : null;
      const t2 = this.now();
      const stop = ids.stop ? await this.chase(ctx, ids.stop) : null;
      k.final = { entry: ctx.known.get(ctx.entryId) ?? null, tp: pick(tp), tpReadAt: iso(t1), tpMsAfterCancel: t1 - t0, stop: pick(stop), stopReadAt: iso(t2), stopMsAfterCancel: t2 - t0, position: null, positionReads: [] };
      const bought = Number(k.final.entry?.filled_qty);
      for (let i = 0; i < 3; i++) {
        if (i) await this.d.clock.sleep(500 * 2 ** (i - 1));
        const at = this.now();
        const h = await this.held(ctx);
        k.final.positionReads.push({ at: iso(at), qty: h?.qty ?? null });
        if (h) k.final.position = h.qty;
        if (h && h.qty === bought) break;
      }
      k.complete = true;
    } finally {
      // New guard (b): a try whose exits could not both be read ends the run (runKC).
      if (!(k.final?.tp && k.final?.stop)) k.exitUnread = true;
    }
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
        this.track(ctx, r.json, r.sentAt);
        ctx.unclear.delete(id);
      } else if (r.status === 404) {
        // Taken as never landed only when Alpaca has said so in ABSENT_READS reads at least 1 s apart, over ABSENT_MS. A buy never is (see cleanUp).
        const c = ctx.absent.get(id) ?? { n: 0, at: -Infinity, first: this.now() };
        if (this.now() - c.at >= 1_000) ctx.absent.set(id, { ...c, n: c.n + 1, at: this.now() });
        const a = ctx.absent.get(id);
        if (id !== ctx.unclearBuy?.id && a.n >= ABSENT_READS && a.at - a.first >= ABSENT_MS) {
          ctx.unclear.delete(id);
          ctx.row.cleanupNotes.push(`${id}: Alpaca does not know it (${a.n} reads), taken as never landed`);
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
      if (r.ok && r.json?.id) this.track(ctx, r.json, r.sentAt);
      else unread++;
    }
    return { unread, open: [...ctx.known.values()].filter((o) => !FINAL.has(o.status)) };
  }
  // Every one of the trial's stops and take-profits as it stands before the clean-up cancels anything, so that a trial cut short still shows exits Alpaca had
  // already ended. When every stop reads ended, the take-profits are read once more after them, so a sale that ended the stop would show. Nothing is
  // recorded after an unclear answer.
  async beforeCleanup(ctx) {
    // KC: each exit as the clean-up's own fresh reads show it, just before its first cancel (reads already made; nothing is sent here).
    if (ctx.kind === "KC" && ctx.row.kc && ctx.kcIds) {
      const latest = (id) => {
        let o = id ? (ctx.known.get(id) ?? null) : null;
        for (let i = 0; i < 5 && o?.status === "replaced" && o.replaced_by && ctx.known.has(o.replaced_by); i++) o = ctx.known.get(o.replaced_by);
        return o;
      };
      ctx.row.kc.beforeCleanup = { at: iso(this.now()), tp: pick(latest(ctx.kcIds.tp)), stop: pick(latest(ctx.kcIds.stop)) };
      return;
    }
    if (!ctx.stopIds.length || !ctx.tpIds.length || ctx.unclear.size > 0 || ctx.row.raises.some((r) => r.unclear) || ctx.row.moves.some((m) => m.unclear)) return;
    const of = (ids) => ids.map((x) => ctx.known.get(x) ?? null);
    const stops = of(ctx.stopIds);
    if (stops.every((o) => o && FINAL.has(o.status)))
      for (const id of ctx.tpIds) {
        const r = await this.req("GET", `/v2/orders/${id}?nested=true`);
        if (!r.ok || !r.json?.id) return;
        this.track(ctx, r.json, r.sentAt);
      }
    const brief = (o) => (o ? { id: o.id, status: o.status, filled_qty: o.filled_qty, replaced_by: o.replaced_by ?? null } : null);
    ctx.row.beforeCleanup = { stops: stops.map(brief), tps: of(ctx.tpIds).map(brief), cancelsSent: ctx.cancelsSent };
  }
  async cleanUp(ctx) {
    const notes = ctx.row.cleanupNotes;
    const sells = new Set(); // client ids of this clean-up's own sales
    let sales = 0;
    let lateBuy = null;
    if (ctx.unclearBuy) {
      // A buy without a clear answer: looked for by its own client id for UNCLEAR_BUY_MS, gaps growing from 1 s to 4 s, and never taken as not landed.
      const b = ctx.unclearBuy;
      const found = await this.until(
        async () => {
          await this.refreshOwn(ctx);
          return !ctx.unclear.has(b.id);
        },
        UNCLEAR_BUY_MS,
        1_000,
        null,
        4_000,
      );
      if (!found) {
        ctx.unclear.delete(b.id);
        // A 429 is Alpaca's definite "not taken"; anything else may still land after this.
        if (!b.rateLimited) lateBuy = `a buy of ${b.qty} ${ctx.symbol} got no clear answer and was not found in ${UNCLEAR_BUY_MS / 1000} s; it may still land (${b.plain ? "with no stop" : "its own stop comes with it"})`;
        notes.push(lateBuy ?? "the buy Alpaca answered with a 429 was not found, taken as refused");
      }
    }
    for (let round = 1; round <= CLEANUP_ROUNDS; round++) {
      if (round > 1) await this.d.clock.sleep(1_000 * 2 ** (round - 2));
      let own = await this.refreshOwn(ctx);
      if (round === 1) await this.beforeCleanup(ctx);
      const settled = async () => {
        own = await this.refreshOwn(ctx);
        return own.open.length === 0 && own.unread === 0 && ctx.unclear.size === 0;
      };
      // A stop being replaced cannot be cancelled in that moment (Alpaca): given up to 2 s to settle first.
      if (own.open.some((o) => o.status === "pending_replace")) await this.until(async () => (await settled()) || !own.open.some((o) => o.status === "pending_replace"), 2_000, 400);
      const exits = own.open.filter((o) => o.side === "sell" && !sells.has(o.client_order_id));
      for (const o of own.open) {
        // Its own sale is never cancelled, only waited for; a cancel already on its way is not sent again; one order at most twice, and at least 4 s apart (each round waits 6 s before the next one can send it again).
        if (sells.has(o.client_order_id) || o.status === "pending_cancel" || o.status === "pending_replace") continue;
        if ((this.used.get(`DELETE /v2/orders/${o.id}`) ?? 0) >= 2) continue;
        // One exit of a linked pair is enough: Alpaca ends the other, and the stop's own cancel goes only if it has not (a later round).
        if (round === 1 && isStop(o) && exits.some((x) => !isStop(x))) continue;
        ctx.cancelsSent++;
        await this.req("DELETE", `/v2/orders/${o.id}`);
      }
      if (!(await this.until(settled, 6_000, 400))) {
        notes.push(`round ${round}: ${own.open.length} own order(s) not final, ${own.unread} unread, ${ctx.unclear.size} unclear; nothing sold`);
        continue;
      }
      const net = this.ownNet(ctx);
      if (net > EPS) {
        let h = await this.held(ctx, false);
        // The position can lag the order records: read again, at most 3 times (1, 2 and 4 s apart), before calling more shares than the trial's own a surprise.
        for (let i = 0; i < 3 && h !== null && h.qty > net + EPS; i++) {
          await this.d.clock.sleep(1_000 * 2 ** i);
          h = await this.held(ctx, false);
        }
        if (h === null) {
          notes.push(`round ${round}: the position could not be read; nothing sold`);
          continue;
        }
        if (h.qty > net + EPS) this.surprise(ctx, `${h.qty} ${ctx.symbol} held but this trial owns ${net}; only its own are sold`);
        const qty = Math.min(net, h.qty, h.available ?? h.qty);
        if (qty > EPS && sales < CLEANUP_SALES) {
          sales++;
          const id = ctx.kind === "KC" ? kcId(this.d.date, "x", ctx.symbol, this.stamp()) : testId(this.d.date, "x", ctx.symbol, this.stamp());
          sells.add(id);
          const s = await this.req("POST", "/v2/orders", sellBody(ctx.symbol, qty, id));
          notes.push(`round ${round}: sale of ${qty} sent (${s.status || "no answer"}${s.error ? ` ${s.error.slice(0, 80)}` : ""})`);
          if (s.ok && s.json?.id) this.track(ctx, s.json, s.sentAt);
          else if (!s.refused) ctx.unclear.add(id);
          if (!(await this.until(settled, 10_000, 400))) {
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
        if (lateBuy) return { flat: false, rounds: round, sales, left: lateBuy };
        return { flat: true, rounds: round, sales, looks: a.looks };
      }
      notes.push(`round ${round}: not flat: ${JSON.stringify({ positions: a.positions?.map((x) => ({ symbol: x.symbol, qty: x.qty })) ?? null, open: a.open?.map((x) => ({ id: x.id, symbol: x.symbol, side: x.side, status: x.status })) ?? null }).slice(0, 300)}`);
    }
    return { flat: false, rounds: CLEANUP_ROUNDS, sales, left: [lateBuy, await this.whatIsLeft(ctx)].filter(Boolean).join("; ") };
  }
  // What a clean-up could not clear, in words: the symbol, the shares, and whether a stop still rests (reads only).
  async whatIsLeft(ctx) {
    const h = await this.held(ctx, false);
    const own = await this.refreshOwn(ctx);
    const stop = own.open.find(isStop);
    const other = own.open.filter((o) => !isStop(o));
    // KC: a stop that reads held under its cancelled entry never starts (Alpaca starts a bracket's exits only once the entry has filled whole), so it is not
    // called a resting stop.
    const entry = ctx.entryId ? ctx.known.get(ctx.entryId) : null;
    const inert = ctx.kind === "KC" && stop?.status === "held" && ["canceled", "expired"].includes(entry?.status) && Number(entry?.filled_qty) < Number(entry?.qty);
    // KC: a stop whose cancel is on its way is not called resting (the plan's words are unchanged).
    const cancelling = ctx.kind === "KC" && stop?.status === "pending_cancel";
    const stopWords = inert ? `a stop reads held (at ${stop.stop_price}) under the cancelled entry; held exits never start, so these shares have NO working stop` : cancelling ? `its stop's cancel is still pending (at ${stop.stop_price}), so it may or may not still protect these shares` : stop ? `its stop still rests (${stop.status}, at ${stop.stop_price})` : own.unread ? "whether a stop still rests could not be read" : "NO stop rests";
    return `${ctx.symbol}: ${h === null ? "an unknown number of" : h.qty} share(s) left; ${stopWords}; ${other.length ? `also open: ${other.map((o) => `${o.side} ${o.type} (${o.status})`).join(", ")}` : "no other order of the trial's is open"}`;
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
    // The symbol: in rotation, one this trial has not used yet if there is one, with a fresh price now whose cost fits the day's largest position
    // (at most 4 price looks).
    const qty = kind === "K4" ? 3 : kind === "KC" ? KC.qty : 1;
    const usedBy = new Set(this.rows.filter((r) => r.trial === kind && r.entry?.ok).map((r) => r.symbol));
    const all = this.symbols.filter((s) => g.accepted.includes(s));
    const pool = all.filter((s) => !(this.seen.get(s) * qty * COST_MARGIN > this.maxPos));
    const turn = pool.length ? this.rows.length % pool.length : 0;
    const rotated = [...pool.slice(turn), ...pool.slice(0, turn)];
    let symbol = null;
    let tooBig = all.length - pool.length;
    let noPrice = 0;
    for (const s of [...rotated.filter((x) => !usedBy.has(x)), ...rotated.filter((x) => usedBy.has(x))].slice(0, 4)) {
      const p = await this.price(s);
      if (!p) noPrice++;
      else if (!(buyCost(p, qty) <= this.maxPos)) tooBig++;
      else {
        symbol = s;
        break;
      }
    }
    const row = { event: "trial", trial: kind, run, symbol, qty, startedAt: iso(started), raises: [], moves: [], sends: [], watch: [], cleanupNotes: [], final: null, surprise: null, notRun: null, cancelsSentBeforeFinal: 0 };
    if (!symbol) {
      row.notRun = noPrice === 0 && tooBig > 0 ? NO_FIT : "not run: no symbol with a fresh price";
      row.ended = row.notRun;
      row.cleanup = { flat: true, rounds: 0, sales: 0, nothingSent: true };
      return this.finish(row);
    }
    const ctx = (this.ctx = { kind, symbol, row, known: new Map(), unclear: new Set(), absent: new Map(), cancelsSent: 0, deadline: started + LIMIT_MS[kind] - CLEANUP_MS, entryId: null, stopId: null, tpId: null, stopPrice: null, tpPrice: null, pair: false, lastAnsweredAt: null, pricedQuoteAt: null, holds: [], stopIds: [], tpIds: [], unclearBuy: null, listAfter: iso(started - 2_000) });
    try {
      await this.body(ctx, { ...opts, run });
      row.ended = row.noMove ?? "complete";
    } catch (err) {
      if (err instanceof NotRun) row.notRun = err.message;
      row.ended = err instanceof TrialEnd ? err.message : `error: ${this.d.scrub(err?.message ?? "").slice(0, 200)}`;
    }
    const endedAt = this.now();
    row.bodyMs = endedAt - started;
    try {
      // With no send at all there is nothing to clean up.
      row.cleanup = row.sends.length ? await this.cleanUp(ctx) : { flat: true, rounds: 0, sales: 0, nothingSent: true };
    } catch (err) {
      row.cleanup = { flat: false, error: this.d.scrub(err?.message ?? "").slice(0, 200), left: `${symbol}: the clean-up itself failed; what is left is not known` };
    }
    row.cleanupMs = this.now() - endedAt;
    row.requests = this.total - sentBefore;
    row.orders = [...ctx.known.values()];
    if (!row.cleanup.flat) this.surprise(ctx, `not flat after the clean-up of ${symbol}`);
    this.ctx = null;
    return this.finish(row);
  }
  finish(row) {
    row.judged = row.trial === "KC" ? judgeKC(row) : judgeRow(row);
    this.rows.push(row);
    this.rec(row);
    const said = row.trial === "KC" ? `KC try ${row.run} on ${row.symbol ?? "no stock"}: ${row.judged.words}` : `${row.trial} run ${row.run} on ${row.symbol ?? "no stock"}: ${row.judged.verdict}`;
    // A KC try not run says why once (in its words), not again as how it ended.
    const endedToo = row.ended !== "complete" && !(row.trial === "KC" && row.notRun && row.ended === row.notRun);
    this.d.say(`${said}${endedToo ? `, ended: ${row.ended}` : ""}; ${row.cleanup.flat ? "flat" : "NOT FLAT"} after it; ${row.requests ?? 0} requests in ${Math.round(((row.bodyMs ?? 0) + (row.cleanupMs ?? 0)) / 1000)} s${row.surprise ? `; surprise: ${row.surprise}` : ""}`);
    return row;
  }
  // KC's tries (the plan's section 2): at most 40, inside the 15 minutes and before 11:15 AM Central; the run ends early after 3 informative tries, after a
  // try whose exits could not both be read, after a clean-up that could not show flat (trial() stops the run), or after two tries in a row that could not
  // be run. Bounded: at most KC.tries turns, each with a bounded wait for request room.
  async runKC() {
    let notRun = 0;
    // The run's own minutes (--max-minutes) in the words, when they are not the full 15.
    const minutes = Math.round(this.d.maxMs / 60_000);
    const noRoom = minutes === MAX_RUN_MS / 60_000 ? "the 15 minutes or 11:15 AM Central left no room for another try" : `the ${minutes} minute${minutes === 1 ? "" : "s"} set by --max-minutes (within the 15 minutes or 11:15 AM Central) left no room for another try`;
    for (let i = 0; i < KC.tries && !this.stopReason; i++) {
      if (this.startLeftMs() < LIMIT_MS.KC) {
        this.kcEnd = noRoom;
        break;
      }
      // Wait for room while flat, before the guards and the buy.
      await this.pace(this.bodyCap, NEED.KC);
      if (this.stopReason) break;
      if (this.startLeftMs() < LIMIT_MS.KC) {
        this.kcEnd = noRoom;
        break;
      }
      const row = await this.trial("KC", i + 1);
      if (!row) break; // the guards refused: trial() has stopped the run
      if (row.kc?.exitUnread) this.stop(`KC try ${row.run}: an exit could not be read`);
      notRun = row.notRun ? notRun + 1 : 0;
      if (notRun >= KC.notRunInARow) this.stop(`${KC.notRunInARow} tries in a row could not be run (the last: ${row.notRun})`);
      if (this.rows.filter((x) => x.trial === "KC" && x.judged?.informative).length >= KC.enough) {
        this.kcEnd = `${KC.enough} informative tries`;
        break;
      }
      if (i === KC.tries - 1) this.kcEnd = `${KC.tries} tries`;
    }
  }
  async run({ checkOnly = false } = {}) {
    const g = await this.guards().catch((err) => ({ problems: [`could not check the guards: ${this.d.scrub(err?.message ?? "").slice(0, 160)}`], accepted: [] }));
    const ranked = g.problems.length ? [] : await this.rank(g.accepted);
    if (!g.problems.length && ranked.length === 0) g.problems.push(this.kcMode ? `no symbol entered today at ${KC.minPrice} to ${KC.maxPrice} dollars has a live narrow quote and fits ${KC.qty} shares in the day's largest position` : "no accepted symbol has a live two-sided quote now");
    if (!this.rec({ event: "start", guards: g.problems, symbols: ranked, checkOnly, maxMs: this.d.maxMs, ...(this.kcMode ? { trials: "KC" } : {}) })) g.problems.push("the record could not be written");
    this.d.say(`symbols: ${ranked.length ? ranked.join(", ") : "none"}`);
    if (g.problems.length) return { refused: g.problems };
    if (ranked.length < 2 && !this.kcMode) this.d.say("note: only one symbol, so K1 and K2 cannot read pass (two symbols each are needed)");
    if (checkOnly) {
      this.d.say("all guards passed (check only; nothing sent)");
      return { refused: null, checked: true };
    }
    this.symbols = ranked;
    let pending = this.kcMode ? [] : [...PLAN];
    const extras = {};
    const runsOf = (k) => this.rows.filter((r) => r.trial === k);
    try {
      if (this.kcMode) await this.runKC();
      // Bounded: at most the plan's slots plus EXTRA_MOST turns.
      for (let i = 0; i < PLAN.length + EXTRA_MOST && !this.stopReason && !this.kcMode; i++) {
        const choose = () => chooseTrial(pending, this.rows, extras, this.startLeftMs());
        // Wait for room while flat, then choose again with the time that is left.
        const first = choose();
        if (!first.kind) break;
        await this.pace(BODY_PER_MINUTE, needOf(first.kind, runsOf(first.kind).length + 1));
        if (this.stopReason) break;
        const { slot, kind } = choose();
        if (!kind) break;
        if (slot) pending = pending.filter((x) => x !== slot);
        else extras[kind] = (extras[kind] ?? 0) + 1;
        // The trigger is tried in the first two stop-only runs at most: it decides nothing, and the time is better spent on K4.
        const triggerToo = kind === "K8" && runsOf("K8").length < 2 && !runsOf("K8").some((r) => judgeK8Trigger(r) === "pass");
        await this.trial(kind, runsOf(kind).length + 1, { triggerToo, delayMs: [25, 0, 50][runsOf("K7").length % 3] });
      }
    } catch (err) {
      this.crashed = this.d.scrub(err?.message ?? "an error").slice(0, 200);
      this.stop(`an error: ${this.crashed}`);
    }
    // Whatever happened, a run that sent a buy ends with one more look at the whole account.
    let finalFlat = null;
    let left = null;
    if (this.firstBuyAt !== null) {
      try {
        const a = await this.account(5);
        finalFlat = a.flat ? true : a.positions === null || a.open === null ? null : false;
        if (!a.flat) left = a.positions === null || a.open === null ? "the positions or open orders could not be read" : this.describe(a);
      } catch (err) {
        left = `the last look failed: ${this.d.scrub(err?.message ?? "").slice(0, 120)}`;
      }
    } else finalFlat = true;
    const end = { event: "end", stopReason: this.stopReason, crashed: this.crashed, recordFailed: this.recordFailed, finalFlat, left, notFlatSeen: this.notFlatSeen, guardUnread: this.guardUnread, elapsedMs: this.firstBuyAt === null ? 0 : this.now() - this.firstBuyAt, lowestRemaining: this.lowestRemaining, requests: this.total, notRun: pending.map((x) => x.kind), ...(this.kcMode ? { trials: "KC", kcEnd: this.kcEnd } : {}) };
    end.criteria = this.kcMode ? overallKC([...this.all, end]) : overall([...this.all, end]);
    if (!this.kcMode) end.reads = readSummary(this.rows);
    if (!this.rec(end)) end.recordFailed = true;
    const criteria = this.kcMode ? overallKC(this.all) : overall(this.all);
    if (this.kcMode && this.kcEnd && !this.stopReason) this.d.say(`the tries ended: ${this.kcEnd}`);
    if (this.stopReason) this.d.say(`stopped early: ${this.stopReason}`);
    const notFlat = finalFlat !== true || this.notFlatSeen !== null || this.guardUnread || this.rows.some((r) => r.cleanup?.flat !== true);
    if (notFlat) {
      this.d.say("NOT FLAT (or not shown to be flat). Tell Michael at once; his stop is on, and this tool sends nothing more. What is left:");
      for (const r of this.rows) if (r.cleanup?.flat !== true) this.d.say(`  after ${r.trial} ${r.trial === "KC" ? "try" : "run"} ${r.run}: ${r.cleanup?.left ?? "not known"}`);
      if (this.notFlatSeen) this.d.say(`  seen by a guard after a buy: ${this.notFlatSeen}`);
      if (this.guardUnread) this.d.say("  a check between trials could not read the positions or open orders");
      if (finalFlat !== true) this.d.say(`  at the end of the run: ${left ?? "not known"}`);
      else this.d.say("  at the end of the run Alpaca showed no shares and no open orders");
    }
    if (this.recordFailed) this.d.say("The record is not complete, so the clean-ups are not settled and nothing here is a pass.");
    for (const line of criteriaLines(this.all)) this.d.say(line);
    return { refused: null, notFlat, surprise: this.rows.some((r) => r.surprise), broken: this.recordFailed || this.crashed !== null, criteria };
  }
}
