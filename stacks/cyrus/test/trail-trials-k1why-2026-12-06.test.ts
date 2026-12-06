// The owed test (PROJECT_STATE.md, Open Issues: "the `k1Why` test, owed before the next change to the trial tool"): every branch of `k1Why` in
// tools/trail-trials-judge.mjs gives its own exact words, the fallback "a raise did not take effect" included. Group 1's round 7 mutation in
// `k1Why` is not named in the log, so each line is pinned by an exact string here. No network. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "../tools/trail-trials-core.mjs";
import { at, noFall, raise } from "./trail-trials-rows.ts";

const r2 = noFall().raises[1];
const f = (x: any, o: any = {}) => noFall({ final: { ...noFall().final, ...x }, ...o });
const st = (x: any) => f({ stop: { ...noFall().final.stop, ...x } });
const w = (x: any) => noFall({ watch: [{ ...noFall().watch[0], ...x }] });
const oneStop = { ...noFall().final, stop: { id: "s1", status: "held", filled_qty: "0" } };

test("k1Why: the line on raises that did not all take effect gives its exact cause, and the fallback when no cause is known", { timeout: 60_000 }, () => {
  const cases: Array<[string, any, string]> = [
    ["no raise at all", noFall({ raises: [], final: oneStop }), "no raise was sent"],
    ["the first raise got no clear answer", noFall({ raises: [raise({ ok: false, refused: false, unclear: true })], final: oneStop }), "the raise got no clear answer"],
    ["one raise only", noFall({ raises: [raise()], final: oneStop }), "no second raise was sent"],
    ["the second raise refused close to the price", noFall({ raises: [raise(), { ...r2, ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: true }] }), "Alpaca refused the second raise close to the price (that can be the price itself)"],
    ["the second raise refused well under the price", noFall({ raises: [raise(), { ...r2, ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" }, nearPrice: false }] }), "Alpaca refused the second raise"],
    ["the second raise refused over a stop that had triggered", noFall({ raises: [raise(), { ...r2, ok: false, refused: true, oldAfter: { status: "new" }, tpAtRefusal: { status: "canceled" }, nearPrice: false }] }), "Alpaca refused the second raise, but its stop had already triggered, ended or sold (or could not be read)"],
    ["the second raise got no clear answer", noFall({ raises: [raise(), { ...r2, ok: false, refused: false, unclear: true }] }), "the second raise got no clear answer"],
    ["a third raise got no clear answer", noFall({ raises: [raise(), r2, { ...r2, oldId: "s2", newId: null, ok: false, refused: false, unclear: true }] }), "a later raise got no clear answer"],
    ["the second raise overtaken by the sale of the stop before it", noFall({ raises: [raise(), { ...r2, newAtEnd: { status: "rejected" }, oldAfter: { status: "filled", replaced_by: null } }] }), "the second raise was overtaken by the sale of the stop before it"],
    // The first raise overtaken (200, then rejected because the stop before it filled) and the second one accepted: no check names a cause, so the fallback.
    ["the fallback", noFall({ raises: [raise({ newAtEnd: { status: "rejected" }, oldAfter: { status: "filled", replaced_by: null } }), r2] }), "a raise did not take effect"],
  ];
  for (const [what, row, words] of cases) {
    assert.equal(T.judgeRow(row).verdict === "pass", false, what);
    assert.equal(T.k1Why(row), words, what);
    assert.equal(T.k1Category(row), T.judgeRow(row).verdict === "fail" ? "fail" : "other", what);
  }
});

test("k1Why: every other line gives its own exact words", { timeout: 60_000 }, () => {
  const cases: Array<[string, any, string]> = [
    ["not run", noFall({ notRun: "not run: the entry did not fill within 8 s", raises: [], final: null }), "not run: the entry did not fill within 8 s"],
    ["ended early", noFall({ ended: "the trial's time limit" }), "the trial's time limit"],
    ["no end recorded", noFall({ ended: undefined }), "it did not end"],
    ["the first raise refused with its stop waiting", noFall({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "held" }, tpAtRefusal: { status: "new" } })], final: null }), "Alpaca refused the first raise"],
    ["the first raise refused over a stop that had triggered", noFall({ raises: [raise({ ok: false, refused: true, oldAfter: { status: "new" }, tpAtRefusal: { status: "canceled" } })], final: null }), "Alpaca refused the raise, but its stop had already triggered, ended or sold (or could not be read)"],
    ["no last look", noFall({ final: null }), "no last look was taken"],
    ["the last look cut short", f({ complete: false }), "the last look was cut short"],
    ["the take-profit sold", f({ tp: { id: "t0", status: "filled", filled_qty: "1" } }), "the take-profit sold"],
    ["a stop sold", st({ filled_qty: "1", status: "filled" }), "a raised stop sold, but slowly, or with a time or read that does not settle it"],
    ["a cancel of the tool's own", noFall({ cancelsSentBeforeFinal: 1 }), "a cancel of the tool's own had been sent"],
    ["another stop than the last raised at the last look", st({ id: "s1" }), "the orders were still settling, or not as a waiting stop and take-profit should be, at the last look"],
    ["the take-profit being cancelled at the last look", f({ tp: { id: "t0", status: "pending_cancel", filled_qty: "0" } }), "the orders were still settling, or not as a waiting stop and take-profit should be, at the last look"],
    ["the take-profit unread after the first raise", noFall({ raises: [raise({ tpAfter: null }), r2] }), "a raise, or the take-profit after it, was not fully seen"],
    ["the second raised stop never seen in force (not ended)", noFall({ raises: [raise(), { ...r2, seenInForce: false }] }), "a raised stop was not seen in force"],
    ["the stop still being replaced at the last look", st({ status: "pending_replace" }), "the orders were still settling, or not as a waiting stop and take-profit should be, at the last look"],
    ["the take-profit unread at the last look", f({ tp: null }), "the orders were still settling, or not as a waiting stop and take-profit should be, at the last look"],
    ["the position unread at the last look", f({ held: null }), "the position or the open list was not fully seen at the last look"],
    ["the open list unread at the last look", f({ openLeft: null }), "the position or the open list was not fully seen at the last look"],
    ["a read showed the stop triggered", w({ stop: "new" }), "the raised stop was seen to trigger, and no sale was seen"],
    ["a read showed the stop settling", w({ stop: "pending_new" }), "the raised stop was still settling in a read (not held in every one)"],
    ["no price read after the second raise", w({ price: null }), "the price was not seen after a raise"],
    ["the price reached the raised stop", w({ price: 49.9, at: at(12_000) }), "the price reached the raised stop and no sale was seen (read the record)"],
  ];
  for (const [what, row, words] of cases) assert.equal(T.k1Why(row), words, what);
  assert.equal(T.k1Why(noFall()), "", "no price fall: no other reason");
  // A raised stop counts as seen in force when the next raise replaced it (it must have been in force to be replaced).
  const third = { ...r2, oldId: "s2", newId: "s3", replaces: "s2", newStop: 49.92, oldAfter: { status: "replaced", replaced_by: "s3" } };
  const viaReplace = noFall({ raises: [raise(), { ...r2, seenInForce: false, newAtEnd: { status: "replaced" } }, third], watch: [noFall().watch[0], { at: at(20_000), id: "s3", stop: "held", price: 49.95 }], final: { ...noFall().final, stop: { id: "s3", status: "held", filled_qty: "0" } } });
  assert.equal(T.k1Why(viaReplace), "", "seen in force by having been replaced");
  assert.equal(T.k1Why(noFall({ raises: [raise(), { ...r2, seenInForce: false, newAtEnd: { status: "replaced" } }] })), "a raised stop was not seen in force", "read replaced, but no later raise replaced it");
  assert.equal(T.k1Category(noFall()), "no fall");
});
