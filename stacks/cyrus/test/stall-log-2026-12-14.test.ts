// Michael's item 1 of 2026-12-14 (after the 12:30 review): "A run-log row for Alpaca stalls like the 11:34 one: start, length, decisions
// delayed and signals refused as stale. Records only, bounded, group 2."
import { test } from "node:test";
import assert from "node:assert/strict";
import { SimBroker } from "./sim-broker.ts";
import { rig } from "./rig.ts";
import { FakeBot } from "./helpers.ts";
import { STALE_SIGNAL, STALL_DECISIONS_KEPT, STALL_DELAYED_MS, STALL_RECENT_OK_MS, STALL_ROWS_A_DAY, STALL_ROW_DELAY_MS, StallLog } from "../src/stall-log.ts";

const T = Date.parse("2026-12-14T17:33:30.000Z"); // 11:33:30 AM CT
const D = "2026-12-14";
const STALE = "the signal waited more than 5 seconds in the queue, so it is stale";


test("the bounds and the stale words are as the brief says", () => {
  assert.equal(STALL_ROW_DELAY_MS, 30_000);
  assert.equal(STALL_DELAYED_MS, 1_000);
  assert.equal(STALL_ROWS_A_DAY, 20);
  assert.equal(STALL_DECISIONS_KEPT, 5_000);
  assert.equal(STALL_RECENT_OK_MS, 600_000);
  assert.ok(STALE_SIGNAL.test(STALE));
  assert.ok(!STALE_SIGNAL.test("already holding"));
});

test("no failure, no row; good reads alone never write one", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  s.decision(T, 50, false);
  s.viewOk(D, T + 10_000);
  assert.deepEqual(s.take(T + 120_000), []);
});

test("the 11:34 shape: from the last good read to the next, the row 30 s after the end, with the decisions held up and the stale refusals", () => {
  const s = new StallLog();
  s.decision(T - 5_000, 80, false); // answered before the last good read: not counted
  s.viewOk(D, T + 10_000); // 11:33:40, the last good read
  s.decision(T + 9_000, 1_500, false); // answered after the last good read, before the first failure: within the stall's span
  s.decision(T + 9_000, 22_402, false); // asked before the start, answered in the stall: held up by it
  s.viewFailed(D, T + 51_000, `The operation was aborted due to timeout ${"x".repeat(200)}`);
  s.viewFailed(D, T + 61_000, "again");
  for (let i = 0; i < 17; i++) s.decision(T + 40_000 + i * 1_000, 27_000 - i * 1_000, true); // refused as stale once the queue moved
  s.decision(T + 60_000, 300, false);
  s.viewOk(D, T + 67_000); // 11:34:37, the next good read
  s.decision(T + 66_000, 2_000, false); // asked before the end, answered after it, before the row: counted
  s.decision(T + 80_000, 100, false); // asked after the end: not counted
  assert.deepEqual(s.take(T + 67_000 + 29_999), [], "not before 30 s after the end");
  const rows = s.take(T + 67_000 + 30_000);
  assert.equal(rows.length, 1);
  const r = rows[0]!;
  assert.equal(r.date, D);
  assert.equal(r.startAt, new Date(T + 10_000).toISOString());
  assert.equal(r.endAt, new Date(T + 67_000).toISOString());
  assert.equal(r.lengthMs, 57_000);
  assert.equal(r.firstFailureAt, new Date(T + 51_000).toISOString());
  assert.equal(r.failures, 2);
  assert.equal(r.error.length, 120);
  assert.ok(r.error.startsWith("The operation was aborted due to timeout"));
  assert.equal(r.decisions, 21);
  assert.equal(r.delayed, 20, "over 1 s: the 1.5 s, the 22.4 s, the 17 stale ones and the 2 s one");
  assert.equal(r.longestMs, 27_000);
  assert.equal(r.staleRefused, 17);
  assert.equal(r.decisionsPartial, undefined);
  assert.equal(r.openAtClose, undefined);
  assert.equal(r.lastRowToday, undefined);
  assert.deepEqual(s.take(T + 200_000), [], "written once");
});

test("a decision of exactly 1 s is not delayed; just over is", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  s.viewFailed(D, T + 5_000, "timeout");
  s.decision(T + 6_000, STALL_DELAYED_MS, false);
  s.decision(T + 7_000, STALL_DELAYED_MS + 1, false);
  s.viewOk(D, T + 10_000);
  const r = s.take(T + 40_000)[0]!;
  assert.deepEqual([r.decisions, r.delayed, r.longestMs, r.staleRefused], [2, 1, 1_001, 0]);
});

