// Step 0 of the screen-after-open proposal (builds/c2-proposal-2026-12-13-screen-after-open-revised.md, piece 0): the read-only measurement
// helpers and the second-stream test (Michael's answers 8 and 9 of 2026-12-13). No request leaves the test: fetch and the socket are fakes.
// Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { READ_TRIES, READ_WAITS_MS, STREAM_HOLD_MS, STREAM_TRIES, STREAM_WAITS_MS, STREAM_URL, boundedGet, easternOffsetHours, easternToUtcMs, etDateOf, firstTrades, floorPass, measureAllowed, outPathAllowed, pageProgress, rateHeaders, redactUrl, runStreamTest, spread, streamTestAllowed, tradableSet } from "../tools/step0-core.mjs";

// Made up, and written so they do not look like real keys.
const KEY = "test-key-id-not-real";
const SECRET = "test-secret-not-real";

type Step = { status?: number; body?: string; throws?: string; headers?: Record<string, string> };
function fakeFetch(steps: Step[]) {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; redirect?: string; hasSignal: boolean }> = [];
  let i = 0;
  const fetchImpl = (async (url: URL, init: { method?: string; headers?: Record<string, string>; redirect?: string; signal?: AbortSignal }) => {
    calls.push({ url: String(url), method: init?.method ?? "GET", headers: init?.headers ?? {}, redirect: init?.redirect, hasSignal: init?.signal instanceof AbortSignal });
    const s = steps[Math.min(i++, steps.length - 1)]!;
    if (s.throws) throw new Error(s.throws);
    const status = s.status ?? 200;
    const h = new Headers(s.headers ?? {});
    return { ok: status >= 200 && status < 300, status, headers: h, text: async () => s.body ?? "{}" } as unknown as Response;
  }) as unknown as typeof fetch;
  const waits: number[] = [];
  const sleep = async (ms: number) => void waits.push(ms);
  return { fetchImpl, sleep, calls, waits };
}

test("boundedGet: GET only, to Alpaca's two hosts only, keys only in Alpaca's two headers, redirects refused, a time limit on each try", async () => {
  const f = fakeFetch([{ body: '{"a":1}', headers: { "x-ratelimit-limit": "200", "x-ratelimit-remaining": "199", "x-ratelimit-reset": "1700000000" } }]);
  const r = await boundedGet("https://data.alpaca.markets/v2/stocks/snapshots?symbols=AAA,BBB&feed=iex", { keyId: KEY, secretKey: SECRET, fetchImpl: f.fetchImpl, sleep: f.sleep });
  assert.equal(r.ok, true);
  assert.deepEqual(r.body, { a: 1 });
  assert.deepEqual(r.rate, { limit: "200", remaining: "199", reset: "1700000000" });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0]!.method, "GET");
  assert.equal(f.calls[0]!.redirect, "error");
  assert.equal(f.calls[0]!.hasSignal, true);
  assert.deepEqual(Object.keys(f.calls[0]!.headers).sort(), ["APCA-API-KEY-ID", "APCA-API-SECRET-KEY"]);
  assert.ok(!r.url.includes("AAA"), "the recorded URL shortens the symbol list");
  assert.ok(!JSON.stringify(r).includes(SECRET) && !JSON.stringify(r).includes(KEY), "no key in the result");
  for (const bad of ["https://api.alpaca.markets/v2/account", "http://data.alpaca.markets/v2/x", "https://example.com/v2/x", "https://paper-api.alpaca.markets.example.com/v2/x"]) {
    await assert.rejects(boundedGet(bad, { keyId: KEY, secretKey: SECRET, fetchImpl: f.fetchImpl, sleep: f.sleep }), /refused/);
  }
  assert.equal(f.calls.length, 1, "nothing sent to a refused host");
});

