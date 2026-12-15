// THE TRAILING STOP, WITH AN UNCAPPED MODE (Michael's approvals of 2026-11-30; the design: builds/c2-proposal-2026-11-30-trailing-stop.md,
// with his changes of the same day). Switched OFF until Michael sends `trail on uncapped`, off again every morning.
//
// While it is on, the stop of a position that has gained enough is raised behind the price by REPLACING the stop already resting at Alpaca (one
// PATCH, never a cancel and a new order), so by design the shares keep a stop throughout. The stop only ever goes up.
//
//   - Price: the lower of the last two live trades of that stock, both at most 10 s old by their own time; never a quote. The new stop is
//     strictly below the latest trade less the trail distance. Worked out again the moment the raise is sent.
//   - Only whole filled entries with both legs open and nothing sold; normal days only (never a load day or a load window).
//   - Each raise goes through the full sell gate (Alpaca's open orders, then positions, then the replace: 3 requests), only when the sell queue
//     is empty, one at a time in the account, at most 12 a minute and 3 in 5 s, with Alpaca's remaining at 100 or more when it starts. It is
//     counted APART from the shared safety budget (Michael's answer of 2026-11-30, about 5:50 PM CT): it reserves and counts nothing in our own
//     budget. But the floors of P1 and P2 tries read Alpaca's shared remaining, which a raise uses like any request, so on a day near that
//     limit a try can wait for it. Michael's rule (A2, about 8:00 PM CT): "Raises never draw on the stack's safety budget. At Alpaca's shared
//     200 a minute they can delay a safety try only on a day already running near that limit." Without room a raise is DROPPED, never left
//     waiting. It is never retried. The one lookup of a raise whose outcome is not known is bounded the same way.
//   - A raise counts only once a live update, the order list or a lookup shows the new stop in force. Until then the higher of the two stops is
//     assumed for pricing. "Accepted" is not "in force" (Alpaca's page).
//   - Guard: once a position's take-profit has filled part, its stop is never raised again and today's remainder handling takes over. (So an
//     exit pair, which exists only on such leftovers, is never raised; Michael, 2026-11-30: "Exit pairs are never raised for now".)
//   - Uncapped: entries sent while it is on get a take-profit UNCAPPED_TAKE_PCT (20) percent away. Capped trailing is not allowed yet
//     (TRAIL_CAPPED): with it off, only such entries are trailed.
//
// Two parts: the rules (pure functions), and `Trail`, which remembers each position's stop, sends the raises, and tells every place that reads
// an order which stop is in force (`view`), so a stop shown `replaced`, or a list that lags around a raise, is never read as a lost stop.
// With trailing never switched on that day `view` returns every order untouched.
//
// Research input for a human decision, never an instruction to act. Paper trading only.
import type { Order, Position } from "./alpaca-trading.ts";
import type { TradeUpdate } from "./order-stream.ts";
import type { DayRecord, OrderRecord } from "./store.ts";
import { RAISE_SALE_WAIT_MS, type PendingRaise, type RaiseResult, type RaiseSale, type SellGate } from "./sells.ts";
import { requestScope, separateBucket, type ScopeReservation } from "./request-scope.ts";
import { storedBracket } from "./bracket.ts";
import { centralClock } from "./time.ts";
import { inAfternoonLoad, isLoadDay } from "./load-mode.ts";

const EPS = 1e-9;
// The statuses in which an order can still execute (as sells.ts OPEN_STATUSES, repeated so this module has no run-time cycle).
const OPEN = new Set(["new", "accepted", "pending_new", "partially_filled", "held", "pending_replace", "pending_cancel", "accepted_for_bidding", "calculated"]);

const ENDED = new Set(["canceled", "expired", "filled", "rejected"]);
const UNSEEN = "not seen yet"; // neither open nor ended

// ------------------------------------------------------------ settings ------------------------------------------------------------

// The one switch for capped trailing (Michael, 2026-11-30: "Capped trailing waits for a real partial fill to be seen"; "only uncapped can be
// switched on until a real partial fill has been seen"). Off: `trail on` without `uncapped` is refused, and only entries sent in uncapped mode
// are trailed. An object so the tests can check both states; nothing in the worker changes it.
export const TRAIL_CAPPED = { on: false };
// Michael's answer of 2026-11-30 (about 6:00 PM CT): "A later "trail on uncapped" the same day trails the earlier uncapped positions again, from where
// their stop stands, never down, under the same rules as any raise." One line to switch it back (off: only entries bought since the latest
// `trail on` are trailed); an object so the tests can check both states.
export const TRAIL_AGAIN_AFTER_OFF = { on: true };
// Michael, 2026-11-30: "Uncapped take-profit: fixed at 20%, no setting."
export const UNCAPPED_TAKE_PCT = 20;
export const TRAIL_RANGES = { distance: { min: 0.5, max: 2 }, start: { min: 0.25, max: 2 }, step: { min: 0.1, max: 1 } } as const;
export const TRAIL_START_DEFAULT_PCT = 0.5;
export const TRAIL_STEP_DEFAULT_PCT = 0.25;
export const TRAIL_TRADE_MAX_AGE_MS = 10_000;
// The stop never goes closer to the take-profit than the larger of these (Michael's change to the proposal's 3 cents).
export const TRAIL_TAKE_GAP_USD = 0.1;
export const TRAIL_TAKE_GAP_PCT = 0.5;
export const RAISES_PER_MINUTE = 12;
export const RAISES_PER_5S = 3;
// Michael's rule (A2 of 2026-11-30, about 8:00 PM CT; the floor stays at 100): "Raises never draw on the stack's safety budget. At Alpaca's shared
// 200 a minute they can delay a safety try only on a day already running near that limit."
export const RAISE_MIN_REMAINING = 100;
// A raise's requests: the gate's open orders (two pages: the list read to its end, Michael's paging fix of 2026-12-15) and positions, always
// read afresh, and the replace (fewer only when it is dropped before the replace). Michael's answer of 2026-12-15 (entry 195): "A raise is
// counted as 4 and the trail's own budget goes from 36 to 48 a minute (12 in 5 s), keeping 12 raises a minute." (3 before.)
export const RAISE_REQUESTS = 4;
export const RAISE_TIMEOUT_MS = 1_000;
// How long after its replace was sent a raise counts as in flight (a sale then waits for it, at most RAISE_SALE_WAIT_MS, 1 s, in all: sells.ts).
export const RAISE_IN_FLIGHT_MS = 2_000;
// An unsettled raise gets at most one lookup of its own, and is given up (no more raises for that position that day) after this long.
export const RAISE_UNSETTLED_MAX_MS = 60_000;
export const RAISE_REFUSALS_MAX = 3;
export const RAISE_REFUSED_WAIT_MS = 10_000;
// A try that asked Alpaca something and then sent no replace: that position waits this long, doubling (Michael's rule on retry loops).
export const RAISE_DROPPED_WAIT_MAX_MS = 60_000;
export const CLOSEOUT_QUIET_MS = 10_000;
// A lookup of a stop by its id vouches for it, whatever the copy at hand says, only for the decision that asked (a moment).
const CHECK_GOOD_MS = 200;
// THE FRESHNESS RULE (group 1, round 2 of 2026-11-30), one for every raised stop that the order list does not show by its own id: it is asked for
// by its id every 20 s (Michael's answer of 2026-11-30, about 9:55 PM CT: "the 20 s pace applies whenever the list hides a raised stop, connected or
// not. The repeated asks stay counted with the raises, inside the trail's own 36 a minute, and raises give up room to them"), 10 s after a raise never
// seen open, and a sighting of it open counts for 30 s (STOP_ASK_FIRST_MS and STOP_ASK_SLACK_MS; a lookup not answered is tried again 10 s later, then
// every 20 s, and the sighting goes on counting meanwhile, UNANSWERED_STARTS_MS), and only while the entry's own copy shows its exits as they were at
// that sighting (the same take-profit, as open, as much sold). A copy that shows a loss is not asked about (Michael's choice (c) of 2026-12-01, 4:25 PM: it is
// protected at once). THE EXCEPTION to the 20 s, where a live update told that one exit ended and the copy still shows the take-profit whole: asked by the
// order sync at once, then 9, 18, 36, then up to 60 s apart, and a sighting counts as long (9 s, below the sync's own 10 s). With 20 and 30 hidden positions the
// 36 a minute then in force did not allow the 20 s pace: an ask was then up to 14.5 s late (measured; 48 a minute since 2026-12-15).
export const STOP_ASK_FIRST_MS = 20_000;
export const STOP_ASK_MAX_MS = 20_000;
export const STOP_ASK_SLACK_MS = 10_000;
export const STOP_ASK_RETRY_MS = 10_000; // also the first ask of a stop not seen open since it took over
const STOP_ASK_CHANGED_MS = 9_000;
// Michael's condition of 2026-11-30 (about 10:40 PM CT): the fallback is accepted only if "the position never lacks a stop longer than with trailing
// off". So while an entry's copy shows its take-profit WHOLE (open, nothing sold), a lookup that Alpaca does not answer (an error, a timeout, no such
// order) says nothing: a sighting goes on counting while the last ask for it went unanswered and the next is not overdue, and an order sync whose lookup
// goes unanswered cancels and sells nothing, for this long since the last sighting (or since the first such lookup). Infinity (shipped): unanswered
// lookups ALONE never start today's handling of such an entry; an answer that the stop is not open, a live update, or a copy that shows the loss
// starts it at once, with nothing asked about the stop (Michael's choice (c) of 2026-12-01, 4:25 PM). Settled by Michael on 2026-12-01: Infinity,
// with one exception (7:05 AM): once a take-profit has partly filled, the position is a loss and is protected at once. 70_000: the other value measured.
// NOT met, every known case in which a position can lack a stop longer than with trailing off (the figures and who measured them: both review briefs):
//  1. ended by choice (c): a sale asks nothing about the stop once its loss is known, and one under way is decided in the same look (round 10); round 9's
//     restart rows (the whole copies' lookups using Alpaca's 200 a minute first) are as off since round 10's limit, but for 20 lost (16)
//  2. a stop lost ALONE (its take-profit whole), the list hiding it, lookups unanswered, the updates silent or down: as long as both last (settled)
//  3. lost alone, the list hiding it, lookups answered: up to 25.5 s, 38 to 41 in group 1's round 8 (accepted, the 20 s pace); after a restart with 20
//     hidden positions up to 71.0 s (group 2's moments: 89.0) since round 10's limit on the whole copies' lookups (40.9 and 44.9 in round 9): accepted (decision 2, 9:40 PM)
//  4. the same as 3 after one failed ask with Alpaca's remaining under 100: 19.5 s (no ruling of its own)
//  5. lost alone and TOLD, its entry not tracked since a restart, lookups unanswered: as off or sooner (round 9, completed in round 10: a report while
//     the entry's own action is before its stop's lookup, the end of a raise's new stop, a `replaced` before the state is read); left: a report while
//     the worker is down, before its first sync or its next look, or about a raise in flight at the restart that nothing tells of
//  6. ended by choice (c): part filled, its stop kept, then lost alone (there is none to lose: 7)
//  7. part filled, its stop kept: always replaced (settled, (c) and the exception above): 0.33 s without a stop in the simulator, 1.4 to 5.6 s as paper fresh
//     stops took; 5.3 to 117 s while every stop and sale is refused 5 to 60 s, 10.3 to 79.3 s while none is answered (1, 6 and 12 positions); off does nothing
//  8. a loss during a raise in flight: at most 1 s (approved)
//  9. a raise Alpaca holds 12 s or more: another stock of the same sale about 6 s more (A1, settled)
// 10. 30 hidden positions all part filled: a loss-stop re-sell up to 4.25 s more (settled)
// 11. over 130 requests a minute from outside the governor: a stuck retry 34 s or more (settled, no cap)
// 12. not proven: a list 4 s late with both exits lost, 1.5 s more
// 13. ended by choice (c): a place in the sale queue lost to a lookup; its last part (the list showing the loss while a whole copy's lookup runs) ended in round 10
// 14. a lookup of a whole copy answered that does not tell: asked once more half a second later (no ruling of its own)
// 15. ended by choice (c): behind another whose sale its lookup delayed
// 16. Alpaca's shared requests that the healthy hidden stops' asks and raises (settled) and the whole copies' lookups (limited since round 10,
//     WHOLE_REQUESTS in risk.ts) use before the loss: 20 lost of 21, after a restart or tracked, about 15 s (24.5 worst; 31.5 with 100 a minute of other traffic) against 12.1 (accepted, decision 2 of 9:40 PM);
//     with every sale refused, at 12 positions the last sold as off within noise (round 11: mean 93.0 to 104.8 s against 93.4 to 105.7; group 1:
//     about +3.6 s, standard error about 3.6); and tracked, 20 lost with 100 a minute of other traffic, about 14 s against 12.1 with no outage
// 17. a whole-account sale whose sells are refused, ending with the updates down, lookups hanging and the list showing a moved take-profit replaced,
//     pending_replace or pending_cancel 60 s late: read as healthy, protected up to 41.0 s (1) and 58.5 s (6) after, against 0.8 to 19.1 off (accepted, answer 3 of 9:40 PM)
// 18. the limit's floor (83 since round 11, group 1's setting, decision 1 of 9:40 PM): a stop lost alone, untold, while other traffic holds Alpaca's
//     remaining near 90: 19.6 / 37.6 s after a restart, 20.7 / 28.7 tracked, against 9.5 / 12.6 and 8.7 / 10.7 off (accepted, decision 2); below 83 it
//     stays unfound for as long as remaining stays under 83 (near 75 for 180 s: 187.6 / 197.6 and 188.7 / 198.6): accepted (Michael, 2026-12-02, item 3; the 80 reserve is not lowered)
// And a price, not a time: after a restart, the stored raised stop's windows (both briefs, "The price after a restart"); a refused raise's higher price for up to 60 s is
// accepted (Michael's answer 4 of 2026-12-01, 2:25 PM).
export const UNANSWERED_STARTS_MS = { ms: Infinity };
const STOP_ASK_CHANGED_MAX_MS = 60_000;
// A stop the order list showed by its own id this short a while ago (a sync is every 10 s) is not hidden.
const STOP_LISTED_MS = 15_000;
const HIDES_MS = 60_000;
const WAIT_ALERT_MS = 5 * 60_000;
const WAITS_KEPT = 2_000;
// The trail's own requests (raises, their lookups, and these), in all: what the 12 raises a minute and 3 in 5 s may use (48 a minute, 12 in 5 s,
// at 4 requests a raise; 36 and 9 at 3 a raise before Michael's answer of 2026-12-15, entry 195).
export const TRAIL_REQUESTS_PER_MINUTE = 48;
export const TRAIL_REQUESTS_PER_5S = 12;
export const STOP_ASKS_PER_PASS = 3;
// Bounds on the records kept.
const EXITS_KEPT = 40;
const EXITS_STORED = 10;
const SAVED_KEPT = 2_000;
const TOLD_LATER_KEPT = 200;
const TOLD_LATER_PER_ENTRY = 4;
const STATE_LATER_KEPT = 200;
const SALE_AFTER_HOLD_MS = 5_000;
const STOP_FLAG_LATE_MS = 2_000;
const STATE_LATE_MS = 30_000;
export const RAISE_CLIENT_ID_PREFIX = "cyrus-t-";

export interface TrailSettings {
  uncapped: boolean;
  // Null: the day's bracket stop percent.
  distancePct: number | null;
  startPct: number;
  stepPct: number;
}

// Day phases: the switch and its settings; the spans in which entries were sent uncapped.
export const TRAIL_PHASE = "trail";
export const TRAIL_UNCAPPED_PHASE = "trailUncapped";
export const trailStateKey = (tradeDate: string): string => `trail_state:${tradeDate}`;

