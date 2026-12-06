// KC, the option C trial (tools/trail-trials-core.mjs and trail-trials-judge.mjs, `--trials KC`; builds/c2-proposal-2026-12-03-option-c-trial.md):
// the judging rules both ways from recorded rows, and whole runs against the fake Alpaca on a virtual clock for each outcome (1, 2, 3, crossed, not
// settled), the worker's sweep, a cancel refused, a read that fails, the 40-try and 15-minute limits, 11:15 AM, the early end after 3 informative tries,
// and the early end when an exit cannot be read or the clean-up cannot show flat. No network. Paper only.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as T from "../tools/trail-trials-core.mjs";
import { DATE, DAY, part, rig, START, STOP } from "./trail-trials-rig.ts";
import { at } from "./trail-trials-rows.ts";

// ---- recorded rows, for the rules ----
const E = (o: any = {}) => ({ id: "e", type: "market", side: "buy", status: "canceled", qty: "10", filled_qty: "4", canceled_at: at(1_000), ...o });
const TP = (o: any = {}) => ({ id: "t", type: "limit", side: "sell", status: "canceled", qty: "10", filled_qty: "0", canceled_at: at(1_002), ...o });
const SP = (o: any = {}) => ({ id: "s", type: "stop", side: "sell", status: "canceled", qty: "10", filled_qty: "0", canceled_at: at(1_002), ...o });
// Outcome 2 as recorded: the exits cancelled 2 ms after the entry, 4 of 10 bought and held.
const kcRow = (k: any = {}, o: any = {}): any => ({
  event: "trial", trial: "KC", run: 1, symbol: "A", qty: 10, ended: "complete", notRun: null, surprise: null, cleanup: { flat: true, sales: 1 },
  kc: { partialSeen: true, partialQty: 4, watch: [], watchEnd: null, otherEnd: null, cancel: { ok: true, refused: false, unclear: false, http: 204 }, after: [{ at: at(1_500), msAfterCancel: 500, entry: E(), legs: [TP(), SP()] }], final: { entry: E(), tp: TP(), stop: SP(), tpMsAfterCancel: 600, stopMsAfterCancel: 700, position: 4 }, exitUnread: false, complete: true, ...k },
  ...o,
});
const fin = (x: any, k: any = {}, o: any = {}) => kcRow({ final: { ...kcRow().kc.final, ...x }, ...k }, o);
const live1 = { tp: TP({ status: "new", qty: "4", canceled_at: null }), stop: SP({ status: "held", qty: "4", canceled_at: null }) };
const one = (x: any = {}, k: any = {}) => kcRow({ after: [{ at: at(1_500), msAfterCancel: 500, entry: E(), legs: [live1.tp, live1.stop] }], final: { ...kcRow().kc.final, ...live1, ...x }, ...k });
const held3 = { tp: TP({ status: "held", canceled_at: null }), stop: SP({ status: "held", canceled_at: null }) };
const three = (x: any = {}, k: any = {}) => kcRow({ after: [1, 2, 3].map((i) => ({ at: at(1_000 + 3_000 * i), msAfterCancel: 3_000 * i, entry: E(), legs: [held3.tp, held3.stop] })), final: { ...kcRow().kc.final, ...held3, tpMsAfterCancel: 10_100, stopMsAfterCancel: 10_200, ...x }, ...k });
const noPart = (k: any, o: any = {}) => kcRow({ partialSeen: false, cancel: null, after: [], final: null, ...k }, o);
const out = (r: any) => T.judgeKC(r).outcome;

