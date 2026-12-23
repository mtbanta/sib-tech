// A whole simulated trading day through the real scheduler, with a fake clock, broker, Discord and price
// stream. This is the rehearsal in code; the rehearsal on Alpaca's paper server happens on a real trading day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTROL_STOP, type StopFlag } from "../src/store.ts";
import { order } from "./helpers.ts";
import { D, rig, settle } from "./rig.ts";

test("a full day: request, approval, screen, live list, entry with a stop, a refusal after stop, close-out, summary", async () => {
  // The mid-day cycle (on in production) would sell at 10:30 CT; it is tested in midday.test.ts. This day's entry is at 8:36 AM, from before the
  // first-entry setting (Michael's decision of 2026-12-02, default 10 minutes after the open), so it runs with the old 5 minutes; the setting
  // and its default are tested in first-entry-2026-12-02.test.ts.
  const r = rig({ midday: false, firstEntryMinutes: 5 });
  await r.at("2026-11-01T22:10:00Z"); // Sunday evening: the request for Monday goes out
  assert.equal(r.said("commands").length, 1);
  assert.ok(r.said("commands")[0]!.includes("Suggested limits for Monday 2026-11-02") && r.said("commands")[0]!.includes("Checklist"));
  await r.at("2026-11-01T22:10:30Z");
  assert.equal(r.said("commands").length, 1, "the request is posted once");

  r.ownerSays("position 500", "2026-11-01T22:20:00Z"); // Michael answers that evening
  r.ownerSays("approve", "2026-11-01T22:20:10Z");
  await r.at("2026-11-01T22:20:20Z");
  assert.equal((await r.store.getDay(D))!.status, "approved");
  assert.equal((await r.store.getDay(D))!.limits.maxPositionUsd, 500);
  assert.equal(r.broker.count("setAccountConfig"), 0, "nothing is set at Alpaca overnight");

  const before = r.said("commands").length;
  await r.at("12:00:00"); // 7:00 New York: before the review
  assert.equal(r.said("commands").length, before);
  await r.at("13:30:00"); // 8:30 New York, an hour before the open: the review
  assert.ok(r.said("commands").at(-1)!.includes("Good morning") && r.said("commands").at(-1)!.includes("all four limits decided**\n- Limits: ") && !r.said("commands").at(-1)!.includes("Checklist"), "the short review when all four are decided");
  await r.at("13:31:00");
  assert.equal(r.said("commands").filter((t) => t.includes("Good morning")).length, 1, "the review is posted once");

  await r.at("14:15:00"); // 9:15 New York (8:15 Central): the screen starts in the background
  assert.equal(r.counts().screens, 1);
  assert.deepEqual((await r.store.getDay(D))!.liveList, ["AAA", "BBB"]);
  assert.ok(r.said("trading").some((t) => t.startsWith("**Today's list: 2 names**\nAAA  BBB\n") && t.endsWith("\nPaper trading only.")), "the tickers in a compact row, no company names (Michael, 2026-12-23)");
  await r.at("13:46:00");
  assert.equal(r.counts().screens, 1, "the screen runs once");

  await r.at("14:25:00"); // open - 5 minutes: armed, and prices start
  assert.equal(r.counts().streamStarts, 1);
  assert.deepEqual(r.broker.calls.filter((c) => c.fn === "setAccountConfig").map((c) => c.args[0]), [{ maxMarginMultiplier: 1, noShorting: true }]);
  assert.ok((await r.store.getDay(D))!.phases.armed);
  assert.ok(r.said("commands").at(-1)!.startsWith("**Armed for Monday 2026-11-02"));

  r.broker.clock = { ...r.broker.clock, isOpen: true };
  // In production a pass (with its read of commands) runs every 5 seconds; this test jumps ahead, so one pass first, or the
  // gate rightly blocks entries after 2 minutes with no read of Michael's commands (round 8).
  await r.at("14:35:55");
  await r.ramp("AAA", [...Array(12).fill(100), 101], "14:36:00"); // twelve prints, then an uptick above the average: a signal
  await settle();
  const sent = r.broker.calls.filter((c) => c.fn === "submitEntry");
  assert.equal(sent.length, 1);
  assert.equal((sent[0]!.args[0] as any).qty, 4, "500 dollar limit at 101 dollars is 4 shares");
  assert.ok((sent[0]!.args[0] as any).stopPrice < 101);
  await r.worker.tick(); // the digest of trade news goes out in a batch, one line per 5 minutes (speed release)
  await r.at("14:37:00");
  assert.ok(!r.said("trading").some((t) => t.includes("1 entry sent")), "not before the 5 minutes are over");

  // a fill arrives; the next sync marks it
  const row = (await r.store.listOrders(D))[0]!;
  r.broker.positions = [{ symbol: "AAA", qty: 4, marketValue: 404, avgEntryPrice: 101, unrealizedPl: 0 }];
  r.broker.orders = [order({ id: row.alpacaOrderId!, clientOrderId: row.clientOrderId, symbol: "AAA", status: "filled", filledQty: 4, filledAvgPrice: 101, legs: [order({ side: "sell", type: "stop", stopPrice: 99.48, status: "new" })] })];
  await r.at("14:38:00");
  assert.equal((await r.store.getOrder(row.clientOrderId))!.status, "filled");

  // Michael types stop; a later breakout is refused
  r.ownerSays("stop", "14:39:00");
  await r.at("14:39:10");
  assert.equal(((await r.store.getControl(CONTROL_STOP)) as StopFlag).on, true);
  await r.ramp("BBB", [...Array(12).fill(50), 50.6], "14:40:00");
  assert.equal(r.broker.calls.filter((c) => c.fn === "submitEntry").length, 1);
  assert.equal((await r.store.listRefusals(D)).at(-1)!.reason, "stop flag is set");
  await r.at("14:41:00");
  assert.ok(r.said("trading").some((t) => /^\*\*8:35:\d\d AM CT to 8:41:00 AM CT\*\*\n- 1 entry sent: 1 still working$/.test(t)), `trade news arrives as one digest post (no live update came for the fill here, only the sync): ${r.said("trading").slice(-2).join(" | ")}`);

  await r.at("20:54:00"); // 3:54 PM New York: not yet
  assert.equal(r.broker.count("submitSell"), 0);
  await r.at("20:55:00"); // close - 5 minutes
  assert.equal(r.broker.count("submitSell"), 1);
  assert.equal(r.broker.positions.length, 0);
  assert.ok((await r.store.getDay(D))!.phases.closeout);
  assert.equal(r.counts().streamStops, 1);

  await r.at("21:04:00");
  assert.equal(r.said("trading").filter((t) => t.includes("Daily summary")).length, 0, "not before close + 5");
  r.broker.account = { ...r.broker.account, equity: 20012 };
  await r.at("21:05:00");
  const summary = r.said("trading").find((t) => t.includes("Daily summary"))!;
  for (const w of ["AAA", "- 1 entry sent", "Refused entries: 1", "stop flag is set", "- Borrowing: ", "flat", "Speed", "- Fees (estimate): ", "Running total", "broke even"]) assert.ok(summary.includes(w), w);
  assert.ok(summary.endsWith("Research input for a human decision, never an instruction to act."), "the summary is research input (the footer rule)");
  await r.at("21:10:00");
  assert.equal(r.said("trading").filter((t) => t.includes("Daily summary")).length, 1, "the summary is posted once");
  assert.ok(r.pings.every((p) => p === "ok"));
  // after the close, the request for the next trading day goes out (none exists in this calendar, so nothing)
});

