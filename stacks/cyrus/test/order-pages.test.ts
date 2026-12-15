// Michael's paging fix of 2026-12-15 (about 10:36 AM CT): "Every reader of Alpaca's order list keeps paging until a page comes back
// empty, never stopping because a page is under 500. One shared helper, used everywhere." These are the shared helper's own tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageOrders, orderPageWaitMs, orderTimeKey, MAX_ORDER_PAGES, ORDER_PAGES_TIME_LIMIT_MS } from "../src/order-pages.ts";

type O = { id: string; t: string };
const at = (i: number) => new Date(Date.UTC(2026, 11, 15, 15, 0, 0, i)).toISOString();
const orders = (from: number, n: number): O[] => Array.from({ length: n }, (_, i) => ({ id: `o${from + i}`, t: at(from + i) }));

// A fake Alpaca: answers each page in turn and records the `after` it was asked with.
function fakeAlpaca(pages: O[][]) {
  const asked: string[] = [];
  const fetchPage = async (after: string) => {
    asked.push(after);
    const next = pages.shift();
    if (!next) throw new Error("unexpected extra page");
    return next;
  };
  return { asked, fetchPage };
}
function run(pages: O[][], extra: Partial<Parameters<typeof pageOrders<O>>[0]> = {}) {
  const a = fakeAlpaca(pages);
  const waits: number[] = [];
  let clock = 0;
  const p = pageOrders<O>({ after: "2026-12-15T14:00:00.000Z", fetchPage: a.fetchPage, idOf: (o) => o.id, timeOf: (o) => o.t, now: () => clock, sleep: async (ms) => { waits.push(ms); clock += ms; }, ...extra });
  return { p, asked: a.asked, waits };
}

test("a short page is not the end: it keeps asking until a page brings no new order (the cut nested pages measured on 2026-12-15)", async () => {
  const p1 = orders(0, 149), p2 = orders(149, 166), p3 = orders(315, 33);
  const { p, asked } = run([p1, p2, p3, [p3[32]!]]);
  const r = await p;
  assert.equal(r.orders.length, 348);
  assert.equal(r.complete, true);
  assert.equal(r.stoppedBy, "end");
  assert.equal(r.pages, 4, "three pages under 500 and the page that brought only the last order again");
  assert.deepEqual(asked.slice(1), [at(148), at(314), at(347)], "each page starts after the last order's time");
});

test("an empty page ends it as complete, and an empty first page is a complete empty list", async () => {
  const a = await run([orders(0, 3), []]).p;
  assert.deepEqual([a.orders.length, a.complete, a.pages, a.stoppedBy], [3, true, 2, "end"]);
  const b = await run([[]]).p;
  assert.deepEqual([b.orders.length, b.complete, b.pages, b.stoppedBy], [0, true, 1, "end"]);
});

test("an order seen twice is kept once, and the later copy is the one kept", async () => {
  const later = { id: "o2", t: at(2), state: "filled" } as O & { state: string };
  const r = await run([orders(0, 3), [later, ...orders(3, 2)], []]).p;
  assert.equal(r.orders.length, 5);
  assert.equal((r.orders.find((o) => o.id === "o2") as O & { state?: string }).state, "filled");
});

test("the page limit stops it as incomplete; a caller's limit is held between 1 and 50", async () => {
  const endless = Array.from({ length: 60 }, (_, k) => orders(k * 10, 10));
  const a = await run(endless.slice(), { maxPages: 2 }).p;
  assert.deepEqual([a.complete, a.pages, a.stoppedBy, a.orders.length], [false, 2, "page limit", 20]);
  const b = await run(endless.slice(), { maxPages: 80, timeLimitMs: 10_000_000 }).p;
  assert.equal(MAX_ORDER_PAGES, 50, "Michael's example: at most 50 pages");
  assert.equal(b.pages, 50, "never more than 50 pages, whatever is asked");
  const d = await run(endless.slice(), { timeLimitMs: 10_000_000 }).p;
  assert.equal(d.pages, 50, "no limit asked: still 50 at most");
  assert.equal(b.complete, false);
  const c = await run(endless.slice(), { maxPages: 0 }).p;
  assert.equal(c.pages, 1, "at least one page is read");
  assert.equal(c.complete, false, "one page alone can never show the end");
});