test("boundedGet: at most 3 tries with waits of 2 s then 8 s on a throw, a 429 or a 5xx; a definite 4xx is not retried", async () => {
  assert.equal(READ_TRIES, 3);
  assert.deepEqual(READ_WAITS_MS, [2_000, 8_000]);
  const a = fakeFetch([{ throws: "boom" }, { status: 503, body: "busy" }, { status: 429, body: "slow" }, { body: "{}" }]);
  const ra = await boundedGet("https://paper-api.alpaca.markets/v2/clock", { keyId: KEY, secretKey: SECRET, fetchImpl: a.fetchImpl, sleep: a.sleep });
  assert.equal(a.calls.length, 3);
  assert.deepEqual(a.waits, [2_000, 8_000]);
  assert.equal(ra.ok, false);
  assert.equal(ra.status, 429);
  assert.equal(ra.tries, 3);
  const b = fakeFetch([{ status: 403, body: "forbidden" }, { body: "{}" }]);
  const rb = await boundedGet("https://paper-api.alpaca.markets/v2/clock", { keyId: KEY, secretKey: SECRET, fetchImpl: b.fetchImpl, sleep: b.sleep });
  assert.equal(b.calls.length, 1);
  assert.deepEqual(b.waits, []);
  assert.equal(rb.status, 403);
  const c = fakeFetch([{ status: 500 }, { body: '{"ok":true}' }]);
  const rc = await boundedGet("https://paper-api.alpaca.markets/v2/clock", { keyId: KEY, secretKey: SECRET, fetchImpl: c.fetchImpl, sleep: c.sleep, tries: 99 });
  assert.equal(rc.ok, true);
  assert.equal(c.calls.length, 2, "a larger tries value is capped at 3 and stops on success");
  const d = fakeFetch([{ body: "not json" }]);
  const rd = await boundedGet("https://paper-api.alpaca.markets/v2/clock", { keyId: KEY, secretKey: SECRET, fetchImpl: d.fetchImpl, sleep: d.sleep });
  assert.equal(rd.ok, false);
  assert.equal(d.calls.length, 1);
});

test("floorPass: sessions, price band and the dollar-volume floor; ranked by average dollar volume; tradableSet, spread, firstTrades, rateHeaders, redactUrl", () => {
  const bar = (t: string, c: number, v: number) => ({ t, o: c, h: c, l: c, c, v });
  const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
  const bars = new Map<string, unknown[]>([
    ["BIG", days.map((d) => bar(d, 100, 3_000_000))], // 300 million a day
    ["MID", days.map((d) => bar(d, 50, 2_100_000))], // 105 million
    ["LOW", days.map((d) => bar(d, 50, 1_000_000))], // 50 million: under the floor
    ["PRICY", days.map((d) => bar(d, 300, 1_000_000))], // over a 250 ceiling
    ["CHEAP", days.map((d) => bar(d, 5, 100_000_000))], // under 10 dollars
    ["FEW", days.slice(0, 3).map((d) => bar(d, 100, 9_000_000))], // 3 sessions
  ]);
  const p = floorPass(bars, { minPrice: 10, maxPrice: 250, minDollarVolume: 100_000_000, minSessions: 4 });
  assert.deepEqual(p.map((x: { symbol: string }) => x.symbol), ["BIG", "MID"]);
  assert.equal(floorPass(bars, { minPrice: 10, maxPrice: 500, minDollarVolume: 100_000_000, minSessions: 4 }).length, 3);
  assert.deepEqual([...tradableSet([{ symbol: "A", status: "active", tradable: true }, { symbol: "B", status: "active", tradable: false }, { symbol: "C", status: "inactive", tradable: true }, null])], ["A"]);
  assert.deepEqual(spread([3, 1, 2, NaN]), { n: 3, median: 2, min: 1, max: 3 });
  assert.equal(spread([]), null);
  const f = firstTrades({ X: [{ p: 2, t: "2026-12-11T14:30:02Z" }, { p: 1, t: "2026-12-11T14:30:01Z" }], Y: [] });
  assert.deepEqual(f.get("X"), { p: 1, t: "2026-12-11T14:30:01Z" });
  assert.equal(f.has("Y"), false);
  assert.deepEqual(rateHeaders(new Headers()), { limit: null, remaining: null, reset: null });
  assert.equal(redactUrl("https://data.alpaca.markets/v2/x?symbols=A,B,C&feed=iex"), "https://data.alpaca.markets/v2/x?symbols=%3C3+names%3E&feed=iex");
});

