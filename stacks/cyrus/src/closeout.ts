// End of day close-out: sell every position, check the account is flat, and put the borrowing cap back to 1.
// Leaves the account flat, or says loudly, to Michael by name, that it did not.
//
// It sells through the Liquidator (sells.ts), which cancels the exits that hold the shares, waits until Alpaca
// shows them gone, and sells each symbol with an explicit quantity, several rounds if need be. It no longer uses
// Alpaca's bulk "close all positions" call: on 2026-11-02 that call cancelled the protective stops and then failed
// for every position, and the account was flat only because the order sync happened to sell the positions.
import { MAX_EARLY_WAKES } from "./early-wake.ts";
import type { Broker } from "./broker.ts";
import type { Store } from "./store.ts";
import { ownOpenSellQty, type LiquidateResult, type Liquidator, type Say } from "./sells.ts";
import { centralClock } from "./time.ts";
import { noteShorts, shortSentence, shortsOf, type OnShort } from "./short-watch.ts";

export interface CloseoutDeps {
  broker: Broker;
  liquidator: Liquidator;
  store: Store;
  now: () => Date;
  say: Say;
  sleep?: (ms: number) => Promise<void>;
  log?: (event: string, data?: Record<string, unknown>) => void;
  // The speed release, item 9: a pause that ends early (true) at a live order update for one of these symbols (a fill of the
  // close-out's own sell), so the wait for those fills ends at the event; the 2 second look stays as the backstop.
  waitEvent?: (symbols: ReadonlySet<string>, ms: number) => Promise<boolean>;
  // The short-position check, fix 1 (Michael, 2026-12-17): told about every short this close-out's own positions reads show. Never sends.
  onShort?: OnShort;
}

export interface CloseoutResult {
  flat: boolean;
  remaining: string[];
  // True when the market was closed and positions were held: nothing was sent (see closeOut).
  deferred?: boolean;
}

export interface CloseoutOptions {
  // False on a repeat attempt, so a failure that was already reported is not reported again every few seconds.
  alert?: boolean;
  // The day's close. If the broker's clock cannot be read, a time at or after this counts as closed, so a clock
  // failure after the close never leads to market sells that would queue overnight.
  closeAt?: Date;
  // Which path asked (release A, fix 5): written to the run log with the result.
  path?: CloseoutPath;
  // Release A, fix 2: while every share still held is covered by a sell this close-out sent, wait for the fills (gently) up to
  // 2 minutes before the close instead of reporting NOT FLAT. On for the close-out, its retry and the emergency close-out's first try; the
  // carried-position sale keeps its old behaviour.
  waitForOwnSells?: boolean;
  // Rounds of the liquidator (its default is 4). Only the mid-day close-outs' and the emergency close-out's retries use it: one round each, the way the loss stop's
  // first sale is one round, so a retry is a bounded burst that fits inside 60 requests a minute (Michael's ruling of 2026-11-09).
  maxRounds?: number;
  // Only these symbols (the same retries: at most a few positions a retry, like the loss stop's retry, so a retry stays
  // inside 60 requests a minute even with many positions). The account counts as flat only when Alpaca shows no position at all, so
  // the result is read from the whole account afterwards (one request).
  onlySymbols?: string[];
  // Michael's decision B of 2026-11-19 (logging only): when this close-out was due (its scheduled time: the mid-day pause, the afternoon
  // window's end, the regular close-out time; null for a retry, whose time is its retry gap) and when the worker decided to start it.
  // Stored in `closeout_result.timing` with the close-out's own start, its sale's start and its move step's start (and, since Michael's
  // approval of 2026-11-21, item 1, the sale's reads from Alpaca: `reads` and `readsMore`, see SaleRead in sells.ts). Michael's decision of
  // 2026-11-20 (the close-out timer): `triggeredBy` says what started it: "timer" (the timer set for its due time) or "pass" (the worker's
  // pass every 5 s: every retry, and a first try whose timer did not start it).
  timing?: { dueAt: string | null; triggeredAt: string; triggeredBy?: "timer" | "pass" };
  // The close, for the clock check before a late try's sells only (CLOSE_CHECK_WITHIN_MS), when this close-out's own clock read fails. The
  // emergency close-out's first try has no `closeAt`, and giving it one would change its waits.
  closeForCheck?: Date;
  // R1 (Michael's item b of 2026-12-07, night, r1.ts): given only by the worker, for the regular close-out and its retries, the first mid-day
  // close-out and the afternoon window's close-out (with their retries; never the second mid-day close-out), when that day's switch is on as the close-out starts; `key` names
  // the close-out, so each position gets at most one R1 replace in it, retries included. Passed to the sale as it is.
  r1?: { key: string };
  // Michael's yes of 2026-12-29 (entry 244): this close-out's fill wait may take extra time (sells.ts, LiquidateOptions.extraFillWait). Given only by
  // the worker, for the first try of the regular close-out, the two mid-day ones and the afternoon load window's, and passed on as it is. Never by a
  // retry, the carried-position sale or the emergency close-out.
  extraFillWait?: { closeout: string };
}