test("the start is the first failure when no good read was seen in the last 10 minutes; no decisions gives nulls and zeros", () => {
  const s = new StallLog();
  s.viewFailed(D, T, "timeout");
  s.viewOk(D, T + 5_000);
  const r = s.take(T + 35_000)[0]!;
  assert.deepEqual([r.startAt, r.lengthMs, r.decisions, r.delayed, r.longestMs, r.staleRefused], [new Date(T).toISOString(), 5_000, 0, 0, null, 0]);
  const s2 = new StallLog();
  s2.viewOk(D, T - STALL_RECENT_OK_MS - 1);
  s2.viewFailed(D, T, "timeout");
  s2.viewOk(D, T + 5_000);
  assert.equal(s2.take(T + 35_000)[0]!.startAt, new Date(T).toISOString());
});

test("a stall still open when the date changes is written at once with no end, whether the new date starts with a failure or a good read", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  s.viewFailed(D, T + 1_000, "first day");
  s.viewFailed("2026-12-15", T + 86_400_000, "next day");
  const rows = s.take(T + 86_400_000);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0]!.date, rows[0]!.endAt, rows[0]!.lengthMs, rows[0]!.error], [D, null, null, "first day"]);
  s.viewOk("2026-12-15", T + 86_400_000 + 2_000);
  const next = s.take(T + 86_400_000 + 40_000)[0]!;
  assert.deepEqual([next.date, next.startAt, next.lengthMs], ["2026-12-15", new Date(T + 86_400_000).toISOString(), 2_000]);
  // Group 2 round 1 (B1): the next morning's first refresh is good: no 17-hour stall.
  const s3 = new StallLog();
  s3.viewOk(D, T);
  s3.viewFailed(D, T + 15_000, "timeout");
  s3.viewOk("2026-12-15", T + 75_000_000);
  const r3 = s3.take(T + 75_000_000);
  assert.equal(r3.length, 1);
  assert.deepEqual([r3[0]!.date, r3[0]!.endAt, r3[0]!.lengthMs], [D, null, null]);
});

test("group 2 round 1 (B1): at the close a stall still open is written with no end and openAtClose; a row still in its wait is written at once", () => {
  const close = Date.parse("2026-12-14T21:00:00.000Z");
  const s = new StallLog();
  s.viewOk(D, close - 40_000);
  s.viewFailed(D, close - 35_000, "timeout");
  s.viewOk(D, close - 10_000); // ended at 2:59:50; its row would be due at 3:00:20
  s.viewFailed(D, close - 5_000, "timeout"); // a second stall, still open at the close
  s.decision(close - 6_000, 3_000, true);
  assert.deepEqual(s.take(close), []);
  s.atClose(D);
  const rows = s.take(close + 1_000);
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[0]!.endAt, rows[0]!.lengthMs, rows[0]!.openAtClose], [new Date(close - 10_000).toISOString(), 30_000, undefined]);
  assert.deepEqual([rows[1]!.startAt, rows[1]!.endAt, rows[1]!.lengthMs, rows[1]!.openAtClose, rows[1]!.staleRefused], [new Date(close - 10_000).toISOString(), null, null, true, 1]);
  s.atClose(D);
  assert.deepEqual(s.take(close + 60_000), [], "written once; a second pass after the close writes nothing");
});

test("bounded: at most 20 rows a date, the 20th says so; the next date counts again", () => {
  const s = new StallLog();
  const stall = (date: string, at: number) => {
    s.viewOk(date, at);
    s.viewFailed(date, at + 1_000, "timeout");
    s.viewOk(date, at + 2_000);
  };
  for (let i = 0; i < STALL_ROWS_A_DAY + 5; i++) stall(D, T + i * 10_000);
  const rows = s.take(T + 10_000_000);
  assert.equal(rows.length, STALL_ROWS_A_DAY);
  assert.equal(rows[STALL_ROWS_A_DAY - 1]!.lastRowToday, true);
  assert.ok(rows.slice(0, -1).every((r) => r.lastRowToday === undefined));
  for (let i = 0; i < 3; i++) stall(D, T + 20_000_000 + i * 10_000);
  assert.deepEqual(s.take(T + 30_000_000), [], "none more that date");
  stall("2026-12-15", T + 90_000_000);
  assert.equal(s.take(T + 100_000_000).length, 1);
});

test("group 2 round 1 (B2): a stall over 10 minutes counts every decision in it (exact counts, no kept list)", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  s.viewFailed(D, T + 5_000, "timeout");
  for (let i = 0; i < 12; i++) s.decision(T + 10_000 + i * 60_000, 6_000, true); // one stale refusal a minute for 12 minutes
  s.viewOk(D, T + 13 * 60_000);
  const r = s.take(T + 14 * 60_000)[0]!;
  assert.deepEqual([r.decisions, r.staleRefused, r.decisionsPartial], [12, 12, undefined]);
});

