// Michael's item 4 of 2026-12-04 (about 8:50 AM CT): "the sell gate refuses a sell quantity that is not a valid number (same row and alert
// as item 3), and the 10-minute alert limit starts only after a Discord post succeeds. The trailing stop's raise is not covered."
// Also his "At most one alert per stock every 10 minutes: OK" of the same time. The backoff after a failed post is Michael's (2026-12-04,
// about 9:40 AM CT, item 1: "keep the backoff (my retry rule), starting at 30 seconds and doubling, but capped at 2 minutes instead of
// 10"), as is one post waiting at a time per stock (item 2: "fine"); the 10-minute limit for a post that never answers is the builder's.
// His item 3 of 9:40 AM CT: "the gate's plain order change (replace) also refuses a quantity that isn't a valid number."
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SellGate, INVALID_FREE_COUNT_ALERT_GAP_MS, invalidAlertRetryMs } from "../src/sells.ts";
import type { Position } from "../src/alpaca-trading.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const START = Date.UTC(2026, 11, 4, 17, 0);
const settle = () => new Promise<void>((r) => setImmediate(r));

// A gate whose Discord answers are chosen by the test: "ok" (true), "no" (false), "reject" (the post fails later), "throw" (at once) or
// "hang" (never answers; `answer` settles the oldest hanging post).
function world(answers: Array<"ok" | "no" | "reject" | "throw" | "hang"> = []) {
  const sim = new SimBroker(START);
  sim.cancelMs = 200;
  const events: Array<{ event: string; data: any }> = [];
  const log = (event: string, data?: Record<string, unknown>) => void events.push({ event, data });
  const posts: string[] = [];
  const hanging: Array<(ok: boolean) => void> = [];
  const say = (_channel: string, text: string): Promise<boolean> => {
    posts.push(text);
    const a = answers.shift() ?? "ok";
    if (a === "throw") throw new Error("say down at once (test)");
    if (a === "reject") return Promise.reject(new Error("say down (test)"));
    if (a === "hang") return new Promise<boolean>((r) => hanging.push(r));
    return Promise.resolve(a === "ok");
  };
  const gate = new SellGate({ broker: sim, say, nowMs: () => sim.simMs, log });
  const answer = (ok: boolean) => hanging.shift()!(ok);
  return { sim, events, posts, gate, answer };
}

async function holdFree(w: ReturnType<typeof world>, symbol: string, qty: number) {
  const id = clientOrderIdFor(D, symbol, 1);
  await w.sim.submitEntry({ symbol, qty, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  for (const o of w.sim.orders.filter((x) => x.symbol === symbol && x.side === "buy")) for (const l of o.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(300);
  w.gate.invalidate();
}

// The sell quantity.
for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
  test(`a sell quantity of ${String(bad)} is refused with its own row (invalidQty) and the alert; nothing is sent`, async () => {
    const w = world();
    await holdFree(w, "AAA", 10);
    const r = await w.gate.sell({ symbol: "AAA", qty: bad, clientOrderId: "cyrus-x-q-1", reason: "close-out" });
    assert.equal(r.status, "refused");
    const shown = bad !== bad ? "it is NaN, meaning not a number; only a finite number is valid" : bad > 0 ? "it is Infinity, meaning endlessly large; only a finite number is valid" : "it is minus Infinity, meaning endlessly far below zero; only a finite number is valid";
    assert.equal((r as any).reason, `refused a sell of AAA (close-out): the sell quantity is not a valid number (${shown}), so it cannot be checked`);
    assert.equal(w.sim.sellLog.length, 0, "nothing reached Alpaca");
    assert.equal(w.sim.oversellAttempts, 0);
    const rows = w.events.filter((e) => e.event === "sell_refused");
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0]!.data, { symbol: "AAA", qty: null, held: 10, reason: "close-out", invalidQty: String(bad), alerted: true });
    assert.equal(w.posts.length, 1);
    assert.equal(w.posts[0], `**Michael: refused a sell of AAA (close-out): the sell quantity is not a valid number (${shown}), so it cannot be checked.** Nothing was sent. This points to a fault in how the sale was sized; check the position at Alpaca.`);
    assert.ok(!w.posts[0]!.includes("short sale"), "not the short-sale alert");
    // A valid sell of the same symbol still goes out.
    assert.equal((await w.gate.sell({ symbol: "AAA", qty: 4, clientOrderId: "cyrus-x-q-2", reason: "close-out" })).status, "sent");
  });
}

