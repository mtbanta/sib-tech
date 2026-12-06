// The trail trials' verdicts (tools/trail-trials.mjs): pure, from the recorded rows, the same for the run itself and for `--criteria`. The rules in
// words are in trail-trials.mjs's header. Every check is true, false or null ("not seen"): any false is a fail, all true is a pass, anything
// else is "not settled", which is never read as a pass. Times are Alpaca's own. Paper only. Research input for a human decision.

// Alpaca's own times can differ by a few thousandths between two linked orders (measured: a stop cancelled about 2 ms after the fill).
export const TOL_MS = 10;
// A raised stop still live this long after the first part of a take-profit fill is a fail (the stack's 5 second rule).
export const PARTIAL_MAX_MS = 5_000;
// K1: how far apart the take-profit's cancel and the stop's own fill may be for a pass. Measured on 148 full stop exits of 2026-11-30: over 5 s in 13, all
// before 10:00 AM; further apart settles nothing. TRIGGER_HELD_MS: a stop still held this long after its take-profit's cancel, with nothing sold, is a fail
// (the same 148: a stop was stamped submitted at most 7.7 s after that cancel). READ_SLACK_MS: how much a read's clock (this Mac) may differ from Alpaca's.
export const TRIGGER_MS = 5_000;
export const TRIGGER_HELD_MS = 10_000;
export const READ_SLACK_MS = 1_000;

const EPS = 1e-9;
const LIVE = new Set(["new", "accepted", "held", "pending_new", "partially_filled", "pending_replace", "pending_cancel", "accepted_for_bidding", "calculated"]);
const STEADY = new Set(["new", "accepted", "held", "partially_filled"]); // live, with nothing on its way
const STEADY_STOP = new Set(["accepted", "held"]); // a bracket's or pair's stop waiting to trigger; one that reads "new" has triggered and is selling
const ENDED_BADLY = ["rejected", "expired", "canceled", "done_for_day"];
const when = (s) => (s ? Date.parse(s) : NaN);
const verdict = (checks) => {
  const v = Object.values(checks);
  return v.some((x) => x === false) ? "fail" : v.length > 0 && v.every((x) => x === true) ? "pass" : "not settled";
};
const accepted = (r) => (!r ? null : r.ok ? true : r.refused ? false : null);
// A raise answered 200 and then rejected because the stop it would have replaced had already filled: Alpaca worked correctly, and the order that
// did fill is judged. (Alpaca: "If the order is filled before the replacement, the replacement is rejected.")
const overtaken = (r) => Boolean(r?.ok && r.newAtEnd?.status === "rejected" && ["filled", "partially_filled"].includes(r.oldAfter?.status));
const effective = (raises) => raises.filter((r) => r.ok && !overtaken(r));
// `sale`: something was sold. A replace still on its way when the take-profit (or the stop) sold is ended with the old stop, both cancelled, never in force: that
// is no broken link.
const linkOf = (r, sale) => {
  if (!r?.ok || overtaken(r)) return true; // judged by the other checks
  if (r.replaces !== r.oldId || !r.newId || r.newId === r.oldId) return false;
  const o = r.oldAfter;
  if (!o) return null;
  if (o.replaced_by !== null && o.replaced_by !== undefined && o.replaced_by !== r.newId) return false;
  if (o.status === "replaced") return true;
  // The old stop filled and the new one has not ended yet: Alpaca's rejection may still be on its way.
  if (["filled", "partially_filled"].includes(o.status) && !(r.newAtEnd && ["filled", "canceled", "expired"].includes(r.newAtEnd.status))) return null;
  if (sale && !r.seenInForce && o.status === "canceled" && (!r.newAtEnd || ENDED_BADLY.includes(r.newAtEnd.status))) return null;
  return LIVE.has(o.status) ? null : false;
};
const allLinked = (raises, sale) => {
  if (!raises.some((r) => r.ok)) return null;
  const v = raises.map((r) => linkOf(r, sale));
  return v.includes(false) ? false : v.includes(null) ? null : true;
};
// Whether the stop before a raise that was rejected plainly had not filled and was not selling: read waiting (and the take-profit, when read at the end, not
// ended: a triggered stop can read held for seconds), replaced, or ended. Else not known.
const notFromAFill = (r, tp) => {
  const o = r.oldAfter;
  if (!o || Number(o.filled_qty) > 0) return false;
  if (STEADY_STOP.has(o.status)) return !(tp && ENDED_BADLY.includes(tp.status)) && !(Number(tp?.filled_qty) > 0);
  return o.status === "replaced" || ENDED_BADLY.includes(o.status);
};
const inForce = (r, tp) => (!r?.ok || overtaken(r) ? null : r.seenInForce ? true : ["rejected", "expired"].includes(r.newAtEnd?.status) && notFromAFill(r, tp) ? false : null);
// Read before the clean-up cancelled anything (so also for a trial cut short): EVERY one of the trial's stops read ended, with nothing sold by any stop or
// take-profit, left the shares bare. A stop that reads new, pending or unread, or that was replaced by one this trial does not know, means no drop was shown.
const droppedBeforeCleanup = (row) => {
  const b = row.beforeCleanup;
  if (!b || b.cancelsSent !== 0 || !b.stops?.length || !b.tps?.length) return false;
  const none = (o) => o && Number(o.filled_qty) === 0;
  const ids = b.stops.map((o) => o?.id);
  const over = (o, n) => none(o) && (ENDED_BADLY.includes(o.status) || (o.status === "replaced" && (ids.includes(o.replaced_by) || (o.replaced_by === null && n < ids.length - 1))));
  return b.stops.every(over) && b.tps.every(none);
};
// A refused move whose take-profit was already ended (its stop triggered) or sold is not a refusal of the move: the exits' own rules decide.
// The same when it could not be read afterwards.
const moveOk = (m) => (m?.refused && (!m.oldAfter || ["canceled", "pending_cancel", "filled", "partially_filled"].includes(m.oldAfter.status)) ? null : accepted(m));
// A refused raise is a fail only when the stop it would have replaced was then read waiting (and, on a bracket or pair, its take-profit live): one that had
// triggered (a triggered stop can read held for seconds, with its take-profit already cancelled), ended or sold, or that could not be read, settles nothing
// here; the exits' own rules decide. On a stop-only entry `new` can be waiting.
const raiseOk = (r, stopOnly = false) => {
  if (!r?.refused) return accepted(r);
  const waits = (stopOnly ? ["new", "held", "accepted"] : ["held", "accepted"]).includes(r.oldAfter?.status) && !(Number(r.oldAfter.filled_qty) > 0);
  return waits && (stopOnly || STEADY.has(r.tpAtRefusal?.status)) ? false : null;
};
// A read that shows an order still live counts against a sale only when it was made more than 1 s after Alpaca's time of that sale (a look carries this
// Mac's clock): an order read before the other one sold proves nothing.
const readAfter = (readAt, soldAt) => when(readAt) - when(soldAt) > READ_SLACK_MS;
const entryOk = (e) => (e?.ok ? true : e?.refused && [400, 422].includes(e.http) ? false : null);
// A later raise Alpaca accepted, not overtaken, whose stop ended rejected or expired without ever being in force, is a fail, once the stop before it
// was read and plainly had not filled (waiting, replaced or ended). Not read, or still settling (a stop that reads "new" may have triggered and be
// selling): not settled.
const laterRaises = (raises, tp) => {
  const v = raises.slice(1).map((r) => {
    if (!r.ok || overtaken(r) || r.seenInForce || !["rejected", "expired"].includes(r.newAtEnd?.status)) return true;
    return notFromAFill(r, tp) ? false : null;
  });
  return v.includes(false) ? false : v.includes(null) ? null : true;
};
// When a raise took effect: the replaced order's replaced_at, which equals the new stop's created_at (measured 2026-11-18 and 2026-11-23). Not its
// submitted_at, which Alpaca stamps when the stop triggers. Missing or different: not known.
const raisedAtOf = (r, stop) => {
  const a = when(r?.oldAfter?.replaced_at);
  const b = when(stop?.created_at);
  return Number.isFinite(a) && a === b ? a : NaN;
};
// Nothing left: an order shown open by a list is a fail only when its own id confirms it (lists lag); a stale list or position is "not seen".
const nothingLeft = (f) => (!f?.complete ? null : Number(f.openConfirmed) > 0 ? false : f.openLeft === 0 && f.held === 0 ? true : null);
const noCleanupSale = (row) => (typeof row.cleanup?.sales === "number" ? row.cleanup.sales === 0 : null);
const full = (row, o) => Boolean(o && o.status === "filled" && Number(o.filled_qty) === row.qty);