const PERCENT = /^(-?\d{1,6}(?:\.\d{1,2})?)%$/;
// What is wrong with a value that is not a percent in this form, in words.
function badPercent(name: string, got: string | undefined, r: { min: number; max: number }): string {
  const range = `the ${name} must be from ${r.min}% to ${r.max}%, at most two decimals`;
  if (got === undefined) return `${range} (got nothing after \`${name}\`)`;
  const shown = got.slice(0, 12);
  if (/^-?\d+(\.\d+)?$/.test(got)) return `${range}; write it with a percent sign: \`${name} ${shown}%\``;
  if (/^\.\d+%?$/.test(got)) return `${range}; write it with a 0 before the point: \`${name} 0${shown.endsWith("%") ? shown : `${shown}%`}\``;
  return `${range} (got \`${shown}\`)`;
}
// Start, distance and step in one line each (the reply to `trail on`).
export const trailExplained = (s: TrailSettings, distance: number): string => `Start: the stop is first raised once the price is ${s.startPct}% above the buy price. Distance: it is set ${s.distancePct ?? distance}% below the price. Step: each raise is at least ${s.stepPct}% of the buy price.`;
const USAGE = "write it as `trail on uncapped` (or with `distance 1% start 0.5% step 0.25%` after it, each optional), or `trail off`";

// The words after `trail` (lower case, split on spaces). A value outside its range is refused with the range.
export function parseTrail(words: readonly string[]): { on: false } | { on: true; settings: TrailSettings } | { error: string } {
  if (words[0] === "off") return words.length === 1 ? { on: false } : { error: USAGE };
  if (words[0] !== "on") return { error: USAGE };
  const s: TrailSettings = { uncapped: false, distancePct: null, startPct: TRAIL_START_DEFAULT_PCT, stepPct: TRAIL_STEP_DEFAULT_PCT };
  let i = 1;
  if (words[1] === "uncapped") {
    s.uncapped = true;
    i = 2;
    if (words[2] !== undefined && /^-?[\d.]+%?$/.test(words[2])) return { error: `\`uncapped\` takes no percent: its take-profit is fixed at ${UNCAPPED_TAKE_PCT}%` };
  }
  const seen = new Set<string>();
  for (; i < words.length; i += 2) {
    const name = words[i]!;
    if (name !== "distance" && name !== "start" && name !== "step") return { error: USAGE };
    if (seen.has(name)) return { error: `\`${name}\` is given twice; ${USAGE}` };
    seen.add(name);
    const r = TRAIL_RANGES[name];
    const m = PERCENT.exec(words[i + 1] ?? "");
    const v = m ? Number(m[1]) : NaN;
    if (!(v >= r.min && v <= r.max)) return { error: badPercent(name, words[i + 1], r) };
    if (name === "distance") s.distancePct = v;
    else if (name === "start") s.startPct = v;
    else s.stepPct = v;
  }
  return { on: true, settings: s };
}

export const formatTrail = (s: TrailSettings): string => `on ${s.uncapped ? "uncapped" : "capped"} distance ${s.distancePct === null ? "day" : s.distancePct.toFixed(2)} start ${s.startPct.toFixed(2)} step ${s.stepPct.toFixed(2)}`;

// What the day's record holds, whether or not it applies now. Null: off (or a value that does not read back in range).
export function storedTrail(day: Pick<DayRecord, "phases"> | null | undefined): TrailSettings | null {
  const v = day?.phases?.[TRAIL_PHASE];
  const m = typeof v === "string" ? /^on (uncapped|capped) distance (day|\d\.\d{2}) start (\d\.\d{2}) step (\d\.\d{2})$/.exec(v) : null;
  if (!m) return null;
  const s: TrailSettings = { uncapped: m[1] === "uncapped", distancePct: m[2] === "day" ? null : Number(m[2]), startPct: Number(m[3]), stepPct: Number(m[4]) };
  const inR = (x: number, r: { min: number; max: number }) => x >= r.min && x <= r.max;
  if ((s.distancePct !== null && !inR(s.distancePct, TRAIL_RANGES.distance)) || !inR(s.startPct, TRAIL_RANGES.start) || !inR(s.stepPct, TRAIL_RANGES.step)) return null;
  return s;
}
// True once trailing was switched on at any time that day (its raised stops outlive `trail off`; a `trail off` on a day it was never on writes
// nothing).
export const trailUsed = (day: Pick<DayRecord, "phases"> | null | undefined): boolean => typeof day?.phases?.[TRAIL_PHASE] === "string";

// The settings in force at time t, with the distance: on, a normal day, outside a load window, the day's bracket set.
export function trailAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date): (TrailSettings & { distance: number }) | null {
  const s = storedTrail(day);
  if (!s || !day || isLoadDay(day) || inAfternoonLoad(day, t)) return null;
  if (!s.uncapped && !TRAIL_CAPPED.on) return null;
  const b = storedBracket(day);
  if (!b) return null;
  return { ...s, distance: s.distancePct ?? b.stopPct };
}
// The take-profit percent of a normal entry signalled at t while uncapped is on (the bracket's own is replaced). Null: the bracket's.
export function uncappedTakeAt(day: Pick<DayRecord, "phases" | "openAt" | "closeAt" | "isTradingDay"> | null | undefined, t: Date): number | null {
  return trailAt(day, t)?.uncapped ? UNCAPPED_TAKE_PCT : null;
}

// The spans in which entries were sent uncapped: "startISO>endISO" (the last one open: no end), separated by ";".
export function uncappedSpans(day: Pick<DayRecord, "phases"> | null | undefined): Array<{ from: number; to: number }> {
  const v = day?.phases?.[TRAIL_UNCAPPED_PHASE];
  if (typeof v !== "string" || v === "") return [];
  return v.split(";").flatMap((x) => {
    const [a, b] = x.split(">");
    const from = Date.parse(a ?? "");
    const to = b ? Date.parse(b) : Infinity;
    return Number.isFinite(from) && !Number.isNaN(to) ? [{ from, to }] : [];
  });
}
export function nextSpans(day: Pick<DayRecord, "phases"> | null | undefined, uncappedNow: boolean, at: Date): string {
  const v = day?.phases?.[TRAIL_UNCAPPED_PHASE] ?? "";
  const open = v.endsWith(">");
  if (uncappedNow === open) return v;
  return uncappedNow ? `${v ? `${v};` : ""}${at.toISOString()}>` : `${v}${at.toISOString()}`;
}
const cents = (x: number): number => Math.round(x * 100) / 100;
// An entry counts as uncapped only when it was written down inside such a span (a few seconds' grace after its end, for an entry decided just
// before the switch) AND its stored take-profit is the one the strategy set from it.
const SPAN_GRACE_MS = 10_000;
export function isUncappedEntry(day: Pick<DayRecord, "phases"> | null | undefined, s: Pick<OrderRecord, "createdAt" | "referencePrice" | "takeProfitPrice">): boolean {
  const at = s.createdAt ? Date.parse(s.createdAt) : NaN;
  if (!Number.isFinite(at) || s.takeProfitPrice == null) return false;
  if (Math.abs(s.takeProfitPrice - Math.max(cents(s.referencePrice * (1 + UNCAPPED_TAKE_PCT / 100)), cents(s.referencePrice + 0.02))) > 0.005) return false;
  return uncappedSpans(day).some((x) => at >= x.from && at <= x.to + SPAN_GRACE_MS);
}

export const trailInWords = (s: TrailSettings, distance: number | null): string => `${s.uncapped ? `uncapped (take-profit ${UNCAPPED_TAKE_PCT}%)` : "capped"}, distance ${s.distancePct ?? distance ?? "?"}%${s.distancePct === null ? " (the bracket's stop)" : ""}, start ${s.startPct}%, step ${s.stepPct}%`;
// Line 7 of the limits list, only when it is on that day.
export function trailLine(day: Pick<DayRecord, "phases">): string | null {
  const s = storedTrail(day);
  if (!s) return null;
  if (isLoadDay(day)) return "7. trail: on but NOT used: it is a load day, and it applies on normal days only";
  const b = storedBracket(day);
  return `7. trail: on, ${trailInWords(s, b?.stopPct ?? null)}; that day only, not in a load window${s.uncapped && b ? `. Entries sent while it is on get that take-profit instead of the bracket's ${b.takePct}%` : ""}`;
}
// For the one-line posts (Armed, the morning line): nothing when off or on a load day.
export function trailSuffix(day: DayRecord): string {
  const s = storedTrail(day);
  return s && !isLoadDay(day) ? `; trail: ${trailInWords(s, storedBracket(day)?.stopPct ?? null)}` : "";
}

// The start of the span that is open now (uncapped entries sent since the latest `trail on uncapped`); null: none is open.
export function openSpanFrom(day: Pick<DayRecord, "phases"> | null | undefined): number | null {
  const last = uncappedSpans(day).at(-1);
  return last && last.to === Infinity ? last.from : null;
}
// After `trail off` (or while trailing does not apply), for `status` and the reply: the uncapped positions still open and the uncapped entries sent
// and not filled, by symbol. Null: none.
export function uncappedLeft(day: Pick<DayRecord, "phases"> | null | undefined, orders: readonly OrderRecord[]): string | null {
  if (!trailUsed(day)) return null;
  const mine = orders.filter((o) => !o.closedAt && isUncappedEntry(day, o));
  const names = (st: readonly string[]) => [...new Set(mine.filter((o) => st.includes(o.status)).map((o) => o.symbol))].sort();
  const held = names(["filled"]);
  const sent = names(["intent", "submitted"]).filter((s) => !held.includes(s));
  const parts = [held.length > 0 ? `open uncapped positions: ${held.join(", ")}` : "", sent.length > 0 ? `uncapped entries sent and not filled: ${sent.join(", ")}` : ""].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : null;
}

// ------------------------------------------------------------ the rules ------------------------------------------------------------

export interface TradePrint {
  price: number;
  atMs: number;
}
export interface RaisePlan {
  newStop: number;
  price: number;
  latest: number;
  ageMs: number;
  olderAgeMs: number;
  gainPct: number;
  stepUsd: number;
}

// The smallest step in dollars: the percent of the fill price, at least 1 cent.
export const stepUsd = (avgFill: number, stepPct: number): number => Math.max(0.01, (avgFill * stepPct) / 100);
// The closest the stop may go to the take-profit: the larger of 10 cents and 0.5 percent of the price.
export const takeGap = (price: number): number => Math.max(TRAIL_TAKE_GAP_USD, (price * TRAIL_TAKE_GAP_PCT) / 100);
// The price less the distance, rounded down to the cent, one cent lower again if that equals the figure: always strictly below it.
export function stopBelow(price: number, distancePct: number): number {
  const raw = price * (1 - distancePct / 100);
  let c = Math.floor(raw * 100 + 1e-9);
  if (c / 100 >= raw - EPS) c -= 1;
  return c / 100;
}

// The whole rule for one position at one moment: steps 1 to 4 of the proposal's section 3 and the take-profit's gap.
export function planRaise(i: { avgFill: number; currentStop: number; takeProfit: number; trades: readonly TradePrint[]; nowMs: number; distance: number; startPct: number; stepPct: number; refused?: { stop: number; atMs: number } | null }): { ok: true; plan: RaisePlan } | { ok: false; why: string } {
  const last = i.trades.slice(-2);
  if (last.length < 2) return { ok: false, why: "no two trades" };
  for (const t of last) if (!(t.price > 0) || !Number.isFinite(t.atMs) || Math.abs(i.nowMs - t.atMs) > TRAIL_TRADE_MAX_AGE_MS) return { ok: false, why: "trades too old" };
  const [a, b] = last as [TradePrint, TradePrint];
  const price = Math.min(a.price, b.price);
  if (!(i.avgFill > 0) || !(i.currentStop > 0) || !(i.takeProfit > 0)) return { ok: false, why: "prices unknown" };
  if (price < i.avgFill * (1 + i.startPct / 100) - EPS) return { ok: false, why: "not started" };
  const newStop = stopBelow(price, i.distance);
  const step = stepUsd(i.avgFill, i.stepPct);
  if (newStop < i.currentStop + step - EPS) return { ok: false, why: "step too small" };
  if (!(newStop < price)) return { ok: false, why: "prices unknown" };
  if (newStop > i.takeProfit - takeGap(Math.max(a.price, b.price)) + EPS) return { ok: false, why: "too near the take-profit" };
  if (i.refused) {
    if (i.nowMs - i.refused.atMs < RAISE_REFUSED_WAIT_MS) return { ok: false, why: "waiting after a refusal" };
    if (newStop < i.refused.stop + step - EPS) return { ok: false, why: "not a full step above the refused try" };
  }
  return { ok: true, plan: { newStop, price, latest: b.price, ageMs: Math.max(0, i.nowMs - b.atMs), olderAgeMs: Math.max(0, i.nowMs - a.atMs), gainPct: Math.round((price / i.avgFill - 1) * 10_000) / 100, stepUsd: Math.round(step * 10_000) / 10_000 } };
}

const isStopLeg = (l: Order): boolean => l.side === "sell" && (l.type === "stop" || l.stopPrice !== null);
// The stop leg in force among an entry's exit legs, from the list alone: with one stop leg, that one; with several (Alpaca may show a replaced
// stop beside its replacement), not one another leg replaced (a rejected replacement replaced nothing) and not a rejected replacement; an open
// one first, else the newest. With no replacement among them, the first (as before trailing).
export function stopInForce(legs: readonly Order[]): Order | undefined {
  const stops = legs.filter(isStopLeg);
  if (stops.length < 2) return stops[0];
  if (!stops.some((l) => l.status === "replaced" || l.replaces)) return stops[0];
  const replacedBy = new Set(stops.filter((l) => l.replaces && l.status !== "rejected").map((l) => l.replaces!));
  const left = stops.filter((l) => !replacedBy.has(l.id) && !(l.status === "rejected" && l.replaces));
  return left.find((l) => OPEN.has(l.status)) ?? left.filter((l) => l.status !== "replaced").at(-1) ?? left.at(-1) ?? stops[0];
}

// ------------------------------------------------------------ the book ------------------------------------------------------------

interface LiveStop {
  status: string;
  filledQty: number;
  filledAvgPrice: number | null;
  canceledAt: string | null;
}
interface Raise {
  oldId: string;
  newId: string | null;
  clientId: string;
  oldStop: number;
  newStop: number;
  plan: RaisePlan;
  askedAtMs: number;
  sentAtMs: number;
  answeredAtMs: number | null;
  state: "sending" | "accepted" | "answered" | "unclear";
  answer: string | null;
  httpStatus: number | null;
  clientIdKept: boolean | null;
  replacedSeen: boolean;
  lookedUp: boolean;
  remaining: number;
  settled: Promise<void>;
  settle: () => void;
  done: boolean;
  outcome: Outcome | null;
  // How it settled, kept until Alpaca's answer is in too (so the row carries both), and whether the row is written.
  out: { outcome: Outcome; by: string; why?: string; cause?: string; counts?: boolean; atMs: number } | null;
  rowWritten: boolean;
  // The old stop's cancel or expiry reported by a live update before this raise settled: told on only if the raise did not take effect.
  held: TradeUpdate[];
  // The first moment anything waited because of this raise (a cancel report held, or a sale): one clock for every wait, RAISE_SALE_WAIT_MS in all.
  waitFromMs: number | null;
  afterRestart: boolean;
}
type Outcome = "in force" | "refused" | "not known";
// A position's sells as the live updates reported them, one line an order.
interface Exit {
  by: string;
  qty: number;
  price: number | null;
  pieces: number;
  firstAtMs: number;
  lastAtMs: number;
}
// What is kept of a position over a restart (control key `trail_state:<date>`).
interface Saved {
  symbol: string;
  ended?: string;
  sent: number;
  inForce: number;
  refusals: number;
  unclear: number;
  reverted: number;
  firstStop: number;
  // Michael's answer 4 of 2026-12-01: the raised stop in force (its price and its order id), so a restart never places a fresh stop below it. Not there:
  // none is (or a row of before round 8). A raise not settled is in `pending`, as before: the higher of the two counts (stopPriceFor).
  stop?: number;
  stopId?: string;
  pending?: { oldId: string; newId: string | null; clientId: string; oldStop: number; newStop: number; plan: RaisePlan; askedAtMs: number; sentAtMs: number; remaining: number };
}
// Why a position's raises ended before it did (`endedWhy`; the brief lists them all).
export const ENDED_WHY = {
  guard: "take-profit filled in part (the guard)",
  whole: "take-profit filled whole",
  move: "close-out move filled",
  stop: "its stop sold",
  refused: `${RAISE_REFUSALS_MAX} raises refused`,
  unseen: "a raise's outcome was never seen",
} as const;