// "midday": the mid-day cycle (Michael, 2026-11-09). It sells the same way, but leaves the borrowing cap alone (the account stays
// flat and paused until the afternoon resumes under the same day's limits) and posts nothing itself: the worker posts the mid-day
// messages.
export type CloseoutPath = "close-out" | "retry" | "carried" | "emergency" | "midday";

// Michael's answer 1 of 2026-12-22 (entry 226), word for word: "Clock check before close-out sales: yes, but only for tries that start within
// the last 5 minutes before the close, so regular close-outs aren't slowed." A try of the regular close-out, its retry or the emergency
// close-out that starts this close to the close (by this close-out's own clock read, else the close its caller knows) has Alpaca's clock read
// again right before each of its sells (sells.ts, LiquidateOptions.closeCheck: until a check gets no answer or the sale's checks have taken 2 s
// in total; the worker's own clock decides from then on), so none is sent once the clock says closed; a sell sent just
// before the close can still reach Alpaca one request's travel time after it.
export const CLOSE_CHECK_WITHIN_MS = 5 * 60_000;
export function closeCheckFor(path: CloseoutPath, startedAtMs: number, nextClose: string | undefined, known: Date | undefined): { closeAtMs: number } | null {
  if (path !== "close-out" && path !== "retry" && path !== "emergency") return null;
  const read = nextClose ? Date.parse(nextClose) : NaN;
  const closeAtMs = Number.isFinite(read) ? read : (known?.getTime() ?? NaN);
  return closeAtMs - startedAtMs <= CLOSE_CHECK_WITHIN_MS ? { closeAtMs } : null; // false for an unknown close (NaN)
}

// How long before the close the close-out stops waiting for its own sells and reports what is still held.
export const OWN_SELLS_DEADLINE_BEFORE_CLOSE_MS = 2 * 60_000;
// Without a known close (the emergency path), it waits at most this long.
const OWN_SELLS_WAIT_NO_CLOSE_MS = 60_000;
// While waiting: positions every 2 seconds, open orders every 5th timed look (about 0.6 requests a second); when a sale looks gone,
// positions once more before ending (fix B of 2026-11-10).
const OWN_SELLS_POLL_MS = 2_000;
const OWN_SELLS_ORDERS_EVERY = 5;
// Question 5 of 2026-11-16, Michael's morning decision 2 of 2026-11-17: "the 2:45 close-out's NOT FLAT alert after 3 minutes while it keeps
// waiting". With the close-out at 2:45 the wait for its own sales can run to 2:58, 13 minutes with no word. So the regular close-out (path
// "close-out" only; its retry, the emergency, carried and mid-day paths are unchanged) posts the NOT FLAT alert once, this long after the
// close-out started, while it is still waiting for Alpaca to fill its own sells, and keeps waiting. Messages only: it is posted without
// waiting for Discord (a slow post never holds up a look), stores no `closeout_result` and sets nothing; the result, the final NOT FLAT at the
// deadline and the `not_flat` state are as before. It is skipped when the deadline is less than one look away (with the close-out at 2:55, the
// 3 minutes end at the 2:58 deadline, so there is never a second alert seconds before the final one). If the account goes flat after it, one
// line says so.
export const CLOSEOUT_EARLY_ALERT_MS = 3 * 60_000;

