// The trail trials' verdicts (tools/trail-trials-judge.mjs): each rule both ways, from recorded rows. Michael's decisions of 2026-11-30 on the two
// result lines. No network. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "../tools/trail-trials-core.mjs";
import { at, begin, end, k1, k2, k4, noFall, noPartial, raise, v, whole } from "./trail-trials-rows.ts";

const f1 = (x: any, o: any = {}) => k1({ final: { ...k1().final, ...x }, ...o });
const f2 = (x: any, o: any = {}) => k2({ final: { ...k2().final, ...x }, ...o });
const tp1 = (x: any) => f1({ tp: { ...k1().final.tp, ...x } });
const st2 = (x: any) => f2({ stop: { ...k2().final.stop, ...x } });
const kk = (x: any, o: any = {}) => k4({ k4: { ...k4().k4, ...x }, ...o });
const second = k1().raises[1];
const late = (o: any) => raise({ oldId: "s2", newId: "s3", replaces: "s2", seenInForce: false, newAtEnd: { status: "rejected" }, oldAfter: { status: "replaced", replaced_by: "s3" }, ...o });

test("K1: passes as Alpaca behaves; each false check fails; anything not seen is not settled", { timeout: 120_000 }, () => {
  assert.equal(v(k1()), "pass");
  // fails
  for (const [what, r] of Object.entries({
    refused: k1({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })], final: null }),
    "take-profit still live": tp1({ status: "new" }),
    "take-profit filled too": tp1({ status: "filled" }),
    "an order confirmed open": f1({ openLeft: 1, openConfirmed: 1 }),
    "not linked": k1({ raises: [raise({ replaces: "other" }), second] }),
    "old stop cancelled, not replaced, its replacement never in force, nothing sold": k1({ raises: [raise(), { ...second, seenInForce: false, newAtEnd: { status: "canceled" }, oldAfter: { status: "canceled", replaced_by: null } }], final: { ...k1().final, stop: { id: "s2", status: "canceled", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" }, held: 1 } }),
    "old stop cancelled, not replaced": k1({ raises: [raise({ oldAfter: { status: "canceled", replaced_by: null } }), second] }),
    "replaced by something else": k1({ raises: [raise({ oldAfter: { status: "replaced", replaced_by: "zz" } }), second] }),
    "raised stop rejected with the shares held": f1({ stop: { id: "s2", status: "rejected", filled_qty: "0" }, tp: { status: "new" }, held: 1 }),
    "raised stop never in force": k1({ raises: [raise({ seenInForce: false, newAtEnd: { status: "rejected" } }), second] }),
    "the clean-up had to sell": k1({ cleanup: { flat: true, sales: 1 } }),
    "a second raise accepted, then rejected without ever being in force": k1({ raises: [raise(), { ...second, seenInForce: false, newAtEnd: { status: "rejected" } }], final: null }),
    "a second raise accepted, then expired": k1({ raises: [raise(), { ...second, seenInForce: false, newAtEnd: { status: "expired" } }], final: null }),
    "a third raise accepted, then rejected, the second still sold": k1({ raises: [raise(), second, late({})] }),
    "a third raise rejected with the old stop still waiting, its take-profit live": k1({ raises: [raise(), second, late({ oldAfter: { status: "held" } })], final: { ...k1().final, stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" }, held: 1 } }),
    "second raise refused well under the price": k1({ raises: [raise(), raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: false })], final: null }),
  }))
    assert.equal(v(r), "fail", what);
  // not settled
  for (const [what, r] of Object.entries({
    "no final look": k1({ final: null }),
    "cut short": f1({ complete: false }),
    "no raise": k1({ raises: [] }),
    "stop still held": f1({ stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new" }, held: 1 }),
    "triggered stop still selling, take-profit cancelled": f1({ stop: { id: "s2", status: "new", filled_qty: "0" }, held: 1 }),
    "a stop no raise gave sold": f1({ stop: { ...k1().final.stop, id: "s0" } }),
    "second raise unclear": k1({ raises: [raise(), raise({ ok: false, refused: false, unclear: true })], final: null }),
    "second raise refused near the price": k1({ raises: [raise(), raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: true })], final: null }),
    "open list unread": f1({ openLeft: null }),
    "open list lagging, nothing confirmed by its id": f1({ openLeft: 1, openConfirmed: 0 }),
    "position lagging": f1({ held: 1 }),
    "old order unread": k1({ raises: [raise({ oldAfter: null }), second] }),
    "old order still settling": k1({ raises: [raise({ oldAfter: { status: "pending_replace" } }), second] }),
    "not seen in force": k1({ raises: [raise({ seenInForce: false }), second] }),
    "a third raise rejected while the old stop was selling": k1({ raises: [raise(), second, late({ oldAfter: { status: "new" } })] }),
    "the take-profit sold while a third raise was on its way: both its stops cancelled, never in force": k1({ raises: [raise(), second, late({ newAtEnd: { status: "canceled" }, oldAfter: { status: "canceled", replaced_by: null } })], final: { ...k1().final, stop: { id: "s3", status: "canceled", filled_qty: "0" }, tp: { id: "t0", status: "filled", filled_qty: "1" } } }),
    "a third raise rejected, the stop before it never read": k1({ raises: [raise(), second, late({ oldAfter: null })] }),
    "a third raise rejected, the stop before it read held but its take-profit ended (it may be selling)": k1({ raises: [raise(), second, late({ oldAfter: { status: "held" } })] }),
    "the first raise accepted, then rejected, the stop before it unread": k1({ raises: [raise({ seenInForce: false, newAtEnd: { status: "rejected" }, oldAfter: null }), second], final: null }),
    "the first raise accepted, then rejected, the stop before it selling": k1({ raises: [raise({ seenInForce: false, newAtEnd: { status: "rejected" }, oldAfter: { status: "new" } }), second], final: null }),
    "a third raise rejected, the stop before it being replaced": k1({ raises: [raise(), second, late({ oldAfter: { status: "pending_replace" } })] }),
    "take-profit not read after the raise": k1({ raises: [raise({ tpAfter: null }), second] }),
    "take-profit pending cancel": tp1({ status: "pending_cancel" }),
    "take-profit replaced by its cancel": tp1({ status: "replaced" }),
    "no cancel time": tp1({ canceled_at: null }),
    "no sale time": f1({ stop: { ...k1().final.stop, filled_at: null } }),
    "this tool had sent a cancel": k1({ cancelsSentBeforeFinal: 1 }),
    "no clean-up seen": k1({ cleanup: undefined }),
  }))
    assert.equal(v(r), "not settled", what);
  // A trigger raise refused because the earlier raised stop was already selling is judged by that stop.
  assert.equal(v(k1({ raises: [raise(), second, raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, alreadySelling: true })] })), "pass");
  // 200, then rejected because the raised stop filled first: judged by the stop that filled.
  assert.equal(v(k1({ raises: [raise(), second, raise({ oldId: "s2", newId: "s3", replaces: "s2", oldAfter: { status: "filled" }, newAtEnd: { status: "rejected" }, seenInForce: false })] })), "pass");
  // The same, Alpaca's rejection not posted yet when last read: not settled, not a fail.
  assert.equal(v(k1({ raises: [raise(), second, raise({ oldId: "s2", newId: "s3", replaces: "s2", oldAfter: { status: "filled" }, newAtEnd: { status: "pending_new" }, seenInForce: false })] })), "not settled");
  assert.equal(v(k1({ raises: [raise(), second, raise({ oldId: "s2", newId: "s3", replaces: "s2", oldAfter: { status: "filled" }, newAtEnd: { status: "filled" } })] })), "fail", "both filled");
  // The same, with only one raise ever in effect: no second raise, so not settled.
  assert.equal(v(f1({ stop: { ...k1().final.stop, id: "s1" } }, { raises: [raise({ oldAfter: { status: "replaced", replaced_by: "s1" } }), raise({ oldId: "s1", newId: "s2", replaces: "s1", oldAfter: { status: "filled" }, newAtEnd: { status: "rejected" } })] })), "not settled");
});