test("if limits are not all decided at the open: no trading, no stream, and a late approval is refused", async () => {
  const r = rig();
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve position", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:20Z");
  await r.at("14:15:00");
  await r.at("14:26:00"); // a stream may start while the day is still pending
  await r.at("14:30:00"); // the open
  assert.equal((await r.store.getDay(D))!.status, "lapsed");
  assert.ok(r.said("commands").some((t) => t.includes("will not trade today") && t.includes("not all decided") && t.includes("8:30 AM CT")));
  assert.equal(r.counts().streamStops >= 1, true, "prices stop");
  r.ownerSays("approve", "14:31:00");
  await r.at("14:31:10");
  assert.equal((await r.store.getDay(D))!.status, "lapsed");
  await r.ramp("AAA", [...Array(12).fill(100), 101], "14:40:00");
  assert.equal(r.broker.count("submitEntry"), 0);
  await r.at("20:55:00");
  await r.at("21:05:00");
  assert.ok(r.said("trading").some((t) => t.includes("No trading today")));
});

test("a restart in the middle of the morning does not repeat the request, the review or the screen", async () => {
  const first = rig();
  await first.at("2026-11-01T22:10:00Z");
  await first.at("13:30:00");
  await first.at("14:15:00");
  const second = rig({ store: first.store, broker: first.broker, bot: first.bot });
  await second.at("13:50:00");
  assert.equal(first.said("commands").filter((t) => t.includes("Suggested limits")).length, 1);
  assert.equal(first.said("commands").filter((t) => t.includes("Good morning")).length, 1);
  assert.equal(second.counts().screens, 0, "the stored live list is reused");
});

