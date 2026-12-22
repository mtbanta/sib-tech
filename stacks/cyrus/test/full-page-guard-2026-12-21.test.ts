// The open-orders page guard (Michael's decisions of 2026-12-21, night): a row for every page of an open-orders read of 400 or more orders,
// exit legs returned with them counted, and one alert a day naming the read and the count. Records and an alert only: these tests also
// prove that no read, request or sale changes with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { AlpacaTrading, OPEN_ORDERS_ALERT_LEGS, UNNAMED_OPEN_READ, type LargeOpenPage } from "../src/alpaca-trading.ts";
import { messagesFor } from "../src/discord.ts";
import { ALERT_MAX_WAIT_MS, ALERT_TRIES_MAX, OpenOrdersGuard, ROWS_WAITING_MAX, STEP_LIMIT_MS, openOrdersAlertKey, openOrdersAlertText } from "../src/open-orders-guard.ts";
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

const info = (over: Partial<LargeOpenPage> = {}): LargeOpenPage => ({ read: "the sale gate's check", parents: 140, legs: 260, total: 400, page: 1, ...over });

type Over = { post?: (text: string, n: number) => Promise<boolean>; storeRow?: (event: string, fields: Record<string, unknown>) => Promise<void> };
function guard(store: MemoryStore, clock: { t: number }, over: Over = {}) {
  const posts: string[] = [];
  const fly: string[] = [];
  const waits: number[] = [];
  let calls = 0;
  const g = new OpenOrdersGuard({
    log: (_l, event) => void fly.push(event),
    storeRow: over.storeRow ?? ((event, fields) => store.addEvent("warn", event, fields)),
    store,
    post: (text) => {
      calls++;
      if (over.post) return over.post(text, calls).then((ok) => (ok ? (posts.push(text), true) : false));
      posts.push(text);
      return Promise.resolve(true);
    },
    now: () => new Date(clock.t),
    // A step's time limit never fires here (see the hanging test for one that does); a retry's wait passes at once on the fake clock.
    sleep: async (ms) => {
      if (ms === STEP_LIMIT_MS) return new Promise<void>(() => undefined);
      waits.push(ms);
      clock.t += ms;
    },
  });
  return { g, posts, fly, waits, calls: () => calls };
}
const rowsOf = (s: MemoryStore, event: string) => s.events.filter((e) => e.event === event);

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
  const sale = async (g?: OpenOrdersGuard) => {
    const held = [{ symbol: "BBB", qty: "5", qty_available: "5", market_value: "50", avg_entry_price: "10", unrealized_pl: "0" }];
    const { c, sent } = client([page(140, 260)], g ? (i) => g.seen(i) : undefined, held);
    const gate = new SellGate({ broker: c, say: async () => true });
    const r = await gate.sell({ symbol: "BBB", qty: 5, clientOrderId: "cyrus-x-test-00000001", reason: "test" });
    await turns();
    return { r, sent };
  };
  const want = await sale();
  assert.equal(want.r.status, "sent");
  const stray: unknown[] = [];
  const onStray = (e: unknown) => void stray.push(e);
  process.on("unhandledRejection", onStray);
  try {
    const boom = () => { throw new Error("boom"); };
    const reject = async () => { throw new Error("reject"); };
    const hang = () => new Promise<never>(() => undefined);
    for (const f of [boom, reject, hang]) {
      let slept = 0;
      const g = new OpenOrdersGuard({ log: f === boom ? boom : () => undefined, storeRow: f, store: { getControl: f, setControl: f }, post: f, now: () => new Date(T0), sleep: async () => void slept++ });
      assert.deepEqual(await sale(g), want, f.name);
      assert.ok(slept > 0, "the guard did run");
    }
    const clockless = new OpenOrdersGuard({ log: boom, storeRow: boom, store: { getControl: boom, setControl: boom }, post: boom, now: boom });
    assert.deepEqual(await sale(clockless), want);
    assert.deepEqual(stray, []);
  } finally {
    process.off("unhandledRejection", onStray);
  }
});

test("seen returns before anything is logged, stored or posted", async () => {
  const s = new MemoryStore();
  const x = guard(s, { t: T0 });
  x.g.seen(info());
  assert.deepEqual([x.fly.length, s.events.length, x.posts.length], [0, 0, 0]);
  await turns();
  assert.deepEqual([rowsOf(s, "open_orders_large_page").length, x.posts.length], [1, 1]);
});