test("a second invalid quantity of the same stock within 10 minutes is refused with a row but no new alert", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  await w.gate.sell({ symbol: "AAA", qty: Number.NaN, clientOrderId: "cyrus-x-q-8", reason: "close-out" });
  await settle();
  w.sim.advance(1_000);
  await w.gate.sell({ symbol: "AAA", qty: Number.POSITIVE_INFINITY, clientOrderId: "cyrus-x-q-9", reason: "close-out" });
  assert.deepEqual(w.events.filter((e) => e.event === "sell_refused").map((e) => [e.data.invalidQty, e.data.alerted]), [["NaN", true], ["Infinity", false]]);
  assert.equal(w.posts.length, 1);
  assert.equal(w.sim.sellLog.length, 0);
});

test("an infinite quantity against a position Alpaca reports as infinite shares with no free count is refused (it used to pass the count and be sent)", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  const read = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => (await read()).map((p: Position) => (p.symbol === "AAA" ? { ...p, qty: Number.POSITIVE_INFINITY, qtyAvailable: null } : p));
  w.gate.invalidate();
  const r = await w.gate.sell({ symbol: "AAA", qty: Number.POSITIVE_INFINITY, clientOrderId: "cyrus-x-q-10", reason: "daily loss stop (retry)" });
  assert.equal(r.status, "refused");
  assert.equal(w.sim.sellLog.length, 0, "nothing reached Alpaca");
  assert.equal(w.events.find((e) => e.event === "sell_refused")!.data.invalidQty, "Infinity");
});

test("when both the quantity and Alpaca's free count are invalid, the quantity refusal is the one recorded; nothing is sent", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  const read = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => (await read()).map((p: Position) => (p.symbol === "AAA" ? { ...p, qtyAvailable: Number.NaN } : p));
  w.gate.invalidate();
  assert.equal((await w.gate.sell({ symbol: "AAA", qty: Number.NaN, clientOrderId: "cyrus-x-q-11", reason: "close-out" })).status, "refused");
  const row = w.events.find((e) => e.event === "sell_refused")!.data;
  assert.equal(row.invalidQty, "NaN");
  assert.equal("invalidFreeCount" in row, false);
  assert.equal(w.sim.sellLog.length, 0);
});

test("a zero or negative sell quantity keeps the count's refusal (the short-sale row with open and unseen), as before", async () => {
  for (const qty of [0, -3]) {
    const w = world();
    await holdFree(w, "AAA", 10);
    assert.equal((await w.gate.sell({ symbol: "AAA", qty, clientOrderId: "cyrus-x-q-3", reason: "close-out" })).status, "refused");
    const row = w.events.find((e) => e.event === "sell_refused")!.data;
    assert.equal("invalidQty" in row, false);
    assert.equal(row.open, 0);
    assert.ok(w.posts[0]!.includes("short sale"));
  }
});

test("an invalid quantity and an invalid free count of the same symbol share the one alert per 10 minutes; another symbol has its own", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  await w.gate.sell({ symbol: "AAA", qty: Number.NaN, clientOrderId: "cyrus-x-q-4", reason: "close-out" });
  await settle();
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 1);
  w.gate.noteInvalidFreeCount("selling step", "BBB", Number.NaN, "close-out", 1);
  assert.deepEqual(w.events.filter((e) => e.event === "invalid_free_count").map((e) => [e.data.symbol, e.data.alerted]), [["AAA", false], ["BBB", true]]);
  assert.equal(w.posts.length, 2);
});