// Michael's request of 2026-12-02 (logging only, from what the sale already knows; nothing reads it): `sold` names only what this sale saw
// sold, its market sales and the moves already filled at its first read after the moves. A position the sale's first read held, that `sold`
// does not name and that the last positions read that worked did not show, went another way: most often a moved take-profit that filled
// after that read (RBRK and XYZ on 2026-12-02), or its own stop. One entry each: the symbol, the shares that first read showed, and whether
// this sale's move of its take-profit was accepted. It does not say which order sold them: Alpaca's records do. Null when the sale made no
// first read, and null when the end was not read (group 2, round 1): not flat with no symbol named, or with the "could not read" marker
// (`UNREAD_POSITIONS`, the liquidator's and this close-out's own), since every read that finds nothing held makes the close-out flat.
export const UNREAD_POSITIONS = "(could not read positions)";
export function goneWithoutSale(res: Pick<LiquidateResult, "heldBefore" | "sold" | "steps">, remaining: readonly string[], flat: boolean): Array<{ symbol: string; qty: number; moveAccepted: boolean }> | null {
  if (!res.heldBefore) return null;
  if (!flat && (remaining.length === 0 || remaining.includes(UNREAD_POSITIONS))) return null;
  const sold = new Set(res.sold.map((x) => x.symbol));
  const accepted = new Set((res.steps?.replaces ?? []).filter((r) => r.accepted).map((r) => r.symbol));
  const still = new Set(flat ? [] : remaining);
  return Object.entries(res.heldBefore)
    .filter(([symbol]) => !sold.has(symbol) && !still.has(symbol))
    .map(([symbol, qty]) => ({ symbol, qty, moveAccepted: accepted.has(symbol) }));
}

// Alpaca answering "order pending cancel" means a cancel is already under way: not a problem worth a note.
const benignError = (e: string) => /cancel answers:/.test(e) && e.split(": ").slice(2).join(": ").split("; ").every((part) => /pending cancel/i.test(part));

// The regular close-out's time (minutes before the market close) is a setting since Michael's night build request of 2026-11-16, item 4:
// `closeoutMinutesBeforeClose` in config.ts (CLOSEOUT_MINUTES_BEFORE_CLOSE, default 5). The worker decides when to call this; the waits
// in here stay timed from the market close itself.