test("a non-trading day does nothing but answer commands and send the heartbeat", async () => {
  const r = rig();
  r.broker.calendar = []; // a holiday
  await r.at("13:30:00");
  await r.at("14:30:00");
  assert.equal(r.said("commands").length, 0);
  assert.equal(r.counts().screens, 0);
  r.ownerSays("status", "15:00:00");
  await r.at("15:00:10");
  assert.ok(r.said("commands").at(-1)!.includes("Status"));
  assert.ok(r.pings.length >= 3);
});

test("when the database is down the heartbeat says fail after three bad passes, and nothing trades", async () => {
  const r = rig();
  await r.at("13:30:00");
  r.store.failing = true;
  await r.at("13:31:00");
  await r.at("13:31:10");
  assert.equal(r.pings.filter((p) => p === "fail").length, 0, "one or two bad passes are not an alarm");
  await r.at("13:31:20");
  assert.equal(r.pings.at(-1), "fail");
  assert.equal(r.broker.count("submitEntry"), 0);
});

test("the ok heartbeat goes out about every 30 seconds, not every pass", async () => {
  const r = rig();
  await r.at("13:00:00");
  await r.at("13:00:05");
  await r.at("13:00:10");
  assert.equal(r.pings.length, 1);
  await r.at("13:00:31");
  assert.equal(r.pings.length, 2);
});

test("with the database down at the close, the broker's own clock still triggers the close-out", async () => {
  const r = rig();
  await r.at("13:30:00");
  r.store.failing = true;
  r.broker.positions = [{ symbol: "AAA", qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 }];
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("20:40:00");
  assert.equal(r.broker.count("submitSell"), 0, "not yet near the close");
  await r.at("20:56:00");
  assert.equal(r.broker.count("submitSell"), 1);
  assert.equal(r.broker.positions.length, 0);
  await r.at("20:56:10");
  assert.equal(r.broker.count("submitSell"), 1, "only once");
});

test("a close-out that cannot get flat is retried, is not recorded as done, tells Michael by name, and the heartbeat says fail until flat", async () => {
  const r = rig();
  await r.at("13:30:00");
  r.broker.clock = { ...r.broker.clock, isOpen: true };
  r.broker.positions = [{ symbol: "AAA", qty: 5, marketValue: 500, avgEntryPrice: 100, unrealizedPl: 0 }];
  await r.store.insertOrder({ clientOrderId: "cyrus-20261102-AAA-1", tradeDate: D, symbol: "AAA", qty: 5, referencePrice: 100, stopPrice: 98.5, status: "submitted", alpacaOrderId: null, filledQty: null, filledAvgPrice: null, note: null });
  let works = false;
  r.broker.onSell = async () => { if (!works) throw new Error("rejected (test)"); };
  await r.at("20:55:00");
  assert.equal((await r.store.getDay(D))!.phases.closeout, undefined, "not recorded as done");
  const alert = r.bot.posts.find((p) => p.channel === "alerts" && p.text.includes("NOT FLAT"))!;
  assert.ok(alert.text.includes("Michael") && alert.mention, "named, and mentioned so the phone buzzes");
  await r.at("20:55:05");
  assert.equal(r.pings.at(-1), "fail");
  const attempts = r.broker.count("submitSell");
  await r.at("20:55:10");
  assert.equal(r.broker.count("submitSell"), attempts, "waits 20 seconds between tries before the close");
  await r.at("20:55:30");
  assert.ok(r.broker.count("submitSell") > attempts, "tries again");
  assert.equal(r.said("alerts").filter((t) => t.includes("NOT FLAT")).length, 1, "reported once, not every try");
  works = true;
  await r.at("20:56:00");
  assert.equal((await r.store.getDay(D))!.phases.closeout, undefined, "item 3 of 2026-11-13: the third try waits 40 seconds after the second");
  // The redesign of 2026-11-14 (decision 6 with change B): the retry is a P1 try of the shared budget, reserving the last try's cost (49
  // requests here) against the minute. The second try's 49 fill the minute until 20:56:30, so the third waits for room (not an attempt
  // meanwhile); it is never refused from 2:58 PM Central.
  await r.at("20:56:10");
  assert.equal((await r.store.getDay(D))!.phases.closeout, undefined, "the retry waits for room in the shared budget's minute");
  await r.at("20:56:30"); // the retry goes through (the broker still says open)
  assert.ok((await r.store.getDay(D))!.phases.closeout, "recorded once flat");
  await r.at("20:56:40");
  assert.notEqual(r.pings.at(-1), "fail");
});

test("a stopped worker stops pinging, which is what the heartbeat service watches for", async () => {
  const r = rig();
  await r.at("13:30:00");
  const n = r.pings.length;
  r.worker.stop();
  await settle();
  assert.equal(r.pings.length, n, "no pings after stop");
});