test("KC rules: each outcome as written, and each way it is not settled", { timeout: 60_000 }, () => {
  assert.equal(out(kcRow()), "2");
  assert.equal(out(one()), "1");
  assert.equal(out(three()), "3");
  assert.equal(T.judgeKC(kcRow()).informative, true);
  // Outcome 2: Alpaca's 10 ms between two of its own times.
  assert.equal(out(fin({ tp: TP({ canceled_at: at(990) }) })), "2", "10 ms before the entry's cancel is allowed");
  // Outcome 1 by the builder's reading: the take-profit new or accepted, the stop held or accepted.
  assert.equal(out(one({ tp: TP({ status: "accepted", qty: "4", canceled_at: null }), stop: SP({ status: "accepted", qty: "4", canceled_at: null }) })), "1");
  // Seen within 10 s by the exits' own reads, with no nested read showing them.
  assert.equal(out(one({}, { after: [{ at: at(1_500), msAfterCancel: 500, entry: E(), legs: null }] })), "1");
  // Crossed: filled whole despite the cancel, the cancel accepted or refused.
  assert.equal(out(fin({ entry: E({ status: "filled", filled_qty: "10", canceled_at: null }) })), "crossed");
  assert.equal(out(fin({ entry: E({ status: "filled", filled_qty: "10", canceled_at: null }) }, { cancel: { ok: false, refused: true, unclear: false, http: 422 } })), "crossed");
  assert.equal(T.judgeKC(fin({ entry: E({ status: "filled", filled_qty: "10" }) })).informative, false);
  // No partial caught, and not run.
  assert.equal(out(noPart({ watchEnd: "filled", complete: true })), "no partial");
  assert.equal(out(noPart({ watchEnd: "canceled", complete: true })), "no partial");
  assert.match(T.judgeKC(noPart({ watchEnd: "canceled", complete: true })).why, /worker's sweep cancels a buy that has not started to fill/);
  assert.equal(out(noPart({ watchEnd: "no fill", complete: true })), "no partial");
  assert.equal(out(kcRow({}, { notRun: T.NO_FIT })), "not run");
  for (const [what, r] of Object.entries({
    "no fill, but the watch was cut short": noPart({ watchEnd: "no fill", complete: false }, { ended: "the trial's time limit" }),
    "the entry unread at the end of the watch": noPart({ watchEnd: "unread", complete: false }),
    "the entry ended by something else after a part": noPart({ otherEnd: "pending_cancel", final: { entry: E({ status: "pending_cancel" }) } }),
    "no try record (an unclear buy)": kcRow({}, { kc: undefined, ended: "the entry's answer was unclear" }),
    "no cancel sent": kcRow({ cancel: null, after: [], final: null, complete: false }, { ended: "the trial's time limit" }),
    "the cancel refused, the entry still partly filled": kcRow({ cancel: { ok: false, refused: true, unclear: false, http: 422 }, final: { ...kcRow().kc.final, entry: E({ status: "partially_filled", canceled_at: null }) } }),
    "the cancel unclear": kcRow({ cancel: { ok: false, refused: false, unclear: true, http: 0 } }),
    "the reads cut short": kcRow({ complete: false }, { ended: "Alpaca answered 429 (rate limit)" }),
    "the entry still being cancelled": fin({ entry: E({ status: "pending_cancel" }) }),
    "the entry unread after the cancel": kcRow({ after: [{ unread: true }], final: { ...kcRow().kc.final, entry: null } }),
    "nothing bought by the entry's read": fin({ entry: E({ filled_qty: "0" }) }),
    "the take-profit unread": fin({ tp: null }),
    "the stop unread": fin({ stop: null }),
    "outcome 2, the position unread": fin({ position: null }),
    "outcome 2, the position 0": fin({ position: 0 }),
    "outcome 2, a cancel time missing": fin({ stop: SP({ canceled_at: null }) }),
    "outcome 2, the entry's cancel time missing": fin({ entry: E({ canceled_at: null }) }),
    "outcome 2, an exit cancelled 11 ms before the entry": fin({ tp: TP({ canceled_at: at(989) }) }),
    "a mixed answer: the take-profit cancelled, the stop held": fin({ stop: SP({ status: "held", qty: "4", canceled_at: null }) }),
    "a mixed answer: the take-profit live, the stop cancelled": fin({ tp: TP({ status: "new", qty: "4", canceled_at: null }) }),
    "an exit sold part": fin({ tp: TP({ filled_qty: "1" }) }),
    "outcome 1 shape, but the stop reads new (triggered)": one({ stop: SP({ status: "new", qty: "4", canceled_at: null }) }),
    "outcome 1 shape, but the take-profit for 10": one({ tp: TP({ status: "new", qty: "10", canceled_at: null }) }),
    "outcome 1 shape, but the stop for 10": one({ stop: SP({ status: "held", qty: "10", canceled_at: null }) }),
    "outcome 1, seen only after 10 s": one({ tpMsAfterCancel: 10_100, stopMsAfterCancel: 10_200 }, { after: [{ at: at(1_500), msAfterCancel: 500, entry: E(), legs: null }] }),
    "outcome 1, the nested read in time was the 10.5 s one": one({ tpMsAfterCancel: 10_600, stopMsAfterCancel: 10_700 }, { after: [{ at: at(11_500), msAfterCancel: 10_500, entry: E(), legs: [live1.tp, live1.stop] }] }),
    "outcome 1, the position not the shares bought": one({ position: 10 }),
    "outcome 1, the position unread": one({ position: null }),
    "outcome 3, read before 10 s": three({ tpMsAfterCancel: 9_900 }),
    "outcome 3, a read between showed the take-profit live": three({}, { after: [{ at: at(4_000), msAfterCancel: 3_000, entry: E(), legs: [TP({ status: "new", canceled_at: null }), held3.stop] }] }),
    "outcome 3, the position 0": three({ position: 0 }),
    "outcome 3 shape, but resized to 4 (held)": three({ tp: TP({ status: "held", qty: "4", canceled_at: null }), stop: SP({ status: "held", qty: "4", canceled_at: null }) }),
    "outcome 1 shape, but the take-profit resized and still held": one({ tp: TP({ status: "held", qty: "4", canceled_at: null }) }),
    "outcome 1, the take-profit read in time and the stop only after 10 s": one({ tpMsAfterCancel: 9_000, stopMsAfterCancel: 10_100 }, { after: [{ at: at(1_500), msAfterCancel: 500, entry: E(), legs: null }] }),
    "outcome 3, a read between showed both held for 4": three({}, { after: [{ at: at(4_000), msAfterCancel: 3_000, entry: E(), legs: [TP({ status: "held", qty: "4", canceled_at: null }), SP({ status: "held", qty: "4", canceled_at: null })] }] }),
    "the cancel refused, the entry read filled for a part only": kcRow({ cancel: { ok: false, refused: true, unclear: false, http: 422 }, final: { ...kcRow().kc.final, entry: E({ status: "filled", filled_qty: "4" }) } }),
    "the entry read filled for a part only": fin({ entry: E({ status: "filled", filled_qty: "4" }) }),
  })) {
    assert.equal(out(r), "not settled", what);
    assert.equal(T.judgeKC(r).informative, false, what);
    assert.ok(T.judgeKC(r).why.length > 0, what);
  }
  assert.match(T.judgeKC(fin({ stop: SP({ status: "held", qty: "4", canceled_at: null }) })).why, /mixed or unclear/);
  assert.match(T.judgeKC(kcRow({ cancel: { ok: false, refused: false, unclear: true, http: 0 } })).why, /the cancel got no clear answer, and the entry did not read filled whole/);
  assert.match(T.judgeKC(fin({ entry: E({ status: "pending_cancel" }) })).why, /the entry still read pending_cancel at the end/);
  assert.match(T.judgeKC(fin({ entry: E({ filled_qty: "10" }) })).why, /read 10 of 10 bought, not a part/);
  // The shape of one read, by itself.
  assert.equal(T.kcShape(E(), TP(), SP(), 10), "2");
  assert.equal(T.kcShape(E({ status: "filled", filled_qty: "4" }), TP(), SP(), 10), null, "filled for a part is not crossed");
  assert.equal(T.kcShape(E({ status: "filled", filled_qty: "10" }), null, null, 10), "crossed");
  assert.equal(T.kcShape(E({ status: "partially_filled" }), TP(), SP(), 10), null, "the entry not yet cancelled");
  assert.equal(T.kcShape(E({ status: "pending_cancel" }), held3.tp, held3.stop, 10), null);
  assert.equal(T.kcShape(E({ filled_qty: "10", status: "canceled" }), TP(), SP(), 10), null, "all 10 bought is not a part");
  assert.match(T.judgeKC(kcRow({ cancel: { ok: false, refused: true, unclear: false, http: 422 }, final: { ...kcRow().kc.final, entry: E({ status: "partially_filled" }) } })).why, /refused the cancel \(HTTP 422\)/);
});

test("KC answer: one outcome in at least 2 tries and no other; anything else is not settled (fewer than 2 useful tries too)", { timeout: 60_000 }, () => {
  const end = { event: "end", finalFlat: true, recordFailed: false, crashed: null, notFlatSeen: null };
  const runs = (...rs: any[]) => [{ event: "start", trials: "KC" }, ...rs.flatMap((r, i) => [{ event: "begin", trial: "KC", run: i + 1, symbol: "A" }, { ...r, run: i + 1 }]), end];
  const crossed = fin({ entry: E({ status: "filled", filled_qty: "10" }) });
  const none = noPart({ watchEnd: "filled", complete: true });
  assert.equal(T.overallKC(runs(one(), one())).answer, "1");
  assert.equal(T.overallKC(runs(kcRow(), none, crossed, kcRow())).answer, "2");
  assert.equal(T.overallKC(runs(three(), three(), three())).answer, "3");
  for (const [what, rows, re] of [
    ["no try", runs(), /no try caught a partial fill/],
    ["only no partial and crossed", runs(none, crossed, none), /no try caught a partial fill/],
    ["one useful try", runs(one(), none), /only 1 useful try \(outcome 1\), and 2 are needed/],
    ["two outcomes", runs(one(), one(), kcRow()), /different outcomes were seen \(outcome 1 in 2, outcome 2 in 1\)/],
    ["a not settled try is not a useful try", runs(kcRow(), fin({ position: null })), /only 1 useful try/],
  ] as Array<[string, any[], RegExp]>) {
    const o = T.overallKC(rows);
    assert.equal(o.answer, null, what);
    assert.equal(o.verdict, "not settled", what);
    assert.match(o.why, re, what);
    assert.match(T.criteriaLines(rows).join("\n"), /THE ANSWER: NOT SETTLED/, what);
  }
  // The lines: no trailing-stop lines, every try listed, the answer, the footer; a note when a caught partial did not settle or the clean-ups did not pass.
  const rows = runs(one(), fin({ position: null }), one());
  const lines = T.criteriaLines(rows).join("\n");
  assert.doesNotMatch(lines, /UNCAPPED|CAPPED TRAIL|K1 raise/);
  assert.match(lines, /THE ANSWER: outcome 1, the exits are resized to the shares bought and stay active/);
  assert.match(lines, /try 2 on A: not settled \(the position could not be read\)/);
  assert.match(lines, /Note: 1 try that caught a partial fill did not settle/);
  assert.match(lines, /Clean-ups: every try ended flat: pass \(3 of 3 passed; all needed\)/);
  assert.match(lines, /Paper only\. Research input for a human decision, never an instruction to act\./);
  const notFlat = runs(one(), { ...one(), cleanup: { flat: false } });
  assert.equal(T.overallKC(notFlat).cleanups.verdict, "fail");
  assert.match(T.criteriaLines(notFlat).join("\n"), /Note: the clean-ups did not pass \(fail\)/);
  // The final look not flat, or not flat seen at the end: the clean-ups fail.
  assert.equal(T.overallKC([...runs(one(), one()).slice(0, -1), { ...end, finalFlat: false }]).cleanups.verdict, "fail");
  assert.equal(T.overallKC([...runs(one(), one()).slice(0, -1), { ...end, notFlatSeen: "AAA 4" }]).cleanups.verdict, "fail");
  // A record that is not whole: the clean-ups not settled, in words.
  const broken = runs(one(), one()).slice(0, -1);
  assert.equal(T.overallKC(broken).cleanups.verdict, "not settled");
  assert.match(T.criteriaLines(broken).join("\n"), /the record: the run has no end record/);
});

test("KC's own numbers: the bracket as the worker prices it, the trial- ids, 11:15 AM, 5 to 60 dollars; the plan's numbers unchanged", { timeout: 60_000 }, () => {
  const day = (phases: any) => ({ ...DAY, phases: { ...DAY.phases, ...phases } });
  assert.deepEqual(T.kcBracket(day({ bracket: "stop 1.00 take 2.00" }), 20), { from: "the day's bracket", stopPct: 1, takePct: 2, stopPrice: 19.8, takeProfitPrice: 20.4 });
  assert.deepEqual(T.kcBracket(day({}), 20), { from: "the defaults", stopPct: 0.4, takePct: 0.25, stopPrice: 19.92, takeProfitPrice: 20.05 });
  assert.deepEqual(T.kcBracket(day({ bracket: "default" }), 20), T.kcBracket(day({}), 20));
  assert.equal(T.kcBracket(day({ bracket: "stop 1.00 take 2.00", load: "on" }), 20).from, "the defaults", "never the day's bracket on a load day");
  assert.equal(T.kcBracket(day({}), 5).stopPrice, 4.98, "at least 2 cents under");
  assert.equal(T.kcBracket(day({}), 5).takeProfitPrice, 5.02, "at least 2 cents over");
  assert.equal(T.kcBracket(day({}), 3).stopPrice, 2.98, "at least 2 cents under (0.4 percent of 3 dollars is 1.2 cents)");
  // The runner's own pacing numbers: KC's 80 and 64, the plan's 60 and 48.
  const kr = rig({ trials: "KC" }).runner as any;
  const pr = rig().runner as any;
  assert.deepEqual([kr.cap, kr.bodyCap, kr.kcMode], [80, 64, true]);
  assert.deepEqual([pr.cap, pr.bodyCap, pr.kcMode], [60, 48, false]);
  assert.ok(T.NEED.KC! >= T.KC.burst + 6 && T.NEED.KC! <= 64, "room for the guards and the whole try, within the 64");
  assert.equal(T.KC.burst, 1 + 12 + 1 + 20 + 10 + 3);
  assert.match(T.kcId("2026-12-07", "e", "AAA", 123456), /^trial-20261207-e-AAA-/);
  const ok = { nyDate: DATE, central: { hour: 11, minute: 14 }, day: DAY, stop: STOP, lossStopEvents: 0, equity: "15501", noShorting: true, clockOpen: true, positions: [], open: [] };
  assert.deepEqual(T.guardProblems(ok, DATE, T.KC.cutoff), []);
  assert.match(T.guardProblems({ ...ok, central: { hour: 11, minute: 15 } }, DATE, T.KC.cutoff).join(";"), /11:15 AM Central or later/);
  assert.match(T.guardProblems(ok, DATE).join(";"), /11:13 AM Central or later/, "the plan's cutoff is unchanged");
  const traded = [4.99, 5, 60, 60.01, 120].map((px, i) => ({ symbol: "ABCDE"[i]!.repeat(3), n: 1, px }));
  assert.deepEqual(T.acceptedSymbols(traded, { min: T.KC.minPrice, max: T.KC.maxPrice }), ["BBB", "CCC"]);
  assert.deepEqual(T.acceptedSymbols(traded), ["CCC", "DDD", "EEE"], "the plan's 10 to 249 dollars is unchanged");
  assert.equal(T.KC.perMinute, 80);
  assert.equal(T.KC.tries, 40);
  assert.equal(T.MAX_PER_MINUTE, 60);
  assert.equal(T.BODY_PER_MINUTE, 48);
});

// ---- whole runs against the fake Alpaca ----
const kcRig = (o: any = {}) => {
  const r = rig({ trials: "KC", ...o });
  r.db.day = { ...DAY, phases: { ...DAY.phases, bracket: "stop 1.00 take 2.00" }, limits: { maxPositionUsd: 1000, dailyLossStopUsd: 500 } };
  return r;
};
type R = ReturnType<typeof kcRig>;
const partly = (r: R, firstQty = 4, restMs: number | null = null) => {
  r.a.entryPlan = () => ({ firstQty, restMs });
};
const tries = (r: R) => r.rows.filter((x) => x.event === "trial" && x.trial === "KC");
const outcomes = (r: R) => tries(r).map((x) => x.judged.outcome);
// What must hold after any KC run: nothing oversold, at most 80 in 60 s, only KC's own trial- ids, 10-share brackets, no replace ever, one order cancelled
// at most twice, no account number anywhere, every buy within the day's largest position.
function kcInvariants(r: R) {
  assert.deepEqual(r.a.oversells, [], "never sells more than held");
  assert.ok(r.a.busiest() <= 80, `at most 80 trading requests in 60 s (was ${r.a.busiest()})`);
  const posts = r.a.log.filter((x) => x.method === "POST");
  assert.equal(new Set(posts.map((x) => x.body.client_order_id)).size, posts.length, "no order sent twice");
  for (const p of posts) {
    assert.match(p.body.client_order_id, /^trial-20261201-[ex]-[A-Z]+-/);
    if (p.body.side === "buy") {
      assert.equal(p.body.qty, "10");
      assert.equal(p.body.type, "market");
      assert.equal(p.body.order_class, "bracket");
    } else assert.equal(p.body.type, "market");
  }
  assert.equal(r.a.log.filter((x) => x.method === "PATCH").length, 0, "KC never replaces an order");
  const dels = new Map<string, number>();
  for (const x of r.a.log.filter((y) => y.method === "DELETE")) dels.set(x.path, (dels.get(x.path) ?? 0) + 1);
  for (const n of dels.values()) assert.ok(n <= 2, "one order cancelled at most twice");
  assert.ok(!/SECRETACCT99|acct-secret-id/.test(JSON.stringify(r.rows) + r.said.join("\n")));
  for (const f of r.a.fills.filter((x) => x.side === "buy")) assert.ok(Number(f.qty) <= 10);
  for (const o of [...r.a.orders.values()].filter((x) => x.side === "buy")) assert.ok(Number(o.filled_avg_price ?? 0) * 10 <= 1000);
  assert.ok(r.a.log.every((x) => x.path.startsWith("/v2/")));
}
const flat = (r: R) => {
  assert.equal(r.a.pos.size, 0, "flat");
  assert.ok([...r.a.orders.values()].every((o) => ["filled", "canceled", "replaced", "rejected", "expired"].includes(o.status)), "no order left open");
};
// The one cancel KC sends to each entry that was caught partly filled, and when (after the first read that showed the part).
function cancelsAtThePart(r: R) {
  for (const t of tries(r).filter((x) => x.kc?.partialSeen)) {
    const d = r.a.log.filter((x) => x.method === "DELETE" && x.path === `/v2/orders/${t.entry.id}`);
    assert.ok(d.length >= 1, "the entry was cancelled");
    assert.ok(Date.parse(t.kc.cancel.sentAt) >= Date.parse(t.kc.partialAt), "the cancel after the read that showed the part");
    assert.ok(Date.parse(t.kc.cancel.sentAt) - Date.parse(t.kc.partialAt) < 200, "and straight after it, no pacing wait between");
  }
}

for (const [mode, outcome, words] of [
  ["resize", "1", /THE ANSWER: outcome 1, the exits are resized/],
  ["resize-replace", "1", /THE ANSWER: outcome 1, the exits are resized/],
  ["cancel", "2", /THE ANSWER: outcome 2, the exits are cancelled with the rest/],
  ["hold", "3", /THE ANSWER: outcome 3, the exits stay held/],
] as Array<["resize" | "resize-replace" | "cancel" | "hold", string, RegExp]>) {
  test(`KC run, Alpaca ${mode}s the exits: outcome ${outcome} three times, the run ends after 3 informative tries, flat, the answer printed`, { timeout: 120_000 }, async () => {
    const r = kcRig();
    partly(r);
    r.a.partialEntryCancel = mode;
    const res = await r.runner.run();
    assert.equal(res.refused, null);
    assert.equal(res.notFlat, false);
    assert.deepEqual(outcomes(r), [outcome, outcome, outcome]);
    assert.equal(r.end().kcEnd, "3 informative tries");
    assert.equal(r.end().stopReason, null);
    assert.equal(r.end().criteria.answer, outcome);
    assert.match(r.said.join("\n"), words);
    assert.match(r.said.join("\n"), /the tries ended: 3 informative tries/);
    for (const t of tries(r)) {
      assert.equal(t.kc.partialQty, 4);
      assert.equal(t.cleanup.flat, true);
      assert.equal(t.cleanup.sales, 1, "the 4 bought shares sold by the clean-up");
      assert.match(t.entry.clientOrderId, /^trial-20261201-e-/);
      assert.ok(t.kc.after.length <= 20 && t.kc.watch.length <= 12);
      assert.ok(t.kc.final.stopMsAfterCancel >= t.kc.final.tpMsAfterCancel && t.kc.final.stopMsAfterCancel < 15_000, "the stop's read time, after the take-profit's");
      assert.equal(t.kc.final.position, 4);
      if (outcome === "3") assert.ok(t.kc.final.tpMsAfterCancel >= 10_000, "outcome 3 read through the full 10 s");
      else assert.ok(t.kc.after.length < 20, "the reads after the cancel end early once the answer is plain");
    }
    // The record judged again offline gives the same lines as the run printed.
    const lines = T.criteriaLines(r.rows);
    assert.ok(r.said.join("\n").includes(lines.join("\n")));
    cancelsAtThePart(r);
    kcInvariants(r);
    flat(r);
  });
}

test("KC run: crossed (the rest fills before the cancel lands) is counted and not informative; never a pass", { timeout: 120_000 }, async () => {
  const r = kcRig({ maxMs: 3 * 60_000 });
  partly(r, 4, 100);
  const res = await r.runner.run();
  assert.equal(res.notFlat, false);
  assert.ok(tries(r).length >= 3);
  assert.ok(outcomes(r).every((x) => x === "crossed"), outcomes(r).join());
  assert.equal(r.end().criteria.answer, null);
  assert.match(r.said.join("\n"), /THE ANSWER: NOT SETTLED \(no try caught a partial fill and read it through to an outcome\)/);
  assert.match(r.end().kcEnd, /the 15 minutes or 11:15 AM/);
  for (const t of tries(r)) assert.equal(t.cleanup.sales, 1, "the 10 shares sold by the clean-up");
  kcInvariants(r);
  flat(r);
});

test("KC run: a mixed answer is not settled; the run goes on to its time limit (here 3 minutes), flat after every try", { timeout: 120_000 }, async () => {
  const r = kcRig({ maxMs: 3 * 60_000 });
  partly(r);
  r.a.partialEntryCancel = "mixed";
  await r.runner.run();
  assert.ok(tries(r).length >= 2);
  assert.ok(outcomes(r).every((x) => x === "not settled"));
  assert.match(tries(r)[0].judged.why, /mixed or unclear answer: 4 of 10 bought; the take-profit read canceled for 10 \(0 sold\), the stop held for 4/);
  assert.match(r.end().kcEnd, /the 15 minutes or 11:15 AM/);
  assert.ok(r.end().elapsedMs <= 3 * 60_000 + 60_000, "no try starts that cannot fit");
  assert.ok(tries(r).every((t) => Date.parse(t.startedAt) - r.runner.firstBuyAt! <= 3 * 60_000 - T.LIMIT_MS.KC!));
  cancelsAtThePart(r);
  kcInvariants(r);
  flat(r);
});

test("KC run: the worker's sweep cancels an entry with nothing filled (no partial caught), never one that has started to fill", { timeout: 120_000 }, async () => {
  // Nothing fills: every entry is swept; each try counted, none informative, at most 40 inside the 15 minutes.
  const r = kcRig();
  r.a.sweepUnfilledBuys = true;
  r.a.entryPlan = () => ({ never: true });
  await r.runner.run();
  assert.ok(tries(r).length >= 20 && tries(r).length <= 40, `${tries(r).length} tries`);
  assert.ok(["40 tries", "the 15 minutes or 11:15 AM Central left no room for another try"].includes(r.end().kcEnd), r.end().kcEnd);
  assert.ok(r.end().elapsedMs <= 15 * 60_000);
  assert.ok(outcomes(r).every((x) => x === "no partial"));
  assert.match(tries(r)[0].judged.why, /ended canceled before any share was bought/);
  assert.ok(tries(r).every((t) => t.cleanup.sales === 0));
  kcInvariants(r);
  flat(r);
  // A part bought: the sweep leaves it alone, and KC's own cancel gives the answer.
  const s = kcRig();
  s.a.sweepUnfilledBuys = true;
  partly(s);
  await s.runner.run();
  assert.deepEqual(outcomes(s), ["2", "2", "2"]);
  kcInvariants(s);
  flat(s);
  // The sweep (or anything else) ends the entry after its first part, before KC's cancel: not settled, and no cancel of KC's is sent.
  const o = kcRig({ maxMs: 2 * 60_000 });
  partly(o);
  o.a.otherCancelAfterPartialMs = 0;
  await o.runner.run();
  assert.ok(tries(o).length >= 1);
  assert.ok(outcomes(o).every((x) => x === "not settled"));
  assert.match(tries(o)[0].judged.why, /after a partial fill, before this tool sent any cancel/);
  assert.equal(tries(o)[0].kc.cancel, null);
  for (const t of tries(o)) assert.equal(t.kc.watch.filter((w: any) => Number(w.filledQty) > 0).length, 1, "the watch ends at the read that showed it ended by something else");
  kcInvariants(o);
  flat(o);
});

test("KC run: an entry that fills whole ends the watch at that read (no partial caught); a slow cancel still reads outcome 3", { timeout: 120_000 }, async () => {
  const w = kcRig({ maxMs: 2 * 60_000 });
  await w.runner.run();
  assert.ok(tries(w).length >= 1);
  for (const t of tries(w)) {
    assert.equal(t.judged.outcome, "no partial");
    assert.equal(t.kc.watch.filter((x: any) => x.status === "filled").length, 1);
    assert.equal(t.kc.watch[t.kc.watch.length - 1].status, "filled");
  }
  kcInvariants(w);
  flat(w);
  // The cancel takes 0.8 s to land: the first reads after it show the entry pending_cancel and both exits held for 10.
  const s = kcRig();
  partly(s);
  s.a.partialEntryCancel = "hold";
  s.a.cancelMs = 800;
  await s.runner.run();
  assert.deepEqual(outcomes(s), ["3", "3", "3"]);
  assert.equal(tries(s)[0].kc.after[0].entry.status, "pending_cancel");
  kcInvariants(s);
  flat(s);
});

test("KC run: room is kept for the whole try, so no wait for request room falls inside it, even after quick tries", { timeout: 120_000 }, async () => {
  // The first two buys fill whole at once (quick tries), then every buy is caught partly filled at the end of the watch (all 12 reads) and its exits
  // stay held (all 20 reads after the cancel): the longest try.
  const r = kcRig();
  r.a.entryPlan = (i) => (i < 2 ? null : { firstQty: 4, firstMs: 2_700, restMs: null });
  r.a.partialEntryCancel = "hold";
  await r.runner.run();
  assert.deepEqual(outcomes(r), ["no partial", "no partial", "3", "3", "3"]);
  assert.ok(tries(r).filter((x) => x.kc.partialSeen).every((t) => t.kc.watch.length >= 11 && t.kc.after.length === 20));
  for (const t of tries(r)) {
    assert.equal(t.ended, "complete", `try ${t.run} ended: ${t.ended}`);
    assert.equal(t.kc.exitUnread, false);
  }
  assert.equal(r.end().stopReason, null);
  // From each buy to its last read before the clean-up, nothing waited: the gaps are the fixed schedules only.
  for (const t of tries(r).filter((x) => x.kc.partialSeen)) assert.ok(Date.parse(t.kc.final.stopReadAt) - Date.parse(t.entry.sentAt) < 16_000);
  kcInvariants(r);
  flat(r);
  // 8 to 30 requests sent just before the run (as by a run moments earlier): whatever the number, the try waits for room before its guards and its
  // buy, never inside it.
  for (let n = 8; n <= 30; n++) {
    const b = kcRig();
    b.a.entryPlan = () => ({ firstQty: 4, firstMs: 2_700, restMs: null });
    b.a.partialEntryCancel = "hold";
    const busy = b.runner as any;
    for (let i = 0; i < n; i++) busy.sent.push(b.clock.now());
    await b.runner.run();
    assert.deepEqual(outcomes(b), ["3", "3", "3"], `with ${n} sent before`);
    for (const t of tries(b)) {
      assert.equal(t.ended, "complete", `with ${n} sent before, try ${t.run} ended: ${t.ended}`);
      assert.ok(Date.parse(t.kc.final.stopReadAt) - Date.parse(t.entry.sentAt) < 16_000, `with ${n} sent before`);
    }
    assert.equal(b.end().stopReason, null, `with ${n} sent before`);
    kcInvariants(b);
    flat(b);
  }
});

test("KC run: the position is read again (at most 3 times) when it lags the fill", { timeout: 120_000 }, async () => {
  const r = kcRig();
  partly(r);
  r.a.posLagMs = 2_000;
  await r.runner.run();
  assert.deepEqual(outcomes(r), ["2", "2", "2"]);
  for (const t of tries(r)) {
    assert.ok(t.kc.final.positionReads.length >= 2 && t.kc.final.positionReads.length <= 3);
    assert.equal(t.kc.final.position, 4);
  }
  kcInvariants(r);
  flat(r);
});

test("KC run: no fresh price at a try is not run; one not-run try between two that ran does not end the run", { timeout: 120_000 }, async () => {
  // From the first try's guards on, every quote is a minute old: two tries not run, then the run stops.
  const r = kcRig();
  partly(r);
  let n = 0;
  const d = (r.runner as any).d;
  const read = d.readDb;
  d.readDb = async () => {
    if (++n === 2) r.a.quoteAgeMs = 60_000;
    return read();
  };
  await r.runner.run();
  assert.deepEqual(outcomes(r), ["not run", "not run"]);
  assert.equal(tries(r)[0].notRun, "not run: no symbol with a fresh price", "the pick of the stock refuses first; the try's own read refuses again if the quote goes stale in between");
  assert.equal(r.a.log.filter((x) => x.method === "POST").length, 0);
  assert.match(r.end().stopReason, /2 tries in a row could not be run/);
  // Refused, ran, refused, ran: never two in a row, so the run goes on.
  const g = kcRig();
  partly(g);
  let buysSent = 0;
  g.a.faults = [{ when: (q) => q.method === "POST" && q.body?.side === "buy" && [0, 2].includes(buysSent++), what: "refuse", message: "refused by the test" }];
  await g.runner.run();
  assert.deepEqual(outcomes(g), ["not run", "2", "not run", "2", "2"]);
  assert.equal(g.end().stopReason, null);
  kcInvariants(g);
  flat(g);
});

test("KC run: at most 40 tries, however quick they are", { timeout: 60_000 }, async () => {
  const r = kcRig();
  const runner = r.runner as any;
  let n = 0;
  runner.trial = async (kind: string, run: number) => {
    n++;
    const row = { event: "trial", trial: kind, run, symbol: "AAA", qty: 10, ended: "complete", notRun: null, cleanup: { flat: true }, kc: { partialSeen: false, watchEnd: "filled", complete: true } };
    runner.finish(row);
    return row;
  };
  await r.runner.run();
  assert.equal(n, 40);
  assert.equal(r.end().kcEnd, "40 tries");
  assert.equal(r.end().stopReason, null);
  assert.match(r.said.join("\n"), /the tries ended: 40 tries/);
});

test("KC run: a cancel Alpaca refuses is never sent again by the try; not settled (or crossed when the rest fills); flat after", { timeout: 120_000 }, async () => {
  const r = kcRig({ maxMs: 2 * 60_000 });
  partly(r, 4, 5_000);
  r.a.faults = [{ when: (q) => q.method === "DELETE" && [...r.a.orders.values()].some((o) => o.side === "buy" && q.path === `/v2/orders/${o.id}` && o.status === "partially_filled"), what: "refuse", times: 1, message: "order is not cancelable" }];
  await r.runner.run();
  const first = tries(r)[0];
  assert.equal(first.kc.cancel.refused, true);
  assert.equal(first.judged.outcome, "crossed", "the rest filled 5 s later: crossed");
  const d = r.a.log.filter((x) => x.method === "DELETE" && x.path === `/v2/orders/${first.entry.id}`);
  assert.equal(d.length, 1, "the refused cancel was not sent again");
  // The rest never fills: not settled, in words.
  const n = kcRig({ maxMs: 2 * 60_000 });
  partly(n);
  n.a.faults = [{ when: (q) => q.method === "DELETE" && [...n.a.orders.values()].some((o) => o.side === "buy" && q.path === `/v2/orders/${o.id}`), what: "refuse", times: 1, message: "order is not cancelable" }];
  await n.runner.run();
  assert.equal(tries(n)[0].judged.outcome, "not settled");
  assert.match(tries(n)[0].judged.why, /refused the cancel \(HTTP 422\)/);
  for (const x of [r, n]) {
    kcInvariants(x);
    flat(x);
  }
});

test("KC run: an exit that cannot be read ends the run after that try's clean-up, flat, not settled", { timeout: 120_000 }, async () => {
  const r = kcRig();
  partly(r);
  // The take-profit by its own id fails twice (the try's read, then one clean-up read); everything else answers.
  let tpId: string | null = null;
  r.a.faults = [{ when: (q) => { if (q.method !== "GET" || !q.path.startsWith("/v2/orders/")) return false; const o = r.a.orders.get(q.path.split("?")[0]!.split("/").pop()!); if (o?.type === "limit" && o.parent && !tpId) tpId = o.id; return o?.id === tpId; }, what: "500", times: 2 }];
  const res = await r.runner.run();
  assert.equal(tries(r).length, 1);
  assert.equal(tries(r)[0].kc.exitUnread, true);
  assert.equal(tries(r)[0].judged.outcome, "not settled");
  assert.match(r.end().stopReason, /KC try 1: an exit could not be read/);
  assert.match(r.said.join("\n"), /stopped early: KC try 1: an exit could not be read/);
  assert.equal(res.notFlat, false);
  kcInvariants(r);
  flat(r);
});

test("KC run: a read that fails during the watch or after the cancel is recorded; the try is judged on what was read", { timeout: 120_000 }, async () => {
  // The first 12 reads of an entry by its id fail: the first try's watch reads nothing, so it is not settled (its part is sold by the clean-up); later
  // tries are read.
  const r = kcRig({ maxMs: 4 * 60_000 });
  partly(r);
  r.a.faults = [{ when: (q) => q.method === "GET" && [...r.a.orders.values()].some((o) => o.side === "buy" && q.path.startsWith(`/v2/orders/${o.id}?`)), what: "500", times: 12 }];
  await r.runner.run();
  assert.equal(tries(r)[0].judged.outcome, "not settled");
  assert.match(tries(r)[0].judged.why, /could not be read while it was watched/);
  assert.ok(tries(r)[0].kc.watch.every((w: any) => w.unread));
  assert.equal(tries(r)[0].kc.complete, false);
  assert.ok(outcomes(r).slice(1).every((x) => x === "2"));
  assert.equal(r.end().criteria.answer, "2");
  kcInvariants(r);
  flat(r);
});

test("KC run: a clean-up that cannot show flat (held exits that refuse a cancel) ends the run and says plainly what is left, never calling it protected", { timeout: 120_000 }, async () => {
  const r = kcRig();
  partly(r);
  r.a.partialEntryCancel = "hold";
  r.a.heldCancelRefused = true;
  const res = await r.runner.run();
  assert.equal(tries(r).length, 1, "no try after a clean-up that could not show flat");
  assert.equal(tries(r)[0].judged.outcome, "3", "the try itself is read");
  assert.equal(res.notFlat, true);
  assert.equal(tries(r)[0].cleanup.flat, false);
  const said = r.said.join("\n");
  assert.match(said, /NOT FLAT \(or not shown to be flat\)\. Tell Michael at once/);
  assert.match(said, /[A-Z]+: 4 share\(s\) left; a stop reads held \(at [0-9.]+\) under the cancelled entry; held exits never start, so these shares have NO working stop/);
  assert.doesNotMatch(said, /its stop still rests/);
  assert.match(said, /stopped early: surprise in KC/);
  assert.equal(r.end().criteria.cleanups.verdict, "fail");
  assert.match(said, /Clean-ups: every try ended flat: fail/);
  // Nothing more was bought after it, and nothing was sold that was not held.
  assert.equal(r.a.log.filter((x) => x.method === "POST" && x.body.side === "buy").length, 1);
  kcInvariants(r);
});

test("KC run: the 15 minutes count from the first buy, no try starts at or after 11:15 AM Central, and the guards refuse there", { timeout: 120_000 }, async () => {
  // Started at 11:14:20 CT: no try fits before 11:15, nothing is sent.
  const late = kcRig({ start: Date.parse("2026-12-01T17:14:20Z") });
  partly(late);
  await late.runner.run();
  assert.equal(tries(late).length, 0);
  assert.equal(late.a.log.filter((x) => x.method === "POST").length, 0);
  assert.match(late.end().kcEnd, /11:15 AM Central left no room/);
  // At 11:15 the guards refuse.
  const after = kcRig({ start: Date.parse("2026-12-01T17:15:00Z") });
  const res = await after.runner.run();
  assert.match((res.refused ?? []).join(";"), /11:15 AM Central or later/);
  // Started at 11:05: every try starts by 11:14:15, so its whole limit ends by 11:15.
  const r = kcRig({ start: Date.parse("2026-12-01T17:05:00Z") });
  partly(r);
  r.a.partialEntryCancel = "mixed";
  await r.runner.run();
  assert.ok(tries(r).length >= 2);
  for (const t of tries(r)) {
    const s = Date.parse(t.startedAt);
    assert.ok(part(s, "America/Chicago", "hour") * 60 + part(s, "America/Chicago", "minute") < 11 * 60 + 15);
    assert.ok(s + T.LIMIT_MS.KC! <= Date.parse("2026-12-01T17:15:00Z") + 1_000);
  }
  kcInvariants(r);
  flat(r);
});

test("KC run: two tries in a row that cannot be run end the run; check-only sends nothing; KC needs no second symbol", { timeout: 120_000 }, async () => {
  // The day's largest position too small for 10 shares of anything: refused at the start (nothing fits).
  const small = kcRig();
  small.db.day = { ...small.db.day, limits: { maxPositionUsd: 250, dailyLossStopUsd: 500 } };
  const res = await small.runner.run();
  assert.match((res.refused ?? []).join(";"), /fits 10 shares in the day's largest position/);
  // Every entry refused by Alpaca: two not-run tries, then the run stops.
  const refused = kcRig();
  refused.a.faults = [{ when: (q) => q.method === "POST" && q.body?.side === "buy", what: "refuse", message: "refused by the test" }];
  await refused.runner.run();
  assert.equal(tries(refused).length, 2);
  assert.ok(outcomes(refused).every((x) => x === "not run"));
  assert.match(refused.end().stopReason, /2 tries in a row could not be run/);
  kcInvariants(refused);
  // Check only: the guards and the symbols, nothing sent.
  const c = kcRig();
  const cr = await c.runner.run({ checkOnly: true });
  assert.equal(cr.checked, true);
  assert.equal(c.a.log.filter((x) => x.method !== "GET").length, 0);
  assert.match(c.said.join("\n"), /all guards passed \(check only; nothing sent\)/);
  assert.doesNotMatch(c.said.join("\n"), /only one symbol/);
  // One symbol is enough for KC.
  const solo = kcRig({ chosen: ["CCC"] });
  partly(solo);
  await solo.runner.run();
  assert.deepEqual(outcomes(solo), ["2", "2", "2"]);
  assert.ok(tries(solo).every((t) => t.symbol === "CCC"));
  // A symbol outside 5 to 60 dollars is refused when chosen.
  const out60 = kcRig({ chosen: ["BBB"] });
  assert.match(((await out60.runner.run()).refused ?? []).join(";"), /not entered by the stack today at 5 to 60 dollars: BBB/);
});

test("KC run: the plan's guards still apply before every try (the stop flag, the loss stop, a lagging position)", { timeout: 120_000 }, async () => {
  const r = kcRig();
  partly(r);
  let n = 0;
  const d = (r.runner as any).d;
  const read = d.readDb;
  d.readDb = async () => {
    n++;
    const db = await read();
    // From the third read (the second try's guards): Michael's stop is off.
    return n >= 3 ? { ...db, stop: { on: false, reason: "owner command (resume)" } } : db;
  };
  await r.runner.run();
  assert.equal(tries(r).length, 1);
  assert.match(r.end().stopReason, /before KC: the stop flag is not on/);
  kcInvariants(r);
  flat(r);
});

// ---- the command line ----
const TOOL = join(import.meta.dirname, "../tools/trail-trials.mjs");
const cli = (...a: string[]) => spawnSync(process.execPath, [TOOL, ...a], { encoding: "utf8", timeout: 20_000, env: { ...process.env, GIT_CEILING_DIRECTORIES: realpathSync(tmpdir()) }, stdio: ["ignore", "pipe", "pipe"] });

test("command line: --trials takes KC only; a KC record is judged again offline by KC's rules", { timeout: 120_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "kc-cli-"));
  try {
    const o = join(dir, "o.jsonl");
    const base = ["--dir", join(import.meta.dirname, ".."), "--reviewed", "0000000", "--date", DATE, "--out", o];
    for (const t of ["K1", "kc", ""]) {
      const r = cli(...base, "--trials", ...(t ? [t] : []));
      assert.equal(r.status, 2, r.stdout + r.stderr);
      assert.match(r.stdout, /--trials takes KC/);
    }
    const end = { event: "end", finalFlat: true, recordFailed: false, crashed: null, notFlatSeen: null, trials: "KC" };
    const rows = [{ event: "start", trials: "KC", guards: [] }, { event: "begin", trial: "KC", run: 1, symbol: "A" }, one(), { event: "begin", trial: "KC", run: 2, symbol: "A" }, { ...one(), run: 2 }, end];
    writeFileSync(o, rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
    const r = cli("--criteria", "--out", o);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /OPTION C TRIAL \(KC\)/);
    assert.match(r.stdout, /THE ANSWER: outcome 1/);
    assert.doesNotMatch(r.stdout, /UNCAPPED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