// While the market is closed this never sends a sell: a market order sent after the close would queue for the
// next open and, because selling cancels the open orders first, would also cancel what protects the position. It
// reports what is held instead, and the scheduler sells at the next open. If the broker's clock cannot be read,
// it goes ahead and sells (the safer direction at the regular close time).
export async function closeOut(d: CloseoutDeps, tradeDate: string, options: CloseoutOptions = {}): Promise<CloseoutResult> {
  const alert = options.alert !== false;
  const startedAt = d.now().getTime(); // question 5: the early alert is timed from the close-out's start
  const clock = await d.broker.getClock().catch(() => null);
  const marketClosed = clock ? !clock.isOpen : options.closeAt !== undefined && d.now() >= options.closeAt;
  if (marketClosed) {
    let held: string[];
    let closedShorts: Array<{ symbol: string; qty: number }> = [];
    try {
      const ps = await d.broker.listPositions();
      held = ps.map((p) => p.symbol);
      closedShorts = shortsOf(ps);
      noteShorts(d.onShort, ps, "close-out");
    } catch {
      held = [UNREAD_POSITIONS];
    }
    if (held.length > 0) {
      if (alert) {
        // Fix 2 of the short-position check: a short is named as one the stack cannot close (nothing is added for long positions).
        const shortWords = closedShorts.length > 0 ? ` ${shortSentence(closedShorts)}` : "";
        await d.say("alerts", `**Michael: NOT FLAT and the market is closed: ${held.join(", ")}.** I will not queue sell orders after hours. I will sell at the next open, or close by hand in Alpaca now.${shortWords}`, { mentionOwner: true });
        await d.say("commands", `**Michael: NOT FLAT: ${held.join(", ")}.** The market is closed, so nothing was sent. I will sell at the next open unless you close by hand first.${shortWords}`);
        await d.store.addEvent("error", "closeout_not_flat", { remaining: held, marketClosed: true }).catch(() => undefined);
      }
      return { flat: false, remaining: held, deferred: true };
    }
    return options.path === "midday" ? { flat: true, remaining: [] } : finishFlat(d);
  }

  const path: CloseoutPath = options.path ?? "close-out";
  const waitForOwn = options.waitForOwnSells ?? path !== "carried";
  const closeCheck = closeCheckFor(path, startedAt, clock?.nextClose, options.closeAt ?? options.closeForCheck);
  // recordCloseoutLooks: Michael's decision 2 of 2026-12-03 (logging only): the sale keeps what each look of its wait saw (CloseoutChecks in sells.ts).
  const res = await d.liquidator.flatten({ reason: path === "midday" ? "mid-day close-out" : "close-out", tradeDate, recordCloseoutLooks: true, ...(waitForOwn ? { returnWhenOnlyOwnSells: true } : {}), ...(options.maxRounds !== undefined ? { maxRounds: options.maxRounds } : {}), ...(options.onlySymbols ? { only: options.onlySymbols } : {}), ...(options.r1 ? { r1: options.r1 } : {}), ...(options.extraFillWait ? { extraFillWait: options.extraFillWait } : {}), ...(closeCheck ? { closeCheck } : {}) });
  let flat = res.flat;
  let remaining = res.remaining;
  // Fix 2 of the short-position check: the shorts the latest positions read showed (the sale's, then this close-out's own), for the wording.
  let shorts: Array<{ symbol: string; qty: number }> = res.shorts ?? [];
  if (options.onlySymbols) {
    try {
      const held = await d.broker.listPositions();
      flat = held.length === 0;
      remaining = held.map((p) => p.symbol);
      shorts = shortsOf(held);
      noteShorts(d.onShort, held, "close-out");
    } catch {
      flat = false;
      remaining = [UNREAD_POSITIONS];
    }
  }
  let waitedMs = 0;
  let earlyAlertAt: number | null = null; // question 5: when the early NOT FLAT alert was posted (once)
  let stillWorking = false; // at the end, every share still held is covered by a sell of ours that Alpaca has not filled
  const sells = res.steps?.sells ?? [];
  if (!flat && waitForOwn && res.working && remaining.length > 0 && remaining.every((s) => res.working!.includes(s))) {
    // Release A, fix 2: the only thing holding the account is this close-out's own sells, sent and still working. Wait for
    // Alpaca to fill them, gently, until the deadline. On 2026-11-04 Alpaca paper held two sells 16 seconds before submitting them.
    const t0 = d.now().getTime();
    const deadline = options.closeAt ? options.closeAt.getTime() - OWN_SELLS_DEADLINE_BEFORE_CLOSE_MS : t0 + OWN_SELLS_WAIT_NO_CLOSE_MS;
    const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const maxLooks = Math.max(0, Math.ceil((deadline - t0) / OWN_SELLS_POLL_MS)) + 1; // bounded even if the clock does not move
    stillWorking = true;
    let earlyWakes = 0; // at most MAX_EARLY_WAKES looks are brought forward by updates; after that every look waits its 2 seconds again
    for (let look = 1; look <= maxLooks && d.now().getTime() < deadline; look++) {
      let early = false;
      if (d.waitEvent && earlyWakes < MAX_EARLY_WAKES) {
        if (await d.waitEvent(new Set(remaining), OWN_SELLS_POLL_MS)) {
          earlyWakes++;
          early = true;
          look--; // a look brought forward by an update does not use up one of the timed looks
        }
      } else await sleep(OWN_SELLS_POLL_MS);
      try {
        const held = await d.broker.listPositions();
        remaining = held.map((p) => p.symbol);
        if (held.length === 0) {
          flat = true;
          stillWorking = false;
          break;
        }
        // Fix 2 of the short-position check: a short is never covered by a sell of ours; it is reported at once, not at the deadline.
        shorts = shortsOf(held);
        if (shorts.length > 0) {
          noteShorts(d.onShort, held, "close-out");
          stillWorking = false;
          break;
        }
        // Fix B (Michael's approval of 2026-11-10): open orders are read on timed looks only. Before, a look brought forward by an
        // update made `look` 0, and 0 % 5 is 0, so the check ran on it (on 2026-11-10 the wait ended after 544 ms).
        let coverChecked = false; // question 5: this look read the open orders and found every share held covered by a sell of ours
        if (!early && look % OWN_SELLS_ORDERS_EVERY === 0) {
          const open = (await d.broker.listOrdersPaged("open", "2000-01-01T00:00:00Z", 5, "the close-out's wait for its own sales")).orders;
          // Fix 2 of the short-position check: a negative count (a short) is not covered (for a long position the added test is always true).
          const covered = (ps: Array<{ symbol: string; qty: number }>) => ps.every((p) => p.qty > 1e-9 && ownOpenSellQty(open, p.symbol) >= p.qty - 1e-6);
          if (!covered(held)) {
            // Fix B: a sale that filled between the positions read and the orders read looks gone. Positions are read once more
            // before ending: only a symbol still held without a working sell of ours ends the wait.
            const again = await d.broker.listPositions();
            remaining = again.map((p) => p.symbol);
            shorts = shortsOf(again);
            noteShorts(d.onShort, again, "close-out");
            if (again.length === 0) {
              flat = true;
              stillWorking = false;
              break;
            }
            if (!covered(again)) {
              stillWorking = false; // a sell of ours is gone (refused, cancelled) and shares are still held: report now
              break;
            }
          }
          coverChecked = true;
        }
        // Question 5 (group 1, round 1: only on a look whose open-orders check ran and found every share held covered, so the alert's "covered"
        // is what this look saw; that check runs every 5th timed look, so the alert can come up to about 8 s after the 3 minutes): still waiting
        // 3 minutes after the regular close-out started, with at least one more look before the deadline: post the NOT FLAT alert now (once,
        // not awaited), keep waiting.
        const nowMs = d.now().getTime();
        if (alert && path === "close-out" && coverChecked && earlyAlertAt === null && nowMs - startedAt >= CLOSEOUT_EARLY_ALERT_MS && nowMs + OWN_SELLS_POLL_MS < deadline) {
          const n = sells.filter((x) => remaining.includes(x.symbol)).length || remaining.length;
          const sentAt = sells.length > 0 ? centralClock(new Date(sells[0]!.at)) : "earlier";
          const mins = Math.floor((nowMs - startedAt) / 60_000);
          const text = `**Michael: NOT FLAT ${mins} minutes into the close-out: ${remaining.join(", ")}.** ${n} sell${n === 1 ? "" : "s"} sent at ${sentAt}; Alpaca has not filled ${n === 1 ? "it" : "them"} yet. Every share still held is covered by a sell of ours, so I keep waiting until ${centralClock(new Date(deadline))} and will post again. Please check Alpaca.`.slice(0, 1800);
          earlyAlertAt = nowMs; // set once the text is built, so an Update line always has an alert before it
          void d.say("alerts", text, { mentionOwner: true }).catch(() => undefined);
          void d.say("commands", text).catch(() => undefined);
          void d.store.addEvent("warn", "closeout_waiting_alert", { remaining, afterMs: nowMs - startedAt, deadline: new Date(deadline).toISOString() }).catch(() => undefined);
        }
      } catch {
        // a failed look is just tried again on the next one
      }
    }
    waitedMs = d.now().getTime() - t0;
  }
  const errors = res.errors.filter((e) => !benignError(e));
  // Michael's decision 2 of 2026-12-03 (logging only): `checks` holds what each look of the sale's wait for the shares saw (CloseoutChecks in
  // sells.ts). The close-out's own later wait for its own sells (waitForOwnSells, above) is not recorded there.
  // Decision B of 2026-11-19 (logging only): when the close-out was due, triggered, started (this call, before its clock read), its sale's
  // start (its turn in the sale queue) and its move step's start (null when no move phase ran). Always stored, even when nothing was sent.
  const timing = { dueAt: options.timing?.dueAt ?? null, triggeredAt: options.timing?.triggeredAt ?? null, triggeredBy: options.timing?.triggeredBy ?? null, startedAt: new Date(startedAt).toISOString(), saleStartedAt: res.startedAt ?? null, movePhaseStartedAt: res.movePhaseStartedAt ?? null, reads: res.reads ?? [], readsMore: res.readsMore ?? 0 };
  let goneWithoutOwnSale: ReturnType<typeof goneWithoutSale> = null;
  try {
    goneWithoutOwnSale = goneWithoutSale(res, remaining, flat); // Michael's request of 2026-12-02 (logging only)
  } catch {
    goneWithoutOwnSale = null;
  }
  // A record only, so never waited on (entry 240): with the database hanging, the wait held back the next try's sales.
  void d.store.addEvent(flat ? "info" : "error", "closeout_result", { path, flat, remaining: flat ? [] : remaining, sold: res.sold, goneWithoutOwnSale, errors: res.errors.slice(0, 8), waitedMs, steps: res.steps ?? null, timing, ...(res.closeoutChecks ? { checks: res.closeoutChecks } : {}), ...(!flat && shorts.length > 0 ? { shorts } : {}) }).catch(() => undefined);
  if (flat) {
    // Flat, but something went wrong on the way (a sell was refused and had to be repeated): say so. Waiting for Alpaca to fill
    // our own sells, or Alpaca saying a cancel was already under way, is not a problem.
    if (alert && errors.length > 0) await d.say("alerts", `Michael: the close-out had trouble but recovered and the account is flat. First problem: ${errors[0]!.slice(0, 200)}`);
    // Question 5: the early alert said it would post again.
    // Not awaited (group 1, round 1): a slow Discord post never holds up putting the borrowing cap back.
    if (alert && earlyAlertAt !== null) {
      const update = `Update: the close-out is now flat; the account is flat as of ${centralClock(d.now())}.`;
      void d.say("alerts", update).catch(() => undefined);
      void d.say("commands", update).catch(() => undefined);
    }
    return path === "midday" ? { flat: true, remaining: [] } : finishFlat(d);
  }
  if (alert) {
    // Fix 2 of the short-position check: a short still held is named as one the stack cannot close. Nothing is added without one.
    const shortsLeft = shorts.filter((x) => remaining.includes(x.symbol));
    const shortWords = shortsLeft.length > 0 ? ` ${shortSentence(shortsLeft)}` : "";
    if (stillWorking) {
      const sentAt = sells.length > 0 ? centralClock(new Date(sells[0]!.at)) : "earlier";
      const n = sells.filter((x) => remaining.includes(x.symbol)).length || remaining.length;
      const why = `${n} sell${n === 1 ? "" : "s"} sent at ${sentAt} for ${remaining.join(", ")}; Alpaca had not filled ${n === 1 ? "it" : "them"} by ${centralClock(d.now())}.`;
      await d.say("alerts", `**Michael: NOT FLAT after the close-out: ${remaining.join(", ")}.** ${why} Please check Alpaca now.${shortWords}`.slice(0, 1800), { mentionOwner: true });
      await d.say("commands", `**Michael: NOT FLAT after the close-out: ${remaining.join(", ")}.** ${why}${shortWords}`);
    } else {
      const last = errors.length > 0 ? errors[errors.length - 1] : res.errors[res.errors.length - 1];
      const why = last ? ` Last problem: ${last}` : "";
      await d.say("alerts", `**Michael: NOT FLAT after the close-out: ${remaining.join(", ")}.**${shortWords} Please check Alpaca now and close by hand.${why}`.slice(0, 1800), { mentionOwner: true });
      await d.say("commands", `**Michael: NOT FLAT after the close-out: ${remaining.join(", ")}.**${shortWords}`);
    }
  }
  return { flat: false, remaining };
}

// The account is flat: put the borrowing cap back to the safe default overnight and say so.
async function finishFlat(d: CloseoutDeps): Promise<CloseoutResult> {
  try {
    await d.broker.setAccountConfig({ maxMarginMultiplier: 1 });
  } catch {
    await d.say("commands", "The account is flat, but I could not set the borrowing cap back to 1. Check it before tomorrow.");
  }
  await d.say("trading", "Close-out done: the account is flat.");
  return { flat: true, remaining: [] };
}