export function judgeRow(row) {
  const raises = row.raises ?? [];
  const raisedIds = effective(raises).map((r) => r.newId);
  const f = row.final ?? null;
  const done = f?.complete ? f : null; // a look cut short is not a final state
  const ours = row.cancelsSentBeforeFinal !== 0; // this tool had sent a cancel: whatever ended was not shown to be Alpaca's doing
  const sale = Number(done?.tp?.filled_qty) > 0 || Number(done?.stop?.filled_qty) > 0;
  const c = {};
  const moveChecks = () => {
    const moves = row.moves ?? [];
    c.moveAccepted = moveOk(moves[0]);
    if (done && full(row, done.tp) && moves.some((m) => m.ok && m.newId === done.tp.id)) {
      c.moveFilled = true;
      c.raisedStopCancelled = stopCancelled();
      c.nothingLeft = nothingLeft(f);
      c.noCleanupSale = noCleanupSale(row);
    } else {
      // The take-profit ended unsold: a fail when the stop ended unsold too, or waits untriggered (a cancelled take-profit can be its stop's trigger, which
      // can read held for seconds: then only from 11 s, as in K1). And, whatever became of the move: the stop ended with nothing sold left the shares bare.
      const s = done?.stop?.status;
      const t = done?.tp;
      c.moveFilled = t && !ours && ((ENDED_BADLY.includes(t.status) && (ENDED_BADLY.includes(s) || (t.status === "canceled" ? stoodHeld(row, done) : STEADY_STOP.has(s)))) || (ENDED_BADLY.includes(s) && Number(t.filled_qty) === 0)) ? false : null;
    }
  };
  // The raised stop ended cancelled, by Alpaca, not before the take-profit filled, and it is a stop a raise gave.
  const stopCancelled = () => {
    const s = done.stop;
    if (!s || ours) return null;
    if (!raisedIds.includes(s.id) && !(row.trial === "K9" && done.stopFromRaise)) return row.trial === "K9" ? null : false;
    if (STEADY_STOP.has(s.status)) return readAfter(done.stopReadAt, done.tp.filled_at) ? false : null;
    if (s.status !== "canceled") return ["filled", "rejected", "expired"].includes(s.status) ? false : null;
    const cancelled = when(s.canceled_at);
    const filled = when(done.tp.filled_at);
    if (!Number.isFinite(cancelled) || !Number.isFinite(filled)) return null;
    return cancelled >= filled - TOL_MS;
  };
  switch (row.trial) {
    case "K1": {
      c.firstRaiseAccepted = raiseOk(raises[0]);
      c.idsLinked = allLinked(raises, sale);
      c.firstRaiseInForce = inForce(raises[0], f?.tp);
      c.laterRaisesInForce = laterRaises(raises, f?.tp);
      const t = raises.slice(1).filter((r) => !r.alreadySelling && !overtaken(r));
      c.secondRaiseAccepted = t.some((r) => r.ok) ? true : t.some((r) => !r.nearPrice && raiseOk(r) === false) ? false : null;
      const sold = Boolean(done && full(row, done.stop) && raisedIds.includes(done.stop.id));
      // The take-profit in the reads just after the first raise: ended is a fail when the stop then waits untriggered; excused when a raised stop sold.
      const after = raises[0]?.ok ? raises[0].tpAfter?.status : undefined;
      c.takeProfitKeptByRaise = STEADY.has(after) ? true : !ENDED_BADLY.includes(after) ? null : sold ? true : STEADY_STOP.has(done?.stop?.status) || ENDED_BADLY.includes(done?.stop?.status) ? false : null;
      if (sold) {
        c.raisedStopSold = true;
        c.takeProfitCancelled = takeProfitCancelled(row, done, ours);
        c.nothingLeft = nothingLeft(f);
        c.noCleanupSale = noCleanupSale(row);
      } else {
        const badly = done?.stop && !ours && ENDED_BADLY.includes(done.stop.status) && done.tp?.status !== "filled" && Number(done.held) > 0;
        c.raisedStopSold = badly || (done && !ours && stoodHeld(row, done)) ? false : null;
      }
      break;
    }
    case "K2":
    case "K3":
    case "K6":
    case "K9": {
      if (row.trial === "K6") c.entryAcceptedAt20Percent = entryOk(row.entry);
      // A 403 right after the buy can be the bought share not yet free: not settled.
      if (row.trial === "K9") c.pairAccepted = row.pair?.http === 403 ? null : accepted(row.pair);
      c.raiseAccepted = raiseOk(raises[0]);
      c.idsLinked = allLinked(raises, sale);
      if (row.trial !== "K3") c.raiseInForce = inForce(raises[0], f?.tp);
      moveChecks();
      break;
    }
    case "K4": {
      c.raiseAccepted = raiseOk(raises[0]);
      c.raiseInForce = inForce(raises[0], f?.tp);
      const p = judgePartial(row);
      c.partialSeen = p.partial ? true : null;
      c.raisedStopCancelledAtPartial = p.stop;
      break;
    }
    case "K7": {
      const k = row.k7;
      if (!k || k.raise?.unclear || k.cancel?.unclear || typeof k.liveStops !== "number" || !k.settled || k.soldMeanwhile) c.outcome = null;
      else c.outcome = k.liveStops === (k.cancel?.ok ? 0 : 1); // accepted: no stop may stay live; refused: exactly one must
      break;
    }
    case "K8": {
      c.entryAccepted = entryOk(row.entry);
      c.raiseAccepted = raiseOk(raises[0], true);
      c.idsLinked = allLinked(raises.slice(0, 1), sale);
      c.raiseInForce = inForce(raises[0], f?.tp);
      break;
    }
    default:
      c.known = null;
  }
  if (["K1", "K2", "K3", "K4", "K6", "K9"].includes(row.trial) && droppedBeforeCleanup(row)) c.exitsKept = false;
  return { verdict: verdict(c), checks: c };
}
// K1 (and a cancelled take-profit in K2, K6 and K9): nothing sold, and the stop still waiting untriggered (held) 11 s or more after Alpaca cancelled its take-profit (10 s, plus 1 s
// because a look carries this Mac's clock).
function stoodHeld(row, done) {
  const at = when(done.tp?.status === "canceled" ? done.tp.canceled_at : null);
  if (!Number.isFinite(at) || done.stop?.status !== "held" || Number(done.stop.filled_qty) > 0) return false;
  return [...(row.watch ?? []).filter((w) => w.stop === "held").map((w) => when(w.at)), when(done.stopReadAt ?? done.at)].some((t) => t - at >= TRIGGER_HELD_MS + READ_SLACK_MS);
}
// K1: the take-profit cancelled by Alpaca, not before the raise that gave the stop that sold took effect, and as part of that stop's trigger.
function takeProfitCancelled(row, done, ours) {
  const t = done.tp;
  const s = done.stop;
  if (!t || ours) return null;
  if (STEADY.has(t.status)) return readAfter(done.tpReadAt, s.filled_at) ? false : null;
  if (t.status !== "canceled") return ["filled", "rejected", "expired"].includes(t.status) ? false : null;
  const at = when(t.canceled_at);
  const raisedAt = raisedAtOf((row.raises ?? []).find((r) => r.newId === s.id), s);
  const soldAt = when(s.filled_at);
  if (Number.isFinite(at) && Number.isFinite(raisedAt) && at < raisedAt - TOL_MS) return false;
  if (![at, raisedAt, soldAt].every(Number.isFinite)) return null;
  // A read more than 1 s after that cancel that still showed the stop untriggered (held), or a sale more than 5 s from it, settles nothing.
  if ((row.watch ?? []).some((w) => w.stop === "held" && when(w.at) > at + READ_SLACK_MS)) return null;
  return Math.abs(soldAt - at) <= TRIGGER_MS ? true : null;
}
// K4: what happened at the take-profit's sale. `partial`: a partial fill seen (true), surely none (false), not known (null). `stop`: the check on the
// raised stop; `why` in words.
export function judgePartial(row) {
  const k = row.k4;
  const moves = row.moves ?? [];
  const none = (stop, why) => ({ partial: null, stop, why });
  if (!k) return none(null, "the trial ended before its take-profit step");
  const ours = row.cancelsSentBeforeFinal !== 0;
  const t = k.tpAfter ?? null;
  const s = k.stopAfter ?? null;
  const sold = t ? Number(t.filled_qty) : NaN;
  const raisedIds = effective(row.raises ?? []).map((r) => r.newId);
  const cancelled = s?.status === "canceled" && !ours ? when(s.canceled_at) : NaN;
  // Alpaca's fill records count only when they add up to at least what the last read showed sold, and agree with a partial fill a read saw.
  const records = k.fills ?? [];
  const total = records.reduce((n, x) => n + x.qty, 0);
  const agree = records.length > 0 && Number.isFinite(sold) && total >= sold - EPS && !(k.polledPartial && records[0].qty > Number(k.firstQty ?? 0) + EPS);
  const fills = agree ? records : [];
  const first = fills[0] ?? null;
  if (!k.polledPartial && !(first && first.qty < row.qty - EPS)) {
    // First of all, before whether a move was sent or the reads ran their course: exits ended by Alpaca with nothing sold left the shares bare. (Read before
    // any cancel of ours; the take-profit is read after the stop, so a sale that ended the stop would show.)
    if (s && t && !ours && sold === 0) {
      if (ENDED_BADLY.includes(s.status)) return none(false, "the raised stop was ended by Alpaca with nothing sold");
      if (ENDED_BADLY.includes(t.status) && (t.status !== "canceled" ? STEADY_STOP.has(s.status) : s.status === "held" && when(k.stopReadAt) - when(t.canceled_at) >= TRIGGER_HELD_MS + READ_SLACK_MS)) return none(false, "the take-profit was ended by Alpaca with nothing sold");
    }
    const noPartial = () => (moves.some((m) => m.ok) ? { partial: false, stop: null, why: "no partial fill" } : none(null, moves.length ? (moves[0].refused ? (moveOk(moves[0]) === false ? "Alpaca refused the take-profit's move" : REFUSED_MOVE) : "the take-profit's move got no clear answer") : "the take-profit was never moved (no usable price)"));
    if (!k.complete || !t) return none(null, "the take-profit was not read to the end");
    if (!s) return none(null, "the raised stop was not read");
    if (!raisedIds.includes(s.id)) return (row.raises ?? []).some((r) => r.ok && r.newAtEnd?.status === "rejected") ? none(null, "the raise was rejected after it was accepted") : none(false, "the stop read is not one the raise gave");
    if (sold === 0) {
      return STEADY_STOP.has(s.status) && STEADY.has(t.status) ? noPartial() : none(null, "the raised stop or the take-profit was still settling, or the stop sold");
    }
    if (sold < row.qty - EPS || !first) return none(null, "the take-profit's fill records are missing or do not add up");
    // Filled whole at once: the raised stop's cancel is still checked, against that fill.
    const soldAt = when(first.at);
    if (["filled", "rejected", "expired"].includes(s.status) || (STEADY_STOP.has(s.status) && readAfter(k.stopReadAt, t.filled_at ?? first.at))) return none(false, `the raised stop read ${s.status} after the take-profit sold whole`);
    if (!Number.isFinite(cancelled) || !Number.isFinite(soldAt)) return none(null, "the raised stop's cancel, or its time, was not seen");
    return cancelled >= soldAt - TOL_MS ? noPartial() : none(false, "the raised stop was cancelled before the take-profit sold");
  }
  const firstAt = when(first?.at);
  // Looks carry this Mac's clock: compared with Alpaca's fill time they are given READ_SLACK_MS more; compared with the Mac's own first look, none.
  const knownAt = Number.isFinite(firstAt) ? firstAt + READ_SLACK_MS : when(k.polledPartialAt);
  const bad = (why) => ({ partial: true, stop: false, why });
  const unknown = (why) => ({ partial: true, stop: null, why });
  // Alpaca's own cancel time beats a look that still said live: only without one inside the 5 s do the looks count.
  const inTime = Number.isFinite(cancelled) && cancelled <= (Number.isFinite(firstAt) ? firstAt : knownAt) + PARTIAL_MAX_MS;
  if (!inTime && (k.steps ?? []).some((x) => x.stop && STEADY.has(x.stop.status) && when(x.at) - knownAt >= PARTIAL_MAX_MS)) return bad("the raised stop was still live 5 s after the first part");
  if (t && ENDED_BADLY.includes(t.status) && !ours) return bad("the take-profit ended with shares unsold");
  if (!s) return unknown("the raised stop was not read");
  if (!raisedIds.includes(s.id)) return bad("the stop read is not one the raise gave");
  if (["filled", "rejected", "expired"].includes(s.status)) return bad(`the raised stop ended ${s.status}`);
  if (s.status !== "canceled" || ours) return unknown("the raised stop was not seen cancelled by Alpaca");
  if (!t) return unknown("the take-profit was not read");
  if (!Number.isFinite(cancelled)) return unknown("the raised stop's cancel time is missing");
  if (!Number.isFinite(firstAt)) return unknown("the take-profit's fill records are missing, do not add up, or do not agree with the partial fill seen");
  if (cancelled < firstAt - TOL_MS) return bad("the raised stop was cancelled before the first part");
  if (cancelled > firstAt + PARTIAL_MAX_MS) return bad("the raised stop was cancelled more than 5 s after the first part");
  const lastAt = total >= row.qty - EPS ? when(fills[fills.length - 1].at) : NaN;
  const together = (k.steps ?? []).some((x) => x.stop?.status === "canceled" && x.takeProfit && !ENDED_BADLY.includes(x.takeProfit.status) && Number(x.takeProfit.filled) > 0 && Number(x.takeProfit.filled) < row.qty);
  if (together || (Number.isFinite(lastAt) && cancelled < lastAt) || t.status === "partially_filled") return { partial: true, stop: true, why: "cancelled at the partial fill" };
  return unknown("the raised stop was cancelled only as the last part filled");
}
// K4's runs, sorted: only "no partial" (and "not run", where nothing was bought) are covered by Michael's decision 2.
export function k4Category(row) {
  const v = judgeRow(row);
  if (v.verdict !== "not settled") return v.verdict;
  if (row.notRun) return "not run";
  const p = judgePartial(row);
  return p.partial === false && v.checks.raiseAccepted === true && v.checks.raiseInForce === true && row.ended === "complete" ? "no partial" : "other";
}
// K1 not settled: "" when only the price never fell to a raised stop (Michael's decision of 5:50 PM), else the reason. Told by recorded facts: every raise
// accepted, linked and seen in force; nothing failed; every read complete; the last raised stop still held, unsold, with its take-profit live and the
// share held; every watch read of the stop "held"; and prices read after each trigger raise, all above that raised stop.
// The words for a clear refusal that settles nothing (also used in k1Why).
const REFUSED_RAISE = "Alpaca refused the raise, but its stop had already triggered, ended or sold (or could not be read)";
const REFUSED_MOVE = "Alpaca refused the move, but its take-profit had already been cancelled or sold (or could not be read)";
export function k1Why(row) {
  if (row.notRun) return row.notRun;
  if (row.ended !== "complete") return row.ended ?? "it did not end";
  const f = row.final;
  if (row.raises?.[0]?.refused) return raiseOk(row.raises[0]) === false ? "Alpaca refused the first raise" : REFUSED_RAISE;
  if (!f) return "no last look was taken";
  if (!f.complete) return "the last look was cut short";
  if (Number(f.tp?.filled_qty) > 0) return "the take-profit sold";
  if (Number(f.stop?.filled_qty) > 0) return "a raised stop sold, but slowly, or with a time or read that does not settle it";
  if (row.cancelsSentBeforeFinal !== 0) return "a cancel of the tool's own had been sent";
  const c = judgeRow(row).checks;
  const raises = row.raises ?? [];
  if (!raises.every((r) => r.ok && !overtaken(r)) || raises.length < 2) return (raises[0]?.ok ? causeOf(row, "secondRaiseAccepted") : causeOf(row, "firstRaiseAccepted")) || "a raise did not take effect";
  if (![c.firstRaiseAccepted, c.idsLinked, c.firstRaiseInForce, c.laterRaisesInForce, c.takeProfitKeptByRaise].every((x) => x === true)) return "a raise, or the take-profit after it, was not fully seen";
  const last = raises[raises.length - 1];
  const inForceSeen = (r, i) => r.seenInForce || (r.newAtEnd?.status === "replaced" && raises[i + 1]?.oldId === r.newId);
  if (!raises.every(inForceSeen)) return "a raised stop was not seen in force";
  if (f.stop?.id !== last.newId || f.stop.status !== "held" || Number(f.stop.filled_qty) !== 0 || !f.tp || !STEADY.has(f.tp.status) || Number(f.tp.filled_qty) !== 0) return "the orders were still settling, or not as a waiting stop and take-profit should be, at the last look";
  if (f.held !== row.qty || typeof f.openLeft !== "number") return "the position or the open list was not fully seen at the last look";
  const watch = row.watch ?? [];
  if (watch.some((w) => ["new", "partially_filled", "filled"].includes(w.stop))) return "the raised stop was seen to trigger, and no sale was seen";
  if (!watch.every((w) => w.stop === "held")) return "the raised stop was still settling in a read (not held in every one)";
  for (const r of raises.slice(1)) {
    const w = watch.filter((x) => x.id === r.newId);
    if (!w.some((x) => Number.isFinite(x.price))) return "the price was not seen after a raise";
    if (w.some((x) => Number.isFinite(x.price) && x.price <= r.newStop + EPS)) return "the price reached the raised stop and no sale was seen (read the record)";
  }
  return "";
}
export function k1Category(row) {
  const v = judgeRow(row).verdict;
  return v !== "not settled" ? v : row.notRun ? "not run" : k1Why(row) === "" ? "no fall" : "other";
}
// The K8 side question: did a raised stop-only stop trigger and sell?
export function judgeK8Trigger(row) {
  const raises = row.raises ?? [];
  const t = raises.slice(1).filter((r) => !r.alreadySelling && !overtaken(r));
  if (t.length === 0) return "not settled";
  const c = { secondRaise: t.some((r) => r.ok) ? true : t.some((r) => !r.nearPrice && raiseOk(r, true) === false && r.oldAfter?.status !== "new") ? false : null, laterRaises: laterRaises(raises, row.final?.tp) };
  const s = row.final?.complete ? row.final.stop : null;
  if (full(row, s) && effective(raises).some((r) => r.newId === s.id)) {
    c.sold = true;
    c.nothingLeft = nothingLeft(row.final);
    c.noCleanupSale = noCleanupSale(row);
  } else c.sold = null;
  return verdict(c);
}
export function judgeK5(row) {
  const r = (row.raises ?? [])[0];
  if (!r?.ok || !r.lookup) return "not settled";
  return verdict({ kept: r.clientIdGot ? r.clientIdGot === r.clientIdAsked : null, found: r.lookup.found === null ? null : r.lookup.found && r.lookup.id === r.newId });
}
// What is wrong with the record itself (a crash, a record that could not be written, a trial that began and has no result).
export function recordProblems(rows) {
  const out = [];
  const trials = rows.filter((r) => r.event === "trial");
  const begins = rows.filter((r) => r.event === "begin");
  for (const b of begins) if (!trials.some((t) => t.trial === b.trial && t.run === b.run)) out.push(`${b.trial} run ${b.run} (${b.symbol}) began and has no result (a crash?)`);
  const end = rows.find((r) => r.event === "end");
  if ((trials.length || begins.length) && !end) out.push("the run has no end record (a crash?)");
  if (end?.crashed) out.push(`the run ended by an error: ${end.crashed}`);
  if (end?.guardUnread) out.push("a check between trials could not read the positions or open orders after a first buy");
  if (end?.recordFailed) out.push("part of the record could not be written");
  if (end && end.finalFlat === null && (trials.length || begins.length)) out.push("the last check that the account is flat could not be read");
  return out;
}
// Over every recorded row of one run. `extraProblems`: what reading the file itself found (a half-written line).
export function overall(rows, extraProblems = []) {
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
  // K1 not settled: was it only that the price never fell to a raised stop?
  const k1c = of("K1").map(k1Category);
  out.K1.noFallOnly = out.K1.verdict === "not settled" && k1c.includes("no fall") && k1c.every((x) => ["pass", "no fall", "not run"].includes(x));
  const k1others = of("K1").filter((r) => k1Category(r) === "other");
  out.K1.why = out.K1.verdict !== "not settled" ? "" : out.K1.noFallOnly ? "no price fall" : k1c.length === 0 ? "it never ran" : k1others.length ? k1others.map((r) => `run ${r.run}: ${k1Why(r)}`).join("; ") : k1c.every((x) => x === "not run") ? of("K1")[0].notRun : "fewer than 2 passing runs on 2 different stocks";
  // K4 not settled: was it only that no partial fill was ever seen?
  const cats = of("K4").map(k4Category);
  out.K4.noPartialOnly = out.K4.verdict === "not settled" && cats.includes("no partial") && cats.every((x) => x === "no partial" || x === "not run");
  out.K4.why = out.K4.verdict !== "not settled" ? "" : out.K4.noPartialOnly ? "no partial fill seen" : cats.length === 0 ? "it never ran" : cats.every((x) => x === "not run") ? of("K4").map((r) => r.notRun)[0] : of("K4").filter((r) => k4Category(r) === "other").map((r) => (r.ended && r.ended !== "complete" ? `run ${r.run}: ${r.ended}` : `run ${r.run}: ${judgePartial(r).why}`)).join("; ");
  const end = rows.find((r) => r.event === "end");
  const problems = [...extraProblems, ...recordProblems(rows)];
  const bad = trials.some((r) => r.cleanup?.flat !== true || r.surprise) || end?.finalFlat === false || end?.notFlatSeen;
  out.cleanups = { verdict: bad ? "fail" : problems.length || !trials.length ? "not settled" : "pass", passes: trials.filter((r) => r.cleanup?.flat === true && !r.surprise).length, runs: trials.length, need: trials.length, problems };
  const keys = ["K1", "K2", "K4", "cleanups"];
  const failed = keys.filter((k) => out[k].verdict === "fail");
  const open = ["K1", "K2", "cleanups"].filter((k) => out[k].verdict !== "pass");
  const name = (k) => (k === "cleanups" ? "the clean-ups" : k);
  const openText = open.map((k) => `${name(k)} not settled${k === "K1" ? `: ${out.K1.why}` : ""}`);
  const k4Text = out.K4.verdict === "pass" ? [] : [`K4 not settled: ${out.K4.why}`];
  // Michael's decision 2 of 2026-11-30, and his answer 3 of about 5:50 PM CT that day.
  if (failed.length || out.K6.verdict === "fail") {
    out.uncapped = { state: "NOT MET", text: [failed.length ? `${failed.map(name).join(", ")} failed` : "", out.K6.verdict === "fail" ? "the 20 percent take-profit (K6) failed: uncapped entries or their moves did not work; pending Michael" : ""].filter(Boolean).join("; ") };
  } else if (open.length === 0 && out.K4.verdict === "pass") out.uncapped = { state: "MET", text: "K1, K2, K4 and the clean-ups pass" };
  else if (open.length === 0 && out.K4.noPartialOnly) out.uncapped = { state: "MET", text: "K1, K2 and the clean-ups pass; K4 not settled, no partial fill seen: allowed by Michael's decision; not a pass" };
  else if (open.length === 1 && out.K1.noFallOnly && out.K4.verdict === "pass") out.uncapped = { state: "MET", text: "K2, K4 and the clean-ups pass; step 1 not settled (no price fall): allowed by Michael's decision of 5:50 PM; not a pass" };
  else out.uncapped = { state: "NOT SETTLED", text: [...openText, ...(out.K4.noPartialOnly && !open.includes("K1") ? [] : k4Text)].join("; ") + (out.K1.verdict === "not settled" && out.K4.verdict === "not settled" ? "; steps 1 and 4 both not settled: nothing ships without Michael's written yes tonight; post the results and wait" : "; Michael decides") };
  if (failed.length) out.capped = { state: "NOT MET", text: `${failed.map(name).join(", ")} failed` };
  else if (out.K4.verdict === "pass" && open.length === 0) out.capped = { state: "MET", text: "K1, K2, K4 and the clean-ups pass" };
  else if (out.K4.verdict !== "pass") out.capped = { state: "waits for a real partial fill", text: openText.join("; ") };
  else out.capped = { state: "NOT SETTLED", text: openText.join("; ") };
  return out;
}
// What the reads after each raise showed, for the trail's design (reported, never part of a verdict).
export function readSummary(rows) {
  const out = { raisesWatched: 0, looks: 0, oldReplacedOnly: 0, oldLive: 0, absentWhereShownBefore: 0, misreadLooks: 0, unread: 0, lastMisreadMs: null, lastOddMs: null };
  for (const row of rows.filter((r) => r.event === "trial"))
    for (const r of row.raises ?? []) {
      if (!r?.looks?.length || !r.ok) continue;
      out.raisesWatched++;
      for (const l of r.looks) {
        out.looks++;
        let misread = false;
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
          for (const k of odd) out[k]++;
          if (v.misread === true) misread = true;
          if (odd.length || v.misread === true) out.lastOddMs = Math.max(out.lastOddMs ?? 0, l.msAfterAnswer);
        }
        if (misread) {
          out.misreadLooks++;
          out.lastMisreadMs = Math.max(out.lastMisreadMs ?? 0, l.msAfterAnswer);
        }
      }
    }
  return out;
}

