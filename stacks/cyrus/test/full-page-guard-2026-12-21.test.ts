// The open-orders page guard (Michael's decisions of 2026-12-21, night): a row for every page of an open-orders read of 400 or more orders,
// exit legs returned with them counted, one early warning a day at 400 to 499, and at
// 500 or more at most one alert per kind of read every 5 minutes. Records and alerts only: these tests also
// prove that no read, request or sale changes with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { AlpacaTrading, OPEN_ORDERS_ALERT_LEGS, UNNAMED_OPEN_READ, type LargeOpenPage } from "../src/alpaca-trading.ts";
import { messagesFor } from "../src/discord.ts";
import { ALERT_FIRST_WAIT_MS, ALERT_MAX_WAIT_MS, ALERT_TRIES_MAX, FULL_ALERT_GAP_MS, OpenOrdersGuard, POST_GAP_MS, ROW_WAIT_MS, ROWS_WAITING_MAX, STEP_LIMIT_MS, earlyWarningText, fullAlertText, openOrdersAlertKey, openOrdersFullAlertKey } from "../src/open-orders-guard.ts";
import { SellGate } from "../src/sells.ts";
import { MemoryStore } from "../src/store.ts";
import { settings } from "./helpers.ts";

const T0 = Date.parse("2026-12-22T16:42:00.000Z"); // 10:42 AM CT
const DAY = 86_400_000;
const turns = async (n = 20) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r));
};

const rawOrder = (id: string, legs: number, over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, client_order_id: `cid-${id}`, symbol: "AAA", side: "buy", qty: "1", filled_qty: "0", status: "new", type: "limit", order_class: legs ? "bracket" : "", created_at: `2026-12-22T15:00:00.${id.padStart(6, "0")}Z`,
  ...(legs ? { legs: Array.from({ length: legs }, (_, i) => rawOrder(`${id}${i}`, 0, { side: "sell", status: "held" })) } : {}),
  ...over,
});
// `parents` orders sharing `legs` exit legs.
const page = (parents: number, legs: number) => Array.from({ length: parents }, (_, i) => rawOrder(String(i + 1), Math.floor(legs / parents) + (i < legs % parents ? 1 : 0)));

function client(pages: unknown[][], onLargeOpenPage?: (i: LargeOpenPage) => unknown, positions: unknown[] = []) {
  const sent: string[] = [];
  let n = 0;
  const impl = (async (url: URL | string, init?: RequestInit) => {
    const u = new URL(String(url));
    sent.push(`${init?.method ?? "GET"} ${u.pathname}${u.search} ${init?.body ?? ""}`);
    if (u.pathname === "/v2/positions") return new Response(JSON.stringify(positions));
    if (init?.method === "POST") return new Response(JSON.stringify(rawOrder("900", 0, { side: "sell", type: "market", status: "accepted" })));
    return new Response(JSON.stringify(pages[Math.min(n++, pages.length - 1)]));
  }) as typeof fetch;
  const c = new AlpacaTrading(settings, { fetchImpl: impl, retryDelayMs: 0, ...(onLargeOpenPage ? { onLargeOpenPage: onLargeOpenPage as (i: LargeOpenPage) => void } : {}) });
  return { c, sent };
}

const info = (over: Partial<LargeOpenPage> = {}): LargeOpenPage => ({ read: "the safety check before each sale", parents: 140, legs: 260, total: 400, page: 1, ...over });

const full = (over: Partial<LargeOpenPage> = {}): LargeOpenPage => info({ parents: 170, legs: 330, total: 500, ...over });