// A fake stream server: each connection follows a script.
type Script = "accept" | "refuse406" | "refuse406First" | "noconnect" | "throw" | "acceptThenClosed" | "authFail" | "closeAfterAuth";
function fakeStream(scripts: Script[]) {
  const sockets: Array<{ sent: string[]; closed: boolean; url: string; close406?: () => void }> = [];
  let n = 0;
  const all: Array<{ s: { onclose: ((e: unknown) => void) | null } }> = [];
  const makeSocket = (url: string) => {
    const script = scripts[Math.min(n++, scripts.length - 1)]!;
    if (script === "throw") throw new Error("cannot open");
    const rec = { sent: [] as string[], closed: false, url };
    sockets.push(rec);
    const emit = (msgs: unknown[]) => setTimeout(() => s.onmessage?.({ data: JSON.stringify(msgs) }), 0);
    const s = {
      onopen: null as ((e: unknown) => void) | null,
      onmessage: null as ((e: { data: unknown }) => void) | null,
      onclose: null as ((e: unknown) => void) | null,
      onerror: null as ((e: unknown) => void) | null,
      send(data: string) {
        rec.sent.push(data);
        const m = JSON.parse(data);
        if (m.action === "auth") {
          if (script === "refuse406" || script === "refuse406First") emit([{ T: "error", code: 406, msg: "connection limit exceeded" }]);
          else if (script === "authFail") emit([{ T: "error", code: 402, msg: "auth failed" }]);
          else if (script === "closeAfterAuth") setTimeout(() => s.onclose?.({ code: 1008, reason: "limit" }), 0);
          else {
            emit([{ T: "success", msg: "authenticated" }]);
            if (script === "acceptThenClosed") {
              // accepting this one closes every earlier connection
              setTimeout(() => { for (const o of all.slice(0, -1)) o.s.onclose?.({ code: 1008, reason: "replaced" }); }, 1);
            }
          }
        } else if (m.action === "subscribe") emit([{ T: "subscription", trades: m.trades }]);
      },
      close() {
        rec.closed = true;
      },
    };
    all.push({ s });
    if (script === "refuse406First") emit([{ T: "error", code: 406, msg: "connection limit exceeded" }]); // refused before "connected"
    else if (script !== "noconnect") emit([{ T: "success", msg: "connected" }]);
    else setTimeout(() => s.onclose?.({ code: 1006, reason: "" }), 0);
    return s;
  };
  const waits: number[] = [];
  const sleep = async (ms: number) => void waits.push(ms);
  return { makeSocket, sockets, waits, sleep };
}