// How long Alpaca held each raise, over every accepted raise of a run (K7's too). Reported, never part of a verdict.
export function holdSummary(rows) {
  const holds = rows
    .filter((r) => r.event === "trial")
    .flatMap((t) => [...(t.raises ?? []).filter((r) => r?.hold).map((r) => ({ ...r.hold, where: `${t.trial} run ${t.run} on ${t.symbol}, ${r.label}` })), ...(t.k7?.hold ? [{ ...t.k7.hold, where: `${t.trial} run ${t.run} on ${t.symbol}` }] : [])]);
  const most = (list, f) => list.filter((h) => Number.isFinite(f(h))).sort((a, b) => f(b) - f(a))[0] ?? null;
  const seen = holds.filter((h) => h.inForceMs !== null);
  // Held: a read really showed it not in force yet. The longest, by the last read that really showed it not in force.
  const held = holds.filter((h) => h.lastNotInForceMs !== null);
  const longest = most(held, (h) => h.lastNotInForceMs);
  const answer = most(holds, (h) => h.answerMs);
  const stamps = holds.map((h) => when(h.oldReplacedAt) - when(h.answeredAt)).filter(Number.isFinite);
  const pending = holds.filter((h) => h.pendingReplaceReads > 0);
  const firsts = seen.map((h) => h.inForceMs);
  return {
    raises: holds.length,
    seenInForce: seen.length,
    heldRaises: held.length,
    longestLastNotMs: longest?.lastNotInForceMs ?? null,
    longestMs: longest?.inForceMs ?? null,
    longestWhere: longest?.where ?? null,
    firstReadMinMs: firsts.length ? Math.min(...firsts) : null,
    firstReadMaxMs: firsts.length ? Math.max(...firsts) : null,
    longestAnswerMs: answer?.answerMs ?? null,
    stampMinMs: stamps.length ? Math.min(...stamps) : null,
    stampMaxMs: stamps.length ? Math.max(...stamps) : null,
    pendingReplaceReads: pending.reduce((n, h) => n + h.pendingReplaceReads, 0),
    pendingReplaceRaises: pending.length,
    longestPendingMs: most(pending.map((h) => ({ ...h, span: when(h.pendingReplaceLastAt) - when(h.answeredAt) })), (h) => h.span)?.span ?? null,
  };
}
export function holdLines(rows) {
  const h = holdSummary(rows);
  if (h.raises === 0) return ["How long Alpaca held each raise: no accepted raise was recorded."];
  const s = (ms) => `${(Math.abs(ms) / 1000).toFixed(2)} s`;
  const n = (x, one, many) => `${x} ${x === 1 ? one : many}`;
  const rel = (ms) => `${s(ms)} ${ms < 0 ? "before" : "after"} the answer`;
  const held =
    h.heldRaises === 0
      ? `no read showed any raise still on its way; ${h.firstReadMinMs === null ? "and none was read in force" : `the first reads that showed the raised stop came ${s(h.firstReadMinMs)}${h.firstReadMinMs === h.firstReadMaxMs ? "" : ` to ${s(h.firstReadMaxMs)}`} after the answer (we only know it was there by then)`}`
      : `${n(h.heldRaises, "raise was", "raises were")} read still on ${h.heldRaises === 1 ? "its" : "their"} way. The longest (${h.longestWhere}): not in force ${s(h.longestLastNotMs)} after the answer, ${h.longestMs === null ? "and not seen in force after that" : `in force by ${s(h.longestMs)} (between those two)`}`;
  const stamp = h.stampMinMs === null ? "Alpaca's own time of the replace was not read" : `the better figure, Alpaca's own stamp of the replace: ${h.stampMinMs === h.stampMaxMs ? rel(h.stampMinMs) : `from ${rel(h.stampMinMs)} to ${rel(h.stampMaxMs)}`} (two clocks, so a few hundredths either way)`;
  return [
    `How long Alpaca held each raise (${n(h.raises, "accepted raise", "accepted raises")}, ${h.seenInForce} seen in force): ${held}.`,
    `   ${stamp[0].toUpperCase()}${stamp.slice(1)}. The longest answer took ${h.longestAnswerMs === null ? "an unknown time" : s(h.longestAnswerMs)}; ${h.pendingReplaceReads === 0 ? "no read showed pending_replace" : `${n(h.pendingReplaceReads, "read", "reads")}, on ${n(h.pendingReplaceRaises, "raise", "raises")}, still showed pending_replace, the last ${rel(h.longestPendingMs)}`}.`,
  ];
}