test("K1, when: the take-profit goes with the stop's trigger, not at a raise", { timeout: 120_000 }, () => {
  // dropped at the first raise (seen in the look, and by Alpaca's time before the last raise)
  const dropped = raise({ tpAfter: { status: "canceled" } });
  assert.equal(T.judgeRow(f1({ stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "canceled", canceled_at: at(1_100) }, held: 1 }, { raises: [dropped, second] })).checks.takeProfitKeptByRaise, false, "the stop then waits untriggered");
  assert.equal(T.judgeRow(f1({ stop: { id: "s2", status: "new", filled_qty: "0" }, held: 1 }, { raises: [dropped, second] })).checks.takeProfitKeptByRaise, null, "the stop is selling");
  assert.equal(T.judgeRow(k1({ raises: [dropped, second] })).checks.takeProfitKeptByRaise, true, "excused when a raised stop sold; its time is judged by itself");
  assert.equal(v(k1({ raises: [dropped], final: null })), "not settled");
  assert.equal(v(tp1({ canceled_at: at(1_000) })), "fail", "9 s before the last raise took effect");
  assert.equal(v(tp1({ canceled_at: at(9_985) })), "fail", "15 ms before the last raise took effect");
  assert.equal(v(k1({ watch: [], final: { ...k1().final, tp: { status: "canceled", canceled_at: at(9_995) } } })), "not settled", "inside the tolerance, but 10 s before the sale: not shown to be the trigger");
  // dropped at the last raise while a read later still showed the stop untriggered
  assert.equal(v(k1({ final: { ...k1().final, tp: { status: "canceled", canceled_at: at(15_500) } } })), "not settled", "a read still showed it held 1.5 s after the take-profit was gone (measured: up to 7.7 s), then it sold");
  assert.equal(v(tp1({ canceled_at: at(16_100) })), "pass", "a read 0.9 s after it is inside the clocks' slack");
  assert.equal(v(k1({ watch: [], final: { ...k1().final, tp: { status: "canceled", canceled_at: at(14_000) } } })), "not settled");
  assert.equal(v(tp1({ canceled_at: at(20_001) })), "pass");
  // Nothing sold, the stop still held after the take-profit was cancelled: not settled before 10 s, a fail from 10 s (11 s by a look, which carries the Mac's clock).
  const stood = (ms: number, o: any = {}) => k1({ watch: [{ at: at(5_000 + ms), stop: "held" }], final: { ...k1().final, at: at(5_000 + ms), stopReadAt: at(5_000 + ms), stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { status: "canceled", canceled_at: at(5_000) }, held: 1, ...o } });
  assert.equal(v(stood(10_990)), "not settled");
  assert.equal(v(stood(11_000)), "fail");
  assert.equal(v(stood(11_000, { stop: { id: "s2", status: "new", filled_qty: "0" } })), "not settled", "it triggered: still selling");
  assert.equal(v(stood(11_000, { complete: false })), "not settled");
  assert.equal(v({ ...stood(11_000), cancelsSentBeforeFinal: 1 }), "not settled");
  // The raise's time is the replaced order's replaced_at, which must equal the new stop's created_at; submitted_at (the trigger) is never used.
  assert.equal(v(f1({ stop: { ...k1().final.stop, created_at: null } })), "not settled");
  assert.equal(v(f1({ stop: { ...k1().final.stop, created_at: at(10_001) } })), "not settled", "different");
  assert.equal(v(k1({ raises: [raise(), { ...second, oldAfter: { status: "replaced", replaced_by: "s2" } }] })), "not settled");
  assert.equal(v(f1({ stop: { ...k1().final.stop, submitted_at: null } })), "pass", "submitted_at is not used");
  assert.equal(v(f1({ stop: { ...k1().final.stop, submitted_at: at(19_900) } })), "pass", "stamped submitted 1.3 s after the take-profit's cancel, as measured");
  assert.equal(v(f1({ stop: { ...k1().final.stop, filled_at: at(23_600) } }, { watch: [] })), "pass", "sold 5.0 s after");
  assert.equal(v(f1({ stop: { ...k1().final.stop, filled_at: at(23_601) } }, { watch: [] })), "not settled", "sold 5.001 s after: slow, not a fail");
  const quick = (t: number) => k1({ watch: [], final: { ...k1().final, stop: { ...k1().final.stop, submitted_at: at(11_000), filled_at: at(12_000) }, tp: { status: "canceled", canceled_at: at(t) } } });
  assert.equal(v(quick(9_985)), "fail", "15 ms before the raise, the sale 2 s later: still not the trigger's doing");
  assert.equal(v(quick(9_991)), "pass", "9 ms before: the stated tolerance");
  assert.equal(v(tp1({ canceled_at: at(26_000) })), "not settled");
});

test("K2, K3, K6, K9: the raised stop is cancelled after the sale, by Alpaca, and is a stop a raise gave", { timeout: 120_000 }, () => {
  for (const trial of ["K2", "K3"]) assert.equal(v(k2({ trial })), "pass");
  assert.equal(v(k2({ trial: "K6", entry: { ok: true } })), "pass");
  assert.equal(v(k2({ trial: "K9", pair: { ok: true } })), "pass");
  for (const [what, r] of Object.entries({
    refused: k2({ moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }], final: null }),
    "cancelled 8 s before the fill": st2({ canceled_at: at(2_000) }),
    "cancelled 0.56 s before the fill": st2({ canceled_at: at(9_440) }),
    "cancelled 11 ms before the fill": st2({ canceled_at: at(9_989) }),
    "an id no raise gave": st2({ id: "s9" }),
    "the stop before the raise": st2({ id: "s0" }),
    "still live": st2({ status: "held" }),
    "also filled": st2({ status: "filled" }),
    "an order confirmed open": f2({ openConfirmed: 1, openLeft: 1 }),
    "moved take-profit cancelled, stop ended unsold": f2({ tp: { id: "t1", status: "canceled", filled_qty: "0" }, stop: { id: "s1", status: "canceled" } }),
    "the raised stop ended with nothing sold, the move resting": f2({ tp: { id: "t1", status: "new", filled_qty: "0" }, stop: { id: "s1", status: "canceled" }, held: 1 }),
    "the raised stop ended with nothing sold, no move priced": f2({ tp: { id: "t0", status: "new", filled_qty: "0" }, stop: { id: "s1", status: "canceled" }, held: 1 }, { moves: [], ended: "no fresh price" }),
    "moved take-profit rejected, stop in place": f2({ tp: { id: "t1", status: "rejected", filled_qty: "0" }, stop: { id: "s1", status: "held" } }),
    "the clean-up had to sell": k2({ cleanup: { flat: true, sales: 1 } }),
  }))
    assert.equal(v(r), "fail", what);
  for (const [what, r] of Object.entries({
    "no move": k2({ moves: [] }),
    "a 429 (not a refusal)": k2({ moves: [{ ok: false, refused: false, unclear: true, http: 429 }], final: null }),
    "not filled": f2({ tp: { id: "t1", status: "new", filled_qty: "0" }, stop: { id: "s1", status: "held" }, held: 1 }),
    "only part filled": f2({ tp: { ...k2().final.tp, filled_qty: "0.5" } }),
    "the take-profit that filled is not one a move gave": f2({ tp: { ...k2().final.tp, id: "t0" } }),
    "cut short": f2({ complete: false }),
    "this tool had sent a cancel": k2({ cancelsSentBeforeFinal: 1 }),
    "stop unread": f2({ stop: null }),
    "take-profit cancelled because the raised stop triggered, the stop still new": f2({ tp: { id: "t1", status: "canceled", filled_qty: "0" }, stop: { id: "s1", status: "new" }, held: 1 }),
    "take-profit cancelled, the stop sold": f2({ tp: { id: "t1", status: "canceled", filled_qty: "0" }, stop: { id: "s1", status: "filled" } }),
    "sold, the stop still selling (new)": st2({ status: "new" }),
    "stop pending replace": st2({ status: "pending_replace" }),
    "stop pending cancel": st2({ status: "pending_cancel" }),
    "no cancel time": st2({ canceled_at: null }),
    "no fill time": f2({ tp: { ...k2().final.tp, filled_at: null } }),
    "stale open list": f2({ openLeft: 1, openConfirmed: 0 }),
    "stale position": f2({ held: 1 }),
  }))
    assert.equal(v(r), "not settled", what);
  assert.equal(v(st2({ canceled_at: at(9_991) })), "pass", "9 ms before: the stated tolerance");
  // A second move rejected because the first had filled: the filled one is judged.
  assert.equal(v(k2({ moves: [{ ok: true, newId: "t1" }, { ok: true, newId: "t2" }] })), "pass");
  // A pair's move may give its stop leg a new id: accepted only when Alpaca's links lead back to a raise.
  const k9 = (x: any) => k2({ trial: "K9", pair: { ok: true }, final: { ...k2().final, stop: { ...k2().final.stop, id: "s7" }, ...x } });
  assert.equal(v(k9({ stopFromRaise: true })), "pass");
  assert.equal(v(k9({ stopFromRaise: false })), "not settled");
  assert.equal(v(k2({ trial: "K9", pair: { ok: false, refused: true, http: 403 }, raises: [], moves: [], final: null })), "not settled", "a 403 right after the buy");
  assert.equal(v(k2({ trial: "K9", pair: { ok: false, refused: true, http: 422 }, raises: [], moves: [], final: null })), "fail");
  assert.equal(v(k2({ trial: "K6", entry: { ok: false, refused: true, http: 422 }, raises: [], moves: [], final: null })), "fail");
  assert.equal(v(k2({ trial: "K6", entry: { ok: false, refused: true, http: 403 }, raises: [], moves: [], final: null })), "not settled");
});