test("second-stream test: the second connection refused with 406, the first stays open; one subscribe of one name; the auth frame is never in the result; both closed", async () => {
  const f = fakeStream(["accept", "refuse406"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: f.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.tries, 2);
  assert.equal(r.verdict, "the second connection was refused (406); the first stayed open");
  assert.equal(r.first.subscribed, true);
  assert.equal(r.second.refusedCode, 406);
  assert.equal(f.sockets.length, 2);
  assert.ok(f.sockets.every((s) => s.url === STREAM_URL && s.closed));
  const sent = f.sockets.flatMap((s) => s.sent.map((x) => JSON.parse(x)));
  assert.deepEqual(sent.map((m) => m.action).sort(), ["auth", "auth", "subscribe"]);
  const subs = sent.filter((m) => m.action === "subscribe");
  assert.equal(subs.length, 1);
  assert.deepEqual(subs[0].trades, ["SPY"]);
  assert.ok(sent.every((m) => m.action === "auth" || m.action === "subscribe"), "nothing but auth and one subscribe is sent");
  const text = JSON.stringify(r);
  assert.ok(!text.includes(SECRET) && !text.includes(KEY), "no key in the result");
  assert.deepEqual(f.waits.filter((w) => w >= 5_000), [], "no retry wait when nothing failed");
});

test("second-stream test: a FIRST connection refused for the connection limit stops at once, one try, no second connection", async () => {
  const f = fakeStream(["refuse406", "accept"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: f.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.tries, 1);
  assert.equal(f.sockets.length, 1);
  assert.match(r.verdict, /FIRST connection was refused/);
  assert.equal(r.second, null);
  assert.ok(f.sockets[0]!.closed);
});

test("second-stream test: a 406 sent before \"connected\" (or without it) also stops at once, one try (round 3, note 1)", async () => {
  const f = fakeStream(["refuse406First", "accept"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: f.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.tries, 1);
  assert.equal(f.sockets.length, 1);
  assert.match(r.verdict, /FIRST connection was refused/);
  assert.deepEqual(f.waits.filter((w) => w >= 5_000), []);
  assert.ok(f.sockets[0]!.closed);
});

test("second-stream test: a first connection that cannot connect is retried at most 3 times in all, waiting 5 s then 15 s; an auth failure is not retried", async () => {
  assert.equal(STREAM_TRIES, 3);
  assert.deepEqual(STREAM_WAITS_MS, [5_000, 15_000]);
  const f = fakeStream(["noconnect", "throw", "noconnect", "accept"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: f.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.tries, 3);
  assert.deepEqual(f.waits, [5_000, 15_000]);
  assert.match(r.verdict, /did not reach a subscription/);
  const g = fakeStream(["authFail", "accept"]);
  const rg = await runStreamTest({ makeSocket: g.makeSocket, sleep: g.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(rg.tries, 1);
  assert.equal(g.sockets.length, 1);
});

test("second-stream test: a second connection that is accepted and closes the first is recorded as such; a hold time ends a silent connection", async () => {
  const f = fakeStream(["accept", "acceptThenClosed"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: (ms: number) => new Promise((res) => setTimeout(res, Math.min(ms, 20))), keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.verdict, "the second connection was accepted and the first was closed");
  assert.equal(r.firstAfterSecond.closed.code, 1008);
  // A connection that never answers ends at its hold time (here 50 ms), and the test does not wait longer.
  const silent = { makeSocket: () => ({ send() {}, close() {}, onopen: null, onmessage: null, onclose: null, onerror: null }), sleep: async () => {} };
  const t0 = Date.now();
  const rs = await runStreamTest({ ...silent, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 50 });
  assert.ok(Date.now() - t0 < 1_500);
  assert.equal(rs.first.outcome, "hold time up");
  await assert.rejects(runStreamTest({ ...silent, keyId: KEY, secretKey: SECRET, symbol: "SPY,QQQ", holdMs: 50 }), /one plain symbol/);
});

// ---------------- round 1 of group 2: the guards as tested functions (B2), and the stream test's notes N1 to N3 ----------------

test("streamTestAllowed: only a closed market on a day with no session (Eastern date); an unreadable clock or calendar refuses", () => {
  const sun = new Date("2026-12-13T23:30:00Z"); // 6:30 PM New York, Sunday 2026-12-13
  const closed = { ok: true, body: { is_open: false, next_open: "2026-12-14T09:30:00-05:00" } };
  assert.deepEqual(streamTestAllowed(closed, { ok: true, body: [] }, sun), { ok: true, why: null, etDate: "2026-12-13" });
  assert.equal(streamTestAllowed(closed, { ok: true, body: [{ date: "2026-12-14", open: "09:30", close: "16:00" }] }, sun).ok, true, "tomorrow's session does not count");
  assert.match(streamTestAllowed(closed, { ok: true, body: [{ date: "2026-12-13", open: "09:30", close: "16:00" }] }, sun).why ?? "", /today has a session/);
  assert.match(streamTestAllowed({ ok: true, body: { is_open: true } }, { ok: true, body: [] }, sun).why ?? "", /market is open/);
  assert.match(streamTestAllowed({ ok: false, body: null }, { ok: true, body: [] }, sun).why ?? "", /clock could not be read/);
  assert.match(streamTestAllowed({ ok: true, body: {} }, { ok: true, body: [] }, sun).why ?? "", /clock could not be read/, "is_open missing refuses");
  assert.match(streamTestAllowed(closed, { ok: false, body: [] }, sun).why ?? "", /calendar could not be read/);
  assert.match(streamTestAllowed(closed, { ok: true, body: { date: "x" } }, sun).why ?? "", /calendar could not be read/);
  // A weekday evening after the close: today had a session, so refused.
  const mon = new Date("2026-12-14T23:30:00Z");
  assert.equal(streamTestAllowed(closed, { ok: true, body: [{ date: "2026-12-14" }] }, mon).ok, false);
});

test("measureAllowed: closed and more than 30 minutes before the next open; otherwise refused", () => {
  const now = Date.parse("2026-12-13T23:00:00Z");
  const at = (iso: string, open = false) => ({ ok: true, body: { is_open: open, next_open: iso } });
  assert.deepEqual(measureAllowed(at("2026-12-14T14:30:00Z"), now), { ok: true, why: null });
  assert.equal(measureAllowed(at("2026-12-13T23:29:00Z"), now).ok, false, "29 minutes to the open");
  assert.equal(measureAllowed(at("2026-12-13T23:30:00Z"), now).ok, false, "exactly 30 minutes");
  assert.equal(measureAllowed(at("2026-12-13T23:31:00Z"), now).ok, true);
  assert.equal(measureAllowed(at("2026-12-14T14:30:00Z", true), now).ok, false, "open");
  assert.equal(measureAllowed({ ok: false, body: null }, now).ok, false);
  assert.equal(measureAllowed(at("not a time"), now).ok, false);
});

test("etDateOf, easternOffsetHours and easternToUtcMs: New York dates and the open in UTC, winter and summer", () => {
  assert.equal(etDateOf(new Date("2026-12-14T04:59:00Z")), "2026-12-13");
  assert.equal(etDateOf(new Date("2026-12-14T05:00:00Z")), "2026-12-14");
  assert.equal(easternOffsetHours("2026-12-11"), -5);
  assert.equal(easternOffsetHours("2026-07-10"), -4);
  assert.equal(new Date(easternToUtcMs("2026-12-11", "09:30")).toISOString(), "2026-12-11T14:30:00.000Z");
  assert.equal(new Date(easternToUtcMs("2026-07-10", "09:30")).toISOString(), "2026-07-10T13:30:00.000Z");
  assert.equal(new Date(easternToUtcMs("2026-11-27", "13:00")).toISOString(), "2026-11-27T18:00:00.000Z");
});

test("outPathAllowed: a session scratch folder only; never the project, a harness folder, a key file or a path with ..", () => {
  assert.equal(outPathAllowed("/private/tmp/claude-501/s/1/scratchpad/out.json"), true);
  assert.equal(outPathAllowed("/private/tmp/claude-501/s/155250461374/scratchpad/arch/s0.json"), true);
  for (const bad of ["/Users/mtbanta/Projects/sib-tech/builds/x.json", "/Users/mtbanta/Projects/sib-tech/.githooks/pre-push", "/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/x/tasks/y", "/private/tmp/claude-501/s/1/scratchpad/a b", "/tmp/x.json", "/Users/mtbanta/Downloads/x", "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local", "/private/tmp/claude-501/../x", "relative.json", null]) assert.equal(outPathAllowed(bad), false, String(bad));
});

test("pageProgress: names seen and names with 12 prints so far", () => {
  assert.deepEqual(pageProgress({ A: 12, B: 3 }, ["A", "B", "C"]), { seen: 2, with12: 1 });
});

test("second-stream test, N1: a first connection that connected and then closed after the auth is not retried (one try, no second connection)", async () => {
  const f = fakeStream(["closeAfterAuth", "accept"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: f.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.tries, 1);
  assert.equal(f.sockets.length, 1);
  assert.equal(r.first.closed.code, 1008);
  assert.match(r.verdict, /did not reach a subscription/);
});

test("second-stream test, N2 and N3: every try of the first connection is kept; the hold is never above 30 s", async () => {
  const f = fakeStream(["noconnect", "noconnect", "noconnect"]);
  const r = await runStreamTest({ makeSocket: f.makeSocket, sleep: f.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 2_000 });
  assert.equal(r.firstTries.length, 3);
  assert.equal(STREAM_HOLD_MS, 30_000);
  const g = fakeStream(["accept", "refuse406"]);
  const rg = await runStreamTest({ makeSocket: g.makeSocket, sleep: g.sleep, keyId: KEY, secretKey: SECRET, symbol: "SPY", holdMs: 999_999 });
  assert.equal(rg.holdMs, 30_000);
  assert.equal(rg.second.refusedCode, 406);
});