test("bounded: at most 5,000 decisions kept between good reads; a stall that opens after more says its counts are partial", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  for (let i = 0; i < STALL_DECISIONS_KEPT + 10; i++) s.decision(T + 1_000, 5, false);
  s.viewFailed(D, T + 2_000, "timeout");
  s.decision(T + 3_000, 5, false);
  s.viewOk(D, T + 4_000);
  const r = s.take(T + 40_000)[0]!;
  assert.deepEqual([r.decisions, r.decisionsPartial], [STALL_DECISIONS_KEPT + 1, true]);
  // A good read empties the kept list: the next stall counts afresh and is not partial.
  s.viewFailed(D, T + 50_000, "timeout");
  s.viewOk(D, T + 52_000);
  const r2 = s.take(T + 90_000)[0]!;
  assert.deepEqual([r2.decisions, r2.decisionsPartial], [0, undefined]);
});

test("back to back stalls: a decision spanning both is counted in each row", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  s.viewFailed(D, T + 5_000, "timeout");
  s.viewOk(D, T + 10_000);
  s.viewFailed(D, T + 15_000, "timeout");
  s.viewOk(D, T + 20_000);
  s.decision(T + 8_000, 10_000, false); // asked in the first, answered in the second
  const rows = s.take(T + 60_000);
  assert.deepEqual(rows.map((r) => r.decisions), [1, 1]);
});

async function worker() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const bot = new FakeBot();
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (level, event, data) => void logs.push({ level, event, ...(data ? { data } : {}) }) });
  await r.at("2026-11-01T22:10:00Z");
  return { r, k: r.worker as any, logs, bot };
}

test("through the worker: a failed view refresh starts a stall, the next good read ends it, and its warn row comes 30 s later with a stale refusal", async () => {
  const { r, k, logs } = await worker();
  const t0 = k.d.now().getTime();
  k.view.refreshFast = async () => {
    throw new Error("The operation was aborted due to timeout");
  };
  await k.refreshView(k.d.now(), "2026-11-02");
  // A signal answered by the gate as stale (the gate itself stands in, so nothing is sent).
  k.migrated = true;
  k.strategy = { onTrade: () => ({ symbol: "AAA", price: 10 }) };
  k.gate = { enter: async () => ({ status: "refused", reason: STALE }) };
  k.onTrade({ symbol: "AAA", price: 10, size: 1, time: new Date(t0).toISOString() });
  for (let i = 0; i < 20; i++) await Promise.resolve();
  k.view.refreshFast = async () => undefined;
  await r.at(new Date(t0 + 20_000).toISOString());
  await k.refreshView(k.d.now(), "2026-11-02");
  assert.equal(logs.filter((l) => l.event === "alpaca_stall").length, 0, "not before 30 s after the end");
  await r.at(new Date(t0 + 55_000).toISOString());
  await k.refreshView(k.d.now(), "2026-11-02");
  const rows = logs.filter((l) => l.event === "alpaca_stall");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.level, "warn", "a warn row: the run log stores it");
  const d = rows[0]!.data!;
  assert.equal(d.date, "2026-11-02");
  assert.equal(d.startAt, new Date(t0).toISOString());
  assert.equal(d.endAt, new Date(t0 + 20_000).toISOString());
  assert.equal(d.lengthMs, 20_000);
  assert.equal(d.failures, 1);
  assert.match(String(d.error), /aborted due to timeout/);
  assert.equal(d.decisions, 1);
  assert.equal(d.staleRefused, 1);
});

test("through the worker: a record that throws never breaks the view refresh or the gate's answer", async () => {
  const { k, logs } = await worker();
  k.stallLog.viewFailed = () => {
    throw new Error("broken record");
  };
  k.view.refreshFast = async () => {
    throw new Error("timeout");
  };
  await k.refreshView(k.d.now(), "2026-11-02");
  assert.match(String(k.lastTickError), /broker view: timeout/);
  k.stallLog.decision = () => {
    throw new Error("broken record");
  };
  k.migrated = true;
  k.strategy = { onTrade: () => ({ symbol: "AAA", price: 10 }) };
  k.gate = { enter: async () => ({ status: "refused", reason: STALE }) };
  k.onTrade({ symbol: "AAA", price: 10, size: 1, time: k.d.now().toISOString() });
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert.equal(logs.filter((l) => l.event === "gate_failed").length, 0);
});