test("K4: only a real partial fill settles it, by Alpaca's own times", { timeout: 120_000 }, () => {
  assert.equal(v(k4()), "pass");
  const fills = (...q: Array<[number, number]>) => q.map(([qty, t]) => ({ qty, at: at(t) }));
  const stopAfter = (x: any) => ({ id: "s1", status: "canceled", canceled_at: at(2), ...x });
  const step = (t: number, stop: string, filled = "1") => ({ at: at(t), stop: { status: stop }, takeProfit: { filled } });
  for (const [what, r] of Object.entries({
    "stop cancelled 8 s before the first part": kk({ stopAfter: stopAfter({ canceled_at: at(-8_000) }) }),
    "11 ms before": kk({ stopAfter: stopAfter({ canceled_at: at(-11) }) }),
    "seen live at 6 s, then cancelled at 6.9 s": kk({ steps: [step(6_000, "held")], fills: fills([1, 0]), stopAfter: stopAfter({ canceled_at: at(6_900) }) }),
    "cancelled 6.9 s after, never looked at before": kk({ steps: [], stopAfter: stopAfter({ canceled_at: at(6_900) }) }),
    "cancelled 30 s after": kk({ steps: [], stopAfter: stopAfter({ canceled_at: at(30_000) }) }),
    "two parts recorded out of three, the stop read live at 6.4 s": kk({ steps: [step(6_400, "held", "2")], fills: fills([1, 0]), tpAfter: { status: "partially_filled", filled_qty: "2" }, stopAfter: stopAfter({ status: "held", canceled_at: null }) }),
    "still live 6 s after": kk({ steps: [step(6_000, "held")], stopAfter: stopAfter({ status: "held", canceled_at: null }) }),
    "still live 5 s after the first look, fill times missing": kk({ steps: [step(5_300, "held")], fills: [], stopAfter: stopAfter({ status: "held", canceled_at: null }) }),
    "take-profit cancelled with 1 of 3 filled": kk({ tpAfter: { status: "canceled", filled_qty: "1" } }),
    "stop filled": kk({ stopAfter: stopAfter({ status: "filled" }) }),
    "stop rejected": kk({ stopAfter: stopAfter({ status: "rejected" }) }),
    "a stop the raise did not give": kk({ stopAfter: stopAfter({ id: "s0" }) }),
    "raise refused": k4({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })], k4: undefined }),
  }))
    assert.equal(v(r), "fail", what);
  for (const [what, r] of Object.entries({
    "a single record of 3 while a read saw 1": kk({ steps: [], fills: fills([3, 0]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "a single record of 3 while a read saw 1, the stop cancelled beside it": kk({ fills: fills([3, 0]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "records short of what the read showed": kk({ steps: [], fills: fills([1, 0]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "only the last part recorded": kk({ polledPartial: false, steps: [], fills: fills([2, 1_000]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "a look that shows both, but the take-profit already reads cancelled by the trial's end": kk({ steps: [{ at: at(500), stop: { status: "canceled" }, takeProfit: { filled: "1", status: "canceled" } }], fills: fills([1, 0], [2, 1]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "filled whole": noPartial(),
    "ended before the step": k4({ k4: undefined }),
    "cancelled only as the last part filled": kk({ steps: [], fills: fills([1, 0], [2, 1]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "fill times missing": kk({ steps: [], fills: [] }),
    "a look by id that still says live at 6.1 s, Alpaca's cancel inside the 5 s, the rest filled at the cancel": kk({ steps: [step(6_100, "held")], fills: fills([1, 0], [2, 2]), tpAfter: { status: "filled", filled_qty: "3" } }),
    "cancel time missing": kk({ stopAfter: stopAfter({ canceled_at: null }) }),
    "stop unread": kk({ stopAfter: null }),
    "take-profit unread": kk({ tpAfter: null }),
    "pending cancel": kk({ stopAfter: stopAfter({ status: "pending_cancel" }) }),
    "this tool had sent a cancel": k4({ cancelsSentBeforeFinal: 1 }),
    "still live 5.9 s after Alpaca's fill time, by the Mac's clock, then not read": kk({ steps: [step(5_900, "held")], stopAfter: stopAfter({ status: "held", canceled_at: null }) }),
    "live at 2 s, then not read": kk({ steps: [step(2_000, "held")], stopAfter: stopAfter({ status: "held", canceled_at: null }) }),
  }))
    assert.equal(v(r), "not settled", what);
  assert.equal(v(kk({ stopAfter: stopAfter({ canceled_at: at(-9) }) })), "pass", "9 ms before: the stated tolerance");
  assert.equal(v(kk({ steps: [], stopAfter: stopAfter({ canceled_at: at(5_000) }) })), "pass", "5 s after, the rest still open");
  assert.equal(v(kk({ steps: [step(6_100, "held")], stopAfter: stopAfter({ canceled_at: at(4_000) }) })), "pass", "Alpaca's own cancel time beats a look by id that still said live");
  assert.equal(v(kk({ polledPartial: false, steps: [], fills: fills([1, 0], [2, 1_000]), tpAfter: { status: "filled", filled_qty: "3" } })), "pass", "a part too quick for a poll, the stop cancelled before the last part");
});

test("K4's reasons: no partial fill is told apart from anything else not settled, and the raised stop is checked all the same", { timeout: 120_000 }, () => {
  const np = (x: any, o: any = {}) => noPartial({ k4: { ...noPartial().k4, ...x }, ...o });
  const nothing = { fills: [], tpAfter: { status: "new", filled_qty: "0" }, stopAfter: { id: "s1", status: "held", canceled_at: null } };
  const cat = T.k4Category;
  assert.equal(cat(noPartial()), "no partial", "sold whole, the stop cancelled 2 ms after");
  assert.equal(cat(np({ stopAfter: { id: "s1", status: "canceled", canceled_at: at(-9) } })), "no partial");
  assert.equal(cat(np(nothing)), "no partial", "nothing sold, the raised stop still waiting");
  for (const [what, r] of Object.entries({
    "sold whole, the stop cancelled 11 ms before": np({ stopAfter: { id: "s1", status: "canceled", canceled_at: at(-11) } }),
    "sold whole unmoved, the stop cancelled 11 ms before": np({ stopAfter: { id: "s1", status: "canceled", canceled_at: at(-11) } }, { moves: [] }),
    "sold whole, the stop still waiting 1.001 s after": np({ stopAfter: { id: "s1", status: "held", canceled_at: null }, stopReadAt: at(1_001) }),
    "sold whole, the stop still waiting after Alpaca's filled_at": np({ stopAfter: { id: "s1", status: "held", canceled_at: null }, stopReadAt: at(3_001), tpAfter: { status: "filled", filled_qty: "3", filled_at: at(2_000) } }),
    "sold whole, the stop sold too": np({ stopAfter: { id: "s1", status: "filled" } }),
    "nothing sold, the stop ended by Alpaca": np({ ...nothing, stopAfter: { id: "s1", status: "canceled", canceled_at: at(0) } }),
    "nothing sold, both exits ended, the move then refused": np({ ...nothing, stopAfter: { id: "s1", status: "canceled", canceled_at: at(0) }, tpAfter: { status: "canceled", filled_qty: "0" } }, { moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }] }),
    "nothing sold, both exits ended, no move sent": np({ ...nothing, stopAfter: { id: "s1", status: "canceled", canceled_at: at(0) }, tpAfter: { status: "canceled", filled_qty: "0" } }, { moves: [] }),
    "nothing sold, the stop ended, no move sent, cut short": np({ ...nothing, complete: false, stopAfter: { id: "s1", status: "canceled", canceled_at: at(0) } }, { moves: [], ended: "the trial's time limit" }),
    "nothing sold, the stop expired, the move refused": np({ ...nothing, stopAfter: { id: "s1", status: "expired" } }, { moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }] }),
    "nothing sold, only the take-profit ended, the stop still held 11 s after, no move sent": np({ ...nothing, tpAfter: { status: "canceled", filled_qty: "0", canceled_at: at(0) }, stopReadAt: at(11_000) }, { moves: [] }),
    "nothing sold, only the take-profit expired": np({ ...nothing, tpAfter: { status: "expired", filled_qty: "0" } }, { moves: [] }),
    "nothing sold, the take-profit ended": np({ ...nothing, tpAfter: { status: "rejected", filled_qty: "0" } }),
    "a stop the raise did not give": np({ ...nothing, stopAfter: { id: "s0", status: "held" } }),
  })) {
    assert.equal(cat(r), "fail", what);
    assert.equal(v(r), "fail", what);
  }
  for (const [what, r] of Object.entries({
    "sold whole, the stop read held just before it (seed 16)": np({ stopAfter: { id: "s1", status: "held", canceled_at: null }, stopReadAt: at(-97) }),
    "sold whole, the stop read held 1 s after, inside the clocks' slack": np({ stopAfter: { id: "s1", status: "held", canceled_at: null }, stopReadAt: at(1_000) }),
    "sold whole, the stop read held, its time not known": np({ stopAfter: { id: "s1", status: "held", canceled_at: null }, stopReadAt: undefined }),
    "sold whole, the stop read held 0.5 s after Alpaca's filled_at (3 s after the first record)": np({ stopAfter: { id: "s1", status: "held", canceled_at: null }, stopReadAt: at(3_001), tpAfter: { status: "filled", filled_qty: "3", filled_at: at(2_500) } }),
    "fill records missing": np({ fills: [] }),
    "fill records short": np({ fills: [{ qty: 2, at: at(0) }] }),
    "not read to the end": np({ complete: false }),
    "take-profit unread": np({ tpAfter: null }),
    "stop unread": np({ stopAfter: null }),
    "no cancel time": np({ stopAfter: { id: "s1", status: "canceled", canceled_at: null } }),
    "stop pending cancel": np({ stopAfter: { id: "s1", status: "pending_cancel" } }),
    "stop selling": np({ ...nothing, stopAfter: { id: "s1", status: "new" } }),
    "this tool had sent a cancel": np({}, { cancelsSentBeforeFinal: 1 }),
    "a time limit": noPartial({ ended: "the trial's time limit" }),
    "raise not seen in force": noPartial({ raises: [raise({ seenInForce: false })] }),
    "both ended, but after a cancel of ours": np({ ...nothing, stopAfter: { id: "s1", status: "canceled" }, tpAfter: { status: "canceled", filled_qty: "0" } }, { moves: [], cancelsSentBeforeFinal: 1 }),
    "the stop ended, the take-profit unread": np({ ...nothing, stopAfter: { id: "s1", status: "canceled" }, tpAfter: null }, { moves: [] }),
    "the take-profit cancelled by the stop's trigger (the stop new), no move sent": np({ ...nothing, stopAfter: { id: "s1", status: "new" }, tpAfter: { status: "canceled", filled_qty: "0" } }, { moves: [] }),
    "sold whole unmoved, all in order": np({}, { moves: [] }),
    "only the take-profit cancelled, the stop held 10.99 s after (perhaps its trigger)": np({ ...nothing, tpAfter: { status: "canceled", filled_qty: "0", canceled_at: at(0) }, stopReadAt: at(10_990) }, { moves: [] }),
    "only the take-profit cancelled, the stop accepted 60 s after": np({ ...nothing, stopAfter: { id: "s1", status: "accepted" }, tpAfter: { status: "canceled", filled_qty: "0", canceled_at: at(0) }, stopReadAt: at(60_000) }, { moves: [] }),
    "only the take-profit cancelled, no time": np({ ...nothing, tpAfter: { status: "canceled", filled_qty: "0" }, stopReadAt: at(60_000) }, { moves: [] }),
    "the raise accepted, then rejected: the stop before it is read": np({ ...nothing, stopAfter: { id: "s0", status: "held" } }, { raises: [raise({ newAtEnd: { status: "rejected" } })] }),
    "no move": np(nothing, { moves: [] }),
    "a refused move": np(nothing, { moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }] }),
    "a partial fill seen, the rest not": kk({ stopAfter: null }),
  }))
    assert.equal(cat(r), "other", what);
  assert.match(T.judgePartial(np(nothing, { moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }] })).why, /refused the take-profit's move/);
  assert.match(T.judgePartial(np(nothing, { moves: [] })).why, /never moved/);
  // The run's line says its reason once.
  for (const [r, re] of [[np(nothing, { moves: [] }), /never moved/g], [noPartial(), /no partial fill/g], [kk({ stopAfter: null }), /raised stop was not read/g]] as Array<[any, RegExp]>) {
    const l = T.criteriaLines(whole([r])).filter((x) => /^ {3}A, run 1/.test(x));
    assert.equal(l.length, 1);
    assert.equal((l[0] ?? "").match(re)?.length, 1, l[0] ?? "");
  }
  assert.equal(cat(k4({ k4: undefined, notRun: T.NO_FIT, raises: [] })), "not run");
});

test("K1 not settled for no price fall is told from a fail, and from anything else not settled, by the recorded facts", { timeout: 120_000 }, () => {
  const f = (x: any, o: any = {}) => noFall({ final: { ...noFall().final, ...x }, ...o });
  const st = (x: any) => f({ stop: { ...noFall().final.stop, ...x } });
  const w = (x: any) => noFall({ watch: [{ ...noFall().watch[0], ...x }] });
  const r2 = noFall().raises[1];
  assert.equal(v(noFall()), "not settled");
  assert.equal(T.k1Category(noFall()), "no fall");
  assert.equal(T.k1Category(noFall({ raises: [raise(), { ...r2, seenInForce: false, newAtEnd: { status: "replaced" } }, { ...r2, oldId: "s2", newId: "s3", replaces: "s2", newStop: 49.92, oldAfter: { status: "replaced", replaced_by: "s3" } }], watch: [noFall().watch[0], { at: at(20_000), id: "s3", stop: "held", price: 49.95 }], final: { ...noFall().final, stop: { id: "s3", status: "held", filled_qty: "0" } } })), "no fall", "a third raise, the second seen in force by having been replaced");
  assert.equal(T.k1Category(noFall({ openLeft: 0 })), "no fall");
  // FAIL: a raised stop refused, ended, dropped or not honoured.
  for (const [what, r] of Object.entries({
    "refused": noFall({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })], final: null }),
    "a second raise refused well under the price": noFall({ raises: [raise(), { ...r2, ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: false }] }),
    "ended by Alpaca with the share held": st({ status: "canceled" }),
    "rejected": st({ status: "rejected" }),
    "a raise accepted, then rejected without being in force": noFall({ raises: [raise(), { ...r2, seenInForce: false, newAtEnd: { status: "rejected" } }] }),
    "still held 11 s after its take-profit was cancelled": f({ at: at(21_000), stopReadAt: at(21_000), tp: { id: "t0", status: "canceled", filled_qty: "0", canceled_at: at(10_000) } }),
    "the take-profit dropped at the raise": noFall({ raises: [raise({ tpAfter: { status: "canceled" } }), r2] }),
  }))
    assert.equal(T.k1Category(r), "fail", what);
  // Not settled, but not "no price fall".
  for (const [what, r] of Object.entries({
    "the time limit": noFall({ ended: "the trial's time limit" }),
    "a 429": noFall({ ended: "Alpaca answered 429 (rate limit)" }),
    "an error": noFall({ ended: "error: boom" }),
    "a look cut short": f({ complete: false }),
    "no last look": noFall({ final: null }),
    "a cancel of ours": noFall({ cancelsSentBeforeFinal: 1 }),
    "an unclear answer": noFall({ raises: [raise(), { ...r2, ok: false, refused: false, unclear: true }] }),
    "a second raise refused near the price": noFall({ raises: [raise(), { ...r2, ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: true }] }),
    "no second raise": noFall({ raises: [raise()], final: { ...noFall().final, stop: { id: "s1", status: "held", filled_qty: "0" } } }),
    "the old order unread": noFall({ raises: [raise({ oldAfter: null }), r2] }),
    "the second raised stop never seen in force": noFall({ raises: [raise(), { ...r2, seenInForce: false }] }),
    "the take-profit unread after the raise": noFall({ raises: [raise({ tpAfter: null }), r2] }),
    "stop pending replace": st({ status: "pending_replace" }),
    "stop triggered, selling": st({ status: "new" }),
    "stop partly sold": st({ filled_qty: "0.5" }),
    "another stop than the last raised": st({ id: "s1" }),
    "take-profit pending cancel": f({ tp: { id: "t0", status: "pending_cancel", filled_qty: "0" } }),
    "the take-profit sold": f({ tp: { id: "t0", status: "filled", filled_qty: "1" } }),
    "take-profit unread": f({ tp: null }),
    "position unread": f({ held: null }),
    "position gone": f({ held: 0 }),
    "open list unread": f({ openLeft: null }),
    "a read showed it triggered": w({ stop: "new" }),
    "a read showed it settling (pending), later reads held": noFall({ watch: [{ ...noFall().watch[0], stop: "pending_new" }, ...noFall().watch] }),
    "no price read": w({ price: null }),
    "prices only for an earlier stop": w({ id: "s1" }),
    "the price at the raised stop": w({ price: 49.9 }),
    "the price under the raised stop": w({ price: 49.5 }),
  })) {
    assert.equal(v(r), "not settled", what);
    assert.equal(T.k1Category(r), "other", what);
    assert.ok(T.k1Why(r).length > 0, what);
  }
  assert.match(T.k1Why(noFall({ watch: [{ ...noFall().watch[0], stop: "pending_new" }, ...noFall().watch] })), /still settling in a read/);
  assert.match(T.k1Why(w({ stop: "new" })), /seen to trigger/);
  assert.equal(T.k1Why(f({ tp: { id: "t0", status: "filled", filled_qty: "1" }, stop: { id: "s2", status: "canceled", filled_qty: "0" }, held: 0 })), "the take-profit sold");
  assert.match(T.k1Why(tp1({ canceled_at: at(26_000) })), /a raised stop sold, but slowly/);
  assert.equal(T.k1Category(noFall({ notRun: "not run: the entry did not fill within 8 s", raises: [], final: null })), "not run");
  assert.match(T.criteriaLines(whole([noFall()])).join("\n"), /A, run 1: not settled \(.*the price never fell to the raised stop\)/);
});

test("the table of Michael's 5:50 PM answer: K1 not settled for no price fall is allowed only beside K2, K4 and the clean-ups passing", { timeout: 120_000 }, () => {
  const k2s = [k2(), k2({ run: 2, symbol: "B" })];
  const nf = [noFall(), noFall({ run: 2, symbol: "B" }), noFall({ run: 3, symbol: "C" })];
  const pass1 = [k1(), k1({ run: 2, symbol: "B" })];
  const line = (rows: any[], e: any = {}) => T.overall(whole(rows, e));
  const is = (o: any, state: string, re: RegExp, why: string) => {
    assert.equal(o.uncapped.state, state, `${why}: ${o.uncapped.text}`);
    assert.match(o.uncapped.text, re, why);
  };
  is(line([noFall({ final: { ...noFall().final, stop: { id: "s2", status: "canceled", filled_qty: "0" } } }), ...k2s, k4()]), "NOT MET", /K1 failed/, "K1 FAIL");
  is(line([...nf, k1({ run: 4, cleanup: { flat: true, sales: 1 } }), ...k2s, k4()]), "NOT MET", /K1 failed/, "one K1 fail beside no falls");
  is(line([...pass1, ...k2s, k4()]), "MET", /K1, K2, K4 and the clean-ups pass/, "all pass");
  is(line([...pass1, ...k2s, noPartial()]), "MET", /no partial fill seen: allowed/, "K4 no partial fill");
  is(line([...nf, ...k2s, k4()]), "MET", /step 1 not settled \(no price fall\): allowed by Michael's decision of 5:50 PM; not a pass/, "K1 no fall, K4 pass");
  is(line([k1(), ...nf.slice(1), ...k2s, k4()]), "MET", /no price fall/, "one K1 pass and no falls");
  is(line([...nf, ...k2s, noPartial()]), "NOT SETTLED", /K1 not settled: no price fall; K4 not settled: no partial fill seen; steps 1 and 4 both not settled: nothing ships without Michael's written yes tonight; post the results and wait$/, "both not settled");
  is(line([...nf.slice(0, 2), noFall({ run: 3, ended: "x" }), ...k2s, noPartial({ ended: "y" })]), "NOT SETTLED", /steps 1 and 4 both not settled: nothing ships without Michael's written yes tonight; post the results and wait$/, "both not settled, for other reasons");
  is(line([...nf, ...k2s]), "NOT SETTLED", /K4 not settled: it never ran/, "K4 never ran");
  is(line([...nf, k2(), k4()]), "NOT SETTLED", /K2 not settled/, "K2 not settled");
  is(line([...nf, ...k2s, k2({ run: 3, moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }], final: null }), k4()]), "NOT MET", /K2 failed/, "K2 fail");
  is(line([...nf.slice(0, 2), noFall({ run: 3, ended: "the trial's time limit" }), ...k2s, k4()]), "NOT SETTLED", /K1 not settled: run 3: the trial's time limit; Michael decides/, "one K1 not settled for another reason");
  is(line([...nf.slice(0, 2), noFall({ run: 3, final: { ...noFall().final, complete: false } }), ...k2s, k4()]), "NOT SETTLED", /run 3: the last look was cut short/, "a look cut short");
  is(line([...k2s, k4()]), "NOT SETTLED", /K1 not settled: it never ran/, "K1 never ran");
  is(line([k1(), k1({ run: 2 }), ...k2s, k4()]), "NOT SETTLED", /fewer than 2 passing runs on 2 different stocks/, "two passes on one stock");
  is(line([...nf, noFall({ run: 4, notRun: "not run: x", raises: [], final: null, ended: "x" }), ...k2s, k4()]), "MET", /no price fall/, "a run that bought nothing does not matter");
  is(T.overall(whole([...nf, ...k2s, k4()]).slice(0, -1)), "NOT SETTLED", /the clean-ups not settled/, "a record problem");
  is(line([...nf, ...k2s, k4()], { crashed: "boom" }), "NOT SETTLED", /the clean-ups not settled/, "a crash");
  is(line([...nf, ...k2s, k4()], { finalFlat: false }), "NOT MET", /the clean-ups failed/, "not flat");
  is(line([...nf, ...k2s, k4(), k2({ trial: "K6", entry: { ok: false, refused: true, http: 422 }, raises: [], moves: [], final: null })]), "NOT MET", /K6/, "K6 fail");
  // The capped line never takes the allowance.
  assert.equal(line([...nf, ...k2s, k4()]).capped!.state, "NOT SETTLED");
  assert.equal(line([...nf, ...k2s, noPartial()]).capped!.state, "waits for a real partial fill");
});

test("the two result lines (Michael's decision 2): uncapped and capped", { timeout: 120_000 }, () => {
  const keys = [k1(), k1({ run: 2, symbol: "B" }), k2(), k2({ run: 2, symbol: "B" })];
  const line = (rows: any[], e: any = {}) => {
    const o = T.overall(whole(rows, e));
    return [o.uncapped!.state, o.capped!.state, o.uncapped!.text as string, o.capped!.text as string];
  };
  assert.deepEqual(line([...keys, k4()]).slice(0, 2), ["MET", "MET"]);
  assert.deepEqual(line([...keys, noPartial()]).slice(0, 2), ["MET", "waits for a real partial fill"]);
  assert.match(line([...keys, noPartial()])[2]!, /not settled, no partial fill seen: allowed by Michael's decision; not a pass/);
  assert.deepEqual(line([...keys, noPartial(), k4({ run: 2, k4: undefined, raises: [], notRun: "not run: the entry did not fill within 8 s", ended: "x" })]).slice(0, 2), ["MET", "waits for a real partial fill"], "a run that bought nothing does not matter");
  assert.deepEqual(line([...keys, noPartial(), k4({ run: 2 })]).slice(0, 2), ["MET", "MET"], "one that settled it");
  // not settled for another reason: Michael decides
  assert.deepEqual(line([...keys]).slice(0, 2), ["NOT SETTLED", "waits for a real partial fill"]);
  assert.match(line([...keys])[2]!, /K4 not settled: it never ran; Michael decides/);
  assert.match(line([...keys, k4({ k4: undefined, raises: [], notRun: T.NO_FIT })])[2]!, /no symbol fits/);
  assert.match(line([...keys, noPartial(), kk({ stopAfter: { id: "s1", status: "canceled", canceled_at: null } }, { run: 2 })])[2]!, /run 2: the raised stop's cancel time is missing; Michael decides/);
  assert.equal(line([...keys, noPartial({ ended: "the trial's time limit" })])[0], "NOT SETTLED");
  assert.equal(line([...keys.slice(1), k4()])[0], "NOT SETTLED", "K1 only on one stock");
  assert.equal(line([k1(), k1({ run: 2 }), ...keys.slice(2), k4()])[0], "NOT SETTLED", "the same stock twice");
  assert.equal(line([...keys.slice(1), k4()])[1], "NOT SETTLED");
  // fails
  assert.deepEqual(line([...keys, k4({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })], k4: undefined })]).slice(0, 2), ["NOT MET", "NOT MET"]);
  assert.deepEqual(line([...keys, k4(), k1({ run: 3, cleanup: { flat: true, sales: 1 } })]).slice(0, 2), ["NOT MET", "NOT MET"], "one fail beside two passes");
  assert.deepEqual(line([...keys, k4(), { ...k2({ run: 3 }), final: null, cleanup: { flat: false } }]).slice(0, 2), ["NOT MET", "NOT MET"], "a clean-up not flat");
  assert.deepEqual(line([...keys, k4()], { finalFlat: false }).slice(0, 2), ["NOT MET", "NOT MET"], "the last look not flat");
  assert.deepEqual(line([...keys, k4()], { notFlatSeen: "1 AAA" }).slice(0, 2), ["NOT MET", "NOT MET"]);
  assert.deepEqual(line([...keys, k4(), k2({ run: 3, surprise: "someone else's shares", final: null })]).slice(0, 2), ["NOT MET", "NOT MET"], "a surprise");
  // K4 with the exits dropped and the move refused, or never sent: a FAIL that a later passing run does not undo.
  const bare = { ...noPartial().k4, fills: [], tpAfter: { status: "canceled", filled_qty: "0" }, stopAfter: { id: "s1", status: "canceled", canceled_at: at(0) } };
  for (const moves of [[], [{ ok: false, refused: true, oldAfter: { status: "new" } }]]) assert.deepEqual(line([...keys, noPartial({ k4: bare, moves }), k4({ run: 2 }), k4({ run: 3 })]).slice(0, 2), ["NOT MET", "NOT MET"], JSON.stringify(moves));
  // K6 beside it: only a fail counts.
  const k6bad = k2({ trial: "K6", entry: { ok: false, refused: true, http: 422 }, raises: [], moves: [], final: null });
  const k6 = line([...keys, k4(), k6bad]);
  assert.deepEqual(k6.slice(0, 2), ["NOT MET", "MET"]);
  assert.match(k6[2]!, /20 percent take-profit \(K6\) failed: uncapped entries or their moves did not work; pending Michael/);
  assert.equal(line([...keys, k4(), k2({ trial: "K6", entry: { ok: true }, final: null })])[0], "MET");
  assert.ok(T.criteriaLines(whole([...keys, k4()])).some((x) => /^UNCAPPED TEST STEPS: MET .*The 20 percent take-profit \(K6\), which uncapped needs: not settled\./.test(x)));
});

test("a broken record is never a pass: a crash, a missing end, a lost row, a second half", { timeout: 120_000 }, () => {
  const good = [k1(), k1({ run: 2, symbol: "B" }), k2(), k2({ run: 2, symbol: "B" }), k4()];
  const st = (rows: any[], p: string[] = []) => T.overall(rows, p);
  assert.equal(st(whole(good)).cleanups!.verdict, "pass");
  for (const [what, o] of Object.entries({
    "no end row": st(whole(good).slice(0, -1)),
    "a begin without its result": st([...whole(good), begin({ trial: "K6", run: 1, symbol: "A" })]),
    crashed: st(whole(good, { crashed: "boom" })),
    "a row that could not be written": st(whole(good, { recordFailed: true })),
    "a check between trials unread": st(whole(good, { guardUnread: true })),
    "last look unread": st(whole(good, { finalFlat: null })),
    "a half-written line": st(whole(good), ["line 3 of the file is half written"]),
  })) {
    assert.equal(o.cleanups!.verdict, "not settled", what);
    assert.equal(o.uncapped!.state, "NOT SETTLED", what);
    assert.equal(o.capped!.state, "NOT SETTLED", what);
  }
  assert.equal(T.overall([]).uncapped!.state, "NOT SETTLED");
  assert.equal(T.overall([end()]).cleanups!.verdict, "not settled", "nothing ran");
});

test("a trial cut short still fails when every stop read ended, with nothing sold, before the clean-up cancelled anything", { timeout: 120_000 }, () => {
  const o = (id: string, status: string, x: any = {}) => ({ id, status, filled_qty: "0", replaced_by: null, ...x });
  const chain = [o("s0", "replaced", { replaced_by: "s1" }), o("s1", "canceled")];
  const b = (x: any = {}) => ({ stops: chain, tps: [o("t0", "canceled")], cancelsSent: 0, ...x });
  const cut: Array<[string, (x: any) => any]> = [["K1", (x) => k1({ final: null, ...x })], ["K2", (x) => k2({ final: null, ...x })], ["K4", (x) => k4({ k4: undefined, ...x })], ["K6", (x) => k2({ trial: "K6", entry: { ok: true }, final: null, ...x })], ["K9", (x) => k2({ trial: "K9", pair: { ok: true }, final: null, ...x })]];
  for (const [kind, mk] of cut) {
    assert.equal(v(mk({ ended: "the trial's time limit" })), "not settled", kind);
    assert.equal(v(mk({ ended: "the trial's time limit", beforeCleanup: b() })), "fail", kind);
    assert.equal(v(mk({ ended: "x", beforeCleanup: b({ tps: [o("t0", "new")] }) })), "fail", `${kind}: only the stop dropped`);
    assert.equal(v(mk({ ended: "x", beforeCleanup: b({ stops: [o("s0", "replaced", { replaced_by: "s1" }), o("s1", "rejected")] }) })), "fail", `${kind}: replaced, then its replacement rejected: no stop is left`);
    assert.equal(v(mk({ ended: "x", beforeCleanup: b({ stops: [...chain.slice(0, 1), o("s1", "replaced"), o("s2", "canceled")] }) })), "fail", `${kind}: a link not shown on an older one`);
    for (const [what, x] of Object.entries({
      "a cancel of ours was sent": b({ cancelsSent: 1 }),
      "the take-profit sold": b({ tps: [o("t0", "replaced", { replaced_by: "t1" }), o("t1", "filled", { filled_qty: "1" })] }),
      "an earlier take-profit sold": b({ tps: [o("t0", "filled", { filled_qty: "1" }), o("t1", "rejected")] }),
      "the stop sold": b({ stops: [o("s1", "filled", { filled_qty: "1" })] }),
      "the stop waits": b({ stops: [o("s1", "held")] }),
      "the stop is selling": b({ stops: [o("s1", "new")] }),
      "overtaken: the newest rejected, the one before it selling": b({ stops: [chain[0], o("s1", "new"), o("s2", "rejected")] }),
      "overtaken: the newest rejected, the one before it sold": b({ stops: [chain[0], o("s1", "filled", { filled_qty: "1" }), o("s2", "rejected")] }),
      "a stop pending": b({ stops: [chain[0], o("s1", "pending_cancel")] }),
      "a stop unread": b({ stops: [chain[0], null, o("s2", "canceled")] }),
      "replaced by a stop this trial does not know": b({ stops: [o("s0", "replaced", { replaced_by: "zz" }), o("s1", "canceled")] }),
      "the newest reads replaced, an older one ended": b({ stops: [o("s0", "canceled"), o("s1", "replaced")] }),
      "the newest reads replaced": b({ stops: [chain[0], o("s1", "replaced")] }),
      "only replaced ones": b({ stops: [chain[0]] }),
      "take-profit unread": b({ tps: [null] }),
    }))
      assert.equal(v(mk({ ended: "x", beforeCleanup: x })), "not settled", `${kind}: ${what}`);
  }
  assert.equal(T.overall([k4({ k4: undefined, ended: "x", beforeCleanup: b() }), k4({ run: 2 })]).K4!.verdict, "fail", "a later pass does not undo it");
  // Every ordinary run carries the record without harm.
  assert.equal(v(k1({ beforeCleanup: b({ stops: [chain[0], o("s1", "filled", { filled_qty: "1" })] }) })), "pass");
  assert.equal(v(k2({ beforeCleanup: b({ tps: [o("t1", "filled", { filled_qty: "1" })] }) })), "pass");
});

test("a refused raise: a fail only when the stop was then read waiting, its take-profit live; a triggered, ended or unread one settles nothing here", { timeout: 120_000 }, () => {
  const no = (o: any) => raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, ...o });
  for (const mk of [(x: any) => k1({ raises: [x], final: null }), (x: any) => k2({ raises: [x], moves: [], final: null }), (x: any) => k4({ raises: [x], k4: undefined })]) {
    assert.equal(v(mk(no({}))), "fail");
    assert.equal(v(mk(no({ oldAfter: { status: "accepted" } }))), "fail");
    for (const o of [{ oldAfter: null }, { oldAfter: { status: "new" } }, { oldAfter: { status: "filled", filled_qty: "1" } }, { oldAfter: { status: "held", filled_qty: "1" } }, { oldAfter: { status: "pending_cancel" } }, { tpAtRefusal: null }, { tpAtRefusal: { status: "canceled" } }, { tpAtRefusal: { status: "pending_cancel" } }]) assert.equal(v(mk(no(o))), "not settled", JSON.stringify(o));
  }
  assert.equal(v(k1({ raises: [raise(), no({ nearPrice: false })], final: null })), "fail");
  assert.equal(v(k1({ raises: [raise(), no({ nearPrice: false, tpAtRefusal: { status: "canceled" } })], final: null })), "not settled", "it had triggered");
  const k8 = (x: any) => ({ ...k1({ trial: "K8", entry: { ok: true } }), raises: [x] });
  assert.equal(v(k8(no({ oldAfter: { status: "new" }, tpAtRefusal: null }))), "fail", "a stop-only stop can wait at new");
  assert.equal(v(k8(no({ oldAfter: { status: "filled", filled_qty: "1" }, tpAtRefusal: null }))), "not settled");
  assert.equal(T.judgeK8Trigger({ ...k8(raise()), raises: [raise(), no({ nearPrice: false, oldAfter: { status: "new" }, tpAtRefusal: null })], final: null }), "not settled", "or have triggered");
});

test("a refused move: a fail, unless its take-profit had already been ended by its stop's trigger or had sold", { timeout: 120_000 }, () => {
  const m = (oldAfter: any) => k2({ moves: [{ ok: false, refused: true, oldAfter }], final: null });
  assert.equal(v(m({ status: "new" })), "fail");
  for (const unread of [null, undefined]) assert.equal(v(m(unread)), "not settled", "its take-profit could not be read afterwards");
  for (const st of ["canceled", "pending_cancel", "filled", "partially_filled"]) assert.equal(v(m({ status: st })), "not settled", st);
  // The take-profit cancelled, its stop still held: not settled until 11 s after that cancel, then a fail.
  const held = (ms: number, st = "held") => k2({ moves: [], final: { ...k2().final, at: at(ms), stopReadAt: at(ms), tp: { id: "t0", status: "canceled", filled_qty: "0", canceled_at: at(0) }, stop: { id: "s1", status: st, filled_qty: "0" }, held: 1 } });
  assert.equal(v(held(10_990)), "not settled");
  assert.equal(v(held(11_000)), "fail");
  assert.equal(v({ ...held(20_000), final: { ...held(20_000).final, stopReadAt: at(10_990) } }), "not settled", "by the stop's own read time");
  assert.equal(v(held(60_000, "accepted")), "not settled", "accepted is not held: the same in K4");
});

test("the order of the reads: a live order counts against a sale only when read more than 1 s after Alpaca's time of that sale (K1, K2, K6, K9)", { timeout: 120_000 }, () => {
  for (const trial of ["K2", "K6", "K9"]) {
    const r = (ms: number, st = "held") => k2({ trial, entry: { ok: true }, pair: { ok: true }, final: { ...k2().final, stopReadAt: at(ms), stop: { id: "s1", status: st } } });
    assert.equal(v(r(9_900)), "not settled", `${trial}: read before the sale`);
    assert.equal(v(r(11_000)), "not settled", `${trial}: inside the slack`);
    assert.equal(v(r(11_001)), "fail", `${trial}: still waiting 1 s after`);
    assert.equal(v(k2({ trial, entry: { ok: true }, pair: { ok: true }, final: { ...k2().final, stopReadAt: undefined, stop: { id: "s1", status: "held" } } })), "not settled", trial);
  }
  const one = (ms: number) => k1({ final: { ...k1().final, tpReadAt: at(ms), tp: { id: "t0", status: "new" } } });
  assert.equal(v(one(19_900)), "not settled");
  assert.equal(v(one(21_000)), "not settled");
  assert.equal(v(one(21_001)), "fail");
});

test("the price in K1's watch: a trade only from after the raise's answer, else a fresh narrow quote's bid, else none", { timeout: 120_000 }, () => {
  const now = Date.parse("2026-12-01T16:40:20Z");
  const ans = now - 5_000;
  const t = (ago: number) => new Date(now - ago).toISOString();
  const snap = (trade: any, quote: any) => ({ latestTrade: trade, latestQuote: quote });
  const q = (bp: number, ap: number, ago = 1_000) => ({ bp, ap, t: t(ago) });
  assert.deepEqual(T.watchPrice(snap({ p: 50, t: t(2_000) }, q(49.9, 49.91)), now, ans), { price: 50, from: "trade", at: t(2_000) }, "both fresh: the trade");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(50.1, 50.11)), now, ans)!.price, 50.1, "a trade from before the raise is not a price after it: the bid (a rising price)");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(4_100) }, q(50.1, 50.11)), now, ans)!.from, "bid", "within the 1 s margin of the answer");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(3_990) }, q(50.1, 50.11)), now, ans)!.from, "trade");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(50.1, 50.11, 11_000)), now, ans), null, "no fresh quote either");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(48, 52)), now, ans), null, "a wide quote is no price");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(49.4, 49.41, 5_500)), now, ans), null, "a quote from before the raise is not a price after it");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(49.4, 49.41, 4_500)), now, ans), null, "inside the margin");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(50.1, 50.11, 5_500)), now, ans, t(5_500))!.price, 50.1, "but the very quote the raise was priced from still stands");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(6_000) }, q(50.1, 50.11, 5_500)), now, ans, t(5_600)), null, "another quote than that one");
  assert.equal(T.watchPrice(snap({ p: 49.5, t: t(12_000) }, q(50.1, 50.11, 11_000)), now, now - 10_500, t(11_000)), null, "that quote over 10 s old");
  assert.equal(T.watchPrice(snap({ p: 50, t: t(11_000) }, q(0, 0)), now, now - 60_000), null);
  assert.equal(T.watchPrice(undefined, now, ans), null);
});