type Over = { post?: (text: string, n: number) => Promise<boolean>; storeRow?: (event: string, fields: Record<string, unknown>) => Promise<void> };
// A guard on a fake clock. `pass(ms)` moves the clock, ending each of the guard's waits at its own time.
function guard(store: MemoryStore, startMs = T0, over: Over = {}) {
  const clock = { t: startMs };
  const posts: string[] = [];
  const fly: string[] = [];
  const triedAt: number[] = [];
  let sleeps: Array<{ due: number; end: () => void }> = [];
  let under = 0;
  const most = { posts: 0 };
  const g = new OpenOrdersGuard({
    log: (_l, event) => void fly.push(event),
    storeRow: over.storeRow ?? ((event, fields) => store.addEvent("warn", event, fields)),
    store,
    post: async (text) => {
      triedAt.push(clock.t);
      most.posts = Math.max(most.posts, ++under);
      try {
        const ok = over.post ? await over.post(text, triedAt.length) : true;
        if (ok) posts.push(text);
        return ok;
      } finally {
        under--;
      }
    },
    now: () => new Date(clock.t),
    sleep: (ms) => new Promise<void>((end) => void sleeps.push({ due: clock.t + ms, end })),
  });
  const pass = async (ms: number) => {
    const until = clock.t + ms;
    await turns(8);
    for (;;) {
      const next = sleeps.filter((s) => s.due <= until).sort((a, b) => a.due - b.due)[0];
      if (!next) break;
      sleeps = sleeps.filter((s) => s !== next);
      clock.t = Math.max(clock.t, next.due);
      next.end();
      await turns(8);
    }
    clock.t = until;
  };
  const see = async (i: LargeOpenPage) => {
    g.seen(i);
    await turns(8);
  };
  return { g, posts, fly, triedAt, clock, pass, see, most };
}
const rowsOf = (s: MemoryStore, event: string) => s.events.filter((e) => e.event === event);
const stored = (text: string) => Number(/stored in the run log since [\w ]+: (\d+) \(/.exec(text)?.[1]);
const isEarly = (text: string) => /getting close to/.test(text);

test("399 counted legs do not trigger it and 400 do, with and without nested legs; 500 and over too", async () => {
  assert.equal(OPEN_ORDERS_ALERT_LEGS, 400);
  for (const [parents, legs, fires] of [[399, 0, false], [400, 0, true], [140, 259, false], [140, 260, true], [133, 266, false], [170, 329, true], [170, 330, true], [500, 0, true], [500, 1000, true]] as const) {
    const told: LargeOpenPage[] = [];
    const { c } = client([page(parents, legs)], (i) => told.push(i));
    const got = await c.listOrders("open", undefined, "x");
    assert.equal(got.length, parents);
    assert.deepEqual(told, fires ? [{ read: "x", parents, legs, total: parents + legs, page: 1 }] : [], `${parents} + ${legs}`);
  }
});

test("a paged read tells every page with its number; an unnamed read is still caught; all and closed reads never are", async () => {
  const told: LargeOpenPage[] = [];
  const { c } = client([page(500, 0), page(401, 0)], (i) => told.push(i));
  await c.listOrdersPaged("open", "2000-01-01T00:00:00Z", 5, "a paged read");
  assert.deepEqual(told.map((t) => [t.read, t.total, t.page]), [["a paged read", 500, 1], ["a paged read", 401, 2]]);
  told.length = 0;
  await client([page(400, 0)], (i) => told.push(i)).c.listOrders("open");
  await client([page(400, 0)], (i) => told.push(i)).c.listOrdersPaged("open", "2000-01-01T00:00:00Z");
  assert.deepEqual(told.map((t) => t.read), [UNNAMED_OPEN_READ, UNNAMED_OPEN_READ]);
  told.length = 0;
  await client([page(500, 500), []], (i) => told.push(i)).c.listOrdersPaged("all", "2000-01-01T00:00:00Z");
  await client([page(450, 0)], (i) => told.push(i)).c.listOrders("closed");
  await client([page(450, 0)], (i) => told.push(i)).c.listOrdersWindow("2026-12-22T00:00:00Z", "2026-12-23T00:00:00Z");
  assert.equal(told.length, 0);
});

test("the requests to Alpaca are byte for byte as before, and the orders returned are the same with no observer or a broken one", async () => {
  const plain = client([page(500, 100), page(170, 330)]);
  const want = await plain.c.listOrdersPaged("open", "2000-01-01T00:00:00Z", 5);
  assert.deepEqual(plain.sent, [
    "GET /v2/orders?status=open&limit=500&nested=true&direction=asc&after=2000-01-01T00%3A00%3A00Z ",
    "GET /v2/orders?status=open&limit=500&nested=true&direction=asc&after=2026-12-22T15%3A00%3A00.000500Z ",
  ]);
  const stray: unknown[] = [];
  const onStray = (e: unknown) => void stray.push(e);
  process.on("unhandledRejection", onStray);
  try {
    for (const broken of [() => { throw new Error("broken"); }, () => Promise.reject(new Error("rejecting")), () => new Promise(() => undefined)]) {
      const x = client([page(500, 100), page(170, 330)], broken);
      assert.deepEqual(await x.c.listOrdersPaged("open", "2000-01-01T00:00:00Z", 5, "named"), want);
      assert.deepEqual(x.sent, plain.sent);
    }
    const one = client([page(400, 0)]);
    await one.c.listOrders("open", undefined, "named");
    assert.deepEqual(one.sent, ["GET /v2/orders?status=open&limit=500&nested=true&direction=asc "]);
    await turns();
    assert.deepEqual(stray, []);
  } finally {
    process.off("unhandledRejection", onStray);
  }
});

test("a sale through the real client and sell gate is the same with no guard and with a store or Discord that throws, hangs or refuses", async () => {
  const sale = async (legs: number, g?: OpenOrdersGuard) => {
    const held = [{ symbol: "BBB", qty: "5", qty_available: "5", market_value: "50", avg_entry_price: "10", unrealized_pl: "0" }];
    const { c, sent } = client([page(140, legs)], g ? (i) => g.seen(i) : undefined, held);
    const gate = new SellGate({ broker: c, say: async () => true });
    const r = await gate.sell({ symbol: "BBB", qty: 5, clientOrderId: "cyrus-x-test-00000001", reason: "test" });
    await turns();
    return { r, sent };
  };
  const wants = new Map([[260, await sale(260)], [400, await sale(400)]]);
  for (const w of wants.values()) assert.equal(w.r.status, "sent");
  const stray: unknown[] = [];
  const onStray = (e: unknown) => void stray.push(e);
  process.on("unhandledRejection", onStray);
  try {
    const boom = () => { throw new Error("boom"); };
    const reject = async () => { throw new Error("reject"); };
    const hang = () => new Promise<never>(() => undefined);
    for (const f of [boom, reject, hang]) for (const [legs, want] of wants) {
      let slept = 0;
      const g = new OpenOrdersGuard({ log: f === boom ? boom : () => undefined, storeRow: f, store: { getControl: f, setControl: f }, post: f, now: () => new Date(T0), sleep: async () => void slept++ });
      assert.deepEqual(await sale(legs, g), want, f.name);
      assert.ok(slept > 0, "the guard did run");
    }
    const clockless = new OpenOrdersGuard({ log: boom, storeRow: boom, store: { getControl: boom, setControl: boom }, post: boom, now: boom });
    for (const [legs, want] of wants) assert.deepEqual(await sale(legs, clockless), want);
    assert.deepEqual(stray, []);
  } finally {
    process.off("unhandledRejection", onStray);
  }
});

test("seen returns before anything is logged, stored or posted", async () => {
  const s = new MemoryStore();
  const x = guard(s);
  x.g.seen(info());
  x.g.seen(full());
  assert.deepEqual([x.fly.length, s.events.length, x.posts.length], [0, 0, 0]);
  await x.pass(POST_GAP_MS);
  assert.deepEqual([rowsOf(s, "open_orders_large_page").length, x.posts.length], [2, 2]);
});

test("the early warning: one a day with its count, across a restart; a new day warns again", async () => {
  const s = new MemoryStore();
  const a = guard(s);
  await a.see(info());
  await a.see(info({ read: "the start-up protection check", parents: 499, legs: 0, total: 499 }));
  await a.pass(60 * 60_000);
  await a.see(info());
  assert.equal(a.posts.length, 1);
  assert.match(a.posts[0]!, /the safety check before each sale got 400 orders/);
  const at = "2026-12-22T16:42:00.000Z";
  assert.deepEqual(rowsOf(s, "open_orders_large_page").map((e) => e.data!.total), [400, 499, 400]);
  assert.deepEqual(rowsOf(s, "open_orders_alert").map((e) => [e.level, e.data]), [["warn", { date: "2026-12-22", at, ...info(), tries: 1 }]]);
  assert.deepEqual(s.control.get(openOrdersAlertKey("2026-12-22")), { date: "2026-12-22", at, ...info(), postedAt: at });
  const b = guard(s, T0 + 3_600_000);
  await b.see(info());
  assert.equal(b.posts.length, 0, "a restart the same day");
  await b.pass(DAY);
  await b.see(info());
  assert.equal(b.posts.length, 1);
});

test("a warning then 500 the same day, and 500 first then a 400s read: both are posted; 499 warns and 500 does not", async () => {
  const a = guard(new MemoryStore());
  await a.see(info({ legs: 359, total: 499 }));
  await a.pass(POST_GAP_MS);
  await a.see(full());
  assert.deepEqual(a.posts.map(isEarly), [true, false]);
  const b = guard(new MemoryStore());
  await b.see(full());
  await b.pass(POST_GAP_MS);
  await b.see(info());
  assert.deepEqual(b.posts.map(isEarly), [false, true]);
});

test("a read's second page is stored but posts nothing and is not counted as another read", async () => {
  const s = new MemoryStore();
  const x = guard(s);
  await x.see(full({ parents: 500, legs: 0 }));
  await x.see(info({ page: 2 }));
  await x.see(full({ page: 2 }));
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  assert.equal(rowsOf(s, "open_orders_large_page").length, 4);
  assert.deepEqual([x.posts.map(isEarly), x.posts.map(stored)], [[false, false], [1, 1]]);
});

test("500 or more: the same kind posts again at 5:00 and not at 4:59, with the number stored since its last alert, its count in the row", async () => {
  const s = new MemoryStore();
  const x = guard(s);
  await x.see(full());
  assert.equal(x.posts.length, 1);
  assert.match(x.posts[0]!, /I have no earlier alert about this check on record\. Reads of 500 or more by this check stored in the run log since I last started: 1 \(/);
  await x.see(full());
  await x.pass(FULL_ALERT_GAP_MS - 1_000);
  await x.see(full());
  assert.equal(x.posts.length, 1, "4:59");
  await x.pass(1_000);
  assert.equal(x.posts.length, 1, "nothing is posted without a read");
  await x.see(full({ legs: 350, total: 520 }));
  assert.equal(x.posts.length, 2, "5:00");
  assert.match(x.posts[1]!, /got 520 orders.*My last alert about this check was at 10:42 AM CT on 2026-12-22\. Reads of 500 or more by this check stored in the run log since then: 3 \(/);
  assert.equal(rowsOf(s, "open_orders_large_page").length, 4);
  const at = "2026-12-22T16:47:00.000Z";
  const row = { date: "2026-12-22", at, ...full({ legs: 350, total: 520 }), storedSinceLastAlert: 3, tries: 1, postedAt: at };
  assert.deepEqual(rowsOf(s, "open_orders_full_alert").map((e) => e.data!.storedSinceLastAlert), [1, 3]);
  assert.deepEqual(rowsOf(s, "open_orders_full_alert")[1]!.data, row);
  assert.deepEqual(s.control.get(openOrdersFullAlertKey(full().read)), row);
});

test("two kinds inside 5 minutes post one alert each, one after the other, each with its own number", async () => {
  const x = guard(new MemoryStore());
  for (const read of ["check one", "check two", "check two"]) x.g.seen(full({ read }));
  await turns();
  assert.equal(x.posts.length, 1, "the second waits its turn");
  x.g.seen(full({ read: "check two", legs: 400, total: 570 }));
  await x.pass(FULL_ALERT_GAP_MS - 1_000);
  assert.deepEqual(x.posts.map((p) => [/check one got/.test(p), stored(p)]), [[true, 1], [false, 3]]);
  assert.match(x.posts[1]!, /check two got 570 orders/, "the numbers of the moment it is posted");
  assert.equal(x.most.posts, 1);
});

test("hundreds of reads in a minute: every one stored, one alert, the next one carries the number", async () => {
  const s = new MemoryStore();
  const x = guard(s);
  for (let i = 0; i < 300; i++) {
    x.g.seen(full());
    await x.pass(200);
  }
  assert.equal(x.posts.length, 1);
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  assert.equal(rowsOf(s, "open_orders_large_page").length, 301);
  assert.equal(x.posts.length, 2);
  assert.equal(stored(x.posts[0]!) + stored(x.posts[1]!), 301);
});

test("a restart inside the 5 minutes posts no second full alert; after them it does, and says its number counts from the start", async () => {
  const s = new MemoryStore();
  const a = guard(s);
  await a.see(full());
  const b = guard(s, T0 + 60_000);
  await b.see(full());
  assert.equal(b.posts.length, 0);
  await b.pass(FULL_ALERT_GAP_MS - 60_000);
  await b.see(full());
  assert.equal(b.posts.length, 1);
  assert.match(b.posts[0]!, /My last alert about this check was at 10:42 AM CT on 2026-12-22\. .* since I last started: 2 \(/);
  // The mark unreadable: the alert is posted all the same, and says so.
  for (const get of [async () => { throw new Error("database down"); }, () => new Promise<never>(() => undefined)]) {
    s.getControl = get;
    const c = guard(s, T0 + 60_000);
    await c.see(full());
    await c.pass(ROW_WAIT_MS);
    assert.equal(c.posts.length, 1);
    assert.match(c.posts[0]!, /I could not look up whether I alerted about this check before/);
  }
});

test("a read whose row was not stored is not counted as stored, and a stuck row does not hold the alert", async () => {
  let n = 0;
  const x = guard(new MemoryStore(), T0, { storeRow: async () => { if (++n <= 2) throw new Error("database down"); } });
  await x.see(full());
  assert.equal(stored(x.posts[0]!), 0);
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  assert.equal(stored(x.posts[1]!), 1);
  const y = guard(new MemoryStore(), T0, { storeRow: () => new Promise(() => undefined) });
  await y.see(full());
  assert.equal(y.posts.length, 0);
  await y.pass(2 * ROW_WAIT_MS);
  assert.deepEqual(y.posts.map(stored), [0]);
});

test("a full alert Discord refuses is tried again with growing waits and current numbers, up to a limit; then only with a new read after the longest wait", async () => {
  const s = new MemoryStore();
  const x = guard(s, T0, { post: async (_t, n) => n >= 3 });
  await x.see(full());
  await x.see(full({ legs: 380, total: 550 }));
  await x.pass(90_000);
  assert.deepEqual(x.triedAt.map((t) => t - T0), [0, 30_000, 90_000]);
  assert.match(x.posts[0]!, /got 550 orders/);
  assert.equal(stored(x.posts[0]!), 2);

  const never = new MemoryStore();
  const y = guard(never, T0, { post: async () => false });
  await y.see(full());
  while (rowsOf(never, "open_orders_alert_not_posted").length === 0 && y.clock.t < T0 + DAY) await y.pass(60_000);
  await y.see(full());
  await y.pass(ALERT_MAX_WAIT_MS - 120_000);
  await y.see(full());
  assert.equal(y.triedAt.length, ALERT_TRIES_MAX, "given up: silent until the longest wait has passed");
  await y.pass(120_000);
  assert.equal(Math.max(...y.triedAt.slice(1).map((t, i) => t - y.triedAt[i]!)), ALERT_MAX_WAIT_MS);
  assert.equal(rowsOf(never, "open_orders_alert_not_posted")[0]!.data!.storedSinceLastAlert, 1);
  await y.see(full());
  await y.pass(1_000);
  await y.see(full());
  assert.equal(y.triedAt.length, ALERT_TRIES_MAX + 1, "a new read starts one new try");
});

test("Discord hanging: the guard never has two posts under way within a post's own time limit, and a late answer stops the retry", async () => {
  let answer: (ok: boolean) => void = () => undefined;
  const x = guard(new MemoryStore(), T0, { post: () => new Promise<boolean>((r) => (answer = r)) });
  for (let i = 0; i < 200; i++) x.g.seen(full({ read: `check ${i % 5}` }));
  x.g.seen(info());
  await x.pass(STEP_LIMIT_MS - 1);
  assert.equal(x.triedAt.length, 1);
  const one = guard(new MemoryStore(), T0, { post: () => new Promise<boolean>((r) => (answer = r)) });
  await one.see(full());
  await one.pass(STEP_LIMIT_MS);
  answer(true);
  await one.pass(DAY);
  assert.equal(one.triedAt.length, 1);
});

test("the early warning's retries: growing waits, a limit, current numbers; a mark that fails to be written or read posts no second warning", async () => {
  const s = new MemoryStore();
  const x = guard(s, T0, { post: async (_t, n) => n >= 3 });
  await x.see(info());
  await x.see(info({ legs: 310, total: 450 }));
  await x.pass(90_000);
  assert.deepEqual(x.triedAt.map((t) => t - T0), [0, 30_000, 90_000]);
  assert.match(x.posts[0]!, /got 450 orders/);
  assert.deepEqual([rowsOf(s, "open_orders_alert")[0]!.data!.tries, rowsOf(s, "open_orders_alert")[0]!.data!.total], [3, 450]);

  const never = new MemoryStore();
  const y = guard(never, Date.parse("2026-12-22T05:01:00.000Z"), { post: async () => false }); // just after midnight in New York
  await y.see(info());
  await y.pass(20 * 3_600_000);
  await y.see(info());
  assert.equal(y.triedAt.length, ALERT_TRIES_MAX, "a later read the same day starts no new round of tries");
  assert.equal(rowsOf(never, "open_orders_alert_not_posted")[0]!.data!.total, 400);

  for (const part of ["setControl", "getControl"] as const) {
    const m = new MemoryStore();
    let fails = 2;
    const was = (m[part] as (...a: unknown[]) => Promise<unknown>).bind(m);
    (m as unknown as Record<string, unknown>)[part] = async (...a: unknown[]) => {
      if (fails-- > 0) throw new Error("database down");
      return was(...a);
    };
    const z = guard(m);
    await z.see(info());
    assert.equal(z.posts.length, part === "setControl" ? 1 : 0, "with the mark unreadable nothing is posted yet");
    await z.pass(3_600_000);
    assert.equal(z.posts.length, 1);
    assert.equal(rowsOf(m, "open_orders_alert").length, 1);
    assert.ok(m.control.has(openOrdersAlertKey("2026-12-22")));
  }

  const late = new MemoryStore();
  const w = guard(late, Date.parse("2026-12-23T04:59:50.000Z"), { post: async () => false }); // 11:59:50 PM in New York
  await w.see(info());
  await w.pass(3_600_000);
  assert.equal(w.triedAt.length, 1);
  assert.match(String(rowsOf(late, "open_orders_alert_not_posted")[0]!.data!.error), /the date changed/);
});

test("rows go to the store one at a time; past the waiting limit they are counted on the next row, not lost silently", async () => {
  const kept: Array<Record<string, unknown>> = [];
  let open = 0;
  let most = 0;
  let release: () => void = () => undefined;
  const first = new Promise<void>((r) => (release = r));
  const x = guard(new MemoryStore(), T0, { storeRow: async (_e, f) => {
    most = Math.max(most, ++open);
    await first;
    open--;
    kept.push(f);
  } });
  const n = ROWS_WAITING_MAX + 10;
  for (let i = 0; i < n; i++) x.g.seen(info());
  await turns(5);
  release();
  await turns(50);
  assert.equal(x.posts.length, 1);
  assert.equal(most, 1);
  const leftOut = kept.reduce((t, f) => t + Number(f.rowsLeftOut ?? 0), 0);
  assert.ok(leftOut > 0);
  assert.equal(kept.filter((f) => f.tries === undefined).length + leftOut, n);
  assert.equal(x.fly.filter((e) => e === "open_orders_large_page").length, n, "every one is in Fly's log");
});

test("reads stored while a post is under way are left for the next alert, none lost and none named twice", async () => {
  let answer: (ok: boolean) => void = () => undefined;
  const x = guard(new MemoryStore(), T0, { post: () => new Promise<boolean>((r) => (answer = r)) });
  await x.see(full());
  assert.equal(x.triedAt.length, 1);
  await x.see(full());
  await x.see(full());
  answer(true);
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  answer(true);
  await turns();
  assert.deepEqual(x.posts.map(stored), [1, 3]);
});

test("rows left out are still owed after a write that fails, and the next row stored carries them", async () => {
  const kept: Array<Record<string, unknown>> = [];
  let release: () => void = () => undefined;
  const first = new Promise<void>((r) => (release = r));
  let n = 0;
  const s = new MemoryStore();
  s.control.set(openOrdersAlertKey("2026-12-22"), { posted: true });
  const x = guard(s, T0, { storeRow: async (_e, f) => {
    n++;
    if (n === 1) await first;
    if (n === 2 || n === 3) throw new Error("database down"); // the first write that owes the left-out rows, and the one after it
    kept.push(f);
  } });
  for (let i = 0; i < ROWS_WAITING_MAX + 4; i++) x.g.seen(info());
  await turns(5);
  release();
  await turns(50);
  const owed = kept.map((f) => f.rowsLeftOut).filter((v) => v !== undefined);
  assert.equal(owed.length, 1);
  assert.equal(kept.length + 2 + Number(owed[0]), ROWS_WAITING_MAX + 4);
});

test("the clock moved back: a full alert is not silenced until the old time comes round again", async () => {
  const x = guard(new MemoryStore());
  await x.see(full());
  await x.pass(POST_GAP_MS);
  x.clock.t = T0 - 3_600_000;
  await x.see(full());
  assert.equal(x.posts.length, 2);
  await x.pass(FULL_ALERT_GAP_MS - 1_000);
  await x.see(full());
  assert.equal(x.posts.length, 2, "then every 5 minutes on the new clock");
  await x.pass(1_000);
  await x.see(full());
  assert.equal(x.posts.length, 3);
});

test("everything the guard asks of the database goes one at a time, marks before waiting rows, and a stuck call holds an alert only so long", async () => {
  const s = new MemoryStore();
  let open = 0;
  let most = 0;
  const order: string[] = [];
  const slow = <A extends unknown[], T>(name: string, f: (...a: A) => Promise<T>) => async (...a: A): Promise<T> => {
    order.push(name);
    most = Math.max(most, ++open);
    await new Promise((r) => setImmediate(r));
    open--;
    return f(...a);
  };
  s.getControl = slow("read", s.getControl.bind(s)) as typeof s.getControl;
  s.setControl = slow("mark", s.setControl.bind(s));
  const x = guard(s, T0, { storeRow: slow("row", (e: string, f: Record<string, unknown>) => s.addEvent("warn", e, f)) });
  for (let i = 0; i < 33; i++) x.g.seen(full({ read: `check ${i % 11}` }));
  x.g.seen(info());
  await turns(200);
  await x.pass(60_000);
  await turns(50);
  assert.equal(most, 1);
  assert.equal(x.posts.length, 12);
  assert.equal(order.slice(0, 13).filter((o) => o === "read").length, 12, "every mark read comes before the second row");
  assert.equal(order.filter((o) => o === "mark").length, 12);

  // A row that never answers: the early warning, which must read its mark, goes out once that row is given up.
  let calls = 0;
  const y = guard(new MemoryStore(), T0, { storeRow: () => (++calls === 1 ? new Promise<void>(() => undefined) : Promise.resolve()) });
  await y.see(info());
  assert.equal(y.posts.length, 0);
  await y.pass(STEP_LIMIT_MS);
  assert.equal(y.posts.length, 1);
});

test("Discord's yes after the time limit ends the wait for a retry, so the kind can alert again 5 minutes later", async () => {
  const answers: Array<(ok: boolean) => void> = [];
  const x = guard(new MemoryStore(), T0, { post: () => new Promise<boolean>((r) => void answers.push(r)) });
  await x.see(full());
  for (let i = 0; i < 6; i++) await x.pass(STEP_LIMIT_MS + ALERT_FIRST_WAIT_MS * 2 ** i); // six tries unanswered: the next wait is 30 minutes
  await x.pass(STEP_LIMIT_MS);
  assert.equal(answers.length, 7);
  answers[6]!(true);
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  await turns();
  assert.equal(answers.length, 8);

  // The early warning too: its mark is written at once, not after the wait.
  const s = new MemoryStore();
  const y = guard(s, T0, { post: () => new Promise<boolean>((r) => void answers.push(r)) });
  await y.see(info());
  await y.pass(STEP_LIMIT_MS);
  answers[8]!(true);
  await turns();
  assert.ok(s.control.has(openOrdersAlertKey("2026-12-22")));
});

test("the alerts' words: what is and is not known, paper only, no dashes", () => {
  const row = (total: number) => ({ date: "2026-12-22", at: "2026-12-22T16:42:00.000Z", ...info({ parents: 140, legs: total - 140, total }) });
  const early = earlyWarningText(row(499));
  assert.match(early, /I do not know of any order missing from this read/);
  assert.match(early, /this early warning at most once a day/);
  assert.doesNotMatch(early, /has reached|may be missing/);
  // 11:30 PM Central on the 22nd is already the 23rd in New York.
  const late = { ...row(500), date: "2026-12-23", at: "2026-12-23T05:30:00.000Z" };
  for (const t of [earlyWarningText(late), fullAlertText(late, 1, "last alert", Date.parse("2026-12-23T05:20:00.000Z"))]) {
    assert.match(t, /At 11:30 PM CT on 2026-12-22, /);
    assert.doesNotMatch(t, /2026-12-23/);
  }
  const fulls = [fullAlertText(row(500), 1, "start", null), fullAlertText(row(500), 300, "last alert", T0 - 300_000), fullAlertText(row(700), 2, "start", undefined)];
  for (const t of fulls) {
    assert.match(t, /has reached Alpaca's limit of 500/);
    assert.match(t, /some open orders may be missing from that read/);
    assert.doesNotMatch(t, /once a day/);
  }
  for (const t of [early, ...fulls]) {
    const sent = messagesFor("alerts", t);
    assert.equal(sent.length, 1);
    assert.match(sent[0]!, /nothing was changed or sold because of it/);
    assert.ok(sent[0]!.endsWith("\nPaper trading only."));
    assert.doesNotMatch(sent[0]!, /[\u2013\u2014]/);
  }
});

// ---- structure ----
const SRC = new URL("../src/", import.meta.url);
const files = readdirSync(SRC, { recursive: true }).map(String).filter((f) => f.endsWith(".ts"));
const code = (f: string) => readFileSync(new URL(f, SRC), "utf8").replace(/^\s*\/\/.*$/gm, "");

// The arguments of the call whose opening bracket is at `i`, split at top-level commas (quotes and brackets respected).
function args(t: string, i: number): string[] {
  const out = [""];
  let depth = 0;
  let quote = "";
  for (let k = i + 1; k < t.length; k++) {
    const c = t[k]!;
    if (quote) {
      if (c === quote && t[k - 1] !== "\\") quote = "";
    } else if (`"'\``.includes(c)) quote = c;
    else if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) {
      if (depth-- === 0) break;
    } else if (c === "," && depth === 0) {
      out.push("");
      continue;
    }
    out[out.length - 1] += c;
  }
  return out.map((a) => a.trim()).filter((a) => a !== "");
}
// Every broker read of the order list in `t` that breaks the rule: a literal status, and for "open" its own plain-text name.
function problems(t: string): { bad: string[]; names: string[] } {
  const bad: string[] = [];
  const names: string[] = [];
  for (const m of t.matchAll(/([\w.!?)\]]+)\s*\.\s*(listOrders|listOrdersPaged)\b(\s*!?\s*(?:\?\.\s*)?\()?/g)) {
    if (/(^|\.)(store|inner)[!?]*$/.test(m[1]!)) continue; // the database's own listOrders
    if (!m[3]) {
      bad.push(`${m[0]} passed on without a call`);
      continue;
    }
    const a = args(t, m.index + m[0].length - 1);
    if (a[0] === '"all"' || a[0] === '"closed"') continue;
    const name = a[m[2] === "listOrders" ? 2 : 3];
    if (a[0] !== '"open"' || !name || !/^"[^"]{5,}"$/.test(name)) bad.push(`${m[0]}${a.join(", ")})`);
    else names.push(name);
  }
  for (const m of t.matchAll(/\[\s*["'`]listOrders/g)) bad.push(`${m[0]} reached by its name in brackets`);
  return { bad, names };
}

test("structure: every open-orders read in src has its own name, and only the client asks Alpaca for the order list", () => {
  assert.equal(problems(`x.broker.listOrders("open")`).bad.length, 1);
  assert.equal(problems(`x.broker.listOrdersPaged("open", f(1, 2), 5)`).bad.length, 1);
  assert.equal(problems(`x.broker.listOrders(status, undefined, "a good name")`).bad.length, 1);
  assert.equal(problems(`const f = x.broker.listOrders;`).bad.length, 1);
  for (const t of [`d.broker!.listOrders("open")`, `d.broker?.listOrders("open")`, `d.broker\n    .listOrders("open")`, `d.broker!\n  .listOrdersPaged("open", x, 5)`, `(await get()).listOrders("open")`, `d.broker.listOrders!("open")`, `d.broker["listOrders"]("open")`, `d.broker.listOrders ("open")`]) assert.equal(problems(t).bad.length, 1, t);
  assert.deepEqual(problems(`this.inner\n  .listOrders(date); d.store!.listOrders(date)`).bad, []);
  assert.deepEqual(problems(`x.broker.listOrdersPaged("open", f(1, 2), 5, "a good name"); d.store.listOrders(date)`), { bad: [], names: ['"a good name"'] });
  const names: string[] = [];
  for (const f of files) {
    // The client's own page loop passes its caller's name on; the hand-run paper check is not the worker and has no guard.
    if (f === "alpaca-trading.ts" || f === "tools/paper-check.ts") continue;
    const r = problems(code(f));
    assert.deepEqual(r.bad, [], f);
    names.push(...r.names);
    assert.doesNotMatch(code(f), /["'`]\/v2\/orders["'`?]/, `${f} asks for the order list outside the client`);
  }
  assert.equal(names.length, 11);
  assert.equal(new Set(names).size, 11, "each read has its own name");
  const c = code("alpaca-trading.ts");
  assert.equal([...c.matchAll(/this\.read\("\/v2\/orders"/g)].length, 2, "listOrders and the summary's window (always \"all\")");
  assert.match(c, /this\.listOrders\(status, cursor, readName, pages \+ 1\)/);
  assert.match(code("main.ts"), /onLargeOpenPage: \(info\) => openOrdersGuard\.seen\(info\)/);
});