// ---- in words, for Michael ----
export const STEP_NAMES = {
  K1: "K1 raise the stop twice, the raised stop sells",
  K2: "K2 raise the stop, then a close-out move",
  K3: "K3 a close-out move sent straight after a raise",
  K4: "K4 raise the stop, then a part of the take-profit sells",
  K5: "K5 the raised stop keeps our own order name",
  K6: "K6 a take-profit 20 percent away (uncapped), raised and moved",
  K7: "K7 a cancel sent while a raise is on its way",
  K8: "K8 a stop-only entry's stop can be raised",
  "K8 trigger": "K8 also: a raised stop-only stop sells",
  K9: "K9 an exit pair's stop is raised, then its limit moved",
  cleanups: "Clean-ups: every trial ended flat",
};
const CHECK_WORDS = {
  firstRaiseAccepted: ["Alpaca refused the first raise", "the first raise got no clear answer"],
  raiseAccepted: ["Alpaca refused the raise", "the raise was not sent or got no clear answer"],
  idsLinked: ["the old and new stop orders were not linked as expected", "the link between the old and new stop orders was not seen"],
  firstRaiseInForce: ["the raised stop never took effect", "the raised stop was not seen in force"],
  raiseInForce: ["the raised stop never took effect", "the raised stop was not seen in force"],
  laterRaisesInForce: ["a later raise was accepted and then ended without taking effect", "a later raise was still settling"],
  takeProfitKeptByRaise: ["the take-profit was lost at the raise", "the take-profit was not read after the raise"],
  secondRaiseAccepted: ["Alpaca refused the second raise", "no second raise took effect"],
  raisedStopSold: ["the raised stop ended without selling, or stood untriggered 10 s after its take-profit was cancelled", "the raised stop was not seen to sell"],
  takeProfitCancelled: ["the take-profit was not cancelled by Alpaca at the stop's sale", "the take-profit's cancel was not fully seen"],
  nothingLeft: ["an order was left open", "an empty order list and position were not both seen"],
  noCleanupSale: ["the clean-up had to sell shares", "the clean-up was not seen"],
  moveAccepted: ["Alpaca refused the move", "no move was sent or it got no clear answer"],
  moveFilled: ["the take-profit or the raised stop was ended without selling", "the moved take-profit was not seen to sell"],
  raisedStopCancelled: ["the raised stop was not cancelled by Alpaca after the sale (or was cancelled too early)", "the raised stop's cancel was not fully seen"],
  entryAcceptedAt20Percent: ["Alpaca refused the entry with a take-profit 20 percent away", "the entry got no clear answer"],
  pairAccepted: ["Alpaca refused the exit pair", "the exit pair got no clear answer"],
  partialSeen: ["", "no partial fill was seen"],
  raisedStopCancelledAtPartial: ["the raised stop was not cancelled by Alpaca at the take-profit's sale as it should be", "the raised stop's cancel at a partial fill was not seen"],
  outcome: ["the cancel and the stops did not agree", "the result was not clear"],
  entryAccepted: ["Alpaca refused the stop-only entry", "the entry got no clear answer"],
  exitsKept: ["Alpaca had ended the stop with nothing sold, before the clean-up", ""],
  known: ["", "unknown trial"],
};
// Why a check that was not seen was not seen, in words that agree with what is recorded. "" where another check's words already say it.
function causeOf(row, key) {
  const raises = (row.raises ?? []).filter(Boolean);
  const moves = (row.moves ?? []).filter(Boolean);
  const r = raises[0];
  const f = row.final;
  const last = (words) => (!f ? "" : !f.complete ? "the last look was cut short" : words); // no look at all is said once, by the line itself
  switch (key) {
    case "firstRaiseAccepted":
    case "raiseAccepted":
      return !r ? "no raise was sent" : r.refused ? REFUSED_RAISE : "the raise got no clear answer";
    case "secondRaiseAccepted": {
      const t = raises.slice(1);
      if (!r?.ok) return "";
      if (!t.length) return "no second raise was sent";
      const n = t.findIndex((x) => !x.ok || overtaken(x));
      if (n < 0) return "";
      const x = t[n];
      const name = n === 0 ? "the second raise" : "a later raise";
      if (x.refused) return raiseOk(x) !== false ? REFUSED_RAISE.replace("the raise", name) : x.nearPrice ? `Alpaca refused ${name} close to the price (that can be the price itself)` : `Alpaca refused ${name}`;
      return x.ok ? `${name} was overtaken by the sale of the stop before it` : `${name} got no clear answer`;
    }
    case "idsLinked":
      return r?.ok ? "the old stop order was not read replaced by the new one" : "";
    case "firstRaiseInForce":
    case "raiseInForce":
      if (!r?.ok) return "";
      return ["rejected", "expired"].includes(r.newAtEnd?.status) ? "the raise was accepted, then ended; the stop before it had sold, or may have been selling, or could not be read" : "the raised stop was not seen in force";
    case "laterRaisesInForce":
      return "a later raise was accepted, then ended; the stop before it may have been selling, or could not be read";
    case "takeProfitKeptByRaise":
      if (!r?.ok) return "";
      return !r.tpAfter ? "the take-profit was not read after the raise" : ENDED_BADLY.includes(r.tpAfter.status) ? "the take-profit had ended after the raise, with its stop triggered or still settling" : `the take-profit read ${r.tpAfter.status} after the raise`;
    case "raisedStopSold":
      if (!raises.some((x) => x.ok)) return Number(f?.stop?.filled_qty) > 0 ? "the stop from before any raise sold" : "";
      return last(Number(f?.tp?.filled_qty) > 0 ? "the take-profit sold instead" : f?.stop?.status === "new" ? "the stop had triggered and was still selling" : Number(f?.stop?.filled_qty) > 0 ? "a stop no raise gave sold, or only a part" : "the raised stop was not seen to sell");
    case "takeProfitCancelled": {
      const t = f?.tp;
      if (row.cancelsSentBeforeFinal !== 0) return "a cancel of the tool's own had been sent";
      if (!t) return "the take-profit was not read at the end";
      if (STEADY.has(t.status)) return "the take-profit still read live, but not more than 1 s after the sale";
      if (t.status !== "canceled") return `the take-profit still read ${t.status}`;
      if (!Number.isFinite(when(t.canceled_at)) || !Number.isFinite(when(f.stop?.filled_at))) return "the take-profit's cancel time or the sale's time is missing";
      if ((row.watch ?? []).some((w) => w?.stop === "held" && when(w.at) > when(t.canceled_at) + READ_SLACK_MS)) return "a read still showed the stop held more than 1 s after the take-profit's cancel";
      return Math.abs(when(f.stop.filled_at) - when(t.canceled_at)) > TRIGGER_MS ? "the sale came more than 5 s from the take-profit's cancel" : "the time the raise took effect is missing, or its two records differ";
    }
    case "raisedStopCancelled": {
      const s = f?.stop;
      if (row.cancelsSentBeforeFinal !== 0) return "a cancel of the tool's own had been sent";
      if (!s) return "the raised stop was not read at the end";
      if (!effective(raises).some((x) => x.newId === s.id) && !f.stopFromRaise) return "the stop read at the end was not linked to the raise";
      if (STEADY_STOP.has(s.status)) return "the raised stop still read waiting, but not more than 1 s after the sale";
      return s.status !== "canceled" ? `the raised stop still read ${s.status}` : "the raised stop's cancel time or the sale's time is missing";
    }
    case "moveAccepted":
      if (!moves.length) return r?.ok || !r ? (row.noMove ? `no move was sent (${row.noMove})` : r ? "no move was sent" : "") : "";
      return moves[0].refused ? REFUSED_MOVE : "the move got no clear answer";
    case "moveFilled":
      if (!moves.some((m) => m.ok)) return Number(f?.tp?.filled_qty) > 0 ? "the take-profit sold without a move" : "";
      return last(f?.stop?.status === "new" ? "the take-profit's stop had triggered and was still selling" : Number(f?.stop?.filled_qty) > 0 ? "the raised stop sold instead" : "the moved take-profit was not seen to sell");
    case "entryAcceptedAt20Percent":
    case "entryAccepted":
      return !row.entry ? "no entry was sent" : row.entry.refused ? `Alpaca refused the entry (HTTP ${row.entry.http}), not for its prices` : "the entry got no clear answer";
    case "pairAccepted":
      return !row.pair ? "no exit pair was sent" : row.pair.refused ? "Alpaca refused the exit pair right after the buy (the share may not have been free yet)" : "the exit pair got no clear answer";
    case "outcome": {
      const k = row.k7;
      if (!k) return "the trial ended before its raise and cancel were sent";
      if (k.raise?.unclear) return "the raise got no clear answer";
      if (k.cancel?.unclear) return "the cancel got no clear answer";
      if (k.soldMeanwhile) return "shares sold while it ran";
      return "the stops were still settling, or not read, at the last look";
    }
    default:
      return CHECK_WORDS[key]?.[1] ?? key;
  }
}
const K7_WORDS = {
  raise: "the raise won: the raised stop stayed in force and the cancel did not take it away",
  cancel: "the cancel won: no stop was left, as a sale that cancels first would expect",
};
export const K7_OLD = "neither (the old stop is still live)";
const k7Words = (k) => (!k?.winner ? "the winner is not known" : (K7_WORDS[k.winner] ?? "neither took effect: the old stop stayed in force"));