test("the next trial: K7 and K9 give way to a K1 or K2 not settled, also when a reserved K1 no longer fits; the must-run trials come first", { timeout: 120_000 }, () => {
  const k7 = { kind: "K7" };
  const third = { kind: "K1", reserve: true };
  const open = [noFall(), k2()];
  assert.equal(T.chooseTrial([k7, { kind: "K9" }], open, {}, 200_000).kind, "K1");
  assert.equal(T.chooseTrial([third, k7], open, {}, 200_000).slot, third, "the reserved K1 itself first");
  assert.equal(T.chooseTrial([third, k7], open, {}, 70_000).kind, "K2", "the reserved K1 no longer fits: a K2 not settled before K7");
  assert.equal(T.chooseTrial([k7], [k1(), k1({ run: 2, symbol: "B" }), k2(), k2({ run: 2, symbol: "B" })], {}, 200_000).slot, k7, "nothing to repeat");
  const k8 = { kind: "K8", guaranteed: true };
  assert.equal(T.chooseTrial([k7, k8], open, {}, 70_000).slot, k8);
  assert.equal(T.chooseTrial([k7, k8], open, {}, 200_000).slot, k7, "no repeat while a must-run trial is still to come");
  assert.equal(T.chooseTrial([k8], open, {}, 10_000).kind, null);
});