// A raise's own requests (counted apart, Michael's answer of 2026-11-30).
class RaiseRequests implements ScopeReservation {
  used = 0;
  charge(path: string): void {
    if (!separateBucket(path)) this.used++;
  }
  // The Alpaca client never retries a read (or anything) inside a raise: three requests at most, whatever happens.
  retryRoomLeft(): number {
    return 0;
  }
}
interface Pos {
  entryId: string;
  symbol: string;
  groupId: string | null;
  qty: number;
  avgFill: number;
  uncapped: boolean;
  createdAtMs: number;
  stopId: string;
  stopClientId: string;
  stopPrice: number;
  // The raised stop in force as stored before a restart, while this process has not seen that order (nor one that replaced it): prices only.
  stored: { id: string; price: number } | null;
  firstStop: number;
  takeId: string;
  takeProfit: number;
  // The start of the order list read (or lookup) that last showed both legs open and nothing sold; 0: not since the live updates dropped.
  okSinceMs: number;
  superseded: Set<string>; // stop ids a confirmed raise replaced
  rejected: Set<string>; // replacement ids Alpaca said were rejected
  doubted: Map<string, { stop: number; clientId: string }>; // replacement ids taken for refused without Alpaca saying so (adopted if they show up after all)
  // The stop the last raise replaced, and what was said of it since: put back if its replacement turns out rejected after all.
  prev: { id: string; clientId: string; stop: number; held: TradeUpdate[] } | null;
  live: LiveStop;
  demoted: boolean; // the live updates dropped: what was learned from them is not used until Alpaca's records show the stop again
  checkedAtMs: number; // when a lookup by id last showed the stop in force (good for CHECK_GOOD_MS)
  askMs: number; // the freshness rule: how long until the stop in force is asked for by its id again
  askedMs: number; // when it was last asked for, or took over
  listedAtMs: number; // when the order list last showed the stop in force by its own id
  askRetryMs: number; // the wait after an ask not answered (0: the last one was)
  askAfterMs: number;
  askSaid: string; // what the last unanswered ask got
  sig: string; // how the entry's copy showed its exits at the last sighting of the stop in force
  seenOpenAtMs: number | null; // when the stop in force ITSELF was last shown open (a list by its id, a lookup, a live update); null: not since it took over
  pending: Raise | null;
  sent: number;
  inForce: number;
  refusals: number;
  unclear: number;
  reverted: number;
  // Its counts come (partly) from before a restart.
  rebuilt: boolean;
  // The live updates were down while it was open (a fill or cancel may have been missed).
  missed: boolean;
  refused: { stop: number; atMs: number } | null;
  dropWaitMs: number;
  dropUntil: number;
  endedWhy: string | null;
  legGone: boolean;
  // Its copy has shown a loss (the take-profit not whole): its stop is not asked for any more (Michael's choice (c): "do not ask").
  lossShown: boolean;
  // Time without a stop: since when (null: not now), and what has ended.
  gapFromMs: number | null;
  gapMs: number;
  exits: Map<string, Exit>;
  lastHeld: string;
  heldTrades: string;
  endCounted: string; // the stop id whose end has been counted
  // Michael's request of 2026-12-02 (logging only, never read by a decision): the limit price of a close-out's moved take-profit (cyrus-m-)
  // for this position, from the live update that reported it filling or from the order list; null when none was seen. `takeProfit` above is
  // unchanged: it stays what the raises are planned against.
  movedTake: number | null;
}

export interface TrailDeps {
  now: () => number;
  gate: () => SellGate;
  remaining: () => number;
  // Whether Alpaca's live order updates are connected.
  live: () => boolean;
  day: () => DayRecord | null;
  // Why no raise may go out now for this position (a close-out near or running, any sale, a sale or stop work on it, ...); null: it may.
  blocked: (symbol: string, entryId: string) => string | null;
  // The stop flag (any reason); throws when it cannot be read (then no raise).
  stopFlagOn: () => Promise<boolean>;
  lookup: (orderId: string) => Promise<Order | null>;
  // The day's counts and raises in flight, kept over a restart.
  loadState: (tradeDate: string) => Promise<Record<string, Saved> | null>;
  saveState: (tradeDate: string, entries: Record<string, Saved>) => Promise<void>;
  // A live update held while a raise was unsettled, told on because the raise did not take effect.
  replay: (u: TradeUpdate) => void;
  // Runs `fn` after `ms` (the worker's timer).
  after: (ms: number, fn: () => void) => void;
  // A line in `alerts` (never waited on).
  say?: (text: string, mention: boolean) => void;
  // A live report of a stop's end that could not be judged when it came (hiddenStopEnded), to be judged again.
  toldAgain?: (entryId: string, x: Order, event: string) => void;
  log?: (event: string, data?: Record<string, unknown>) => void;
}

export class Trail {
  private readonly d: TrailDeps;
  private readonly byEntry = new Map<string, Pos>();
  private readonly bySymbol = new Map<string, string>(); // symbol -> its newest tracked entry
  private readonly ofId = new Map<string, string>(); // any order id known -> entry
  private readonly prints = new Map<string, TradePrint[]>();
  private slot: Pos | null = null; // the one raise being decided, sent or settled in the account
  private slotUntil = 0;
  private connectedAt = 0; // when the live updates last (re)connected; Infinity while they are down
  private sends: number[] = [];
  private requests: number[] = []; // when each of the trail's own requests was asked for (the last minute)
  private raiseRequests: number[] = []; // of them, the raises' (and their own lookups')
  private hidesAtMs = -Infinity; // when an order list last hid a raised stop
  private asking = false;
  private asks = 0; // the freshness rule's asks since the last statistics
  private readonly waits = new Map<string, { symbol: string; date: string; startedMs: number; sinceMs: number; alerted: boolean }>();
  private gone = new Set<string>(); // entries whose ended row this process has written
  private readonly saleWaits = new Map<string, { sale: RaiseSale; atMs: number }>(); // what a symbol's coming sale already waited (a cancel report held)
  private held = new Map<string, number>(); // raises held back, by reason, since the last statistics
  private saved = new Map<string, Saved>();
  private stateDay: string | null = null;
  private stateLoaded = false;
  private stateLoadedAtMs = 0;
  private stateDirty = false;
  private stateAt = 0;
  private stateDelayMs = 0;
  private readonly toldLater: Array<{ entryId: string; x: Order; event: string }> = []; // live reports not to be judged yet (hiddenStopEnded)
  private stateFailures = 0; // of the stored state's reads and writes in a row (the record only)
  private stateBusySince: number | null = null;
  private flagUntil = 0;
  private flagWaitMs = 0;
  private flagWhy = "";

  constructor(d: TrailDeps) {
    this.d = d;
  }

  // ---- what the rest of the worker asks ----

  knows(entryId: string): boolean {
    return this.byEntry.has(entryId);
  }
  // The stop price of an entry the trail knows, for pricing: the one in force, or, while a raise is not settled, the higher of the two. Null:
  // nothing was ever raised on it (the caller keeps its own source).
  stopPriceFor(entryId: string): number | null {
    const p = this.byEntry.get(entryId);
    if (!p || (p.inForce === 0 && !p.pending && !p.stored)) return null;
    return p.pending ? Math.max(inForcePrice(p), p.pending.newStop) : inForcePrice(p);
  }
  // The same, as stored before a restart, of an entry this process does not track (its stop was not looked up yet): the raised stop in force, or the
  // higher of the two while a raise was not settled. Null: nothing raised is stored for it, or the store was not read yet. Only for that entry and trade
  // date; never of one whose take-profit filled whole (nothing is left), nor once Alpaca said that order was rejected (`unstore`).
  storedStopFor(s: Pick<OrderRecord, "clientOrderId" | "symbol" | "tradeDate">): number | null {
    const date = this.d.day()?.tradeDate;
    if (date === undefined || !this.stateLoaded || this.stateDay !== date || s.tradeDate !== date) return null;
    const x = this.saved.get(s.clientOrderId);
    if (!x || x.symbol !== s.symbol || x.ended === ENDED_WHY.whole) return null;
    const price = Math.max(storedStop(x)?.price ?? 0, positive(x.pending?.newStop) ?? 0);
    return price > 0 ? price : null;
  }
  // Whether a live report says that the raised stop in force of an entry NOT tracked has ended, its copy (the last one seen) hiding it: that copy shows
  // the stop only as `replaced`. The order must be the stored raised stop; with none stored, the store not read yet, or the copy showing the stored one itself replaced, the one the copy names as the
  // replaced stop's successor, or one that says it replaced it. Cancelled or expired only: never a rejected one, whatever the event's name (it was never in force), never one the copy
  // shows or that was itself replaced, never while a raise in flight at the restart is not settled (its old stop's end may be the raise taking effect,
  // and its new stop may never have taken effect).
  hiddenStopEnded(entryId: string, copy: Order, x: Order, event: string): boolean {
    const day = this.d.day();
    if (!trailUsed(day) || this.byEntry.has(entryId)) return false;
    if ((event !== "canceled" && event !== "expired") || x.status === "replaced" || x.status === "rejected" || x.replacedBy || !isStopLeg(x) || x.symbol !== copy.symbol) return false;
    const st = stopInForce(copy.legs);
    if (!st || st.status !== "replaced" || x.id === st.id) return false;
    const read = this.stateLoaded && this.stateDay === day!.tradeDate;
    const s = read ? this.saved.get(entryId) : undefined;
    const next = x.id === st.replacedBy || x.replaces === st.id; // what the copy says replaced the stop it shows
    const yes = !s?.pending && (s?.stopId && s.stopId !== st.id ? x.id === s.stopId : next);
    // Not to be told (yet): the stored state not read, a raise in flight at the restart, or a copy behind the report: judged again (`toldAgain`).
    if (!yes && this.toldLater.filter((r) => r.entryId === entryId).length < TOLD_LATER_PER_ENTRY && this.toldLater.length < TOLD_LATER_KEPT && !this.toldLater.some((r) => r.x.id === x.id)) this.toldLater.push({ entryId, x, event });
    return yes;
  }
  // The reports that could not be judged, once more (of one entry: a newer copy of it was seen; of all: the stored state was read, or a stored raise was
  // settled by what Alpaca says of it). Nothing is sent or waited for by it.
  toldAgain(entryId: string | null = null): void {
    if (this.toldLater.length === 0) return;
    const again = this.toldLater.filter((r) => entryId === null || r.entryId === entryId);
    for (const r of again) {
      this.toldLater.splice(this.toldLater.indexOf(r), 1);
      this.d.toldAgain?.(r.entryId, r.x, r.event);
    }
  }
  // Reports kept for later that will not be judged any more: one row each (the record only).
  private dropToldLater(which: (r: { entryId: string; x: Order; event: string }) => boolean, why: string): void {
    for (let k = this.toldLater.length - 1; k >= 0; k--) {
      const r = this.toldLater[k]!;
      if (!which(r)) continue;
      this.toldLater.splice(k, 1);
      this.d.log?.("told_later_dropped", { symbol: r.x.symbol, entry: r.entryId, orderId: r.x.id, event: r.event, why });
    }
  }
  // A raise in flight at a restart, its entry not tracked: a live update says its old stop was replaced, so its new one is the raised stop in force.
  // Also (group 1, round 9, B1 (b)): a cancel or expiry of that raise's NEW stop (by its id, or one that says it replaced the old one) means it took
  // effect, then ended: in force too, so the report of its end is judged as the end of the stored stop.
  private storedReplaced(u: TradeUpdate): void {
    const o = u.order;
    const replaced = u.event === "replaced" || o.status === "replaced";
    const ended = o.status !== "rejected" && (u.event === "canceled" || u.event === "expired");
    if (!replaced && !ended) return;
    for (const [entry, x] of this.saved) {
      if (!x.pending || this.byEntry.has(entry)) continue;
      const id = replaced ? (x.pending.oldId === o.id ? (o.replacedBy ?? x.pending.newId) : null) : o.id === x.pending.newId || (o.replaces !== null && o.replaces !== undefined && o.replaces === x.pending.oldId) ? o.id : null;
      if (!id) continue;
      x.stop = x.pending.newStop;
      x.stopId = id;
      x.inForce++;
      this.settleStored(entry, x, { outcome: "in force", by: "live update", atMs: this.d.now() });
      this.toldAgain();
    }
  }
  // Live reports that change what is stored (a replace, a rejection, the end of a raise's new stop), come before the stored state was read (group 1,
  // round 9, B2): kept, at most STATE_LATER_KEPT, and applied once it is read.
  private stateLater: TradeUpdate[] = [];
  private keepForState(u: TradeUpdate): void {
    const o = u.order;
    if (this.stateLoaded || !trailUsed(this.d.day()) || o.side !== "sell" || !(o.type === "stop" || o.stopPrice !== null)) return;
    const counts = u.event === "replaced" || o.status === "replaced" || u.event === "rejected" || o.status === "rejected" || ((u.event === "canceled" || u.event === "expired") && !!o.replaces);
    if (counts && this.stateLater.length < STATE_LATER_KEPT) this.stateLater.push(u);
  }
  // The record only (group 2, round 8): what a fresh stop's price came from, for an entry that may have been raised. Null with trailing never on that day.
  priceRecord(s: Pick<OrderRecord, "clientOrderId" | "symbol" | "tradeDate">): Record<string, unknown> | null {
    if (!trailUsed(this.d.day())) return null;
    const p = this.byEntry.get(s.clientOrderId);
    const x = this.saved.get(s.clientOrderId);
    if (!p && !x && this.stateLoaded) return null;
    const st = x ? storedStop(x) : null;
    return { tracked: !!p, storedPrice: st?.price ?? null, storedId: st?.id ?? null, storedPending: positive((p?.pending && !p.pending.done ? p.pending : x?.pending)?.newStop), unseen: p?.stored?.price ?? null, stateRead: this.stateLoaded, stateReadAt: this.stateLoaded ? iso(this.stateLoadedAtMs) : null, writePending: this.stateLoaded && (this.stateDirty || this.stateBusySince !== null), stateFailures: this.stateFailures };
  }
  // Alpaca's record says this replacement was rejected: it was never in force, and no stored price of it counts any more.
  private unstore(id: string, by: string): void {
    for (const [entry, x] of this.saved) {
      if (x.stopId === id) {
        // (Counted in force before a restart. A tracked one whose stop in force it is has its row from `revert`.)
        if (this.byEntry.get(entry)?.stopId !== id) this.d.log?.("stop_raise_reverted", { symbol: x.symbol, entry, newId: id, stopPrice: null, storedPrice: x.stop ?? null, by, afterRestart: true });
        delete x.stop;
        delete x.stopId;
        this.stateDirty = true;
      }
      if (x.pending?.newId === id && !this.byEntry.has(entry)) {
        x.refusals++;
        this.settleStored(entry, x, { outcome: "refused", by, why: "the replacement was rejected", cause: "rejected by Alpaca", counts: true, atMs: this.d.now() });
        this.toldAgain();
      }
    }
    for (const p of this.byEntry.values()) if (p.stored?.id === id) p.stored = null;
  }
  entryOfGroup(groupId: string): string | null {
    for (const p of this.byEntry.values()) if (p.groupId === groupId) return p.entryId;
    return null;
  }
  // An order id of a raised stop (in force, replaced, or asked for).
  isRaisedStop(o: Pick<Order, "id" | "clientOrderId" | "side">): boolean {
    if (o.side !== "sell") return false;
    if (o.clientOrderId.startsWith(RAISE_CLIENT_ID_PREFIX)) return true;
    const p = this.byEntry.get(this.ofId.get(o.id) ?? "");
    return !!p && (p.superseded.has(o.id) || p.rejected.has(o.id) || (p.inForce > 0 && p.stopId === o.id) || p.pending?.newId === o.id);
  }
  // The raise a sale of these symbols (null: any) must wait for: its replace was sent, at most RAISE_IN_FLIGHT_MS ago, and it is not settled.
  // `leftMs`: what is left of the one second that anything may wait because of it, counted from the first moment anything did (a cancel report
  // held, or a sale); none left: no wait (null).
  inFlight(symbols: ReadonlySet<string> | null): { symbol: string; leftMs: number; fromMs: number; settled: Promise<void>; outcome: () => Outcome | null } | null {
    const p = this.slot;
    const r = p?.pending;
    if (!p || !r || r.done || r.sentAtMs === 0 || this.d.now() - r.sentAtMs >= RAISE_IN_FLIGHT_MS) return null;
    if (symbols && !symbols.has(p.symbol)) return null;
    r.waitFromMs ??= this.d.now();
    const leftMs = r.waitFromMs + RAISE_SALE_WAIT_MS - this.d.now();
    return leftMs > 0 ? { symbol: p.symbol, leftMs, fromMs: r.waitFromMs, settled: r.settled, outcome: () => r.outcome } : null;
  }
  // The new stop of a raise not settled yet (known once Alpaca answered), so a sale of these symbols (null: any) cancels it by name.
  unsettledIds(symbols: ReadonlySet<string> | null): string[] {
    const out: string[] = [];
    for (const p of this.byEntry.values()) if (p.pending && !p.pending.done && p.pending.newId && (!symbols || symbols.has(p.symbol))) out.push(p.pending.newId);
    return out;
  }
  // Option B of A1 (Michael, 2026-11-30; asked only while CANCEL_AFTER_SETTLE is on): the raises of these symbols (null: any) not settled now, and what each settles as (sells.ts).
  pendingRaises(symbols: ReadonlySet<string> | null): PendingRaise[] {
    const out: PendingRaise[] = [];
    for (const p of this.byEntry.values()) {
      const r = p.pending;
      if (!r || r.done || (symbols && !symbols.has(p.symbol))) continue;
      const settledStop = (): { id: string; outcome: Outcome } | null => {
        if (!r.done || r.outcome === null || r.outcome === "not known") return null;
        const took = r.outcome === "in force" && r.newId !== null && !p.rejected.has(r.newId);
        return { id: took ? r.newId! : r.oldId, outcome: took ? "in force" : "refused" };
      };
      out.push({ raise: r.clientId, symbol: p.symbol, oldId: r.oldId, settledStop });
    }
    return out;
  }
  // The raise a sell queued behind its replace is waiting for (its outcome is known a moment after the replace answers).
  raiseOf(symbol: string): { outcome: () => Outcome | null } | null {
    const r = this.byEntry.get(this.bySymbol.get(symbol) ?? "")?.pending;
    return r ? { outcome: () => r.outcome } : null;
  }
  // One stored row for everything that waited because of a raise (Michael: "Log every such wait so we can see whether 1 s is enough"): a sale, a
  // sell in the gate's queue, or the live report that the old stop was cancelled.
  // `totalMs`: everything ONE sale has waited because of raises so far, this wait included (group 1, round 2: one clock a sale).
  noteWait(w: { reason: string; where: "sale" | "sell gate" | "cancel report"; raiseSymbol: string; saleSymbol: string; startedAtMs: number; waitedMs: number; totalMs: number; outcome: Outcome | null }): void {
    const totalMs = w.totalMs;
    this.d.log?.("stop_raise_wait", { reason: w.reason, where: w.where, raiseSymbol: w.raiseSymbol, saleSymbol: w.saleSymbol, startedAt: iso(w.startedAtMs), waitedMs: w.waitedMs, totalMs, settled: w.outcome !== null, outcome: w.outcome ?? "not settled", limitMs: RAISE_SALE_WAIT_MS, nearLimit: totalMs >= RAISE_SALE_WAIT_MS * 0.9 });
    // One clock: once a waiter has used the whole second, what else waits for that raise (a cancel report held) waits no longer either.
    if (w.where !== "cancel report" && w.outcome === null) this.releaseHeld(w.raiseSymbol);
  }
  // The clock of a symbol's coming sale: it goes on from a cancel report of that symbol held a moment ago (the same sale's wait).
  saleFor(symbol: string): RaiseSale {
    const x = this.saleWaits.get(symbol);
    this.saleWaits.delete(symbol);
    return x && this.d.now() - x.atMs <= SALE_AFTER_HOLD_MS ? x.sale : { waitedMs: 0 };
  }
  private releaseHeld(symbol: string): void {
    const r = this.byEntry.get(this.bySymbol.get(symbol) ?? "")?.pending;
    if (r && r.waitFromMs !== null && this.d.now() - r.waitFromMs >= RAISE_SALE_WAIT_MS) for (const u of [...r.held]) this.heldTold.get(u)?.();
  }