test("the time limit stops it as incomplete before the next page; the first page is always asked", async () => {
  const endless = Array.from({ length: 10 }, (_, k) => orders(k * 10, 10));
  let clock = 0;
  const a = fakeAlpaca(endless);
  const r = await pageOrders<O>({ after: "x", fetchPage: async (after) => { clock += 20_000; return a.fetchPage(after); }, idOf: (o) => o.id, timeOf: (o) => o.t, now: () => clock, sleep: async () => {}, timeLimitMs: 30_000 });
  assert.deepEqual([r.complete, r.pages, r.stoppedBy], [false, 2, "time limit"]);
  assert.equal(ORDER_PAGES_TIME_LIMIT_MS, 30_000);
});

test("a page whose last order does not move the cursor stops it as incomplete (never a loop)", async () => {
  const same = [{ id: "a", t: "2026-12-15T14:00:00.000Z" }, { id: "b", t: "2026-12-15T14:00:00.000Z" }];
  const r = await run([same]).p;
  assert.deepEqual([r.complete, r.stoppedBy, r.pages], [false, "cursor stuck", 1]);
  const noTime = await run([[{ id: "a", t: "" }]]).p;
  assert.deepEqual([noTime.complete, noTime.stoppedBy], [false, "cursor stuck"]);
});

test("the cursor never goes back: the next page starts after the page's latest order, and a page whose latest is not later stops it as incomplete", async () => {
  // The last row is older than another row on its page: the cursor is the latest, not the last.
  const p1 = [{ id: "a", t: at(5) }, { id: "b", t: at(9) }, { id: "c", t: at(7) }];
  const { p, asked } = run([p1, [{ id: "c", t: at(7) }], ]);
  const r = await p;
  assert.equal(asked[1], at(9));
  assert.deepEqual([r.complete, r.stoppedBy], [true, "end"]);
  // A page of new orders, all older than the cursor: stopped, not complete, and no third page asked.
  const back = run([orders(10, 3), [{ id: "x", t: at(1) }, { id: "y", t: at(2) }]]);
  const rb = await back.p;
  assert.deepEqual([rb.complete, rb.stoppedBy, rb.pages], [false, "cursor stuck", 2]);
});

test("times compare to the microsecond (Alpaca's), which Date.parse would lose", async () => {
  assert.ok(orderTimeKey("2026-12-15T14:40:17.428029Z")! > orderTimeKey("2026-12-15T14:40:17.428Z")!);
  assert.ok(orderTimeKey("2026-12-15T14:40:17.4Z")! > orderTimeKey("2026-12-15T14:40:17.39999Z")!);
  assert.equal(orderTimeKey("2026-12-15T14:40:17Z"), "2026-12-15T14:40:17.000000000");
  assert.equal(orderTimeKey("not a time"), null);
  // Two pages inside one millisecond still move the cursor on.
  const a = [{ id: "m1", t: "2026-12-15T15:00:00.123401Z" }];
  const b = [{ id: "m2", t: "2026-12-15T15:00:00.123402Z" }];
  const r = await run([a, b, b]).p;
  assert.deepEqual([r.orders.length, r.complete, r.pages], [2, true, 3]);
});

test("the backoff: no wait before pages 1 and 2, then 250 ms doubling to at most 2 s", async () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 20].map(orderPageWaitMs), [0, 0, 250, 500, 1000, 2000, 2000, 2000]);
  const two = run([orders(0, 5), []]);
  await two.p;
  assert.deepEqual(two.waits, [], "a normal read waits for nothing");
  const many = run([orders(0, 5), orders(5, 5), orders(10, 5), orders(15, 5), orders(20, 5), []], { timeLimitMs: 1_000_000 });
  await many.p;
  assert.deepEqual(many.waits, [250, 500, 1000, 2000]);
});

test("an error from a page is passed on, not swallowed", async () => {
  await assert.rejects(pageOrders<O>({ after: "x", fetchPage: async () => { throw new Error("Alpaca down"); }, idOf: (o) => o.id, timeOf: (o) => o.t, now: () => 0, sleep: async () => {} }), /Alpaca down/);
});