test("K5, K7, K8 and the K8 trigger", { timeout: 120_000 }, () => {
  // K5
  const five = (r: any[]) => T.overall(r).K5!.verdict;
  assert.equal(five([k1(), k2()]), "pass");
  assert.equal(five([k1()]), "not settled", "two are needed");
  assert.equal(five([k1(), k2({ raises: [raise({ clientIdGot: "other" })] })]), "fail");
  assert.equal(five([k1(), k2({ raises: [raise({ lookup: { found: false, id: null } })] })]), "fail");
  assert.equal(five([k1(), k2({ raises: [raise({ lookup: { found: true, id: "zz" } })] })]), "fail");
  assert.equal(five([k1(), k2({ raises: [raise({ clientIdGot: null })] })]), "not settled", "no client id in the answer: not seen");
  assert.equal(five([k1(), k2({ raises: [raise({ lookup: undefined })] })]), "not settled");
  // K7
  const k7 = (o: any) => ({ event: "trial", trial: "K7", run: 1, symbol: "A", qty: 1, ended: "complete", cleanup: { flat: true, sales: 1 }, k7: { raise: { unclear: false }, cancel: { ok: true, unclear: false }, liveStops: 0, settled: true, soldMeanwhile: false, winner: "cancel", ...o } });
  assert.equal(v(k7({})), "pass");
  assert.equal(v(k7({ liveStops: 1 })), "fail");
  assert.equal(v(k7({ cancel: { ok: false, refused: true }, liveStops: 1 })), "pass");
  assert.equal(v(k7({ cancel: { ok: false, refused: true }, liveStops: 0 })), "fail");
  assert.equal(v(k7({ cancel: { ok: false, refused: true }, liveStops: 2 })), "fail");
  for (const x of [{ cancel: { ok: false, unclear: true } }, { raise: { unclear: true } }, { liveStops: null }, { settled: false }, { soldMeanwhile: true }, { liveStops: 1, settled: false }, { liveStops: 1, soldMeanwhile: true }]) assert.equal(v(k7(x)), "not settled", JSON.stringify(x));
  assert.ok(T.criteriaLines([k7({})]).some((x) => /the cancel won: no stop was left/.test(x)));
  assert.ok(T.criteriaLines([k7({ winner: "raise" })]).some((x) => /the raise won: the raised stop stayed in force/.test(x)));
  // K8
  const k8 = (o: any = {}): any => ({ ...k1({ trial: "K8", entry: { ok: true } }), ...o });
  const eight = (r: any[]) => T.overall(r).K8!.verdict;
  assert.equal(v(k8()), "pass");
  assert.equal(v(k8({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })] })), "fail");
  assert.equal(v(k8({ raises: [raise({ replaces: "zz" })] })), "fail");
  assert.equal(v(k8({ raises: [raise({ seenInForce: false, newAtEnd: { status: "rejected" } })] })), "fail");
  assert.equal(v(k8({ raises: [raise({ seenInForce: false })] })), "not settled");
  assert.equal(v(k8({ raises: [raise({ oldAfter: null })] })), "not settled");
  assert.equal(v(k8({ entry: { ok: false, refused: true, http: 422 }, raises: [] })), "fail");
  assert.equal(v(k8({ final: null, raises: [raise({ seenInForce: false, newAtEnd: { status: "canceled" }, oldAfter: { status: "canceled", replaced_by: null } })] })), "fail", "both stops ended with nothing sold: a broken link");
  assert.equal(eight([k8()]), "not settled");
  assert.equal(eight([k8(), k8()]), "not settled");
  assert.equal(eight([k8(), k8(), k8()]), "pass", "three are needed");
  assert.equal(eight([k8(), k8(), k8(), k8({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })] })]), "fail");
  const tr = T.judgeK8Trigger;
  assert.equal(tr(k8()), "pass");
  assert.equal(tr(k8({ raises: [raise(), second, late({})] })), "fail", "a later raise accepted, then rejected without ever being in force");
  assert.equal(tr(k8({ raises: [raise(), second, late({ oldAfter: { status: "new" } })] })), "not settled", "on a stop-only entry new can be waiting or triggered");
  assert.equal(tr(k8({ raises: [raise(), second, late({ oldAfter: null })] })), "not settled");
  assert.equal(tr(k8({ raises: [raise()] })), "not settled");
  assert.equal(tr(k8({ final: { ...k1().final, stop: { ...k1().final.stop, id: "s0" } } })), "not settled", "a stop no raise gave");
  assert.equal(tr(k8({ final: { ...k1().final, openLeft: 1, openConfirmed: 1 } })), "fail", "something left open");
  assert.equal(tr(k8({ cleanup: { flat: true, sales: 1 } })), "fail");
  assert.equal(tr(k8({ raises: [raise(), raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: false })], final: null })), "fail");
  assert.equal(tr(k8({ final: { ...k1().final, complete: false } })), "not settled");
});