// The limit starts only after a post succeeds.
test("the 10 minutes start when Discord answers that the post succeeded, not when it was handed over", async () => {
  const w = world(["hang"]);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 1);
  w.sim.advance(5 * 60_000);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 2); // the first post still waiting: no second post
  assert.equal(w.posts.length, 1);
  w.answer(true); // succeeded 5 minutes after it was handed over
  await settle();
  w.sim.advance(INVALID_FREE_COUNT_ALERT_GAP_MS - 1);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 3);
  assert.equal(w.posts.length, 1, "inside 10 minutes from the success");
  w.sim.advance(1);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 4);
  assert.equal(w.posts.length, 2, "10 minutes after the success");
  assert.deepEqual(w.events.filter((e) => e.event === "invalid_free_count").map((e) => e.data.alerted), [true, false, false, true]);
});

for (const failure of ["no", "reject", "throw"] as const) {
  test(`a failed post (${failure}) does not start the 10 minutes: the next alert goes after 30 s, then 60 s after a second failure`, async () => {
    const w = world([failure, failure, "ok"]);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    await settle();
    w.sim.advance(30_000 - 1);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    assert.equal(w.posts.length, 1, "inside the 30 s after the first failure");
    w.sim.advance(1);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    assert.equal(w.posts.length, 2, "30 s after the first failure");
    await settle();
    w.sim.advance(60_000 - 1);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    assert.equal(w.posts.length, 2, "inside the 60 s after the second failure");
    w.sim.advance(1);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    assert.equal(w.posts.length, 3, "60 s after the second failure");
    await settle(); // this one succeeded: now the 10 minutes
    w.sim.advance(INVALID_FREE_COUNT_ALERT_GAP_MS - 1);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    assert.equal(w.posts.length, 3);
    w.sim.advance(1);
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    assert.equal(w.posts.length, 4);
    assert.equal(w.events.filter((e) => e.event === "invalid_free_count").length, 7, "every row written");
  });
}

test("the wait after failed posts doubles from 30 s and stops at 2 minutes (Michael, 9:40 AM CT)", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 50].map(invalidAlertRetryMs), [30_000, 60_000, 120_000, 120_000, 120_000, 120_000]);
});

test("with Discord failing every time, alerts for one stock go at most every 2 minutes after the first two tries", async () => {
  const w = world(Array(10).fill("no"));
  const at: number[] = [];
  for (let s = 0; s <= 600; s++) {
    const before = w.posts.length;
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", Number.NaN, "daily loss stop (retry)");
    if (w.posts.length > before) at.push(s);
    await settle();
    w.sim.advance(1_000);
  }
  assert.deepEqual(at, [0, 30, 90, 210, 330, 450, 570]);
});

// The plain order change (replace), Michael's item 3 of 9:40 AM CT.
for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
  test(`a replace with a quantity of ${String(bad)} is refused with invalidQty and the alert; nothing reaches Alpaca`, async () => {
    const w = world();
    const id = clientOrderIdFor(D, "AAA", 1);
    await w.sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
    w.sim.fillEntry(id, 20);
    const tp = w.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id;
    const r = await w.gate.replace({ orderId: tp, symbol: "AAA", qty: bad, limitPrice: 19.99, reason: "test" });
    assert.equal(r.status, "refused");
    const shown = bad !== bad ? "it is NaN, meaning not a number; only a finite number is valid" : bad > 0 ? "it is Infinity, meaning endlessly large; only a finite number is valid" : "it is minus Infinity, meaning endlessly far below zero; only a finite number is valid";
    assert.equal((r as any).reason, `refused a replace for AAA (test): the quantity is not a valid number (${shown}), so it cannot be checked`);
    assert.equal(w.sim.replaceLog.length, 0, "nothing reached Alpaca");
    const row = w.events.find((e) => e.event === "replace_refused")!.data;
    assert.deepEqual(row, { symbol: "AAA", orderId: tp, qty: null, held: 10, reason: "test", invalidQty: String(bad), alerted: true });
    assert.equal(w.posts.length, 1);
    assert.ok(w.posts[0]!.includes("This points to a fault in the shares the order change named; check the order at Alpaca."));
    // A valid replace of the same order still goes.
    assert.equal((await w.gate.replace({ orderId: tp, symbol: "AAA", qty: 10, limitPrice: 19.99, reason: "test" })).status, "sent");
  });
}