export function criteriaLines(rows, extraProblems = []) {
  // A KC run (the option C trial) has its own lines; the trailing-stop lines (K1 to K9, uncapped, capped) would be false for it.
  if (rows.some((r) => ["trial", "begin"].includes(r.event) && r.trial === "KC") || rows.some((r) => r.event === "start" && r.trials === "KC")) return kcLines(rows, extraProblems);
  const trials = rows.filter((r) => r.event === "trial");
  const o = overall(rows, extraProblems);
  const lines = ['WHAT EACH STEP FOUND (K1 to K9 are the trial\'s steps 1 to 9; "not settled" means the trial did not see enough to say yes or no; it is never a pass)'];
  const runLine = (r) => {
    const j = judgeRow(r);
    // What failed first, then what was not seen; each said once.
    const own = Object.entries(j.checks).filter(([k]) => !(r.trial === "K4" && (k === "raisedStopCancelledAtPartial" || k === "partialSeen")));
    const words = r.notRun ? [r.notRun] : [...own.filter(([, v]) => v === false).map(([k]) => CHECK_WORDS[k]?.[0] ?? k), ...own.filter(([, v]) => v === null).map(([k]) => causeOf(r, k))];
    if (r.trial === "K4" && j.verdict !== "pass" && !r.notRun) words.push(judgePartial(r).why);
    if (r.trial === "K1" && j.verdict === "not settled" && !r.notRun && r.ended === "complete") words.push(k1Why(r) || "the price never fell to the raised stop");
    if (!r.final && !r.notRun && ["K1", "K2", "K3", "K4", "K6", "K9"].includes(r.trial) && j.verdict !== "pass") words.push("no last look was taken");
    const said = [...new Set(words.filter(Boolean))];
    const end = r.ended && r.ended !== "complete" && r.ended !== r.notRun ? `; it ended early: ${r.ended}` : "";
    return `   ${r.symbol ?? "no stock"}, run ${r.run}: ${j.verdict}${said.length ? ` (${said.join("; ")})` : ""}${r.trial === "K7" ? `; ${k7Words(r.k7)}` : ""}${r.trial === "K1" && Number.isFinite(r.final?.spread?.cancelToSoldMs) ? `; from the take-profit's cancel to the sale ${(r.final.spread.cancelToSoldMs / 1000).toFixed(2)} s` : ""}${end}${r.cleanup?.flat === true ? "" : "; NOT FLAT after it"}${r.surprise ? `; surprise: ${r.surprise}` : ""}`;
  };
  for (const [k, label] of Object.entries(STEP_NAMES)) {
    const v = o[k];
    if (k === "K3" && v.runs === 0) {
      lines.push(`${label}: not run (dropped by Michael's answer 4 of 5:50 PM; a move sent straight after a raise's answer stays unmeasured on paper)`);
      continue;
    }
    lines.push(`${label}: ${v.verdict} (${v.passes} of ${v.runs} passed; ${k === "cleanups" ? "all" : v.need} needed)${(k === "K4" && v.why && (v.noPartialOnly || v.runs === 0)) || (k === "K1" && v.why && (v.noFallOnly || v.runs === 0)) ? `: ${v.why}` : ""}`);
    if (k !== "cleanups" && k !== "K5" && k !== "K8 trigger") for (const r of trials.filter((x) => x.trial === k)) lines.push(runLine(r));
  }
  for (const p of o.cleanups.problems) lines.push(`   the record: ${p}`);
  const s = readSummary(rows);
  lines.push(s.raisesWatched === 0 ? "After a raise: no raise was watched." : s.misreadLooks === 0 ? `After a raise: today's checks would have read the stop correctly in all ${s.looks} looks.` : `After a raise: today's checks would have read the stop as missing in ${s.misreadLooks} of ${s.looks} looks, the last ${s.lastMisreadMs} ms after the answer.`);
  if (s.oldLive || s.absentWhereShownBefore || s.oldReplacedOnly) lines.push(`   Orders shown late: the old stop as still live in ${s.oldLive} reads, the old stop only as replaced in ${s.oldReplacedOnly}, no stop where one was shown before in ${s.absentWhereShownBefore}; the last ${s.lastOddMs} ms after the answer.`);
  lines.push(...holdLines(rows));
  lines.push(`UNCAPPED TEST STEPS: ${o.uncapped.state}${o.uncapped.text ? ` (${o.uncapped.text})` : ""}. The 20 percent take-profit (K6), which uncapped needs: ${o.K6.verdict}.`);
  lines.push(`CAPPED TRAIL STEPS: ${o.capped.state}${o.capped.text ? ` (${o.capped.text})` : ""}.`);
  return lines;
}