// Michael's item 4 of 2026-12-14 (after the 12:30 review): at a pause the hold rule's reference is the window's first price, so the skip line
// says so; at the open it still says the opening price.
test("the skip line's hold words: the opening price at the open, the window's first price at a pause; each caller passes its own", async () => {
  const { listSkipsLine } = await import("../src/after-open.ts");
  const skips = { "not held above the reference": 2, "not up enough": 3 };
  assert.equal(listSkipsLine(skips), "Skipped: not up enough 3, dipped below the opening price in the hold time 2.");
  assert.equal(listSkipsLine(skips, "open"), "Skipped: not up enough 3, dipped below the opening price in the hold time 2.");
  assert.equal(listSkipsLine(skips, "pause"), "Skipped: not up enough 3, dipped below the window's first price in the hold time 2.");
  const { readFileSync } = await import("node:fs");
  const w = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  const calls = [...w.matchAll(/listSkipsLine\(built\.skips(, "pause")?\)/g)].map((m) => ({ at: m.index!, pause: Boolean(m[1]) }));
  assert.equal(calls.length, 2);
  const pausePhase = w.indexOf("private async pauseListPhase(");
  assert.ok(pausePhase > 0);
  const nextMethod = w.indexOf("\n  private ", pausePhase + 10);
  for (const c of calls) assert.equal(c.pause, c.at > pausePhase && c.at < nextMethod, `the call at ${c.at}`);
});

test("the stale words the stall row counts are the gate's own refusal words", async () => {
  const { readFileSync } = await import("node:fs");
  const g = readFileSync(new URL("../src/gate.ts", import.meta.url), "utf8");
  const m = /this\.refuse\(date, symbol, `(the signal waited more than \$\{maxQueue \/ 1000\} seconds in the queue, so it is stale)`\)/.exec(g);
  assert.ok(m, "the gate's stale refusal");
  assert.ok(STALE_SIGNAL.test(m![1]!.replace("${maxQueue / 1000}", "5")));
});

test("through the worker (group 2 round 1, B1): a stall still open at the close is written by the pass after the close, with no end", async () => {
  const { r, k, logs } = await worker();
  k.stallLog.viewOk("2026-11-02", Date.parse("2026-11-02T20:59:30Z"));
  k.stallLog.viewFailed("2026-11-02", Date.parse("2026-11-02T20:59:45Z"), "The operation was aborted due to timeout");
  await r.at("2026-11-02T20:30:00Z");
  assert.equal(logs.filter((l) => l.event === "alpaca_stall").length, 0, "not before the close");
  await r.at("2026-11-02T21:00:05Z");
  const rows = logs.filter((l) => l.event === "alpaca_stall");
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0]!.level, rows[0]!.data!.date, rows[0]!.data!.endAt, rows[0]!.data!.openAtClose], ["warn", "2026-11-02", null, true]);
});

test("group 2 round 2 (note 1): partial only when a dropped decision was answered at or after the stall's start; the kept ones clear at the close and on a new date", () => {
  // Over 5,000 decisions, all answered more than 10 minutes after the last good read and before the failure: the stall starts at the failure,
  // so nothing dropped belongs to it: 0 decisions, not partial.
  const a = new StallLog();
  a.viewOk(D, T);
  for (let i = 0; i < STALL_DECISIONS_KEPT + 10; i++) a.decision(T + 700_000, 5, false);
  a.viewFailed(D, T + 800_000, "timeout");
  a.viewOk(D, T + 802_000);
  const ra = a.take(T + 840_000)[0]!;
  assert.deepEqual([ra.startAt, ra.decisions, ra.decisionsPartial], [new Date(T + 800_000).toISOString(), 0, undefined]);
  // The day's last good read, over 5,000 decisions, the close, then the next morning's first failure: nothing from the day before counts.
  const b = new StallLog();
  b.viewOk(D, T);
  for (let i = 0; i < STALL_DECISIONS_KEPT + 10; i++) b.decision(T + 1_000, 5, false);
  b.atClose(D);
  b.viewFailed("2026-12-15", T + 75_000_000, "timeout");
  b.viewOk("2026-12-15", T + 75_002_000);
  const rb = b.take(T + 75_040_000)[0]!;
  assert.deepEqual([rb.date, rb.decisions, rb.decisionsPartial], ["2026-12-15", 0, undefined]);
  // Without the close (a new date seen first at a failure), the same.
  const c = new StallLog();
  c.viewOk(D, T);
  for (let i = 0; i < STALL_DECISIONS_KEPT + 10; i++) c.decision(T + 1_000, 5, false);
  c.viewFailed("2026-12-15", T + 75_000_000, "timeout");
  c.viewOk("2026-12-15", T + 75_002_000);
  const rc = c.take(T + 75_040_000)[0]!;
  assert.deepEqual([rc.decisions, rc.decisionsPartial], [0, undefined]);
});

test("decisions kept from one trading date never count into a stall on the next, even when the last good read was recent", () => {
  const s = new StallLog();
  s.viewOk(D, T);
  s.decision(T + 500, 1_000, true);
  s.viewFailed("2026-12-15", T + 60_000, "timeout"); // a contrived date change within 10 minutes: the start is still the last good read
  s.viewOk("2026-12-15", T + 62_000);
  const r = s.take(T + 100_000)[0]!;
  assert.deepEqual([r.date, r.startAt, r.decisions, r.staleRefused], ["2026-12-15", new Date(T).toISOString(), 0, 0]);
});