  // THE INVARIANT (group 1 of 2026-11-30): a stop is never shown open unless that stop itself was seen open after its raise (a list by its own id,
  // a lookup, a live update), and then only under the freshness rule (above: a bounded age, and a copy showing the exits as they were then),
  // whether the live updates are connected or not. Its end, once seen, is final.
  private openNow(p: Pos, o: Order): boolean {
    if (!OPEN.has(p.live.status) || p.seenOpenAtMs === null) return false;
    const now = this.d.now();
    if (now - p.checkedAtMs < CHECK_GOOD_MS) return true;
    const sig = this.sigOf(p, o);
    const good = p.askMs + (sig.startsWith(WHOLE) ? STOP_ASK_SLACK_MS : 0);
    if (sig !== p.sig) return false;
    const age = now - p.seenOpenAtMs;
    if (age < good) return true;
    // Kept longer (UNANSWERED_STARTS_MS) only while the copy shows the take-profit whole, the last ask went unanswered (`askAfterMs` is 0 otherwise) and the next is not overdue
    // (asks that stand aside, for example with Alpaca's remaining under 100, keep nothing: the order sync then asks by itself).
    if (!sig.startsWith(WHOLE) || now >= p.askAfterMs + STOP_ASK_SLACK_MS || age >= UNANSWERED_STARTS_MS.ms) return false;
    this.waitStarted(p.entryId, p.symbol, "ask", p.seenOpenAtMs, p.askSaid);
    return true;
  }

  // ---- waits for an answer of Alpaca's (the record and one alert only; nothing acts on it) ----

  // Whether this entry's stop is being waited for now: not told by Alpaca's records, and its lookups not answered.
  waiting(entryId: string): boolean {
    return this.waits.has(entryId);
  }
  // `sinceMs`: the stop's last sighting, or the first unanswered lookup. Once a wait; at most WAITS_KEPT.
  waitStarted(entryId: string, symbol: string, kind: "ask" | "bare" | "missing", sinceMs: number, said: string): void {
    if (this.waits.has(entryId)) return;
    const now = this.d.now();
    this.waits.set(entryId, { symbol, date: this.d.day()?.tradeDate ?? "", startedMs: now, sinceMs, alerted: false });
    if (this.waits.size > WAITS_KEPT) this.waits.delete(this.waits.keys().next().value!);
    this.d.log?.("stop_unanswered_wait", { entry: entryId, symbol, kind, since: iso(sinceMs), said });
  }
  waitEnded(entryId: string, how: string): void {
    const x = this.waits.get(entryId);
    if (!x) return;
    this.waits.delete(entryId);
    const ms = this.d.now() - x.startedMs;
    this.d.log?.("stop_unanswered_wait_ended", { entry: entryId, symbol: x.symbol, ms, how, alerted: x.alerted });
    if (x.alerted) this.d.say?.(`${x.symbol}: I no longer wait for Alpaca's answer about its protective stop (${Math.round(ms / 60_000)} minutes): ${inPlainWords(how)}.`, false);
  }
  // Every pass: a wait of WAIT_ALERT_MS has its one alert; one of an earlier day has ended.
  private checkWaits(now: number): void {
    const date = this.d.day()?.tradeDate;
    for (const [id, x] of [...this.waits]) {
      if (date !== undefined && x.date !== date) {
        this.waitEnded(id, "the day ended");
        continue;
      }
      if (x.alerted || now - x.startedMs < WAIT_ALERT_MS) continue;
      x.alerted = true;
      this.d.say?.(`**Michael: I can't confirm a protective stop for ${x.symbol}: Alpaca's lookups do not tell whether it has one** (for ${Math.round((now - x.startedMs) / 60_000)} minutes; last confirmed or first asked at ${centralClock(new Date(x.sinceMs))}). I do not act on that alone, and I keep asking. Please check ${x.symbol} in Alpaca's dashboard. I will post again when it ends.`, true);
    }
  }
  // When the stop in force of an entry was last seen open itself; null: never, or not known here.
  seenOpenAt(entryId: string): number | null {
    return this.byEntry.get(entryId)?.seenOpenAtMs ?? null;
  }
  // (What the live updates said of an exit is a change too, whatever the copy still shows.)
  private sigOf(p: Pos, o: Order): string {
    return p.legGone ? `gone ${signature(o)}` : signature(o);
  }
  // The stop in force was seen open by its own id: by a lookup (`asked`), or with the entry's copy at hand (its exits as that copy shows them).
  private sighted(p: Pos, o: Order | null, asked: boolean): void {
    const sig = o ? this.sigOf(p, o) : p.sig;
    if (sig !== p.sig) {
      p.sig = sig;
      p.askMs = sig.startsWith(WHOLE) ? STOP_ASK_FIRST_MS : STOP_ASK_CHANGED_MS;
    } else if (asked) p.askMs = Math.min(sig.startsWith(WHOLE) ? STOP_ASK_MAX_MS : STOP_ASK_CHANGED_MAX_MS, p.askMs * 2);
  }
  // The order (an entry's own copy, from a list or a lookup) as it really stands. With nothing ever raised on that entry: the same object. A
  // rejected replacement is left out; a replaced stop is left out beside its successor; where the copy does not show the successor, it is shown in
  // the old stop's place only as the invariant allows (open), or with its end once that was seen. Otherwise the copy is left as it is, and
  // `needsCheck` names the id to look up before anything is cancelled or sold.
  view(o: Order): Order {
    const p = this.byEntry.get(o.clientOrderId);
    if (!p || (p.superseded.size === 0 && p.rejected.size === 0)) return o;
    let legs = o.legs;
    if (p.rejected.size > 0) legs = legs.filter((l) => !p.rejected.has(l.id));
    if (p.superseded.size > 0) {
      if (legs.some((l) => l.id === p.stopId)) legs = legs.filter((l) => !p.superseded.has(l.id));
      else {
        const old = legs.filter((l) => p.superseded.has(l.id)).at(-1);
        if (old && (this.openNow(p, o) || ENDED.has(p.live.status))) {
          const now: Order = { ...old, id: p.stopId, clientOrderId: p.stopClientId, stopPrice: p.stopPrice, replacedBy: null, status: p.live.status, filledQty: p.live.filledQty, filledAvgPrice: p.live.filledAvgPrice, canceledAt: p.live.canceledAt };
          legs = [...legs.filter((l) => !p.superseded.has(l.id)), now];
        }
      }
    }
    return legs === o.legs ? o : { ...o, legs };
  }

  // Before one entry's own sale: the id to look up at Alpaca when this copy cannot say which stop is in force (a raise not settled; or its stop
  // not seen open itself, or the live updates dropped since, and the copy shows no open stop). Null: the copy is enough.
  // Whether this process tracks the entry (not since a restart: it has looked it up or seen it raised).
  tracks(entryId: string): boolean {
    return this.byEntry.has(entryId);
  }
  // Trailing used today (the day's record names it).
  used(): boolean {
    return trailUsed(this.d.day());
  }
  needsCheck(o: Order): string | null {
    const p = this.byEntry.get(o.clientOrderId);
    if (!p) return null;
    const stop = stopInForce(this.view(o).legs);
    if (stop && OPEN.has(stop.status)) return null;
    if (p.pending && !p.pending.done) return p.pending.newId ?? p.pending.oldId;
    return p.superseded.size > 0 && !ENDED.has(p.live.status) ? p.stopId : null;
  }
  // The answer of such a lookup (or of the raise's own one): what Alpaca's record of one order says. `atMs`: when it was asked.
  learn(x: Order, by: string, atMs: number, copy: Order | null = null): void {
    if (x.status === "rejected") this.unstore(x.id, by);
    const p = this.byEntry.get(this.ofId.get(x.id) ?? this.ofId.get(x.replaces ?? "") ?? "");
    if (!p) return;
    const r = p.pending;
    if (r && !r.done) {
      if (x.id === r.oldId) {
        if (x.status === "replaced") {
          const id = x.replacedBy ?? r.newId;
          if (id) this.confirm(p, id, by);
          else r.replacedSeen = true;
        } else if (x.status !== "pending_replace" && by !== "order list") this.refuse(p, `the old stop is still ${x.status}`, by, OPEN.has(x.status) ? null : x, x.status === "filled" ? { definite: false, cause: "the old stop filled first", counts: false } : { definite: false, cause: "unclear, settled by a look" });
        return;
      }
      if (x.id === r.newId || x.replaces === r.oldId) {
        if (x.status === "rejected") {
          this.ofId.set(x.id, p.entryId);
          p.rejected.add(x.id);
          this.refuse(p, "the replacement was rejected", by, null, { definite: true, cause: "rejected by Alpaca" });
        } else if (x.status !== "pending_new" && x.status !== "pending_replace") {
          this.confirm(p, x.id, by);
          this.noteStop(p, x, atMs);
        }
        return;
      }
    }
    // A raise taken for refused that Alpaca's records show in force after all (never one Alpaca said was rejected).
    if (x.replaces === p.stopId && x.status !== "rejected" && !p.rejected.has(x.id) && x.stopPrice !== null && isStopLeg(x)) {
      this.adoptLate(p, x.id, x.clientOrderId, x.stopPrice, by);
      this.noteStop(p, x, atMs);
      return;
    }
    if (x.id === p.stopId && x.status === "rejected") return this.revert(p, x.id, by);
    if (x.id === p.stopId && (x.symbol !== p.symbol || !isStopLeg(x))) return; // never another order's record
    // Our stop was replaced, and Alpaca names by what (no raise of ours pending, for example one in flight at a restart whose state was not stored):
    // that one is the stop now, not seen itself yet, so the next lookup asks for it (one hop a lookup). Never one Alpaca rejected, nor one it replaced.
    if (x.id === p.stopId && x.status === "replaced" && x.replacedBy && !p.rejected.has(x.replacedBy) && !p.superseded.has(x.replacedBy)) return this.takeOver(p, x.replacedBy, by);
    if (x.id === p.stopId) {
      this.noteStop(p, x, atMs);
      if (atMs >= this.connectedAt) p.demoted = false;
      // Asked by id, this stop is open: whatever was stored of another is not in force.
      if (by !== "order list" && OPEN.has(x.status) && x.status !== "pending_replace") p.stored = null;
      if (by !== "order list" || OPEN.has(x.status)) this.waitEnded(p.entryId, `answered: its stop is ${x.status} (${by})`);
      const looked = by === "sale lookup" || by === "lookup";
      if (looked) p.checkedAtMs = p.askedMs = this.d.now();
      if (OPEN.has(x.status)) this.sighted(p, copy, looked);
      if (by === "order list") p.listedAtMs = this.d.now();
    }
  }
  // (Its price is not known until it is seen, unless it was one of our raises taken for refused: the higher of what is known meanwhile.)
  private takeOver(p: Pos, id: string, by: string): void {
    const d = p.doubted.get(id);
    if (d) return this.adoptLate(p, id, d.clientId, d.stop, by);
    const oldStop = p.stopPrice;
    this.supersede(p, id, id, inForcePrice(p));
    p.rebuilt = true;
    this.keep(p);
    this.d.log?.("stop_raise_late", { symbol: p.symbol, entry: p.entryId, newId: id, clientId: null, oldStop, stopPrice: null, by });
  }
  private adoptLate(p: Pos, id: string, clientId: string, stop: number, by: string): void {
    p.doubted.delete(id);
    const oldStop = p.stopPrice;
    this.supersede(p, id, clientId, stop);
    this.keep(p);
    this.d.log?.("stop_raise_late", { symbol: p.symbol, entry: p.entryId, newId: id, clientId, oldStop, stopPrice: stop, by });
  }
  // The replacement counted in force was rejected after all: the stop before it is in force, and what was said of it meanwhile is told on.
  private revert(p: Pos, id: string, by: string): void {
    p.rejected.add(id);
    const was = p.prev;
    if (!was) return;
    p.prev = null;
    p.superseded.delete(was.id);
    p.stopId = was.id;
    p.stopClientId = was.clientId;
    p.stopPrice = was.stop;
    p.inForce = Math.max(0, p.inForce - 1);
    p.live = { status: UNSEEN, filledQty: 0, filledAvgPrice: null, canceledAt: null };
    p.seenOpenAtMs = null;
    p.refusals++;
    p.reverted++;
    p.refused = { stop: was.stop, atMs: this.d.now() };
    this.d.log?.("stop_raise_reverted", { symbol: p.symbol, entry: p.entryId, newId: id, stopPrice: was.stop, by });
    if (p.refusals >= RAISE_REFUSALS_MAX) this.end(p, ENDED_WHY.refused);
    this.keep(p);
    for (const u of was.held) this.d.replay(u);
  }
  private noteStop(p: Pos, x: Order, atMs: number): void {
    p.stopClientId = x.clientOrderId;
    // An ended stop never works again: a list older than the news of its end does not undo it.
    if (ENDED.has(p.live.status) && OPEN.has(x.status)) return;
    if (OPEN.has(x.status)) p.seenOpenAtMs = Math.max(p.seenOpenAtMs ?? -Infinity, atMs);
    p.live = { status: x.status, filledQty: x.filledQty, filledAvgPrice: x.filledAvgPrice, canceledAt: x.canceledAt ?? null };
    if (x.stopPrice !== null && x.stopPrice > 0) p.stopPrice = x.stopPrice;
    this.keepStop(p);
    if (x.status === "canceled" || x.status === "expired" || x.status === "rejected") this.stopEnded(p, x.id, atOf(x, this.d.now()));
  }