// ---- KC, the option C trial (builds/c2-proposal-2026-12-03-option-c-trial.md, section 3, written before the run; Michael accepted the plan on 2026-12-03,
// about 11:05 AM CT: "Fewer than 2 useful tries reads "not settled".") ----
// One try is judged from its recorded reads. Each try is one of:
//   OUTCOME 1, the exits resized and active: within 10 s of the cancel the take-profit reads live (new or accepted) and the stop reads waiting (held or
//      accepted), each for a quantity equal to the shares bought, nothing sold; the position equals that quantity. (The builder's reading, for Michael to
//      confirm: the plan says both exits read new or accepted, but a working bracket's stop rests `held` once its entry has filled whole, measured on paper,
//      and a bracket stop that reads `new` has triggered and is selling. So the take-profit's status and the two quantities tell outcome 1 from outcome 3.)
//   OUTCOME 2, the exits cancelled: both exits read canceled, nothing sold, each canceled_at at or after the entry's (allowing TOL_MS, 10 ms); the position
//      is above zero.
//   OUTCOME 3, the exits held: read 10 s or more after the cancel, both exits still read held for the original 10 shares, and every read between that
//      showed them showed them so (whatever the entry read then, so a slow cancel does not hide it); the position is above zero.
//   CROSSED: the entry read filled whole despite the cancel. Counted, not informative.
//   NO PARTIAL CAUGHT: the entry filled whole, or ended with nothing bought, or bought nothing within 3 s, before a partial fill was seen. Counted, not
//      informative.
//   NOT SETTLED: anything else (a missing time, a read that failed, an order still settling, a mixed answer such as one exit cancelled and one live, a
//      cancel refused or unclear without a whole fill, a time limit, the position unread or not as the outcome needs).
// THE ANSWER over a run: an outcome (1, 2 or 3) seen in at least 2 tries, with no other of the three seen, is the answer; anything else is NOT SETTLED,
// which is never read as a pass. Fewer than 2 useful tries is NOT SETTLED (Michael).
export const KC_AFTER_MS = 10_000;
const KC_TP_LIVE = new Set(["new", "accepted"]);
const KC_STOP_WAITING = new Set(["held", "accepted"]);
const isLimitLeg = (o) => o?.type === "limit" && o?.side === "sell";
const isStopLeg = (o) => /^stop/.test(String(o?.type ?? "")) && o?.side === "sell";
// The shape one read shows (the entry and its two exits, each as recorded): "1", "2" or "3" as above without the time and position rules, "crossed", or
// null (none of them). Used by the try itself to stop reading early ("1", "2" or "crossed"), and by judgeKC.
export function kcShape(entry, tp, stop, qty) {
  if (!entry) return null;
  if (entry.status === "filled" && Number(entry.filled_qty) === qty) return "crossed";
  if (entry.status !== "canceled") return null;
  const bought = Number(entry.filled_qty);
  if (!(bought > 0 && bought < qty) || !tp || !stop) return null;
  if (!(Number(tp.filled_qty) === 0 && Number(stop.filled_qty) === 0)) return null;
  if (tp.status === "canceled" && stop.status === "canceled") return "2";
  if (KC_TP_LIVE.has(tp.status) && KC_STOP_WAITING.has(stop.status) && Number(tp.qty) === bought && Number(stop.qty) === bought) return "1";
  if (tp.status === "held" && stop.status === "held" && Number(tp.qty) === qty && Number(stop.qty) === qty) return "3";
  return null;
}
// The shape of one recorded read after the cancel (its entry and nested exits).
const shapeOf = (a, qty) => kcShape(a.entry, a.legs.find(isLimitLeg) ?? null, a.legs.find(isStopLeg) ?? null, qty);
// Both exits resized to the shares bought and live (the take-profit new or accepted, the stop held or accepted), nothing sold; the exits alone.
const liveFor = (tp, stop, bought) => Boolean(tp && stop && KC_TP_LIVE.has(tp.status) && KC_STOP_WAITING.has(stop.status) && Number(tp.qty) === bought && Number(stop.qty) === bought && Number(tp.filled_qty) === 0 && Number(stop.filled_qty) === 0);
const KC_WORDS = {
  1: "outcome 1, the exits resized to the shares bought and active",
  2: "outcome 2, the exits cancelled with the rest (the shares left with no exits)",
  3: "outcome 3, the exits still held for the full quantity (never active)",
  crossed: "crossed, the entry filled whole despite the cancel (counted, not informative)",
  "no partial": "no partial fill caught (counted, not informative)",
  "not run": "not run",
  "not settled": "not settled",
};
const KC_ANSWER = {
  1: "the exits are resized to the shares bought and stay active: capped entries could cancel a partly filled rest at their time limit, with Alpaca's protection",
  2: "the exits are cancelled with the rest: cancelling the rest leaves the bought shares with no exits",
  3: "the exits stay held for the full quantity and never start: the shares would look protected and are not",
};
// One KC try: { outcome, informative, why, words }.
export function judgeKC(row) {
  const qty = Number(row.qty) || 10;
  const out = (outcome, why) => ({ outcome, informative: ["1", "2", "3"].includes(outcome), why, words: `${KC_WORDS[outcome]}${why ? ` (${why})` : ""}` });
  if (row.notRun) return out("not run", row.notRun);
  const k = row.kc;
  const ended = row.ended && row.ended !== "complete" ? row.ended : null;
  if (!k) return out("not settled", ended ?? "the try ended before its entry was watched");
  if (!k.partialSeen) {
    if (k.otherEnd) return out("not settled", `the entry read ${k.otherEnd} after a partial fill, before this tool sent any cancel (the worker's sweep, perhaps)`);
    if (k.watchEnd === "filled") return out("no partial", "the entry filled whole before a partial fill was seen");
    if (ENDED_BADLY.includes(k.watchEnd)) return out("no partial", `the entry ended ${k.watchEnd} before any share was bought; while Michael's stop is on, the worker's sweep cancels a buy that has not started to fill`);
    if (k.watchEnd === "no fill" && k.complete) return out("no partial", "nothing was bought within 3 s");
    return out("not settled", ended ?? "the entry could not be read while it was watched");
  }
  const c = k.cancel;
  if (!c) return out("not settled", ended ?? "no cancel was sent");
  const reads = (k.after ?? []).filter((a) => a.entry);
  const e = k.final?.entry ?? reads[reads.length - 1]?.entry ?? null;
  if (e?.status === "filled" && Number(e.filled_qty) === qty) return out("crossed", c.ok ? "" : c.refused ? `Alpaca refused the cancel, HTTP ${c.http}` : "the cancel got no clear answer");
  if (c.unclear) return out("not settled", "the cancel got no clear answer, and the entry did not read filled whole");
  if (!c.ok) return out("not settled", `Alpaca refused the cancel (HTTP ${c.http}), and the entry did not read filled whole`);
  if (!k.complete) return out("not settled", ended ?? "the reads after the cancel were cut short");
  if (!e) return out("not settled", "the entry could not be read after the cancel");
  if (e.status !== "canceled") return out("not settled", `the entry still read ${e.status} at the end`);
  const bought = Number(e.filled_qty);
  if (!(bought > 0 && bought < qty)) return out("not settled", `the entry read ${e.filled_qty} of ${qty} bought, not a part`);
  const f = k.final;
  const tp = f?.tp ?? null;
  const s = f?.stop ?? null;
  if (!tp || !s) return out("not settled", "an exit could not be read");
  const pos = f.position;
  const posWords = typeof pos !== "number" ? "the position could not be read" : null;
  const shape = kcShape(e, tp, s, qty);
  if (shape === "2") {
    // Exits that first read resized and live and were then cancelled are neither outcome 1 nor plainly outcome 2.
    if ((k.after ?? []).some((a) => a.entry && a.legs && shapeOf(a, qty) === "1")) return out("not settled", "the exits read resized and live, then cancelled");
    if (posWords) return out("not settled", posWords);
    if (!(pos > 0)) return out("not settled", "the position was not seen above zero");
    const ec = when(e.canceled_at);
    const tc = when(tp.canceled_at);
    const sc = when(s.canceled_at);
    if (![ec, tc, sc].every(Number.isFinite)) return out("not settled", "a cancel time is missing");
    if (tc < ec - TOL_MS || sc < ec - TOL_MS) return out("not settled", "an exit reads cancelled before the entry, by more than 10 ms");
    return out("2", `${bought} of ${qty} bought; the take-profit cancelled ${tc - ec} ms and the stop ${sc - ec} ms after the entry`);
  }
  if (shape === "1") {
    const seen = reads.some((a) => a.legs && a.msAfterCancel <= KC_AFTER_MS && kcShape(a.entry, a.legs.find(isLimitLeg) ?? null, a.legs.find(isStopLeg) ?? null, qty) === "1") || (f.tpMsAfterCancel <= KC_AFTER_MS && f.stopMsAfterCancel <= KC_AFTER_MS);
    if (!seen) return out("not settled", "the exits read resized and live only later than 10 s after the cancel");
    // Steady (the builder's reading, for Michael to confirm; group 1, round 1): from the first read that showed the exits resized and live, every later
    // read after the cancel, the exits' own reads and the exits as they stood just before the clean-up's first cancel (when recorded) still show them so.
    // Exits resized and live, then cancelled a moment later, are not outcome 1.
    const all = k.after ?? [];
    const first = all.findIndex((a) => a.entry && a.legs && shapeOf(a, qty) === "1");
    if (first >= 0 && !all.slice(first).every((a) => a.entry && a.legs && shapeOf(a, qty) === "1")) return out("not settled", "the exits read resized and live, then a later read showed them otherwise or could not show them");
    const bc = k.beforeCleanup;
    if (bc && !liveFor(bc.tp, bc.stop, bought)) return out("not settled", "the exits read resized and live, then otherwise just before the clean-up");
    if (posWords) return out("not settled", posWords);
    if (pos !== bought) return out("not settled", `the position read ${pos}, not the ${bought} bought`);
    return out("1", `${bought} of ${qty} bought; the take-profit ${tp.status} and the stop ${s.status}, each for ${bought}`);
  }
  if (shape === "3") {
    if (!(f.tpMsAfterCancel >= KC_AFTER_MS && f.stopMsAfterCancel >= KC_AFTER_MS)) return out("not settled", "the exits were not read 10 s after the cancel");
    // Every read that showed the exits showed both held for the original quantity, nothing sold. The exits alone are compared: a read taken while the
    // entry still read pending_cancel (a slow cancel) counts when its exits read so.
    const heldFull = (l) => l && l.status === "held" && Number(l.qty) === qty && Number(l.filled_qty) === 0;
    const steady = reads.every((a) => !a.legs || (heldFull(a.legs.find(isLimitLeg)) && heldFull(a.legs.find(isStopLeg))));
    if (!steady) return out("not settled", "a read between the cancel and the last read showed the exits otherwise");
    if (posWords) return out("not settled", posWords);
    if (!(pos > 0)) return out("not settled", "the position was not seen above zero");
    return out("3", `${bought} of ${qty} bought; both exits still held for ${qty}, ${(Math.min(f.tpMsAfterCancel, f.stopMsAfterCancel) / 1000).toFixed(1)} s after the cancel`);
  }
  return out("not settled", `a mixed or unclear answer: ${bought} of ${qty} bought; the take-profit read ${tp.status} for ${tp.qty} (${tp.filled_qty} sold), the stop ${s.status} for ${s.qty} (${s.filled_qty} sold)`);
}
// Over every recorded row of one KC run.
export function overallKC(rows, extraProblems = []) {
  const tries = rows.filter((r) => r.event === "trial" && r.trial === "KC");
  const judged = tries.map((r) => ({ r, j: judgeKC(r) }));
  const count = (o) => judged.filter((x) => x.j.outcome === o).length;
  const counts = { 1: count("1"), 2: count("2"), 3: count("3"), crossed: count("crossed"), "no partial": count("no partial"), "not settled": count("not settled"), "not run": count("not run") };
  const informative = counts[1] + counts[2] + counts[3];
  const seen = ["1", "2", "3"].filter((o) => counts[o] > 0);
  const answer = seen.length === 1 && counts[seen[0]] >= 2 ? seen[0] : null;
  const why = answer ? "" : informative === 0 ? "no try caught a partial fill and read it through to an outcome" : seen.length > 1 ? `different outcomes were seen (${seen.map((o) => `outcome ${o} in ${counts[o]}`).join(", ")})` : `only 1 useful try (outcome ${seen[0]}), and 2 are needed: fewer than 2 useful tries reads not settled (Michael)`;
  const caughtUnsettled = judged.filter((x) => x.r.kc?.partialSeen && x.j.outcome === "not settled").length;
  const end = rows.find((r) => r.event === "end");
  const problems = [...extraProblems, ...recordProblems(rows)];
  const bad = tries.some((r) => r.cleanup?.flat !== true || r.surprise) || end?.finalFlat === false || Boolean(end?.notFlatSeen);
  const cleanups = { verdict: bad ? "fail" : problems.length || !tries.length ? "not settled" : "pass", passes: tries.filter((r) => r.cleanup?.flat === true && !r.surprise).length, runs: tries.length, problems };
  return { tries: tries.length, informative, counts, answer, verdict: answer ? `outcome ${answer}` : "not settled", why, caughtUnsettled, cleanups };
}
export function kcLines(rows, extraProblems = []) {
  const o = overallKC(rows, extraProblems);
  const n = o.counts;
  const lines = ['OPTION C TRIAL (KC): what Alpaca does with a bracket\'s take-profit and stop when the unfilled rest of a partly filled entry is cancelled ("not settled" means the tries did not show enough to answer; it is never a pass)'];
  lines.push(`Tries: ${o.tries} (at most 40). A partial fill caught and read through to an outcome: ${o.informative}. Outcome 1: ${n[1]}; outcome 2: ${n[2]}; outcome 3: ${n[3]}; crossed: ${n.crossed}; no partial caught: ${n["no partial"]}; not settled: ${n["not settled"]}; not run: ${n["not run"]}.`);
  for (const r of rows.filter((x) => x.event === "trial" && x.trial === "KC")) {
    const j = judgeKC(r);
    const early = r.ended && r.ended !== "complete" && r.ended !== r.notRun && !j.why.includes(r.ended) ? `; it ended early: ${r.ended}` : "";
    lines.push(`   try ${r.run} on ${r.symbol ?? "no stock"}: ${j.words}${early}${r.cleanup?.flat === true ? "" : "; NOT FLAT after it"}${r.surprise ? `; surprise: ${r.surprise}` : ""}`);
  }
  lines.push(`Clean-ups: every try ended flat: ${o.cleanups.verdict} (${o.cleanups.passes} of ${o.cleanups.runs} passed; all needed)`);
  for (const p of o.cleanups.problems) lines.push(`   the record: ${p}`);
  if (o.answer) {
    lines.push(`THE ANSWER: outcome ${o.answer}, ${KC_ANSWER[o.answer]}. Seen in ${n[o.answer]} tries, and no other outcome seen.`);
    if (o.caughtUnsettled) lines.push(`   Note: ${o.caughtUnsettled} ${o.caughtUnsettled === 1 ? "try that caught a partial fill did" : "tries that caught a partial fill did"} not settle (listed above); read ${o.caughtUnsettled === 1 ? "it" : "them"} in the record before relying on the answer.`);
    if (o.cleanups.verdict !== "pass") lines.push(`   Note: the clean-ups did not pass (${o.cleanups.verdict}); read the record before relying on the answer.`);
  } else lines.push(`THE ANSWER: NOT SETTLED (${o.why}). Every try is listed above.`);
  lines.push("Paper only. Research input for a human decision, never an instruction to act.");
  return lines;
}