test("the printed causes agree with the recorded facts: refusals, missing looks, what sold, what was read", { timeout: 120_000 }, () => {
  const says = (r: any) => T.criteriaLines(whole([{ entry: { ok: true }, ...r }])).find((x) => /^ {3}A, run 1/.test(x)) ?? "";
  const no = (o: any = {}) => raise({ ok: false, refused: true, unclear: false, oldAfter: { status: "filled", filled_qty: "1" }, tpAtRefusal: { status: "canceled" }, ...o });
  const unclear = raise({ ok: false, refused: false, unclear: true });
  const REFUSED = /Alpaca refused the raise, but its stop had already triggered, ended or sold \(or could not be read\)/;
  const REFUSED_MOVE = /Alpaca refused the move, but its take-profit had already been cancelled or sold \(or could not be read\)/;
  const check = (what: string, r: any, yes: RegExp[], not: RegExp[] = []) => {
    const l = says(r);
    for (const x of yes) assert.match(l, x, what);
    for (const x of [/no clear answer/, /cut short/, /refused/, ...not]) if (!yes.some((y) => y.source === x.source) && !yes.some((y) => x.test(y.source.replace(/\\/g, "")))) assert.ok(!x.test(l), `${what}: ${x} in ${l}`);
    const said = (/\((.*)\)/.exec(l)?.[1] ?? "").split("; ");
    assert.equal(new Set(said).size, said.length, `${what}: each cause once in ${l}`);
  };
  // A refused first raise whose stop had sold, in each kind.
  check("K1 refused", k1({ raises: [no()], final: null }), [REFUSED, /no last look was taken/]);
  check("K2 refused", k2({ raises: [no()], moves: [], final: null }), [REFUSED, /no last look was taken/], [/no move was sent/]);
  check("K6 refused", k2({ trial: "K6", raises: [no()], moves: [], final: null }), [REFUSED, /no last look was taken/]);
  check("K9 refused", k2({ trial: "K9", pair: { ok: true }, raises: [no()], moves: [], final: null }), [REFUSED]);
  check("K4 refused", k4({ raises: [no()], k4: undefined, moves: [] }), [REFUSED, /the trial ended before its take-profit step/]);
  check("K8 refused, it sold", { ...k1({ trial: "K8" }), raises: [no({ tpAtRefusal: null })], final: null }, [REFUSED]);
  check("K1 refused, unread", k1({ raises: [no({ oldAfter: null })], final: null }), [REFUSED]);
  // A true refusal is a fail and says so.
  const plain = no({ oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } });
  check("K1 refused, waiting", k1({ raises: [plain], final: null }), [/fail \(Alpaca refused the first raise/], [/but its stop/]);
  check("K2 refused, waiting", k2({ raises: [plain], moves: [], final: null }), [/fail \(Alpaca refused the raise;/], [/but its stop/]);
  // Both exits dropped before the raise: the fail's own words come first.
  const dropped = { stops: [{ id: "s0", status: "canceled", filled_qty: "0", replaced_by: null }], tps: [{ id: "t0", status: "canceled", filled_qty: "0", replaced_by: null }], cancelsSent: 0 };
  for (const [kind, r] of [["K1", k1({ raises: [no({ oldAfter: { status: "canceled", filled_qty: "0" } })], final: null, beforeCleanup: dropped })], ["K2", k2({ raises: [no({ oldAfter: { status: "canceled", filled_qty: "0" } })], moves: [], final: null, beforeCleanup: dropped })]] as const)
    check(`${kind} dropped`, r, [/A, run 1: fail \(Alpaca had ended the stop with nothing sold, before the clean-up; Alpaca refused the raise, but its stop/]);
  // Unclear, and not sent.
  check("K1 unclear", k1({ raises: [unclear], final: null, ended: "a raise's answer was unclear" }), [/the raise got no clear answer/, /it ended early: a raise's answer was unclear/]);
  check("K2 unclear", k2({ raises: [unclear], moves: [], final: null, ended: "x" }), [/the raise got no clear answer/]);
  check("K2, no raise", k2({ raises: [], moves: [], final: null, ended: "no fresh price" }), [/no raise was sent/, /it ended early: no fresh price/]);
  check("K1, no raise", k1({ raises: [], final: null, ended: "x" }), [/no raise was sent/], [/no second raise/]);
  check("K1, a time limit", k1({ final: null, ended: "the trial's time limit" }), [/no last look was taken/, /it ended early: the trial's time limit/]);
  check("K1, a look cut short", k1({ final: { ...k1().final, complete: false }, ended: "x" }), [/the last look was cut short/], [/no last look/]);
  // The second raise.
  check("K1, one raise", f1({}, { raises: [raise()] }), [/no second raise was sent/]);
  check("K1, second refused near the price", f1({ stop: { id: "s1", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" } }, { raises: [raise(), no({ nearPrice: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })] }), [/Alpaca refused the second raise close to the price \(that can be the price itself\)/]);
  check("K1, second refused, triggered", f1({ stop: { id: "s1", status: "filled", filled_qty: "1" } }, { raises: [raise(), no({ nearPrice: true })] }), [/Alpaca refused the second raise, but its stop had already triggered, ended or sold/]);
  check("K1, third refused near the price", f1({ stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" } }, { raises: [raise(), second, no({ nearPrice: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })] }), [/Alpaca refused a later raise close to the price/]);
  check("K1, second unclear", k1({ raises: [raise(), unclear], final: null, ended: "x" }), [/the second raise got no clear answer/]);
  check("K1, second overtaken", k1({ raises: [raise(), raise({ oldId: "s1", newId: "s2", replaces: "s1", oldAfter: { status: "filled" }, newAtEnd: { status: "rejected" } })] }), [/the second raise was overtaken by the sale of the stop before it/]);
  // What sold, what was read.
  check("K1, the take-profit sold", f1({ tp: { id: "t0", status: "filled", filled_qty: "1" }, stop: { id: "s2", status: "canceled", filled_qty: "0" }, held: 0 }), [/the take-profit sold instead/]);
  check("K1, still selling", f1({ stop: { id: "s2", status: "new", filled_qty: "0" }, held: 1 }), [/the stop had triggered and was still selling/]);
  check("K1, slow", f1({ stop: { ...k1().final.stop, filled_at: at(30_000) } }, { watch: [] }), [/the sale came more than 5 s from the take-profit's cancel/]);
  check("K1, held read", k1({ final: { ...k1().final, tp: { status: "canceled", canceled_at: at(15_500) } } }), [/a read still showed the stop held more than 1 s after the take-profit's cancel/]);
  check("K1, no times", tp1({ canceled_at: null }), [/the take-profit's cancel time or the sale's time is missing/]);
  check("K1, no raise time", f1({ stop: { ...k1().final.stop, created_at: null } }), [/the time the raise took effect is missing, or its two records differ/]);
  check("K1, live too early", f1({ tpReadAt: at(20_500), tp: { id: "t0", status: "new" } }), [/the take-profit still read live, but not more than 1 s after the sale/]);
  check("K1, pending", tp1({ status: "pending_cancel" }), [/the take-profit still read pending_cancel/]);
  check("K1, take-profit ended after the raise, triggered", f1({ stop: { id: "s2", status: "new", filled_qty: "0" }, held: 1 }, { raises: [raise({ tpAfter: { status: "canceled" } }), second] }), [/the take-profit had ended after the raise, with its stop triggered or still settling/]);
  check("K1, ours", k1({ cancelsSentBeforeFinal: 1 }), [/a cancel of the tool's own had been sent/]);
  check("K1, ours, unsold", f1({ stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "canceled", filled_qty: "0", canceled_at: null }, held: 1 }, { cancelsSentBeforeFinal: 1 }), [/a cancel of the tool's own had been sent/]);
  check("K2, a move refused, cancelled", k2({ moves: [{ ok: false, refused: true, oldAfter: { status: "canceled" } }], final: { ...k2().final, tp: { id: "t0", status: "canceled", filled_qty: "0", canceled_at: at(1) }, stop: { id: "s1", status: "filled", filled_qty: "1" } } }), [REFUSED_MOVE]);
  check("K2, a move refused, live", k2({ moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }], final: null }), [/fail \(Alpaca refused the move/], [/but its take-profit/]);
  check("K2, a move unclear", k2({ moves: [{ ok: false, refused: false, unclear: true }], final: null, ended: "x" }), [/the move got no clear answer/]);
  check("K2, no price", k2({ moves: [], noMove: "no fresh price", ended: "no fresh price", final: { ...k2().final, tp: { id: "t0", status: "new", filled_qty: "0" }, stop: { id: "s1", status: "held" }, held: 1 } }), [/no move was sent \(no fresh price\)/]);
  check("K2, not filled", f2({ tp: { id: "t1", status: "new", filled_qty: "0" }, stop: { id: "s1", status: "held" }, held: 1 }), [/the moved take-profit was not seen to sell/]);
  check("K2, stop sold instead", f2({ tp: { id: "t1", status: "canceled", filled_qty: "0", canceled_at: at(0) }, stop: { id: "s1", status: "filled", filled_qty: "1" } }), [/the raised stop sold instead/]);
  check("K2, read too early", f2({ stopReadAt: at(9_900), stop: { id: "s1", status: "held" } }), [/the raised stop still read waiting, but not more than 1 s after the sale/]);
  check("K2, pending", st2({ status: "pending_cancel" }), [/the raised stop still read pending_cancel/]);
  check("K2, no time", st2({ canceled_at: null }), [/the raised stop's cancel time or the sale's time is missing/]);
  check("K2, stale list", f2({ openLeft: 1, openConfirmed: 0 }), [/an empty order list and position were not both seen/]);
  check("K2, first raise overtaken", k2({ raises: [raise({ seenInForce: false, newAtEnd: { status: "rejected" }, oldAfter: { status: "new" } })], moves: [], final: null, ended: "x" }), [/the raise was accepted, then ended; the stop before it had sold, or may have been selling, or could not be read/]);
  check("K9, 403", k2({ trial: "K9", pair: { ok: false, refused: true, http: 403 }, raises: [], moves: [], final: null, ended: "the pair was refused" }), [/Alpaca refused the exit pair right after the buy/]);
  check("K6, 403", k2({ trial: "K6", entry: { ok: false, refused: true, http: 403 }, raises: [], moves: [], final: null, ended: "x" }), [/Alpaca refused the entry \(HTTP 403\)/]);
  check("K4, move refused", k4({ moves: [{ ok: false, refused: true, oldAfter: { status: "new" } }], k4: { ...noPartial().k4, fills: [], tpAfter: { status: "new", filled_qty: "0" }, stopAfter: { id: "s1", status: "held" } } }), [/Alpaca refused the take-profit's move/]);
  check("K4, move refused, cancelled", k4({ moves: [{ ok: false, refused: true, oldAfter: { status: "canceled" } }], k4: { ...noPartial().k4, fills: [], tpAfter: { status: "new", filled_qty: "0" }, stopAfter: { id: "s1", status: "held" } } }), [REFUSED_MOVE]);
  check("K4, move unclear", k4({ moves: [{ ok: false, refused: false, unclear: true }], k4: { ...noPartial().k4, fills: [], tpAfter: { status: "new", filled_qty: "0" }, stopAfter: { id: "s1", status: "held" } } }), [/the take-profit's move got no clear answer/]);
  check("K7", { ...k1({ trial: "K7" }), k7: { raise: {}, cancel: { unclear: true }, liveStops: 0, settled: true } }, [/the cancel got no clear answer/]);
  check("K7 sold", { ...k1({ trial: "K7" }), k7: { raise: {}, cancel: { ok: true }, liveStops: 0, settled: true, soldMeanwhile: true } }, [/shares sold while it ran/]);
  check("K7 settling", { ...k1({ trial: "K7" }), k7: { raise: {}, cancel: { ok: true }, liveStops: 1, settled: false } }, [/the stops were still settling, or not read, at the last look/]);
  check("K7 none", { ...k1({ trial: "K7" }), k7: undefined }, [/the trial ended before its raise and cancel were sent/]);
  // Every other cause, one line each.
  const held = { stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" }, held: 1 };
  const heldK2 = { stop: { id: "s1", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" }, held: 1 };
  check("K1, the old one unread", k1({ raises: [raise({ oldAfter: null }), second] }), [/the old stop order was not read replaced by the new one/]);
  check("K1, not seen in force", k1({ raises: [raise({ seenInForce: false, newAtEnd: { status: "replaced" } }), second] }), [/not settled \(the raised stop was not seen in force/]);
  check("K1, a later raise ended", k1({ raises: [raise(), raise({ oldId: "s1", newId: "s2", replaces: "s1", seenInForce: false, newAtEnd: { status: "rejected" }, oldAfter: { status: "new", replaced_by: null } })] }), [/a later raise was accepted, then ended; the stop before it may have been selling, or could not be read/]);
  check("K1, the take-profit unread", k1({ raises: [raise({ tpAfter: null }), second] }), [/the take-profit was not read after the raise/]);
  check("K1, the take-profit pending", k1({ raises: [raise({ tpAfter: { status: "pending_cancel" } }), second] }), [/the take-profit read pending_cancel after the raise/]);
  check("K1, sold before any raise", f1({ stop: { id: "s0", status: "filled", filled_qty: "1", filled_at: at(1) }, held: 0 }, { raises: [no()] }), [REFUSED, /the stop from before any raise sold/]);
  check("K1, another stop sold", f1({ stop: { id: "s0", status: "filled", filled_qty: "1", filled_at: at(1) }, held: 0 }), [/a stop no raise gave sold, or only a part/]);
  check("K1, unsold", f1(held), [/the raised stop was not seen to sell/]);
  check("K1, no take-profit read at the end", f1({ tp: null }), [/the take-profit was not read at the end/]);
  check("K2, ours", k2({ cancelsSentBeforeFinal: 1 }), [/not settled \(a cancel of the tool's own had been sent/]);
  check("K2, no stop read at the end", f2({ stop: null }), [/the raised stop was not read at the end/]);
  check("K9, not linked", k2({ trial: "K9", pair: { ok: true }, final: { ...k2().final, stop: { id: "zz", status: "held", filled_qty: "0" }, stopFromRaise: false } }), [/the stop read at the end was not linked to the raise/], [/still read waiting/]);
  check("K2, no move", k2({ moves: [], final: { ...k2().final, ...heldK2 } }), [/not settled \(no move was sent\)/]);
  check("K2, sold unmoved", k2({ moves: [], noMove: "x", final: { ...k2().final, tp: { id: "t0", status: "filled", filled_qty: "1", filled_at: at(1) } } }), [/the take-profit sold without a move/]);
  check("K2, selling", f2({ stop: { id: "s1", status: "new", filled_qty: "0" }, tp: { id: "t1", status: "canceled", filled_qty: "0", canceled_at: at(1) }, held: 1 }), [/the take-profit's stop had triggered and was still selling/]);
  check("K6, no entry", k2({ trial: "K6", entry: null }), [/no entry was sent/]);
  check("K6, unclear entry", k2({ trial: "K6", entry: { ok: false, refused: false } }), [/the entry got no clear answer/]);
  check("K9, no pair", k2({ trial: "K9", pair: undefined, final: { ...k2().final, stopFromRaise: true } }), [/no exit pair was sent/]);
  check("K9, unclear pair", k2({ trial: "K9", pair: { ok: false, refused: false }, final: { ...k2().final, stopFromRaise: true } }), [/the exit pair got no clear answer/]);
  check("K7, unclear raise", { ...k1({ trial: "K7" }), k7: { raise: { unclear: true }, cancel: { ok: true }, liveStops: 0, settled: true } }, [/the raise got no clear answer/]);
  check("K1, third refused, plain", f1(held, { raises: [raise(), second, no({ oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })] }), [/Alpaca refused a later raise/], [/but its stop/, /close to the price/]);
  check("K1, second refused near the price, its take-profit cancelled", f1(held, { raises: [raise(), no({ nearPrice: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "canceled" } })] }), [/Alpaca refused the second raise, but its stop had already triggered/], [/close to the price/]);
  // k1Why's own words.
  assert.equal(T.k1Why(k1({ final: { ...k1().final, complete: false } })), "the last look was cut short");
  assert.equal(T.k1Why(k1({ raises: [raise(), second], final: null })), "no last look was taken");
  assert.match(T.k1Why(k1({ raises: [no()], final: null })), REFUSED);
  assert.equal(T.k1Why(k1({ raises: [plain], final: null })), "Alpaca refused the first raise");
});

test("the summary is in words: step names, what not settled means, no raw rows", { timeout: 120_000 }, () => {
  const lines = T.criteriaLines(whole([k1(), k1({ run: 2, symbol: "B", raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })], final: null, ended: "complete" }), k2(), noPartial(), { event: "trial", trial: "K9", run: 1, symbol: null, notRun: "not run: no symbol with a fresh price", ended: "not run: no symbol with a fresh price", cleanup: { flat: true, sales: 0 } }]));
  const all = lines.join("\n");
  assert.match(lines[0]!, /"not settled" means the trial did not see enough to say yes or no; it is never a pass/);
  for (const n of Object.values(T.STEP_NAMES)) assert.ok(all.includes(n), n);
  assert.match(all, /B, run 2: fail \(Alpaca refused the first raise/);
  assert.match(all, /no stock, run 1: not settled \(not run: no symbol with a fresh price\)/);
  assert.ok(!/[{}]|idsLinked|InForce|raisedStop|[a-z]Accepted/.test(all), all);
  assert.match(all, /After a raise: no raise was watched\./);
});