  // ---- time without a stop (the record only; nothing acts on it) ----

  private soldQty(p: Pos): number {
    let n = 0;
    for (const e of p.exits.values()) n += e.qty;
    return n;
  }
  // The end of one stop opens the time without a stop once (told again by a list or a lookup, it is not a new end).
  private stopEnded(p: Pos, id: string, atMs: number): void {
    if (p.endCounted === id) return;
    p.endCounted = id;
    this.openGap(p, atMs);
  }
  private openGap(p: Pos, atMs: number): void {
    if (p.gapFromMs === null && this.soldQty(p) < p.qty - EPS) p.gapFromMs = atMs;
  }
  private closeGap(p: Pos, atMs: number): void {
    if (p.gapFromMs === null) return;
    p.gapMs += Math.max(0, atMs - p.gapFromMs);
    p.gapFromMs = null;
  }
  // A fresh stop or an exit pair for the entry's remainder was accepted by Alpaca.
  protectedAgain(entryId: string, atMs: number): void {
    const p = this.byEntry.get(entryId);
    if (p) this.closeGap(p, atMs);
  }
  private noteFill(p: Pos, o: Order, u: TradeUpdate, atMs: number): void {
    const own = this.ofId.get(o.id) === p.entryId || (!!o.groupId && o.groupId === p.groupId);
    const by = own
      ? isStopLeg(o)
        ? p.inForce > 0
          ? "raised stop"
          : "its first stop"
        : o.clientOrderId.startsWith("cyrus-m-")
          ? "moved take-profit"
          : "take-profit"
      : o.clientOrderId.startsWith("cyrus-x-")
        ? "market sale"
        : o.clientOrderId.startsWith("cyrus-m-")
          ? "moved exit pair"
          : isStopLeg(o)
            ? o.orderClass === "oco"
              ? "exit pair's stop"
              : "fresh stop"
            : o.clientOrderId.startsWith("cyrus-p-")
              ? "exit pair's take-profit"
              : "another sell";
    const key = o.replaces && p.exits.has(o.replaces) ? o.replaces : o.id; // a replacement's count includes what the order it replaced sold
    const e = p.exits.get(key);
    // (At most EXITS_KEPT orders a position; one more than that is counted in the last.)
    if (!e && p.exits.size >= EXITS_KEPT) return;
    p.exits.set(key, { by, qty: o.filledQty, price: o.filledAvgPrice ?? u.price ?? null, pieces: (e?.pieces ?? 0) + 1, firstAtMs: e?.firstAtMs ?? atMs, lastAtMs: Math.max(e?.lastAtMs ?? atMs, atMs) });
    if (by === "moved take-profit" && o.limitPrice !== null) p.movedTake = o.limitPrice; // logging only (Michael's request of 2026-12-02)
    if (this.soldQty(p) >= p.qty - EPS) this.closeGap(p, atMs);
  }

  // ---- the order sync ----

  // Every order the sync's list shows, before the walk: raises confirmed or rejected, and each known stop's status. Costs nothing with no
  // position tracked.
  observe(orders: readonly Order[], readMs: number): void {
    if (this.byEntry.size === 0) return;
    for (const o of orders) {
      const known = this.byEntry.has(o.clientOrderId);
      if (!known && o.side === "sell") {
        if (this.ofId.has(o.id) || (o.replaces && this.ofId.has(o.replaces))) this.learn(o, "order list", readMs);
        continue;
      }
      if (!known) continue;
      const p = this.byEntry.get(o.clientOrderId)!;
      if (this.askable(p) && readMs > p.askedMs && !o.legs.some((l) => l.id === p.stopId)) this.hidesAtMs = this.d.now();
      // The replaced order before its replacement would leave the raise unsettled for a moment; the replacement first.
      for (const l of [...o.legs].sort((a, b) => Number(Boolean(b.replaces)) - Number(Boolean(a.replaces)))) if (isStopLeg(l)) this.learn(l, "order list", readMs, o);
    }
  }
  // One open entry the walk reached (its copy already passed through `view`), with the moment its read was asked.
  observeEntry(s: OrderRecord, o: Order, readMs: number): void {
    const day = this.d.day();
    if (!trailUsed(day) || s.tradeDate !== day!.tradeDate) return;
    if (!this.byEntry.has(s.clientOrderId) && !TRAIL_CAPPED.on && !isUncappedEntry(day, s)) return; // only entries that can be trailed are tracked
    const known = this.byEntry.get(s.clientOrderId);
    if (known && !takeWhole(o)) known.lossShown = true;
    const stop = stopInForce(o.legs);
    if (stop?.status === "replaced") {
      // Its successor is not shown: not known (never "gone"), so nothing is learned from this copy. (An entry not tracked yet: the lookup made
      // before anything is cancelled or sold starts it, `track`.)
      if (known) known.okSinceMs = 0;
      return;
    }
    const take = o.legs.find((l) => l.side === "sell" && l.type === "limit" && l.status !== "replaced");
    let p = this.byEntry.get(s.clientOrderId) ?? null;
    if (!p) {
      p = this.start(s, o, stop, take, readMs, []);
      if (!p) return;
    }
    this.bySymbol.set(p.symbol, p.entryId);
    if (take && take.limitPrice !== null) {
      p.takeId = take.id;
      p.takeProfit = take.limitPrice;
      this.ofId.set(take.id, p.entryId);
      if (take.clientOrderId.startsWith("cyrus-m-")) p.movedTake = take.limitPrice; // logging only (Michael's request of 2026-12-02)
    }
    const sold = o.legs.filter((l) => l.side === "sell").reduce((n, l) => n + l.filledQty, 0);
    if (sold > EPS) {
      const t = take?.filledQty ?? 0;
      this.end(p, t > EPS ? takeFilledWhy(take!, p) : ENDED_WHY.stop);
    }
    const bothOpen = !!stop && !!take && (stop.status === "new" || stop.status === "accepted" || stop.status === "held") && (take.status === "new" || take.status === "accepted" || take.status === "held");
    if (bothOpen && stop!.id === p.stopId && !(sold > EPS) && !p.legGone && readMs >= this.connectedAt) p.okSinceMs = readMs;
    else if (!bothOpen) p.okSinceMs = 0;
  }
  // A position seen for the first time by this process. `chain`: stop ids a lookup found replaced on the way to the one in force.
  private start(s: OrderRecord, o: Order, stop: Order | undefined, take: Order | undefined, readMs: number, chain: readonly string[]): Pos | null {
    if (!(o.status === "filled" && o.filledQty > 0 && Math.abs(o.filledQty - o.qty) < EPS) || o.filledAvgPrice === null || !stop || !take || stop.stopPrice === null || take.limitPrice === null) return null;
    const p: Pos = { entryId: s.clientOrderId, symbol: s.symbol, groupId: o.groupId ?? null, qty: o.filledQty, avgFill: o.filledAvgPrice, uncapped: isUncappedEntry(this.d.day(), s), createdAtMs: s.createdAt ? Date.parse(s.createdAt) : NaN, stopId: stop.id, stopClientId: stop.clientOrderId, stopPrice: stop.stopPrice, stored: null, firstStop: stop.stopPrice, takeId: take.id, takeProfit: take.limitPrice, okSinceMs: 0, superseded: new Set(), rejected: new Set(), doubted: new Map(), prev: null, live: { status: stop.status, filledQty: stop.filledQty, filledAvgPrice: stop.filledAvgPrice, canceledAt: stop.canceledAt ?? null }, demoted: false, checkedAtMs: -Infinity, askMs: STOP_ASK_FIRST_MS, askedMs: readMs, listedAtMs: -Infinity, askRetryMs: 0, askAfterMs: 0, askSaid: "", sig: signature(o), seenOpenAtMs: OPEN.has(stop.status) ? readMs : null, pending: null, sent: 0, inForce: 0, refusals: 0, unclear: 0, reverted: 0, rebuilt: false, missed: false, refused: null, dropWaitMs: 0, dropUntil: 0, endedWhy: null, legGone: false, lossShown: false, gapFromMs: null, gapMs: 0, exits: new Map(), lastHeld: "", heldTrades: "", endCounted: "", movedTake: null };
    // Rebuilt after a restart: a stop leg that replaced another is a raise already in force.
    for (const l of o.legs) if (isStopLeg(l) && l.id !== stop.id) (l.status === "rejected" ? p.rejected : p.superseded).add(l.id);
    if (stop.replaces) p.superseded.add(stop.replaces);
    for (const id of chain) if (id !== stop.id) p.superseded.add(id);
    p.inForce = p.superseded.size;
    this.byEntry.set(p.entryId, p);
    for (const l of [...o.legs, o]) this.ofId.set(l.id, p.entryId);
    for (const id of p.superseded) this.ofId.set(id, p.entryId);
    if (p.superseded.size > 0) p.rebuilt = true;
    this.restore(p);
    return p;
  }
  // After a restart, with a copy that shows only the replaced stop: the lookup made before the entry's sale found the stop in force, and that
  // starts the tracking (so it is not asked again at every sync). `chain`: the stops found replaced on the way.
  track(s: OrderRecord, copy: Order, x: Order, chain: readonly string[], atMs: number): void {
    if (this.byEntry.has(s.clientOrderId) || s.tradeDate !== this.d.day()?.tradeDate || !isStopLeg(x) || !OPEN.has(x.status)) return;
    const o = { ...copy, legs: [...copy.legs.filter((l) => !(isStopLeg(l) && chain.includes(l.id)) && l.id !== x.id), x] };
    const p = this.start(s, o, x, o.legs.find((l) => l.side === "sell" && l.type === "limit" && l.status !== "replaced"), atMs, chain);
    if (!p) return;
    // Asked by id, this stop is open: whatever was stored of another is not in force; and a raise in flight at the restart is settled by it.
    if (x.status !== "pending_replace") p.stored = null;
    if (p.pending) this.learn(x, "sale lookup", atMs, copy);
    this.keepStop(p);
    this.bySymbol.set(p.symbol, p.entryId);
    this.waitEnded(p.entryId, `answered: its stop is ${x.status} (sale lookup)`);
    if (!p.sig.startsWith(WHOLE)) p.askMs = STOP_ASK_CHANGED_MS;
    const sold = o.legs.filter((l) => l.side === "sell").reduce((n, l) => n + l.filledQty, 0);
    const take = o.legs.find((l) => l.id === p.takeId)!;
    if (sold > EPS) this.end(p, take.filledQty > EPS ? takeFilledWhy(take, p) : ENDED_WHY.stop);
  }
  // Entries no longer open: one stored row each (Michael's brief section), then forgotten.
  prune(active: ReadonlySet<string>): void {
    for (const [id, p] of [...this.byEntry]) {
      if (active.has(id)) continue;
      this.finish(p);
      const exits = [...p.exits.values()].sort((a, b) => a.lastAtMs - b.lastAtMs);
      const one = exits.length === 1 && exits[0]!.pieces === 1 && Math.abs(exits[0]!.qty - p.qty) < EPS ? exits[0]! : null;
      // 0 when one stop or one moved take-profit sold all of it in one piece; a measured time when every share's sale was seen; else not known.
      // Group 2 of 2026-12-07 (logging only): one stop that sold all of it in several pieces gives its measured time, 0 when no gap was
      // measured (before, null). A moved take-profit in pieces is left as it was: Alpaca may cancel the stop at its first piece.
      const all = Math.abs(this.soldQty(p) - p.qty) < EPS;
      const oneStop = exits.length === 1 && Math.abs(exits[0]!.qty - p.qty) < EPS && (exits[0]!.by === "raised stop" || exits[0]!.by === "its first stop");
      const withoutStopMs = one && (one.by === "raised stop" || one.by === "its first stop" || one.by === "moved take-profit") ? 0 : oneStop && all && p.gapFromMs === null ? p.gapMs : all && p.gapFromMs === null && p.gapMs > 0 ? p.gapMs : null;
      this.d.log?.("stop_raise_ended", { symbol: p.symbol, entry: p.entryId, kind: "bracket", uncapped: p.uncapped, qty: p.qty, avgFill: p.avgFill, firstStop: p.firstStop, lastStop: p.stopPrice, takeProfit: p.takeProfit, movedTakeProfit: p.movedTake, raisesSent: p.sent, raisesInForce: p.inForce, refusals: p.refusals, unclear: p.unclear, reverted: p.reverted, rebuilt: p.rebuilt, updatesDropped: p.missed, endedWhy: p.endedWhy, exits: exits.slice(0, EXITS_STORED).map((e) => ({ by: e.by, qty: e.qty, price: e.price, pieces: e.pieces, at: iso(e.lastAtMs) })), exitOrders: exits.length, soldSeen: this.soldQty(p), exitedBy: exits.length > 0 ? exits.at(-1)!.by : "not seen by the live updates", withoutStopMs });
      this.stateDirty ||= p.sent > 0 || p.endedWhy !== null || this.saved.has(id);
      this.saved.delete(id);
      this.gone.add(id);
      this.byEntry.delete(id);
      if (this.bySymbol.get(p.symbol) === id) this.bySymbol.delete(p.symbol);
      for (const [oid, e] of this.ofId) if (e === id) this.ofId.delete(oid);
    }
    for (const id of [...this.waits.keys()]) if (!active.has(id)) this.waitEnded(id, "the position is gone");
    this.dropToldLater((r) => !active.has(r.entryId), "its position is closed");
    // A position kept from before a restart that is no longer open and was never seen by this process: closed while the worker was down. Its row
    // has what was kept; the rest is Alpaca's to tell. (A raise of it in flight gets its own row first, `tick`.)
    if (this.stateLoaded && this.stateDay === this.d.day()?.tradeDate) {
      for (const [id, s] of [...this.saved]) {
        if (active.has(id) || this.byEntry.has(id) || s.pending) continue;
        this.saved.delete(id);
        this.gone.add(id);
        this.stateDirty = true;
        this.d.log?.("stop_raise_ended", { symbol: s.symbol, entry: id, kind: "bracket", uncapped: true, qty: null, avgFill: null, firstStop: s.firstStop, lastStop: null, takeProfit: null, movedTakeProfit: null, raisesSent: s.sent, raisesInForce: s.inForce, refusals: s.refusals, unclear: s.unclear, reverted: s.reverted ?? 0, rebuilt: true, updatesDropped: true, closedWhileDown: true, endedWhy: s.ended ?? null, exitedBy: "not seen by the live updates", exits: [], exitOrders: 0, soldSeen: 0, withoutStopMs: null });
      }
    }
    this.saveState();
  }

