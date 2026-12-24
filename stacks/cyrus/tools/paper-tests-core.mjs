// The working parts of tools/paper-tests.mjs: Michael's two paper tests at Alpaca (his request of 2026-12-23, entry 238 of
// builds/c2-decisions-in-force.md): linked exits after a change, and a sell larger than the holding. Everything that reaches outside (Alpaca,
// Fly, the clock, the record file) is handed in, so the tests run every path against a fake with no network.
// Paper only. Research input for a human decision, never an instruction to act.
//
// THE SAFETY RULES, all enforced here:
//   - One buy a run, of 1 share. A sell is 1 share, except the oversize test's sell of 2. Nothing here can buy a second time, so a short is never
//     bought back: that is Michael's by hand (entry 212).
//   - At most MAX_BODY_SENDS orders and changes in a test, and CLEANUP_SALES sales in its clean-up, which are counted apart so they always have room.
//   - Every order and change is sent once, never again. A cancel of one order goes at most twice. Every wait has a limit and growing gaps.
//   - The market sell for 2 goes only when asked for (`--with-market-sell`): if Alpaca took it, it would fill at once and leave a short.
//   - Client ids start with `ptest-`, never with the worker's `cyrus-`, and are made from the date and the test alone, so each test
//     runs at most once a day, whatever the yes says (a run counts once its buy has reached Alpaca).
//   - The clean-up runs after anything was sent, however the test ended. It sells at most the least of: the run's own shares, the shares Alpaca says are
//     held, and those Alpaca says are free. It never sells while an order of the run is still open or an answer is still unclear.
//   - An order that got no answer and that Alpaca then did not know is never forgotten: with one left the run is never called flat (exit code 3).
//   - KNOWN AND NOT PREVENTED: if the first clean-up sale gets no answer and Alpaca does not know it for 6 seconds, a second one is sent. If the first
//     then lands late after all and Alpaca takes it, the account ends short: exit code 3 and a loud message, for Michael to close by hand.
//   - The account itself (/v2/account) is never read, and records hold only the named fields below.
import { pageOrders } from "../src/order-pages.ts";
import { entryBody, replaceBody, sellBody } from "./trail-trials-core.mjs";

export const TESTS = { "linked-exits": "A", "oversize-sell": "B" };
export const SYMBOLS = ["BAC", "PFE", "T", "VZ", "F"]; // large, liquid, cheap (the builder's choice)
export const PREFIX = "ptest-";
export const MIN_PRICE = 5;
export const MAX_PRICE = 75; // a ceiling on the one share
export const MIN_MINUTES_LEFT = 30; // to Alpaca's close: the run (about 6 minutes at most) and time for Michael to act by hand
export const BODY_MS = 150_000;
export const CLEANUP_MS = 150_000;
export const REQUEST_TIMEOUT_MS = 5_000;
export const MAX_BODY_SENDS = 5;
export const MAX_BODY_REQUESTS = 250;
export const CLEANUP_ROUNDS = 4;
export const CLEANUP_SALES = 3;
export const FLY_GAP_MS = 5_000;
export const LINK_MS = 1_000; // the other exit cancelled within this of the sale reads as the link (measured 2026-11-17 to 2026-12-01: about 2 ms)
const ABSENT_READS = 4;
const ABSENT_MS = 6_000;
const LAST_LOOK_MS = [5_000, 10_000, 20_000]; // the waits before each last look for an order that Alpaca did not know
const EPS = 1e-9;
const FINAL = new Set(["filled", "canceled", "expired", "rejected", "replaced", "done_for_day"]);
const IN_FORCE = new Set(["new", "accepted", "held", "partially_filled", "filled"]);
const GONE_CODE = 40410000; // "position does not exist": the only answer that means 0 shares
// A refusal counts as "for its quantity" by Alpaca's words, not its code: 40310000 came with "insufficient qty available for order" on 2026-11-17, but the
// same code may cover other refusals (not verified), and how Alpaca words a refused short sale is not known. Any other words settle nothing.
export const quantityRefusal = (r) => Boolean(r.refused) && (r.status === 403 || r.status === 422) && /insufficient qty|\bshort(?:ing)?\b/i.test(String(r.json?.message ?? ""));

const cents = (x) => (Math.floor(x * 100 + 1e-9) / 100).toFixed(2);
const when = (s) => (s ? Date.parse(s) : NaN);
const isStop = (o) => o?.type === "stop";
const isLimit = (o) => o?.type === "limit";
export const pick = (o) =>
  o ? { id: o.id, client_order_id: o.client_order_id, symbol: o.symbol, side: o.side, type: o.type, order_class: o.order_class, qty: o.qty, status: o.status, limit_price: o.limit_price ?? null, stop_price: o.stop_price ?? null, filled_qty: o.filled_qty ?? "0", filled_avg_price: o.filled_avg_price ?? null, replaces: o.replaces ?? null, replaced_by: o.replaced_by ?? null, created_at: o.created_at ?? null, submitted_at: o.submitted_at ?? null, filled_at: o.filled_at ?? null, canceled_at: o.canceled_at ?? null, replaced_at: o.replaced_at ?? null } : null;