test("many large pages: a row each with its counts, one alert whose row and day mark carry the count; a restart posts no second; a new day does", async () => {
  const s = new MemoryStore();
  const clock = { t: T0 };
  const a = guard(s, clock);
  a.g.seen(info());
  a.g.seen(info({ read: "the start-up protection check", parents: 500, legs: 20, total: 520, page: 2 }));
  await turns();
  a.g.seen(info());
  await turns();
  assert.equal(a.posts.length, 1);
  assert.match(a.posts[0]!, /the sale gate's check got 400 orders/);
  const at = "2026-12-22T16:42:00.000Z";
  assert.deepEqual(rowsOf(s, "open_orders_large_page").map((e) => e.data), [
    { date: "2026-12-22", at, ...info() },
    { date: "2026-12-22", at, read: "the start-up protection check", parents: 500, legs: 20, total: 520, page: 2 },
    { date: "2026-12-22", at, ...info() },
  ]);
  assert.deepEqual(rowsOf(s, "open_orders_alert").map((e) => [e.level, e.data]), [["warn", { date: "2026-12-22", at, ...info(), tries: 1 }]]);
  assert.deepEqual(s.control.get(openOrdersAlertKey("2026-12-22")), { date: "2026-12-22", at, ...info(), postedAt: at });

  const b = guard(s, clock); // a restart the same day
  b.g.seen(info());
  await turns();
  assert.equal(b.posts.length, 0);
  assert.equal(rowsOf(s, "open_orders_large_page").length, 4, "the row is still stored");
  clock.t += DAY;
  b.g.seen(info());
  await turns();
  assert.equal(b.posts.length, 1);
});

test("a post Discord refuses is tried again with growing waits up to a limit; a mark that fails is tried again without a second post", async () => {
  const s = new MemoryStore();
  const x = guard(s, { t: T0 }, { post: async (_t, n) => n >= 3 });
  x.g.seen(info());
  await turns();
  assert.deepEqual([x.posts.length, x.calls(), x.waits], [1, 3, [30_000, 60_000]]);
  assert.equal(rowsOf(s, "open_orders_alert")[0]!.data!.tries, 3);

  const never = new MemoryStore();
  const y = guard(never, { t: Date.parse("2026-12-22T05:01:00.000Z") }, { post: async () => false }); // just after midnight in New York
  y.g.seen(info());
  await turns(100);
  assert.equal(y.calls(), ALERT_TRIES_MAX);
  assert.equal(y.waits.length, ALERT_TRIES_MAX - 1);
  assert.equal(Math.max(...y.waits), ALERT_MAX_WAIT_MS);
  assert.equal(rowsOf(never, "open_orders_alert_not_posted")[0]!.data!.total, 400);
  y.g.seen(info());
  await turns();
  assert.equal(y.calls(), ALERT_TRIES_MAX, "a later page the same day starts no new round of tries");

  const m = new MemoryStore();
  let fails = 2;
  const set = m.setControl.bind(m);
  m.setControl = async (k, v) => {
    if (fails-- > 0) throw new Error("database down");
    return set(k, v);
  };
  const z = guard(m, { t: T0 });
  z.g.seen(info());
  await turns();
  assert.equal(z.posts.length, 1);
  assert.equal(rowsOf(m, "open_orders_alert").length, 1);
  assert.ok(m.control.has(openOrdersAlertKey("2026-12-22")));
});

test("with the day mark unreadable nothing is posted until it can be read; tries end when the date changes", async () => {
  const s = new MemoryStore();
  let fails = 2;
  const get = s.getControl.bind(s);
  s.getControl = async (k) => {
    if (fails-- > 0) throw new Error("database down");
    return get(k);
  };
  const x = guard(s, { t: T0 });
  x.g.seen(info());
  await turns();
  assert.deepEqual([x.posts.length, x.waits.length], [1, 2]);

  const late = new MemoryStore();
  const y = guard(late, { t: Date.parse("2026-12-23T04:59:50.000Z") }, { post: async () => false }); // 11:59:50 PM in New York
  y.g.seen(info());
  await turns();
  assert.equal(y.calls(), 1);
  assert.match(String(rowsOf(late, "open_orders_alert_not_posted")[0]!.data!.error), /the date changed/);
});

test("rows go to the store one at a time; past the waiting limit they are counted on the next row, not lost silently", async () => {
  const stored: Array<Record<string, unknown>> = [];
  let open = 0;
  let most = 0;
  let release: () => void = () => undefined;
  const first = new Promise<void>((r) => (release = r));
  const s = new MemoryStore();
  const x = guard(s, { t: T0 }, { storeRow: async (_e, f) => {
    most = Math.max(most, ++open);
    await first;
    open--;
    stored.push(f);
  } });
  const n = ROWS_WAITING_MAX + 10;
  for (let i = 0; i < n; i++) x.g.seen(info());
  await turns(5);
  assert.equal(x.posts.length, 1, "a stuck row does not hold the alert");
  release();
  await turns(50);
  assert.equal(most, 1);
  const pages = stored.filter((f) => f.tries === undefined);
  const leftOut = stored.reduce((t, f) => t + Number(f.rowsLeftOut ?? 0), 0);
  assert.ok(leftOut > 0);
  assert.equal(pages.length + leftOut, n);
  assert.equal(x.fly.filter((e) => e === "open_orders_large_page").length, n, "every one is in Fly's log");
});

test("the alert's words: close to the limit under 500, at the limit from 500, paper only, no dashes", () => {
  const row = (total: number) => ({ date: "2026-12-22", at: "2026-12-22T16:42:00.000Z", ...info({ parents: 140, legs: total - 140, total }) });
  for (const t of [400, 499]) {
    const text = openOrdersAlertText(row(t));
    assert.match(text, /getting close to Alpaca's limit of 500/);
    assert.match(text, /I do not know of any order missing from this read/);
    assert.doesNotMatch(text, /has reached|may be missing/);
  }
  for (const t of [500, 700]) {
    const text = openOrdersAlertText(row(t));
    assert.match(text, /has reached Alpaca's limit of 500/);
    assert.match(text, /some open orders may be missing from that read/);
  }
  for (const t of [400, 500]) {
    const sent = messagesFor("alerts", openOrdersAlertText(row(t)));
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
  for (const m of t.matchAll(/([\w.]+)\??\.(listOrders|listOrdersPaged)\b(\??\.?\()?/g)) {
    if (/(^|\.)(store|inner)$/.test(m[1]!)) continue; // the database's own listOrders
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
  return { bad, names };
}

test("structure: every open-orders read in src has its own name, and only the client asks Alpaca for the order list", () => {
  assert.equal(problems(`x.broker.listOrders("open")`).bad.length, 1);
  assert.equal(problems(`x.broker.listOrdersPaged("open", f(1, 2), 5)`).bad.length, 1);
  assert.equal(problems(`x.broker.listOrders(status, undefined, "a good name")`).bad.length, 1);
  assert.equal(problems(`const f = x.broker.listOrders;`).bad.length, 1);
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