  // ---- the live updates ----

  // The live updates dropped (or reconnected): what they said about each stop is not used until Alpaca's records show it again.
  streamDropped(): void {
    this.connectedAt = Infinity;
    for (const p of this.byEntry.values()) {
      p.okSinceMs = 0;
      p.missed = true;
      if (p.superseded.size > 0 || p.pending) p.demoted = true;
    }
  }
  // (The worker tells it, and `tick` sees it for itself: a stream started afresh, for a new day, reports no reconnect.)
  streamBack(): void {
    this.connectedAt = this.d.now();
  }
  // One live update, before the handler acts on it. True: the handler must not act on it (it is about an order a raise replaced, or about a
  // replacement that never took effect, or it waits for a raise to settle). Whatever the event's name.
  onUpdate(u: TradeUpdate): boolean {
    const o = u.order;
    if (u.event === "rejected" || o.status === "rejected") this.unstore(o.id, "live update");
    this.storedReplaced(u);
    this.keepForState(u);
    if (this.byEntry.size === 0 || o.side !== "sell") return false;
    const p = this.byEntry.get(this.ofId.get(o.id) ?? this.ofId.get(o.replaces ?? "") ?? "") ?? this.byGroup(o.groupId ?? null) ?? this.bySymbolOf(o);
    if (!p) return false;
    const atMs = u.atMs ?? this.d.now();
    const fill = u.event === "fill" || u.event === "partial_fill";
    if (p.rejected.has(o.id)) return true;
    const r = p.pending && !p.pending.done ? p.pending : null;
    if (r && (o.id === r.newId || (o.replaces !== null && o.replaces !== undefined && o.replaces === r.oldId))) {
      this.ofId.set(o.id, p.entryId);
      if (u.event === "rejected" || o.status === "rejected") {
        r.newId ??= o.id;
        p.rejected.add(o.id);
        this.refuse(p, "the replacement was rejected", "live update", null, { definite: true, cause: "rejected by Alpaca" });
        return true;
      }
      r.newId = o.id;
      if (u.event !== "pending_new" && u.event !== "pending_replace" && o.status !== "pending_new") {
        this.confirm(p, o.id, "live update");
        this.noteStop(p, o, this.d.now());
      }
      // Carried on below: a fill or cancel of the new stop is the position's own news.
    }
    if (r && o.id === r.oldId) {
      if (o.status === "replaced" || u.event === "replaced") {
        r.replacedSeen = true;
        const id = o.replacedBy ?? r.newId;
        if (id) this.confirm(p, id, "live update");
        return true;
      }
      if (u.event === "order_replace_rejected" || u.event === "replace_rejected") {
        if (r.newId) p.rejected.add(r.newId);
        this.refuse(p, "Alpaca rejected the replacement", "live update", null, { definite: true, cause: "rejected by Alpaca" });
        return true;
      }
      if ((u.event === "canceled" || u.event === "expired") && !this.guarded(p)) {
        // The raise decides whether this is the old stop leaving for the new one, or the stop really gone: told on when it does, and at the end of
        // the one second that anything may wait because of this raise (the sale that follows then waits no more: one clock, `waitFromMs`).
        const now = this.d.now();
        r.waitFromMs ??= now;
        const left = Math.max(0, r.waitFromMs + RAISE_SALE_WAIT_MS - now);
        r.held.push(u);
        const told = () => {
          const i = r.held.indexOf(u);
          if (i < 0) return;
          r.held.splice(i, 1);
          const waitedMs = Math.max(0, this.d.now() - now);
          this.noteWait({ reason: "the old stop's cancel reported during a raise", where: "cancel report", raiseSymbol: p.symbol, saleSymbol: p.symbol, startedAtMs: now, waitedMs, totalMs: waitedMs, outcome: r.outcome });
          if (r.outcome !== "in force") this.saleWaits.set(p.symbol, { sale: { waitedMs }, atMs: this.d.now() });
          if (r.outcome !== "in force") this.tellOn(p, u);
        };
        this.heldTold.set(u, told);
        if (left <= 0) told();
        else this.d.after(left, told);
        return true;
      }
      if (fill) this.refuse(p, "the old stop filled first", "live update", o, { definite: false, cause: "the old stop filled first", counts: false });
    }
    if (p.superseded.has(o.id) && !fill) {
      if (p.prev?.id === o.id && p.prev.held.length < 4 && u.event !== "replaced") p.prev.held.push(u);
      return true;
    }
    if (!r && (u.event === "rejected" || o.status === "rejected") && o.id === p.stopId && p.prev) {
      this.revert(p, o.id, "live update");
      return true;
    }
    // A raise taken for refused that the live updates show in force after all.
    if (!r && o.id !== p.stopId && u.event !== "rejected" && o.status !== "rejected") {
      const d = p.doubted.get(o.id);
      if (d || (o.replaces && o.replaces === p.stopId && o.stopPrice !== null && isStopLeg(o))) this.adoptLate(p, o.id, o.clientOrderId, o.stopPrice ?? d!.stop, "live update");
    } else if (!r && o.id === p.stopId && (o.status === "replaced" || u.event === "replaced")) {
      const id = o.replacedBy ?? [...p.doubted.keys()].at(-1) ?? null;
      const d = id ? p.doubted.get(id) : undefined;
      if (id && d) this.adoptLate(p, id, d.clientId, d.stop, "live update");
      else p.okSinceMs = 0; // replaced by something unknown: the order list says
      return true;
    }
    if (fill) this.noteFill(p, o, u, atMs); // labelled once a raise it confirms has been counted
    if (o.id === p.stopId) {
      this.waitEnded(p.entryId, "a live update told");
      this.noteStop(p, o, this.d.now());
      if (u.event === "canceled" || u.event === "expired" || u.event === "rejected") this.stopEnded(p, o.id, atMs);
    }
    // The stop of a remainder (a fresh stop, a pair's stop leg) ended, or a pair's take-profit filled part (its stop is then cancelled): no stop.
    const own = this.ofId.get(o.id) === p.entryId || (!!o.groupId && o.groupId === p.groupId);
    if (!own && !o.clientOrderId.startsWith("cyrus-x-") && ((isStopLeg(o) && (u.event === "canceled" || u.event === "expired" || u.event === "rejected")) || (u.event === "partial_fill" && !isStopLeg(o)))) this.openGap(p, atMs);
    const isTake = o.id === p.takeId || (!!o.groupId && o.groupId === p.groupId && !isStopLeg(o));
    if (isTake && fill) this.end(p, takeFilledWhy(o, p));
    if (isStopLeg(o) && own && fill) this.end(p, ENDED_WHY.stop);
    if ((o.id === p.stopId || isTake) && (u.event === "canceled" || u.event === "expired" || u.event === "rejected" || fill)) p.legGone = true;
    return false;
  }
  private byGroup(g: string | null): Pos | undefined {
    if (!g) return undefined;
    for (const p of this.byEntry.values()) if (p.groupId === g) return p;
    return undefined;
  }
  // Another sell on the symbol of a tracked position (our own market sale or fresh stop), for the record of how it exited.
  private bySymbolOf(o: Order): Pos | undefined {
    return o.orderClass === "oco" || /^cyrus-[xpm]-/.test(o.clientOrderId) ? this.byEntry.get(this.bySymbol.get(o.symbol) ?? "") : undefined;
  }
  private guarded(p: Pos): boolean {
    return p.exits.size > 0;
  }
  // A cancel report held while a raise was not settled, told on: to the trail's own record first, then to the handler.
  private readonly heldTold = new WeakMap<TradeUpdate, () => void>();
  private tellOn(p: Pos, u: TradeUpdate): void {
    if (u.order.id === p.stopId) {
      p.live = { status: u.order.status, filledQty: u.order.filledQty, filledAvgPrice: u.order.filledAvgPrice, canceledAt: u.order.canceledAt ?? null };
      p.legGone = true;
    }
    this.stopEnded(p, u.order.id, u.atMs ?? this.d.now());
    this.d.replay(u);
  }

  // ---- the raise ----

  onTrade(t: { symbol: string; price: number; time: string }): void {
    const atMs = Date.parse(t.time);
    if (!(t.price > 0) || !Number.isFinite(atMs)) return;
    const ring = this.prints.get(t.symbol) ?? [];
    if (ring.length > 0 && atMs < ring.at(-1)!.atMs) return; // an older print never counts among the last two
    ring.push({ price: t.price, atMs });
    if (ring.length > 2) ring.shift();
    this.prints.set(t.symbol, ring);
    if (this.byEntry.size === 0) return;
    const p = this.byEntry.get(this.bySymbol.get(t.symbol) ?? "");
    if (p) this.consider(p);
  }

  // A raise wanted and held back, counted once for each new stop price and reason (not once a print).
  private hold(why: string, p?: Pos, newStop?: number): null {
    if (p) {
      const key = `${why}|${newStop ?? ""}`;
      if (p.lastHeld === key) return null;
      p.lastHeld = key;
    }
    this.held.set(why, (this.held.get(why) ?? 0) + 1);
    return null;
  }

  // Everything that decides whether this position's stop may be raised now, but for the request limits: null when not.
  private decide(p: Pos): RaisePlan | null {
    const now = this.d.now();
    const day = this.d.day();
    const s = trailAt(day, new Date(now));
    if (!s || this.byEntry.get(p.entryId) !== p || this.bySymbol.get(p.symbol) !== p.entryId) return null;
    if (!TRAIL_CAPPED.on && !p.uncapped) return null;
    // An uncapped position bought before a `trail off` is trailed again after a later `trail on uncapped` (TRAIL_AGAIN_AFTER_OFF).
    if (p.uncapped && !TRAIL_AGAIN_AFTER_OFF.on) {
      const from = openSpanFrom(day);
      if (from === null || !(p.createdAtMs >= from)) return null;
    }
    if (p.endedWhy !== null || p.legGone || p.pending) return null;
    const r = planRaise({ avgFill: p.avgFill, currentStop: p.stopPrice, takeProfit: p.takeProfit, trades: this.prints.get(p.symbol) ?? [], nowMs: now, distance: s.distance, startPct: s.startPct, stepPct: s.stepPct, refused: p.refused });
    const trades = !r.ok && (r.why === "no two trades" || r.why === "trades too old") ? r.why : "";
    if (trades !== "" && trades !== p.heldTrades) this.hold(trades); // once each time the prints become so (not once a print)
    p.heldTrades = trades;
    if (!r.ok) return r.why === "too near the take-profit" || r.why.includes("refus") ? this.hold(r.why, p, p.refused?.stop) : null;
    const n = r.plan.newStop;
    if (now < p.dropUntil) return this.hold("waiting after a dropped try", p, n);
    if (!this.d.live()) return this.hold("live updates not connected", p, n);
    if (p.okSinceMs === 0 || p.demoted) return this.hold("not seen whole since the live updates connected", p, n);
    if (!this.stateLoaded) return this.hold("the day's stored counts are not read yet", p, n);
    if (p.stored) return this.hold("its stored raised stop has not been seen yet", p, n);
    const why = this.d.blocked(p.symbol, p.entryId);
    return why === null ? r.plan : this.hold(why, p, n);
  }

  // The raises' own limits (Michael's answer of 2026-11-30: counted apart from the shared safety budget): at most 12 a minute and 3 in 5 s, one at
  // a time, only while the sell queue is empty, only while Alpaca's remaining is 100 or more now. Why not, or null. Nothing waits for room.
  private limits(p: Pos | null): string | null {
    const now = this.d.now();
    if (this.slot !== null && (this.slot.pending === null || !this.slot.pending.done) && now < this.slotUntil && !(p !== null && p === this.slot)) return "another raise in flight";
    this.sends = this.sends.filter((t) => now - t < 60_000);
    if (this.sends.length >= RAISES_PER_MINUTE) return "12 a minute";
    if (this.sends.filter((t) => now - t < 5_000).length >= RAISES_PER_5S) return "3 in 5 s";
    if (!this.requestRoom(RAISE_REQUESTS)) return "the trail's own 48 requests a minute (12 in 5 s)";
    if (!this.leavesAsksRoom()) return "room for the asks of hidden stops";
    if (!this.d.gate().idle()) return "the sell queue is not empty";
    if (this.d.remaining() < RAISE_MIN_REMAINING) return "Alpaca's remaining under 100";
    return null;
  }

  private requestRoom(n: number): boolean {
    const now = this.d.now();
    this.requests = this.requests.filter((t) => now - t < 60_000);
    return this.requests.length + n <= TRAIL_REQUESTS_PER_MINUTE && this.requests.filter((t) => now - t < 5_000).length + n <= TRAIL_REQUESTS_PER_5S;
  }
  private spend(n: number): void {
    for (let i = 0; i < n; i++) this.requests.push(this.d.now());
  }
  private spendRaise(n: number): void {
    this.spend(n);
    for (let i = 0; i < n; i++) this.raiseRequests.push(this.d.now());
  }
  // The asks go first inside the one shared limit (Michael: "raises give up room to them"): from the moment an order list has hidden a raised stop (and
  // for HIDES_MS after the last time), a raise starts only if, with the raises' requests of the last minute and its own four, every ask that can come
  // due in the next minute (its own new stop's too, three) and in the next 5 s still has its room. While the list shows every stop nothing is kept.
  private leavesAsksRoom(): boolean {
    const now = this.d.now();
    if (now - this.hidesAtMs >= HIDES_MS) return true;
    this.raiseRequests = this.raiseRequests.filter((t) => now - t < 60_000);
    let minute = 3;
    let five = 0;
    for (const p of this.byEntry.values()) {
      if (!this.askable(p) || now - p.listedAtMs < STOP_LISTED_MS) continue;
      const due = Math.max(now, this.askDue(p));
      if (due < now + 60_000) minute += 1 + Math.floor((now + 59_999 - due) / p.askMs);
      if (due < now + 5_000) five++;
    }
    return this.raiseRequests.length + RAISE_REQUESTS + minute <= TRAIL_REQUESTS_PER_MINUTE && this.raiseRequests.filter((t) => now - t < 5_000).length + RAISE_REQUESTS + Math.min(five, STOP_ASKS_PER_PASS) <= TRAIL_REQUESTS_PER_5S;
  }
  private askable(p: Pos): boolean {
    return p.superseded.size > 0 && !p.pending && !p.legGone && !p.lossShown && !ENDED.has(p.live.status) && p.sig.startsWith(WHOLE);
  }
  private askDue(p: Pos): number {
    return Math.max(p.seenOpenAtMs === null ? p.askedMs + STOP_ASK_RETRY_MS : Math.max(p.seenOpenAtMs, p.askedMs) + p.askMs, p.askAfterMs);
  }