test("a second invalid replace quantity of the same stock within 10 minutes is refused with a row but no new alert", async () => {
  const w = world();
  const id = clientOrderIdFor(D, "AAA", 1);
  await w.sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  const tp = w.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id;
  await w.gate.replace({ orderId: tp, symbol: "AAA", qty: Number.NaN, limitPrice: 19.99, reason: "test" });
  await settle();
  w.sim.advance(1_000);
  await w.gate.replace({ orderId: tp, symbol: "AAA", qty: Number.NaN, limitPrice: 19.99, reason: "test" });
  assert.deepEqual(w.events.filter((e) => e.event === "replace_refused").map((e) => e.data.alerted), [true, false]);
  assert.equal(w.posts.length, 1);
  assert.equal(w.sim.replaceLog.length, 0);
});

test("a replace with an infinite quantity against a position reported as infinite shares is refused by the new check", async () => {
  const w = world();
  const id = clientOrderIdFor(D, "AAA", 1);
  await w.sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  const read = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => (await read()).map((p: Position) => (p.symbol === "AAA" ? { ...p, qty: Number.POSITIVE_INFINITY, qtyAvailable: null } : p));
  w.gate.invalidate();
  const tp = w.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id;
  assert.equal((await w.gate.replace({ orderId: tp, symbol: "AAA", qty: Number.POSITIVE_INFINITY, limitPrice: 19.99, reason: "test" })).status, "refused");
  assert.equal(w.events.find((e) => e.event === "replace_refused")!.data.invalidQty, "Infinity");
  assert.equal(w.sim.replaceLog.length, 0);
});

test("other replace refusals are unchanged (no invalidQty, no alert), and the trailing stop's raise does not use the new check", async () => {
  const w = world();
  const id = clientOrderIdFor(D, "AAA", 1);
  await w.sim.submitEntry({ symbol: "AAA", qty: 10, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  const tp = w.sim.orders[0]!.legs.find((l) => l.type === "limit")!.id;
  assert.equal((await w.gate.replace({ orderId: tp, symbol: "AAA", qty: 11, limitPrice: 19.99, reason: "test" })).status, "refused");
  const row = w.events.find((e) => e.event === "replace_refused")!.data;
  assert.equal(row.why, "11 AAA named, 10 held");
  assert.equal("invalidQty" in row, false);
  assert.equal(w.posts.length, 0, "no alert");
  const src = readFileSync(new URL("../src/sells.ts", import.meta.url), "utf8");
  const raise = src.slice(src.indexOf("  private async runRaise("), src.indexOf("  replace(req:"));
  assert.ok(raise.length > 0 && !raise.includes("Number.isFinite(req.qty)"), "the raise has no invalid quantity check of its own");
});

test("a post that never answers holds the next alert back for at most 10 minutes; its late answer then changes nothing", async () => {
  const w = world(["hang", "ok"]);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 1);
  w.sim.advance(INVALID_FREE_COUNT_ALERT_GAP_MS - 1);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 2);
  assert.equal(w.posts.length, 1);
  w.sim.advance(1);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 3);
  assert.equal(w.posts.length, 2, "the stuck post no longer holds it back");
  await settle(); // the second post succeeded: 10 minutes from now
  w.answer(false); // the first post's late failure belongs to an earlier try: ignored
  await settle();
  w.sim.advance(30_000);
  w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, "close-out", 4);
  assert.equal(w.posts.length, 2, "still inside the 10 minutes of the second post's success");
});

test("the gate's own invalid free count refusal uses the same limit: a failed post lets the next refusal alert after 30 s", async () => {
  const w = world(["no", "ok"]);
  await holdFree(w, "AAA", 10);
  const read = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => (await read()).map((p: Position) => (p.symbol === "AAA" ? { ...p, qtyAvailable: Number.NaN } : p));
  w.gate.invalidate();
  await w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-q-5", reason: "close-out" });
  await settle();
  await w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-q-6", reason: "close-out" });
  w.sim.advance(30_000);
  await w.gate.sell({ symbol: "AAA", qty: 1, clientOrderId: "cyrus-x-q-7", reason: "close-out" });
  assert.deepEqual(w.events.filter((e) => e.event === "sell_refused").map((e) => e.data.alerted), [true, false, true]);
  assert.equal(w.posts.length, 2);
  assert.equal(w.sim.sellLog.length, 0);
});