// Alpaca's refusal, as it came, less anything that names an account.
export function answerOf(status, json, scrub) {
  const clean = (s) => scrub(String(s ?? "")).replace(/\baccount(?:\s+(?:number|id))?[\s:#]+\S*\d\S*/gi, "account <removed>").slice(0, 400);
  const j = json ?? {};
  const out = { status, code: j.code ?? null, message: j.message === undefined ? null : clean(j.message) };
  for (const k of ["symbol", "available", "existing_qty", "held_for_orders"]) if (j[k] !== undefined) out[k] = clean(j[k]);
  return out;
}

// The one sentence a yes must hold, whatever else it says (where and when he wrote it, what else he allows).
export const yesSentence = (date, test, market) => `Yes, run ${test} once on ${date}${market ? " and include the market sell for 2" : ""}.`;
// Why this yes does not fit this run, or null. Capitals, repeated spaces and line breaks do not matter. The sentence must be there whole and end there (a
// full stop, or the end of the text), so nothing like "without" or "but not" can follow it; "yes, run" may stand in the text only once, so one text never
// serves two dates or two tests; and the market sell must be in the yes exactly when it is in the command. A "no" or "not" before the sentence, or a
// "do not run" (send, include, start) after it, refuses too.
export function yesProblem(yes, date, test, market) {
  const y = String(yes ?? "").toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();
  if (y.length < 12) return 'no written yes from Michael: refused without --michael-yes "<where and when he wrote it, and its words>"; one written yes for each run';
  const needs = `the yes must hold this exact sentence: "${yesSentence(date, test, market)}"`;
  if (y.split("yes, run").length !== 2) return `${needs}, and "yes, run" only once`;
  if (!market && y.includes("include the market sell for 2")) return "the yes speaks of the market sell for 2 and the command does not (--with-market-sell); they must match";
  const sentence = yesSentence(date, test, market).toLowerCase().slice(0, -1);
  const at = y.indexOf(sentence);
  if (at < 0) return needs;
  if (!/^(?:\.(?!\w)|$)/.test(y.slice(at + sentence.length))) return `${needs}, ending there`;
  if (/\b(?:no|not|never|nor|neither|without|unless|cannot|\w+n't)\b/.test(y.slice(0, at))) return `${needs}, with no "no" or "not" before it`;
  if (/\b(?:not|never|cannot|\w+n't) (?:run|send|include|start)\b/.test(y.slice(at + sentence.length))) return "the yes takes itself back further on";
  return null;
}

// The command line. Returns { problem } or the options. `--plan` needs only the test's name.
export function parseArgs(argv) {
  const known = new Set(["--test", "--michael-yes", "--date", "--dir", "--reviewed", "--out", "--symbol"]);
  const v = {};
  let plan = false;
  let market = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--plan") plan = true;
    else if (argv[i] === "--with-market-sell") market = true;
    else if (!known.has(argv[i])) return { problem: `unknown argument ${argv[i].slice(0, 40)}` };
    else if (v[argv[i]] !== undefined) return { problem: `${argv[i]} is given twice` };
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith("--")) return { problem: `${argv[i]} needs a value` };
    else {
      v[argv[i]] = argv[i + 1];
      i++;
    }
  }
  const test = v["--test"];
  if (!Object.hasOwn(TESTS, test ?? "")) return { problem: `--test must be exactly ${Object.keys(TESTS).join(" or ")}` };
  const symbol = v["--symbol"] ?? SYMBOLS[0];
  if (!SYMBOLS.includes(symbol)) return { problem: `--symbol must be one of ${SYMBOLS.join(", ")}` };
  if (market && test !== "oversize-sell") return { problem: "--with-market-sell goes only with oversize-sell" };
  if (plan) return { plan, test, symbol, market };
  const yes = (v["--michael-yes"] ?? "").trim();
  if (yes.length < 12) return { problem: yesProblem(yes) };
  if (!/^\d{4}-\d\d-\d\d$/.test(v["--date"] ?? "")) return { problem: "--date YYYY-MM-DD is required" };
  const y = yesProblem(yes, v["--date"], test, market);
  if (y) return { problem: y };
  if (!/^[0-9a-f]{7,40}$/.test(v["--reviewed"] ?? "")) return { problem: "--reviewed <commit> is required" };
  if (!v["--dir"] || !v["--out"]) return { problem: "--dir and --out are required" };
  return { plan, test, symbol, market, yes, date: v["--date"], dir: v["--dir"], reviewed: v["--reviewed"], out: v["--out"] };
}

export function planLines(test, symbol, market = false) {
  const start = ["PLAN ONLY: nothing is read, sent or called.", `Test ${test} on 1 share of ${symbol}, Alpaca paper only.`, "First, all of these or it refuses: Michael's yes; today's date; this test not run yet today; Fly shows every worker machine stopped, twice; the market open with 30 minutes or more left; no positions; no open orders; shorting off; a fresh price from 5 to 75 dollars. The machines are read once more just before the buy."];
  const body =
    test === "linked-exits"
      ? ["1. Buy 1 share at market with a take-profit 5 percent above and a stop 5 percent below.", "2. Change the take-profit to 4 percent above; read both exits.", "3. Change the stop to 4 percent below; read both exits.", "4. Change the take-profit to 1 cent under the bid, as the close-out does, so it sells (one more change at a fresh price if it does not).", "5. Send no cancel, and look for up to 10 seconds whether Alpaca cancels the stop on its own."]
      : ["1. Buy 1 share at market. It has no stop during this test.", "2. Send a limit sell for 2, 5 percent above the price, so that it cannot fill if it is taken.", "3. Only if that was refused for its quantity: a limit sell for 1 at the same price, which should be taken and then holds the share.", "4. Send the limit sell for 2 again, with the share held by that order.", ...(market ? ["5. Cancel the sell for 1 and wait until it is gone.", "6. Only if both were refused for their quantity: a MARKET sell for 2, the stack's own kind. IF ALPACA TAKES IT, IT FILLS AT ONCE AND LEAVES THE ACCOUNT SHORT; the cancel would come too late, and the short is Michael's to close by hand."] : ["No market sell for 2 is sent (that needs --with-market-sell and a yes that names it)."]), "Any sell for 2 that is taken is cancelled at once and no further test sell goes out."];
  return [...start, ...body, "Last, always: cancel what is open, sell the share if it is still held, and look that the account is flat. It never buys a second time."];
}

// Every machine must read exactly "stopped", and there must be at least one. Null when so, else why not.
export function machinesProblem(machines) {
  if (!Array.isArray(machines)) return "Fly's machine list could not be read, so the worker is not shown stopped";
  if (machines.length === 0) return "Fly's machine list is empty, so the worker is not shown stopped";
  const other = machines.filter((m) => m?.state !== "stopped");
  return other.length ? `the worker is not stopped (${other.map((m) => String(m?.state ?? "unknown").slice(0, 20)).join(", ")})` : null;
}

// A usable price from one snapshot: a fresh two-sided quote, not wide. Null otherwise.
export function quoteOf(snap, nowMs) {
  const bid = Number(snap?.latestQuote?.bp);
  const ask = Number(snap?.latestQuote?.ap);
  const age = nowMs - when(snap?.latestQuote?.t);
  if (!(bid > 0) || !(ask >= bid) || !(age <= 10_000) || ask - bid > Math.max(0.03, bid * 0.004) + EPS) return null;
  return { bid, ask, ageMs: age };
}

export const runTag = (date, test) => `${PREFIX}${date.replaceAll("-", "")}-${TESTS[test]}`;

class End extends Error {}

export class PaperTestRunner {
  constructor(d) {
    this.d = d;
    this.tag = runTag(d.date, d.test);
    this.known = new Map(); // order id -> its last read
    this.unclear = new Map(); // client id -> { kind, n, first, last }
    this.dropped = new Map(); // client id -> kind: no answer came, and Alpaca did not know it later; it may still land
    this.cleanupIds = new Set();
    this.cancels = new Map();
    this.bodySends = 0;
    this.sales = 0;
    this.bought = false;
    this.requests = 0;
    this.cleaning = false;
    this.stopReason = null;
    this.deadline = Infinity;
    this.result = { verdict: "NOT SETTLED", why: "the test did not reach its end", steps: [] };
    this.notes = [];
    this.recordFailed = false;
  }
  now() {
    return this.d.clock.now();
  }
  // Called by Ctrl-C or a closed window: the test stops at its next step, and the clean-up runs.
  stop(why) {
    this.stopReason ??= why;
  }
  rec(row) {
    try {
      this.d.record({ at: new Date(this.now()).toISOString(), ...row });
      return true;
    } catch {
      this.recordFailed = true;
      this.stop("the record could not be written");
      return false;
    }
  }
  check() {
    if (this.cleaning) return;
    if (this.stopReason) throw new End(`stopped: ${this.stopReason}`);
    if (this.now() >= this.deadline) throw new End("the time limit");
    if (this.requests >= MAX_BODY_REQUESTS) throw new End("the request limit");
  }
  // One request, never retried here. `refused` is a definite no (a 4xx other than 408); anything else that is not a 2xx is unclear.
  async req(method, path, body = null, host = "trade") {
    this.requests++;
    try {
      const r = await this.d.http({ host, method, path, body, timeoutMs: REQUEST_TIMEOUT_MS });
      if (r.status === 429) this.stop("Alpaca's rate limit");
      const ok = r.status >= 200 && r.status < 300;
      return { ok, refused: !ok && r.status >= 400 && r.status < 500 && r.status !== 408, status: r.status, json: r.json };
    } catch (err) {
      return { ok: false, refused: false, status: 0, json: { message: this.d.scrub(err?.message ?? "no answer").slice(0, 120) } };
    }
  }
  // Waits for `look` to give something truthy: gaps grow from `gap` to 2 s, at most `ms` in all.
  async until(look, ms, gap = 300) {
    const end = Math.min(this.now() + ms, this.deadline);
    for (let g = gap; ; g = Math.min(g * 1.5, 2_000)) {
      this.check();
      const x = await look();
      if (x) return x;
      if (this.now() + g > end) return null;
      await this.d.clock.sleep(g);
    }
  }
  // A read that must work: at most 3 tries, 0.5 s and 1 s apart.
  async read(path, host = "trade") {
    let r;
    for (let i = 0; i < 3; i++) {
      if (i) await this.d.clock.sleep(500 * i);
      r = await this.req("GET", path, null, host);
      if (r.ok || r.refused) return r;
    }
    return r;
  }
  track(o) {
    if (!o?.id) return;
    const before = this.known.get(o.id);
    // A final order never goes back to an earlier state because of a slower read.
    if (!before || !FINAL.has(before.status) || FINAL.has(o.status)) this.known.set(o.id, pick(o));
    for (const l of o.legs ?? []) this.track(l);
  }
  async order(id) {
    const r = await this.req("GET", `/v2/orders/${id}?nested=true`);
    if (!r.ok || !r.json?.id) return null;
    this.track(r.json);
    return this.known.get(r.json.id);
  }

  // ---- the one door for anything that sends or changes an order ----
  async send(kind, method, path, body) {
    const id = body.client_order_id;
    if (typeof id !== "string" || !id.startsWith(PREFIX)) throw new Error("refusing an order without the test's own client id");
    if (kind === "buy") {
      if (this.bought) throw new Error("refusing a second buy");
      if (body.side !== "buy" || body.qty !== "1" || body.symbol !== this.d.symbol) throw new Error("refusing a buy that is not 1 share of the stock");
    } else if (method === "POST") {
      if (body.side !== "sell" || body.symbol !== this.d.symbol) throw new Error("refusing a sell of another stock");
      if (kind === "probe" && body.type !== "limit" && this.d.market !== true) throw new Error("refusing a market sell for 2 that was not asked for");
      if (body.qty !== (kind === "probe" && this.d.test === "oversize-sell" ? "2" : "1")) throw new Error("refusing this sell's quantity");
    }
    if (kind === "cleanup") {
      if (this.sales >= CLEANUP_SALES) throw new Error("the clean-up's sales are used up");
      this.sales++;
      this.cleanupIds.add(id);
    } else {
      this.check();
      if (this.bodySends >= MAX_BODY_SENDS) throw new End("the order limit");
      this.bodySends++;
    }
    if (kind === "buy") this.bought = true;
    const sentAt = this.now();
    const r = await this.req(method, path, body);
    if (r.ok && r.json?.id) this.track(r.json);
    else if (!r.refused) this.unclear.set(id, { kind, n: 0, first: null, last: -Infinity });
    const row = { event: "sent", kind, method, body, sentAt: new Date(sentAt).toISOString(), answerMs: this.now() - sentAt, accepted: Boolean(r.ok && r.json?.id), order: r.ok ? pick(r.json) : null, legs: r.ok ? (r.json?.legs ?? []).map(pick) : [], answer: r.ok ? { status: r.status } : answerOf(r.status, r.json, this.d.scrub) };
    this.rec(row);
    return { ...r, accepted: row.accepted, answer: row.answer };
  }
  async cancel(id) {
    if ((this.cancels.get(id) ?? 0) >= 2) return;
    this.cancels.set(id, (this.cancels.get(id) ?? 0) + 1);
    const r = await this.req("DELETE", `/v2/orders/${id}`);
    this.rec({ event: "cancel", id, answer: r.ok ? { status: r.status } : answerOf(r.status, r.json, this.d.scrub) });
  }

  // ---- reads of the account ----
  // Shares held of the stock: negative for a short; null when not known.
  async held() {
    const r = await this.req("GET", `/v2/positions/${this.d.symbol}`);
    if (r.status === 404 && r.json?.code === GONE_CODE) return { qty: 0, available: 0 };
    const q = r.json?.qty === undefined || r.json?.qty === null || r.json?.qty === "" ? NaN : Number(r.json.qty);
    if (!r.ok || !Number.isFinite(q)) return null;
    const a = r.json.qty_available === undefined || r.json.qty_available === null ? q : Number(r.json.qty_available);
    return { qty: r.json.side === "short" ? -Math.abs(q) : q, available: Number.isFinite(a) ? a : 0 };
  }
  async openOrders() {
    try {
      const r = await pageOrders({
        after: "2020-01-01T00:00:00Z", // every open order, however old
        fetchPage: async (after) => {
          const p = await this.read(`/v2/orders?status=open&nested=true&limit=500&direction=asc&after=${encodeURIComponent(after)}`);
          if (!p.ok || !Array.isArray(p.json)) throw new Error("unread");
          return p.json;
        },
        idOf: (o) => String(o.id),
        timeOf: (o) => o.submitted_at ?? o.created_at ?? null,
        maxPages: 5,
        now: () => this.now(),
        sleep: (ms) => this.d.clock.sleep(ms),
      });
      return r.complete || r.orders.length ? r.orders : null;
    } catch {
      return null;
    }
  }
  async account() {
    const p = await this.read("/v2/positions");
    const positions = p.ok && Array.isArray(p.json) ? p.json.map((x) => ({ symbol: String(x.symbol), qty: x.side === "short" ? -Math.abs(Number(x.qty)) : Number(x.qty) })) : null;
    const open = await this.openOrders();
    return { positions, open: open?.map(pick) ?? null, flat: positions?.length === 0 && open?.length === 0 };
  }
  async price() {
    const r = await this.read(`/v2/stocks/snapshots?symbols=${this.d.symbol}&feed=iex`, "data");
    return r.ok ? quoteOf(r.json?.[this.d.symbol], this.now()) : null;
  }
  async machines() {
    return machinesProblem(await Promise.resolve().then(() => this.d.fly()).catch(() => null));
  }

  // ---- the checks before anything is sent ----
  async guards() {
    const out = [];
    const { d } = this;
    if (!Object.hasOwn(TESTS, d.test)) out.push("the test's name is not one of the two");
    const y = yesProblem(d.yes, d.date, d.test, d.market === true);
    if (y) out.push(y);
    if (d.market === true && d.test !== "oversize-sell") out.push("the market sell goes only with oversize-sell");
    if (!SYMBOLS.includes(d.symbol)) out.push("the stock is not on the list");
    if (d.nyDate(this.now()) !== d.date) out.push(`today is ${d.nyDate(this.now())}, not ${d.date}`);
    if (out.length) return out;
    let m = await this.machines();
    if (!m) {
      await d.clock.sleep(FLY_GAP_MS);
      m = await this.machines();
    }
    if (m) return [m];
    const c = await this.read("/v2/clock");
    const t = when(c.json?.timestamp);
    const left = (when(c.json?.next_close) - t) / 60_000;
    if (!c.ok || c.json?.is_open !== true) out.push("Alpaca's clock does not say the market is open");
    else if (!(left >= MIN_MINUTES_LEFT)) out.push(`less than ${MIN_MINUTES_LEFT} minutes to Alpaca's close`);
    if (c.ok && !(Math.abs(t - this.now()) <= 30_000)) out.push("this Mac's clock is more than 30 seconds from Alpaca's");
    const cfg = await this.read("/v2/account/configurations");
    if (!cfg.ok || cfg.json?.no_shorting !== true) out.push("Alpaca does not say that shorting is off");
    const a = await this.account();
    if (a.positions === null) out.push("the positions could not be read");
    else if (a.positions.length) out.push(`positions are held (${a.positions.length})`);
    if (a.open === null) out.push("the open orders could not be read");
    else if (a.open.length) out.push(`orders are open (${a.open.length})`);
    const used = await this.read(`/v2/orders:by_client_order_id?client_order_id=${this.tag}-buy`);
    if (used.ok) out.push("this test has already been run today; one run of each test a day");
    else if (used.status !== 404) out.push("whether this test was already run today could not be read");
    const p = await this.price();
    if (!p) out.push(`no fresh, narrow quote for ${d.symbol}`);
    else if (!(p.bid >= MIN_PRICE && p.ask <= MAX_PRICE)) out.push(`the price is outside ${MIN_PRICE} to ${MAX_PRICE} dollars`);
    return out;
  }

  // ---- the two tests ----
  async buy(bodyFor) {
    const p = await this.price();
    if (!p || !(p.bid >= MIN_PRICE && p.ask <= MAX_PRICE)) throw new End("no usable price for the buy");
    const m = await this.machines();
    if (m) throw new End(m);
    const body = bodyFor(p, `${this.tag}-buy`);
    if (!this.rec({ event: "begin", test: this.d.test, clientOrderId: body.client_order_id, symbol: this.d.symbol, qty: 1, price: p })) throw new End("the record could not be written");
    const r = await this.send("buy", "POST", "/v2/orders", body);
    if (!r.accepted) throw new End(r.refused ? "the buy was refused" : "the buy got no clear answer");
    const o = await this.until(async () => {
      const x = await this.order(r.json.id);
      return x && FINAL.has(x.status) ? x : null;
    }, 15_000);
    if (o?.status !== "filled") throw new End("the buy did not fill in 15 seconds");
    return o;
  }
  // One change of an exit, then both exits read until the new one is in force and the old one reads replaced (at most 5 s).
  async change(label, oldId, otherId, change, clientId) {
    const r = await this.send("replace", "PATCH", `/v2/orders/${oldId}`, replaceBody({ ...change, clientOrderId: clientId }));
    if (!r.accepted) throw new End(`${label}: ${r.refused ? "refused" : "no clear answer"}`);
    const newId = r.json.id;
    const seen = await this.until(async () => {
      const n = await this.order(newId);
      const o = await this.order(oldId);
      return n && o && (IN_FORCE.has(n.status) || FINAL.has(n.status)) && FINAL.has(o.status) ? { n, o } : null;
    }, 5_000);
    const other = await this.order(otherId);
    const step = { step: label, oldId, newId, replaces: seen?.n.replaces ?? null, replacedBy: seen?.o.replaced_by ?? null, oldStatus: seen?.o.status ?? null, newStatus: seen?.n.status ?? null, otherId, otherStatus: other?.status ?? null, linkedBack: seen?.n.replaces === oldId };
    this.result.steps.push(step);
    this.rec({ event: "step", ...step });
    return { newId, step };
  }
  async linkedExits() {
    const R = this.result;
    const id = (x) => `${this.tag}-${x}`;
    const entry = await this.buy((p, clientOrderId) => entryBody({ symbol: this.d.symbol, qty: 1, stopPrice: p.bid * 0.95, takeProfitPrice: p.ask * 1.05, clientOrderId }));
    const fill = Number(entry.filled_avg_price);
    const legs = await this.until(async () => {
      const r = await this.req("GET", `/v2/orders/${entry.id}?nested=true`);
      if (r.ok) this.track(r.json);
      const tp = r.json?.legs?.find(isLimit);
      const stop = r.json?.legs?.find(isStop);
      return tp && stop && IN_FORCE.has(tp.status) && IN_FORCE.has(stop.status) ? { tp, stop } : null;
    }, 8_000);
    if (!legs || !(fill > 0)) throw new End("the two exits were not seen in force");
    let tpId = legs.tp.id;
    let stopId = legs.stop.id;
    const alive = (s) => s === "new" || s === "accepted" || s === "held";
    const a = await this.change("take-profit moved, still far away", tpId, stopId, { limitPrice: fill * 1.04 }, id("tp1"));
    tpId = a.newId;
    if (!alive(a.step.otherStatus)) throw new End("after the first change the stop was not seen waiting");
    const b = await this.change("stop raised, still far away", stopId, tpId, { stopPrice: fill * 0.96 }, id("st1"));
    stopId = b.newId;
    if (!alive(b.step.otherStatus) || !alive(b.step.newStatus)) throw new End("after the second change the exits were not both seen waiting");
    let sold = null;
    for (const n of [2, 3]) {
      const p = await this.price();
      const limit = p ? Number(cents(p.bid - 0.01)) : NaN;
      if (!(limit > fill * 0.96 + 0.02)) throw new End("no usable price to sell at, or the price is near the stop");
      if (Number(this.known.get(tpId)?.limit_price) === limit) break;
      const m = await this.change(`take-profit moved to 1 cent under the bid (${n - 1})`, tpId, stopId, { limitPrice: limit }, id(`tp${n}`));
      tpId = m.newId;
      sold = await this.until(async () => {
        const x = await this.order(tpId);
        return x && FINAL.has(x.status) ? x : null;
      }, 12_000);
      if (sold) break;
    }
    if (sold?.status !== "filled") {
      R.why = sold ? `the moved take-profit ended ${sold.status}, not sold` : "the moved take-profit did not sell in time";
      return;
    }
    // No cancel has been sent: whatever happens to the stop now is Alpaca's doing.
    const stop = (await this.until(async () => {
      const x = await this.order(stopId);
      return x && FINAL.has(x.status) ? x : null;
    }, 10_000)) ?? (await this.order(stopId));
    const gapMs = when(stop?.canceled_at) - when(sold.filled_at);
    Object.assign(R, { takeProfit: sold, stop, gapMs: Number.isFinite(gapMs) ? gapMs : null, cancelsSentByUs: this.cancels.size });
    if (!stop) R.why = "the stop could not be read after the sale";
    else if (stop.status === "canceled" && this.cancels.size === 0 && Number(stop.filled_qty) === 0 && gapMs >= -10 && gapMs <= LINK_MS) Object.assign(R, { verdict: "LINKED", why: `the changed take-profit sold and Alpaca cancelled the changed stop itself ${gapMs} ms later; only this direction was tested, on paper` });
    else if (stop.status === "canceled") R.why = "the stop was cancelled, but its time does not show that the sale did it";
    else if (stop.status === "filled" || !FINAL.has(stop.status)) Object.assign(R, { verdict: "NOT LINKED", why: `the take-profit sold and the stop still read ${stop.status} afterwards` });
    else R.why = `the stop ended ${stop.status}`;
  }
  // One sell for 2 with 1 held. "refused" only when Alpaca refused it for its quantity (quantityRefusal); a taken one is cancelled at once.
  async probe(label, body) {
    const r = await this.send("probe", "POST", "/v2/orders", body);
    const outcome = r.accepted ? "TAKEN" : !r.refused ? "unclear" : quantityRefusal(r) ? "refused" : "refused for another reason";
    const step = { step: label, outcome, answer: r.answer };
    this.result.steps.push(step);
    if (r.accepted) {
      // The verdict first: a stop or a time limit during the wait below must not lose it.
      Object.assign(this.result, { verdict: "ACCEPTED", why: `${label}: Alpaca took a sell for 2 with 1 held` });
      await this.cancel(r.json.id);
      const o = await this.until(async () => {
        const x = await this.order(r.json.id);
        return x && FINAL.has(x.status) ? x : null;
      }, 6_000);
      step.after = pick(o ?? this.known.get(r.json.id));
    }
    this.rec({ event: "step", ...step });
    if (outcome === "TAKEN" && step.after?.status === "rejected") Object.assign(this.result, { verdict: "TAKEN, THEN REJECTED", why: `${label}: Alpaca answered yes, then rejected it` });
    if (outcome !== "TAKEN" && outcome !== "refused") this.result.why = `${label}: ${outcome}`;
    if (outcome !== "refused") throw new End(this.result.why);
  }
  async oversizeSell() {
    const { symbol } = this.d;
    const id = (x) => `${this.tag}-${x}`;
    await this.buy((_p, client_order_id) => ({ symbol, qty: "1", side: "buy", type: "market", time_in_force: "day", client_order_id }));
    const free = () => this.until(async () => {
      const h = await this.held();
      return h?.qty === 1 && h.available === 1;
    }, 6_000);
    if (!(await free())) throw new End("Alpaca did not show 1 share held and free");
    const p = await this.price();
    if (!p) throw new End("no usable price for the far sells");
    const far = (qty, client_order_id) => ({ symbol, qty, side: "sell", type: "limit", time_in_force: "day", limit_price: cents(p.ask * 1.05), client_order_id });
    await this.probe("limit sell for 2, the 1 share free", far("2", id("over1")));
    const c = await this.send("control", "POST", "/v2/orders", far("1", id("hold")));
    this.result.steps.push({ step: "limit sell for 1, the same price", outcome: c.accepted ? "taken, as it should be" : "not taken", answer: c.answer });
    const live = c.accepted && (await this.until(async () => IN_FORCE.has((await this.order(c.json.id))?.status), 5_000));
    if (!live) throw new End("the sell for 1 was not taken, so the refusal before it proves nothing");
    await this.probe("limit sell for 2, the share held by an open sell", far("2", id("over2")));
    const words = () => `its last words: "${this.result.steps.at(-1).answer.message}"`;
    if (this.d.market !== true) {
      Object.assign(this.result, { verdict: "REFUSED", why: `Alpaca refused both limit sells for 2 with 1 held, for their quantity, and took the sell for 1; ${words()}; no market sell was tried` });
      return;
    }
    await this.cancel(c.json.id);
    const gone = await this.until(async () => {
      const x = await this.order(c.json.id);
      return x && FINAL.has(x.status) ? x : null;
    }, 8_000);
    if (gone?.status !== "canceled" || !(await free())) throw new End("the sell for 1 could not be cleared, so the market sell for 2 was not sent");
    await this.probe("market sell for 2, the stack's own kind, the 1 share free", sellBody(symbol, 2, id("over3")));
    Object.assign(this.result, { verdict: "REFUSED", why: `Alpaca refused all three sells for 2 with 1 held, for their quantity, and took the sell for 1; ${words()} (the market sell)` });
  }

  // ---- the clean-up ----
  // The run's own shares by its order records (a replaced order's fills are counted in the order that replaced it).
  net() {
    let n = 0;
    for (const o of this.known.values()) if (o.status !== "replaced") n += (o.side === "buy" ? 1 : -1) * Number(o.filled_qty ?? 0);
    return n;
  }
  unknown() {
    return [...this.unclear.keys(), ...this.dropped.keys()];
  }
  openOwn() {
    return [...this.known.values()].filter((o) => !FINAL.has(o.status));
  }
  landed(kind, order) {
    this.track(order);
    if (kind === "probe") Object.assign(this.result, { verdict: order.status === "rejected" ? "TAKEN, THEN REJECTED" : "ACCEPTED", why: `a sell for 2 with 1 held got no clear answer, and Alpaca then knew the order (${order.status})` });
  }
  // One last look, after 5, 10 and 20 s more, for the orders Alpaca did not know. True when one has landed or the account is not flat any more.
  async lastLook() {
    for (const ms of LAST_LOOK_MS) {
      await this.d.clock.sleep(ms);
      let found = false;
      for (const [id, kind] of [...this.dropped]) {
        const r = await this.req("GET", `/v2/orders:by_client_order_id?client_order_id=${encodeURIComponent(id)}`);
        if (!r.ok || !r.json?.id) continue;
        this.dropped.delete(id);
        this.landed(kind, r.json);
        found = true;
      }
      if (found) return true;
    }
    return !(await this.account()).flat;
  }
  // Reads every order of the run that is not final, whatever replaced one, and every unclear answer by its client id. True when all are settled.
  async settle() {
    let unread = 0;
    for (const [id, u] of [...this.unclear]) {
      if (this.now() - u.last < 1_000) continue;
      const r = await this.req("GET", `/v2/orders:by_client_order_id?client_order_id=${encodeURIComponent(id)}`);
      u.last = this.now();
      if (r.ok && r.json?.id) {
        this.unclear.delete(id);
        this.landed(u.kind, r.json);
      } else if (r.status === 404) {
        u.n++;
        u.first ??= this.now();
        // Taken as never landed only after 4 such answers over 6 s, and a buy never is.
        if (u.kind !== "buy" && u.n >= ABSENT_READS && this.now() - u.first >= ABSENT_MS) {
          this.unclear.delete(id);
          // A change of an exit cannot land once that exit is over, and it is over before the account is called flat. Anything else might land later.
          if (u.kind !== "replace") this.dropped.set(id, u.kind);
          this.notes.push(`${id}: Alpaca does not know it after ${u.n} reads`);
        }
      }
    }
    const asked = new Set();
    for (let i = 0; i < 20; i++) {
      const o = [...this.known.values()].find((x) => !asked.has(x.id) && (!FINAL.has(x.status) || (x.status === "replaced" && x.replaced_by && !this.known.has(x.replaced_by))));
      if (!o) break;
      asked.add(o.id);
      if (!(await this.order(o.status === "replaced" ? o.replaced_by : o.id))) unread++;
    }
    return unread === 0 && this.unclear.size === 0 && this.openOwn().length === 0;
  }
  async cleanUp() {
    this.cleaning = true;
    this.deadline = this.now() + CLEANUP_MS;
    let short = null;
    let looked = false;
    let rounds = CLEANUP_ROUNDS;
    for (let round = 1; round <= rounds && this.now() < this.deadline; round++) {
      if (round > 1) await this.d.clock.sleep(1_000 * 2 ** (round - 2));
      await this.settle();
      for (const o of this.openOwn()) if (!this.cleanupIds.has(o.client_order_id) && o.status !== "pending_cancel" && o.status !== "pending_replace") await this.cancel(o.id);
      if (!(await this.until(() => this.settle(), 15_000, 400))) {
        this.notes.push(`round ${round}: ${this.openOwn().length} own order(s) still open, ${this.unclear.size} unclear; nothing sold`);
        continue;
      }
      const net = this.net();
      // The position can lag the order records: read until both agree, at most 5 s.
      let h = null;
      await this.until(async () => {
        h = (await this.held()) ?? h;
        return h !== null && Math.abs(h.qty - net) < EPS;
      }, 5_000, 400);
      if (h === null) {
        this.notes.push(`round ${round}: the position could not be read; nothing sold`);
        continue;
      }
      if (h.qty < 0) {
        short = h.qty;
        break;
      }
      if (h.qty > net + EPS) this.notes.push(`round ${round}: ${h.qty} held but the run owns ${net}; only its own is sold`);
      if (Math.floor(Math.min(net, h.qty, h.available) + EPS) >= 1 && this.sales < CLEANUP_SALES) {
        const s = await this.send("cleanup", "POST", "/v2/orders", sellBody(this.d.symbol, 1, `${this.tag}-x${this.sales + 1}`));
        if (s.refused) {
          this.notes.push(`round ${round}: the sale was refused (${s.status})`);
          continue;
        }
        if (!(await this.until(() => this.settle(), 12_000, 400))) continue;
      }
      const flat = await this.until(async () => {
        const a = await this.account();
        const s = a.positions?.find((x) => x.qty < 0);
        if (s) short = s.qty;
        return a.flat;
      }, 6_000, 500);
      if (flat && this.dropped.size > 0) {
        if (looked || !(await this.lastLook())) break;
        // It landed: two more rounds at the least, and 60 s for them, once a run.
        looked = true;
        rounds = Math.max(rounds, round + 2);
        this.deadline = Math.max(this.deadline, this.now() + 60_000);
        continue;
      }
      if (flat && this.net() === 0) return { flat: true, short: null, rounds: round };
      if (flat) this.notes.push(`round ${round}: the account is flat, but the run's own records add up to ${this.net()}`);
      if (short !== null) break;
    }
    const a = await this.account();
    short = a.positions?.find((x) => x.qty < 0)?.qty ?? short;
    return { flat: false, short, positions: a.positions, open: a.open, unclear: this.unknown() };
  }
  leftLines(c) {
    const { symbol } = this.d;
    const late = c.unclear?.length ? [`No clear answer came about ${c.unclear.join(", ")}: it MAY STILL LAND and sell or buy. Look at Orders and Positions again after a few minutes, and once more before the worker is started.`] : [];
    if (c.short !== null && c.short !== undefined)
      return [`*** MICHAEL: THE PAPER ACCOUNT IS SHORT ${Math.abs(c.short)} ${symbol}. ***`, "This script never buys back. By hand, now: open Alpaca's website, choose the PAPER account, Orders: cancel anything open;", `then Positions, ${symbol} (a minus number), Close Position (this buys ${Math.abs(c.short)} back), and look that the list is empty.`, "Do that before the worker is started: the worker cannot close a short.", ...late];
    const held = c.positions === null || c.positions === undefined ? "the positions could not be read" : c.positions.length ? c.positions.map((x) => `${x.qty} ${x.symbol}`).join(", ") + " held" : "no shares held";
    const open = c.open === null || c.open === undefined ? "the open orders could not be read" : `${c.open.length} open order(s)`;
    return [`*** MICHAEL: NOT SHOWN FLAT: ${held}; ${open}. ***`, ...late, "By hand, now: open Alpaca's website, choose the PAPER account, Orders: cancel anything open; then Positions: Close Position on anything left; look again after a minute.", "A share left has no stop unless Orders shows one. Leave the worker stopped until the account is flat."];
  }

  async run() {
    const { d } = this;
    let problems;
    try {
      problems = await this.guards();
    } catch (err) {
      problems = [`a check failed: ${d.scrub(err?.message ?? "").slice(0, 160)}`];
    }
    if (this.stopReason) problems.push(this.stopReason);
    if (!this.rec({ event: "start", test: d.test, symbol: d.symbol, yes: d.scrub(d.yes).slice(0, 300), tag: this.tag, problems })) problems.push("the record could not be written");
    if (problems.length) {
      for (const p of problems) d.say(`refused: ${p}`);
      return { code: 2, refused: problems };
    }
    this.deadline = this.now() + BODY_MS;
    this.requests = 0;
    let ended = "complete";
    let error = false;
    try {
      await (d.test === "linked-exits" ? this.linkedExits() : this.oversizeSell());
    } catch (err) {
      ended = d.scrub(err?.message ?? "an error").slice(0, 200);
      error = !(err instanceof End);
      if (this.result.verdict === "NOT SETTLED") this.result.why = ended;
    }
    let c = { flat: true, short: null, rounds: 0 };
    if (this.bodySends > 0) {
      try {
        c = await this.cleanUp();
      } catch (err) {
        this.notes.push(`the clean-up failed: ${d.scrub(err?.message ?? "").slice(0, 160)}`);
        c = { flat: false, short: null, positions: null, open: null, unclear: this.unknown() };
      }
    }
    this.rec({ event: "end", ended, result: this.result, cleanup: c, notes: this.notes, orders: [...this.known.values()], sends: this.bodySends, cleanupSales: this.sales });
    d.say(`TEST ${d.test}: ${this.result.verdict}. ${this.result.why}.`);
    for (const s of this.result.steps) d.say(`  ${s.step}: ${s.outcome ? `${s.outcome}; answer ${JSON.stringify(s.answer)}` : `new order ${s.newStatus}, old order ${s.oldStatus}, the other exit ${s.otherStatus}`}`);
    for (const n of this.notes) d.say(`  note: ${n}`);
    if (c.flat) d.say("The account is flat: no shares and no open orders.");
    else for (const l of this.leftLines(c)) d.say(l);
    if (this.recordFailed) d.say("The record is not complete.");
    return { code: c.flat && !error && !this.recordFailed ? 0 : 3, refused: null, verdict: this.result.verdict, cleanup: c };
  }
}