  private consider(p: Pos): void {
    if (this.stateDay !== this.d.day()?.tradeDate || !this.stateLoaded) this.loadState();
    const plan = this.decide(p);
    if (!plan) return;
    const why = this.d.now() < this.flagUntil ? this.flagWhy : this.limits(null);
    if (why) return void this.hold(why, p, plan.newStop);
    this.slot = p;
    this.slotUntil = Infinity; // until the try ends (below)
    void this.tryRaise(p, plan).catch((err) => this.d.log?.("stop_raise_failed", { symbol: p.symbol, entry: p.entryId, error: (err as Error).message.slice(0, 120) })).finally(() => {
      // Dropped: the slot is free at once. Sent: until it settles, at most RAISE_IN_FLIGHT_MS after it was sent (`limits`).
      if (this.slot === p) this.slotUntil = p.pending && !p.pending.done ? p.pending.sentAtMs + RAISE_IN_FLIGHT_MS : 0;
    });
  }

  private async tryRaise(p: Pos, plan: RaisePlan): Promise<void> {
    const from = this.d.now();
    let no: string | null = null;
    try {
      if (await this.d.stopFlagOn()) no = "the stop flag is on";
      else if (this.d.now() - from > STOP_FLAG_LATE_MS) no = "the stop flag was read too slowly";
    } catch {
      no = "the stop flag could not be read";
    }
    if (no) {
      // Asked again 5 s later, doubling to a minute (not at every print).
      this.flagWaitMs = this.flagWaitMs > 0 ? Math.min(this.flagWaitMs * 2, 60_000) : 5_000;
      this.flagUntil = this.d.now() + this.flagWaitMs;
      this.flagWhy = no;
      return void this.hold(no, p, plan.newStop);
    }
    this.flagWaitMs = 0;
    // Asked again: the flag's read may have taken a moment, and Alpaca's remaining is judged right before the raise's first request.
    const why = this.limits(p);
    if (why) return void this.hold(why, p, plan.newStop);
    const remaining = this.d.remaining();
    this.sends.push(this.d.now());
    this.spendRaise(RAISE_REQUESTS);
    const req = new RaiseRequests();
    await requestScope.run({ tag: "raise", reservation: req }, () => this.raise(p, req, remaining));
  }

  private newRaise(x: { oldId: string; newId?: string | null; clientId: string; oldStop: number; newStop: number; plan: RaisePlan; askedAtMs: number; sentAtMs: number; remaining: number }): Raise {
    let settle: () => void = () => undefined;
    const settled = new Promise<void>((r) => (settle = r));
    return { newId: null, ...x, answeredAtMs: null, state: "sending", answer: null, httpStatus: null, clientIdKept: null, replacedSeen: false, lookedUp: false, settled, settle, done: false, outcome: null, out: null, rowWritten: false, held: [], waitFromMs: null, afterRestart: false };
  }

  private async raise(p: Pos, req: RaiseRequests, remaining: number): Promise<void> {
    const day = this.d.day();
    const askedAtMs = this.d.now();
    const clientId = `${RAISE_CLIENT_ID_PREFIX}${(day?.tradeDate ?? "").replaceAll("-", "")}-${p.symbol}-${askedAtMs.toString(36)}`;
    const oldId = p.stopId;
    let raise: Raise | null = null;
    const result: RaiseResult = await this.d.gate().raise({
      orderId: oldId,
      symbol: p.symbol,
      qty: p.qty,
      clientOrderId: clientId,
      reason: "trailing stop raise",
      timeoutMs: RAISE_TIMEOUT_MS,
      // The last word, with Alpaca's own open orders and positions, right before the replace is sent (no await between this and the send).
      decide: (v) => {
        if (req.used >= RAISE_REQUESTS) return { drop: "its reads took more than their three requests" };
        // Alpaca's remaining again, its own reads apart (they were made above 100).
        if (this.d.remaining() < RAISE_MIN_REMAINING - req.used) return { drop: "Alpaca's remaining fell under 100" };
        if (p.stopId !== oldId) return { drop: "its stop changed meanwhile" };
        const why = whyNotWhole(v, p);
        if (why) return { drop: why };
        const plan = this.decide(p);
        if (!plan) return { drop: "the price or the position changed meanwhile" };
        raise = this.newRaise({ oldId, clientId, oldStop: p.stopPrice, newStop: plan.newStop, plan, askedAtMs, sentAtMs: this.d.now(), remaining });
        p.pending = raise;
        p.sent++;
        this.slotUntil = raise.sentAtMs + RAISE_IN_FLIGHT_MS;
        this.keep(p);
        return { stopPrice: plan.newStop };
      },
    });
    const r = raise as Raise | null;
    if (!r) {
      const why = result.status === "dropped" ? result.why : result.status === "sent" ? "sent" : result.reason;
      this.hold(`dropped: ${why.slice(0, 60)}`);
      // A try that asked Alpaca something and sent nothing has its row, and that position waits 10 s, doubling to a minute, before the next.
      if (req.used > 0) {
        p.dropWaitMs = p.dropWaitMs > 0 ? Math.min(p.dropWaitMs * 2, RAISE_DROPPED_WAIT_MAX_MS) : RAISE_REFUSED_WAIT_MS;
        p.dropUntil = this.d.now() + p.dropWaitMs;
        this.d.log?.("stop_raise_dropped", { symbol: p.symbol, entry: p.entryId, why: why.slice(0, 160), requests: req.used, oldStop: p.stopPrice, askedAt: iso(askedAtMs), remaining: Math.floor(remaining), waitMs: p.dropWaitMs });
      }
      return;
    }
    p.dropWaitMs = 0;
    r.answeredAtMs = this.d.now();
    if (result.status === "sent") {
      r.state = "accepted";
      r.newId = result.order.id;
      r.clientIdKept = result.order.clientOrderId === clientId;
      this.ofId.set(result.order.id, p.entryId);
      if (r.done) return this.writeRow(p, r); // the live update came first: its row carries the answer too
      this.keep(p);
      if (result.order.status === "rejected") {
        p.rejected.add(result.order.id);
        this.refuse(p, "the answer itself says rejected", "answer", null, { definite: true, cause: "rejected by Alpaca" });
      } else if (r.replacedSeen) this.confirm(p, result.order.id, "live update");
      return;
    }
    if (result.status === "error" && result.unclear) {
      r.state = "unclear";
      r.answer = `unclear: ${result.reason.slice(0, 160)}`;
      p.unclear++;
      this.keep(p);
      if (r.done) this.writeRow(p, r);
      return; // a live update, the order list or the one lookup settles it
    }
    r.state = "answered";
    r.answer = result.status === "dropped" ? result.why : result.reason.slice(0, 200);
    r.httpStatus = result.status === "error" ? (result.httpStatus ?? null) : null;
    if (r.done) return this.writeRow(p, r);
    const notSent = result.status === "error" && result.notSent === true;
    if (notSent) {
      p.sent--;
    }
    this.refuse(p, r.answer, "answer", null, { definite: true, cause: notSent ? "stopped before any request" : r.httpStatus === 429 ? "rate limit (429)" : "refused by Alpaca", counts: !notSent });
  }

  // Every pass (5 s): the one lookup of a raise the live updates and the list have not settled (within the raises' own limits, else left to the next
  // order sync or live update), and its end; a raise in flight at a restart whose entry never showed up again.
  tick(): void {
    const now = this.d.now();
    if (this.connectedAt === Infinity && this.d.live()) this.streamBack();
    this.checkWaits(now);
    if (trailUsed(this.d.day()) && (this.stateDay !== this.d.day()!.tradeDate || !this.stateLoaded)) this.loadState();
    for (const p of this.byEntry.values()) {
      const r = p.pending;
      if (!r || r.done || now - r.sentAtMs < RAISE_IN_FLIGHT_MS) continue;
      if (now - r.sentAtMs >= RAISE_UNSETTLED_MAX_MS) {
        this.end(p, ENDED_WHY.unseen);
        this.finish(p);
        continue;
      }
      if (r.lookedUp || this.limits(p) !== null) continue;
      r.lookedUp = true;
      this.sends.push(now);
      this.spendRaise(1);
      void requestScope
        .run({ tag: "raise", reservation: new RaiseRequests() }, async () => {
          const asked = this.d.now();
          const x = await this.d.lookup(r.oldId);
          if (x && !r.done) this.learn(x, "lookup", asked);
        })
        .catch((err) => this.d.log?.("stop_raise_lookup_failed", { symbol: p.symbol, entry: p.entryId, error: (err as Error).message.slice(0, 120) }));
    }
    if (this.stateLoaded && now - this.stateLoadedAtMs >= RAISE_UNSETTLED_MAX_MS) {
      for (const [id, s] of this.saved) {
        if (!s.pending || this.byEntry.has(id)) continue;
        this.dropToldLater((r) => r.entryId === id, "its raise in flight at the restart was never settled"); // (nothing told which stop was in force)
        this.settleStored(id, s, { outcome: "not known", by: "never seen", why: "in flight at a restart; its entry was not seen open again", atMs: now });
      }
    }
    this.saveState();
    this.askStops(now);
  }

  // A raise in flight at a restart, of an entry not tracked since: its one row, and it no longer counts.
  private settleStored(id: string, s: Saved, out: NonNullable<Raise["out"]>): void {
    const r = this.newRaise(s.pending!);
    r.state = "unclear";
    r.afterRestart = true;
    delete s.pending;
    this.stateDirty = true;
    r.out = out;
    this.logRow({ symbol: s.symbol, entryId: id, uncapped: true, qty: null, takeProfit: null }, r);
  }

  // The freshness rule's asks: each stop in force that has not been seen open by its own id for its `askMs` (the order list shows it at every sync when
  // it lists it at all, and then nothing is asked), the longest unseen first, at most STOP_ASKS_PER_PASS a pass (5 s), one after the other, within
  // the trail's own requests and Alpaca's remaining of 100, with nothing in the sell queue; else at a later pass. A copy that shows a change is left
  // to the order sync (it asks at once, before anything is cancelled or sold).
  private askStops(now: number): void {
    if (this.asking) return;
    const due = [...this.byEntry.values()]
      .filter((p) => this.askable(p) && now >= this.askDue(p))
      .sort((a, b) => (a.seenOpenAtMs ?? 0) - (b.seenOpenAtMs ?? 0))
      .slice(0, STOP_ASKS_PER_PASS);
    if (due.length === 0) return;
    this.asking = true;
    void (async () => {
      for (const p of due) {
        if (!this.askable(p)) continue; // (a loss shown since this pass began: not asked, Michael's choice (c))
        if (!this.requestRoom(1) || this.d.remaining() < RAISE_MIN_REMAINING || !this.d.gate().idle()) return;
        const id = p.stopId;
        const asked = this.d.now();
        p.askedMs = asked;
        this.spend(1);
        this.asks++; // statistics only
        let answered = false;
        try {
          const x = await requestScope.run({ tag: "raise", reservation: new RaiseRequests() }, () => this.d.lookup(id));
          answered = x !== null;
          if (!x) {
            p.askSaid = NO_SUCH_ORDER;
            this.d.log?.("stop_raise_lookup_failed", { symbol: p.symbol, entry: p.entryId, orderId: id, said: NO_SUCH_ORDER });
          }
          if (x && this.byEntry.get(p.entryId) === p && p.stopId === id) this.learn(x, "lookup", asked);
        } catch (err) {
          // Not answered: the order sync asks by itself once the last sighting is too old.
          p.askSaid = NOT_ANSWERED;
          this.d.log?.("stop_raise_lookup_failed", { symbol: p.symbol, entry: p.entryId, orderId: id, said: NOT_ANSWERED, error: (err as Error).message.slice(0, 120) });
        }
        // Not answered: again 10 s later, then every 20 s (not a whole interval later).
        p.askRetryMs = answered ? 0 : Math.min(STOP_ASK_MAX_MS, p.askRetryMs > 0 ? p.askRetryMs * 2 : STOP_ASK_RETRY_MS);
        p.askAfterMs = answered ? 0 : asked + p.askRetryMs;
        if (!answered) p.askedMs = -Infinity;
      }
    })().finally(() => (this.asking = false));
  }

  private supersede(p: Pos, newId: string, clientId: string, stop: number): void {
    p.superseded.add(p.stopId);
    p.prev = { id: p.stopId, clientId: p.stopClientId, stop: p.stopPrice, held: [] };
    p.stopId = newId;
    p.stopClientId = clientId;
    p.stopPrice = stop;
    p.inForce = p.stored?.id === newId ? Math.max(1, p.inForce) : p.inForce + 1; // (the stored one, first shown after a restart, is counted already)
    // Not "held": the new stop itself has not been seen yet.
    p.live = { status: UNSEEN, filledQty: 0, filledAvgPrice: null, canceledAt: null };
    p.seenOpenAtMs = null;
    p.askMs = STOP_ASK_FIRST_MS;
    p.askedMs = this.d.now();
    p.listedAtMs = -Infinity;
    this.ofId.set(newId, p.entryId);
    if (p.stored?.id === newId) p.stored = null; // (its price is in `stop`)
  }
  private confirm(p: Pos, newId: string, by: string): void {
    const r = p.pending;
    if (!r || r.done) return;
    this.supersede(p, newId, r.clientIdKept === false ? newId : r.clientId, r.newStop);
    r.newId = newId;
    if (p.prev) p.prev.held.push(...r.held);
    p.refused = null;
    this.row(p, r, { outcome: "in force", by, atMs: this.d.now() });
  }
  // The replace was sent and did not take effect. `cause` (the brief's split); `counts`: whether it counts toward the 3 (every one does but one
  // stopped before any request, and one whose old stop had simply filled first).
  private refuse(p: Pos, why: string, by: string, old: Order | null, x: { definite: boolean; cause: string; counts?: boolean }): void {
    const r = p.pending;
    if (!r || r.done) return;
    r.answer ??= why;
    if (r.newId && x.definite) p.rejected.add(r.newId);
    else if (r.newId) p.doubted.set(r.newId, { stop: r.newStop, clientId: r.clientId });
    const counts = x.counts !== false;
    if (counts) p.refusals++;
    p.refused = { stop: r.newStop, atMs: this.d.now() };
    if (old) p.legGone = true;
    this.row(p, r, { outcome: "refused", by, why, cause: x.cause, counts, atMs: this.d.now() });
    if (p.refusals >= RAISE_REFUSALS_MAX) this.end(p, ENDED_WHY.refused);
  }
  // A raise has settled: what waited for it goes on at once; its one stored row is written when Alpaca's answer is in too.
  private row(p: Pos, r: Raise, out: NonNullable<Raise["out"]>): void {
    r.done = true;
    r.outcome = out.outcome;
    r.out = out;
    p.pending = null;
    if (this.slot === p) this.slotUntil = 0;
    r.settle();
    // The raise took effect: the old stop's cancel was its replacement (kept in `prev`). It did not: the old stop is really gone, told on now.
    for (const u of [...r.held]) this.heldTold.get(u)?.();
    this.keep(p);
    if (r.state !== "sending") this.writeRow(p, r);
  }
  private writeRow(p: Pos, r: Raise): void {
    if (r.rowWritten || !r.out) return;
    this.logRow({ symbol: p.symbol, entryId: p.entryId, uncapped: p.uncapped, qty: p.qty, takeProfit: p.takeProfit }, r);
  }
  private logRow(p: { symbol: string; entryId: string; uncapped: boolean; qty: number | null; takeProfit: number | null }, r: Raise): void {
    r.rowWritten = true;
    const out = r.out!;
    this.d.log?.("stop_raise", { symbol: p.symbol, entry: p.entryId, kind: "bracket", uncapped: p.uncapped, qty: p.qty, outcome: out.outcome, oldStop: r.oldStop, newStop: r.newStop, oldId: r.oldId, newId: r.newId, clientId: r.clientId, clientIdKept: r.clientIdKept, price: r.plan.price, latest: r.plan.latest, ageMs: r.plan.ageMs, olderAgeMs: r.plan.olderAgeMs, gainPct: r.plan.gainPct, stepUsd: r.plan.stepUsd, takeProfit: p.takeProfit, askedAt: iso(r.askedAtMs), sentAt: iso(r.sentAtMs), answeredAt: r.answeredAtMs === null ? null : iso(r.answeredAtMs), answer: r.answer, httpStatus: r.httpStatus, unclear: r.state === "unclear", settledBy: out.by, ...(out.why ? { why: out.why } : {}), ...(out.cause ? { cause: out.cause, countsToward3: out.counts !== false } : {}), msToSettle: out.atMs - r.sentAtMs, lookedUp: r.lookedUp, remaining: Math.floor(r.remaining), ...(r.afterRestart ? { afterRestart: true } : {}) });
  }
  private finish(p: Pos): void {
    const r = p.pending;
    if (!r || r.done) return;
    if (r.state === "sending") r.state = "unclear";
    this.row(p, r, { outcome: "not known", by: "never seen", atMs: this.d.now() });
  }
  private end(p: Pos, why: string): void {
    if (p.endedWhy !== null) return;
    p.endedWhy = why;
    this.keep(p);
  }

  // ---- what is kept over a restart (counts, why a position's raises ended, the raise in flight) ----

  private keep(p: Pos): void {
    if (p.sent === 0 && p.endedWhy === null && !p.rebuilt) return;
    const r = p.pending;
    const at = this.raisedStop(p);
    this.saved.set(p.entryId, { symbol: p.symbol, ...(p.endedWhy !== null ? { ended: p.endedWhy } : {}), sent: p.sent, inForce: p.inForce, refusals: p.refusals, unclear: p.unclear, reverted: p.reverted, firstStop: p.firstStop, ...(at ? { stop: at.price, stopId: at.id } : {}), ...(r && !r.done ? { pending: { oldId: r.oldId, newId: r.newId, clientId: r.clientId, oldStop: r.oldStop, newStop: r.newStop, plan: r.plan, askedAtMs: r.askedAtMs, sentAtMs: r.sentAtMs, remaining: r.remaining } } : {}) });
    if (this.saved.size > SAVED_KEPT) this.saved.delete(this.saved.keys().next().value!);
    this.stateDirty = true;
    this.saveState();
  }
  // What is stored as its raised stop in force: none while nothing was raised, or once every share was sold.
  private raisedStop(p: Pos): { id: string; price: number } | null {
    if (this.soldQty(p) >= p.qty - EPS) return null;
    if (p.stored && p.stored.price > p.stopPrice) return p.stored;
    return p.inForce > 0 ? { id: p.stopId, price: p.stopPrice } : null;
  }
  // Its raised stop as known now is not what is stored: stored again (with the counts, so only once those were read).
  private keepStop(p: Pos): void {
    if (!this.stateLoaded) return;
    const at = this.raisedStop(p);
    const x = this.saved.get(p.entryId);
    if ((at?.price ?? null) !== (x?.stop ?? null) || (at?.id ?? null) !== (x?.stopId ?? null)) this.keep(p);
  }
  // What was stored of its raised stop, for a position this process has begun to track: kept beside what it knows until that order is seen.
  private takeStored(p: Pos, s: Saved): void {
    const x = storedStop(s);
    if (!x || s.symbol !== p.symbol || s.ended === ENDED_WHY.whole || x.id === p.stopId || p.superseded.has(x.id) || p.rejected.has(x.id)) return;
    p.stored = x;
  }
  // A position seen for the first time by this process, with what was kept of it (if anything). A raise in flight then settles as any other, or is
  // settled at once by what the order list shows.
  private restore(p: Pos): void {
    const s = this.saved.get(p.entryId);
    if (!this.stateLoaded || !s) return;
    this.takeStored(p, s);
    if (p.sent > 0) return;
    p.rebuilt = true;
    p.sent = s.sent;
    p.inForce = Math.max(p.inForce, s.inForce);
    p.refusals = s.refusals;
    p.unclear = s.unclear;
    p.reverted = s.reverted ?? 0;
    p.firstStop = s.firstStop;
    p.endedWhy = s.ended ?? null;
    if (!s.pending || p.pending) return this.keepStop(p);
    const r = this.newRaise(s.pending);
    r.state = "unclear";
    r.afterRestart = true;
    this.ofId.set(r.oldId, p.entryId);
    p.pending = r;
    const took = p.stopId !== r.oldId && (p.stopId === r.newId || p.superseded.has(r.oldId));
    if (took) {
      r.newId = p.stopId;
      p.inForce = Math.max(p.inForce, s.inForce + 1);
      this.row(p, r, { outcome: "in force", by: "order list after a restart", atMs: this.d.now() });
    }
  }

  // Never waited on; one read or write at a time; one not finished in STATE_LATE_MS counts as failed (its answer, if it ever comes, is used).
  private stateFree(now: number): boolean {
    if (this.stateBusySince === null) return now >= this.stateAt;
    if (now - this.stateBusySince < STATE_LATE_MS) return false;
    this.stateBusySince = null;
    if (this.stateLoaded) this.stateDirty = true;
    this.stateFailed();
    return false;
  }
  private loadState(): void {
    const date = this.d.day()?.tradeDate;
    const now = this.d.now();
    if (!date) return;
    if (this.stateDay !== date) {
      this.stateDay = date;
      this.stateLoaded = false;
      for (const id of [...this.saved.keys()]) if (!this.byEntry.has(id)) this.saved.delete(id);
      this.gone.clear();
      this.stateLater = [];
      this.dropToldLater(() => true, "a new trading day");
      this.stateAt = 0;
      this.stateDelayMs = 0;
      this.stateBusySince = null;
    }
    if (this.stateLoaded || !this.stateFree(now)) return;
    this.stateBusySince = now;
    void this.d
      .loadState(date)
      .then((got) => {
        if (this.stateDay !== date || this.stateLoaded) return;
        for (const [id, s] of Object.entries(got ?? {})) {
          if (this.gone.has(id)) continue;
          // (Kept already by this process, before this read: its counts stay, and the stored raised stop counts until that order is seen.)
          const p = this.byEntry.get(id);
          if (p) this.takeStored(p, s);
          if (!this.saved.has(id)) this.saved.set(id, s);
        }
        this.stateLoaded = true;
        this.stateLoadedAtMs = this.d.now();
        this.stateFailures = 0;
        this.stateDelayMs = 0;
        for (const p of this.byEntry.values()) this.restore(p);
        this.d.log?.("trail_state_read", { entries: Object.keys(got ?? {}).length, withStop: Object.values(got ?? {}).filter((s) => storedStop(s) !== null).length, withPending: Object.values(got ?? {}).filter((s) => s.pending).length });
        for (const u of this.stateLater.splice(0)) {
          if (u.event === "rejected" || u.order.status === "rejected") this.unstore(u.order.id, "live update");
          this.storedReplaced(u);
        }
        this.toldAgain();
      })
      .catch(() => {
        if (this.stateBusySince === now) this.stateFailed();
      })
      .finally(() => {
        if (this.stateBusySince === now) this.stateBusySince = null;
      });
  }
  private saveState(): void {
    const date = this.d.day()?.tradeDate;
    const now = this.d.now();
    if (!this.stateDirty || !this.stateLoaded || !date || date !== this.stateDay || !this.stateFree(now)) return;
    this.stateBusySince = now;
    this.stateDirty = false;
    void this.d
      .saveState(date, Object.fromEntries(this.saved))
      .then(() => {
        this.stateDelayMs = 0;
        this.stateFailures = 0;
      })
      .catch(() => {
        this.stateDirty = true;
        if (this.stateBusySince === now) this.stateFailed();
      })
      .finally(() => {
        if (this.stateBusySince === now) this.stateBusySince = null;
        if (this.stateDirty) this.saveState(); // something changed while it was written
      });
  }
  // Rule 6: the read and the write wait 5 s, doubling to a minute, after a failure.
  private stateFailed(): void {
    this.stateDelayMs = this.stateDelayMs > 0 ? Math.min(this.stateDelayMs * 2, 60_000) : 5_000;
    this.stateFailures++;
    this.d.log?.("trail_state_failed", { what: this.stateLoaded ? "write" : "read", inARow: this.stateFailures, again: iso(this.d.now() + this.stateDelayMs) });
    this.stateAt = this.d.now() + this.stateDelayMs;
  }

  // ---- statistics ----

  // Raises held back since the last call, by reason (null: nothing), positions tracked now, and the freshness rule's asks (when any).
  takeMinute(): { tracked: number; heldBack: Record<string, number>; asks?: number } | null {
    const heldBack = Object.fromEntries([...this.held].sort((a, b) => b[1] - a[1]).slice(0, 15));
    this.held.clear();
    const asks = this.asks;
    this.asks = 0;
    if (this.byEntry.size === 0 && Object.keys(heldBack).length === 0 && asks === 0) return null;
    return { tracked: this.byEntry.size, heldBack, ...(asks > 0 ? { asks } : {}) };
  }
  // For tests.
  position(entryId: string): Readonly<Pos> | null {
    return this.byEntry.get(entryId) ?? null;
  }
}

// The end of a wait for the alert's closing line (the stored row keeps `how`).
function inPlainWords(how: string): string {
  const status = /^answered: its stop is (\S+) \(/.exec(how)?.[1];
  if (status) return OPEN.has(status) ? "Alpaca answered that its stop is in place" : `Alpaca answered that its stop is no longer open (${status})`;
  if (how.startsWith("answered")) return "Alpaca answered, without telling which stop is in place, and I handle it as a position whose stop is not confirmed";
  if (how.startsWith("a live update")) return how.includes("cancelled") ? "Alpaca reported that its stop was cancelled, and I handle that" : "Alpaca reported what became of its stop";
  if (how === "its copy shows the loss") return "Alpaca's record now shows that its exits changed, and I handle that";
  if (how === "the position is gone") return "the position is closed";
  if (how === "the day ended") return "the trading day ended";
  return how;
}
export const NOT_ANSWERED = "error/timeout";
export const NO_SUCH_ORDER = "no such order";
// A stored price (its row may be of an older release, without it).
const positive = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : null);
function storedStop(s: Saved): { id: string; price: number } | null {
  const price = positive(s.stop);
  return price !== null && typeof s.stopId === "string" && s.stopId !== "" ? { id: s.stopId, price } : null;
}
// The stop in force of a tracked position, for pricing: never below the raised one stored before a restart while that one was not seen.
const inForcePrice = (p: Pos): number => Math.max(p.stopPrice, p.stored?.price ?? 0);
// Whether a copy shows the take-profit whole: not going or gone, and nothing sold. (Only then does an unanswered lookup of the stop wait:
// UNANSWERED_STARTS_MS; and a copy that is not whole is a loss, protected at once, Michael's choice (c).)
export const takeWhole = (o: Order): boolean => signature(o).startsWith(WHOLE);
// How an entry's copy shows its exits, its stop apart: the take-profit (by id), whether it is whole, and what has been sold.
const WHOLE = "whole ";
// Michael's answer 1 of 2026-12-01, about 7:30 PM CT, (a): only states that mean the take-profit is going or gone count as a loss. Gone: filled,
// canceled, expired, done_for_day (Alpaca ends it for the day), and any share sold (partially_filled with more than 0 filled counts by `sold`);
// also no take-profit at all, or only a rejected one (it never worked). Every other state is not a loss: new, accepted, held, pending_new,
// accepted_for_bidding, calculated (still being accepted or worked); partially_filled with 0 filled (nothing sold); pending_replace and replaced
// (a replace under way or done, above all a close-out's own moved take-profit, `cyrus-m-`, whose new leg the copy may not show yet); pending_cancel
// (a cancel asked for, by the stack's own sale, or by Alpaca, which cancels the take-profit when the stop fills: then the stop has done its work;
// once the cancel lands the copy shows canceled and that counts); stopped and suspended (Alpaca holds the order; it is not ended). A rejected
// replacement leg beside the take-profit is skipped when the take-profit is picked (group 1, round 9, B3).
const TAKE_GONE: ReadonlySet<string> = new Set(["filled", "canceled", "expired", "done_for_day"]);
function signature(o: Order): string {
  const takes = o.legs.filter((l) => l.side === "sell" && !isStopLeg(l) && l.status !== "rejected");
  const take = takes.filter((l) => l.status !== "replaced").at(-1) ?? takes.at(-1);
  const sold = o.legs.reduce((n, l) => n + (l.side === "sell" ? l.filledQty : 0), 0);
  const whole = !!take && !TAKE_GONE.has(take.status) && !(sold > EPS);
  return `${whole ? WHOLE : ""}${take?.id ?? ""} ${whole ? "" : (take?.status ?? "")} ${sold}`;
}
// Why a position's raises end when its take-profit fills: a close-out's move (its client id), whole or in pieces, is never the guard.
function takeFilledWhy(take: Pick<Order, "clientOrderId" | "filledQty">, p: Pick<Pos, "qty">): string {
  return take.clientOrderId.startsWith("cyrus-m-") ? ENDED_WHY.move : take.filledQty < p.qty - EPS ? ENDED_WHY.guard : ENDED_WHY.whole;
}
const iso = (t: number): string => new Date(t).toISOString();
// When Alpaca says an order ended (its cancel time, else its last change), else the worker's own clock.
const atOf = (x: Order, now: number): number => {
  const t = Date.parse(x.canceledAt ?? x.updatedAt ?? "");
  return Number.isFinite(t) ? t : now;
};

// Alpaca's own view right before the replace: the whole position is this entry's, its take-profit is open with nothing filled, and no other
// sell is open on the symbol (the held stop is not in Alpaca's open list; when it is shown, it must be the one being replaced).
export function whyNotWhole(v: { positions: Position[]; open: Order[] }, p: Pick<Pos, "symbol" | "qty" | "takeId" | "stopId">): string | null {
  const held = v.positions.find((x) => x.symbol === p.symbol)?.qty ?? 0;
  if (Math.abs(held - p.qty) > 1e-6) return `${held} held, not the entry's ${p.qty}`;
  const sells = v.open.flatMap((o) => [o, ...flat(o)]).filter((x) => x.symbol === p.symbol && x.side === "sell" && OPEN.has(x.status));
  const take = sells.find((x) => x.id === p.takeId);
  if (!take) return "its take-profit is not shown open";
  if (take.filledQty > EPS || !(take.status === "new" || take.status === "accepted" || take.status === "held") || Math.abs(take.qty - p.qty) > 1e-6) return `its take-profit is ${take.filledQty > EPS ? "part filled" : take.status}`;
  if (sells.some((x) => x.id !== p.takeId && x.id !== p.stopId)) return "another sell is open on the symbol";
  return null;
}
const flat = (o: Order): Order[] => o.legs.flatMap((l) => [l, ...flat(l)]);
