// Michael's approval of 2026-12-12 (the C2 log, saved verbatim): "Fly logs without my sign-in: approved, read only, same rules as the Fly
// script." The log reader (tools/fly-logs-core.mjs): GET only, the token only in the Authorization header and never in any output, every
// retry and every page bounded with a limit and a growing wait. No request leaves the test: fetch is a fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { authHeader, keyFileSecrets, tokenPieces, LOG_MAX_PAGES, LOG_MAX_PAGES_CEILING, LOG_RETRY_WAITS_MS, LOG_TRIES, makeScrub, pageWaitMs, printable, readFlyLogs } from "../tools/fly-logs-core.mjs";

// Made up, and written so it does not look like a real token (the secret scan refused the first version on 2026-12-12; Michael chose to
// change the test data).
const TOKEN = "FlyV1 x.not.a.token.test.only.1234";
type Call = { url: string; method: string; auth: string; redirect?: string; hasSignal?: boolean };
function fakeFly(pages: Array<{ status?: number; data?: unknown[]; next?: string | null; throws?: string }>) {
  const calls: Call[] = [];
  let i = 0;
  const fetchImpl = (async (url: string, init: { method?: string; headers?: Record<string, string>; redirect?: string; signal?: AbortSignal }) => {
    calls.push({ url: String(url), method: init?.method ?? "GET", auth: init?.headers?.authorization ?? "", redirect: init?.redirect, hasSignal: init?.signal instanceof AbortSignal });
    const p = pages[Math.min(i++, pages.length - 1)]!;
    if (p.throws) throw new Error(p.throws);
    const status = p.status ?? 200;
    return { ok: status >= 200 && status < 300, status, json: async () => ({ data: p.data ?? [], meta: { next_token: p.next ?? null } }) } as unknown as Response;
  }) as unknown as typeof fetch;
  const waits: number[] = [];
  const sleep = async (ms: number) => void waits.push(ms);
  return { fetchImpl, sleep, calls, waits };
}
const line = (t: string, message: string) => ({ id: t, type: "logs", attributes: { timestamp: t, message, level: "info", instance: "847319a2d79518", region: "sjc" } });

test("GET only, to Fly's logs endpoint for the app; a Fly macaroon (the FlyV1 scheme) is the whole Authorization header, any other token goes after Bearer", async () => {
  assert.equal(authHeader(TOKEN), TOKEN);
  assert.equal(authHeader("  plainmadeuptoken123  "), "Bearer plainmadeuptoken123");
  const f = fakeFly([{ data: [line("2026-12-13T00:02:26Z", "worker_started")], next: "abc" }, { data: [] }]);
  const r = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: f.fetchImpl, sleep: f.sleep });
  assert.deepEqual(f.calls.map((c) => c.method), ["GET", "GET"]);
  assert.equal(f.calls[0]!.url, "https://api.fly.io/api/v1/apps/sib-tech-cyrus/logs");
  assert.equal(f.calls[1]!.url, "https://api.fly.io/api/v1/apps/sib-tech-cyrus/logs?next_token=abc");
  assert.ok(f.calls.every((c) => c.auth === TOKEN));
  assert.ok(f.calls.every((c) => c.redirect === "error"), "redirects refused: the token never goes to another host");
  assert.ok(f.calls.every((c) => c.hasSignal), "every request has a timeout signal");
  assert.equal(r.lines.length, 1);
  assert.equal(r.stoppedBy, "empty page");
  assert.equal(r.pages, 2);
  await assert.rejects(readFlyLogs({ token: TOKEN, app: "bad/app?x", fetchImpl: f.fetchImpl, sleep: f.sleep }), /bad app name/);
  await assert.rejects(readFlyLogs({ token: "  ", app: "sib-tech-cyrus", fetchImpl: f.fetchImpl, sleep: f.sleep }), /no FLY_API_TOKEN/);
});

test("retries: at most LOG_TRIES tries a page on a network error, a timeout, 429 or 5xx, waiting 1 s, 2 s, 4 s; 401 is not retried; the token never in the error", async () => {
  assert.equal(LOG_TRIES, 4);
  assert.deepEqual(LOG_RETRY_WAITS_MS, [1_000, 2_000, 4_000]);
  const down = fakeFly([{ status: 503 }]);
  await assert.rejects(readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: down.fetchImpl, sleep: down.sleep }), /answered 503/);
  assert.equal(down.calls.length, 4);
  assert.deepEqual(down.waits, [1_000, 2_000, 4_000]);
  const recovers = fakeFly([{ throws: "The operation was aborted due to timeout" }, { status: 429 }, { data: [line("2026-12-13T00:02:26Z", "ok")] }, { data: [] }]);
  const r = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: recovers.fetchImpl, sleep: recovers.sleep });
  assert.equal(r.lines.length, 1);
  assert.equal(r.requests, 3, "a timeout, a 429, then the answer (no next page)");
  const refused = fakeFly([{ status: 401 }]);
  await assert.rejects(readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: refused.fetchImpl, sleep: refused.sleep }), /answered 401/);
  assert.equal(refused.calls.length, 1, "401 not retried");
  const leaky = fakeFly([{ throws: `bad header ${TOKEN}` }]);
  await assert.rejects(readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: leaky.fetchImpl, sleep: leaky.sleep }), (e: Error) => !e.message.includes("not.a.token") && e.message.includes("<redacted>"));
  // A later page that fails ends the paging; the lines read so far are kept.
  const later = fakeFly([{ data: [line("2026-12-13T00:02:26Z", "a")], next: "n1" }, { status: 500 }]);
  const r2 = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: later.fetchImpl, sleep: later.sleep });
  assert.equal(r2.lines.length, 1);
  assert.match(r2.stoppedBy, /^error: Fly logs answered 500/);
});

test("paging: at most maxPages (default 30, never over 100), waits between pages growing 250 ms, 500 ms, 1 s, 2 s, then 2 s; stops at a repeated or missing next_token and past the end time", async () => {
  assert.equal(LOG_MAX_PAGES, 30);
  assert.equal(LOG_MAX_PAGES_CEILING, 100);
  assert.deepEqual([1, 2, 3, 4, 5, 9].map(pageWaitMs), [250, 500, 1_000, 2_000, 2_000, 2_000]);
  let n = 0;
  const endless = fakeFly([]);
  const fetchEndless = (async (url: string, init: { method?: string }) => {
    endless.calls.push({ url: String(url), method: init?.method ?? "GET", auth: "" });
    n++;
    return { ok: true, status: 200, json: async () => ({ data: [line(`2026-12-13T00:${String(n % 60).padStart(2, "0")}:00Z`, `l${n}`)], meta: { next_token: `t${n}` } }) } as unknown as Response;
  }) as unknown as typeof fetch;
  const r = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: fetchEndless, sleep: endless.sleep });
  assert.equal(r.pages, 30);
  assert.equal(r.stoppedBy, "page limit");
  assert.deepEqual(endless.waits.slice(0, 5), [250, 500, 1_000, 2_000, 2_000]);
  assert.ok(endless.waits.every((w) => w <= 2_000));
  n = 0;
  const big = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: fetchEndless, sleep: async () => undefined, maxPages: 10_000 });
  assert.equal(big.pages, 100, "never more than the ceiling");
  const same = fakeFly([{ data: [line("2026-12-13T00:02:26Z", "a")], next: "x" }, { data: [line("2026-12-13T00:02:27Z", "b")], next: "x" }]);
  assert.equal((await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: same.fetchImpl, sleep: same.sleep })).stoppedBy, "no next page");
  const past = fakeFly([{ data: [line("2026-12-13T00:02:26Z", "in"), line("2026-12-13T00:05:00Z", "out")], next: "y" }]);
  const rp = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: past.fetchImpl, sleep: past.sleep, untilMs: Date.parse("2026-12-13T00:03:30Z") });
  assert.equal(rp.stoppedBy, "past the end time");
  assert.deepEqual(rp.lines.map((l) => l.message), ["in"]);
});

test("filters and scrubbing: since, until and match; every secret value given is replaced in each line; control characters removed for printing", async () => {
  const f = fakeFly([{ data: [line("2026-12-13T00:01:00Z", "before"), line("2026-12-13T00:02:26Z", `worker_started key ${TOKEN} and SECRETVALUE123`), line("2026-12-13T00:02:30Z", "other")] }, { data: [] }]);
  const r = await readFlyLogs({ token: TOKEN, app: "sib-tech-cyrus", fetchImpl: f.fetchImpl, sleep: f.sleep, sinceMs: Date.parse("2026-12-13T00:01:30Z"), match: "worker_started", secrets: ["SECRETVALUE123"] });
  assert.equal(r.lines.length, 1);
  assert.ok(!r.lines[0]!.message.includes("not.a.token") && !r.lines[0]!.message.includes("SECRETVALUE123"));
  assert.equal(makeScrub(["short", "longsecretvalue"])("a short longsecretvalue"), "a short <redacted>", "values under 8 characters are not scrubbed (too common)");
  assert.equal(printable("\u001b[32m INFO\u001b[0m Sending\tsignal\n"), "INFO Sending signal");
});

test("the script reads the key file only through Node's reader, never prints the token, and the core sends only GET requests", () => {
  const cli = readFileSync(new URL("../tools/fly-logs.mjs", import.meta.url), "utf8");
  const core = readFileSync(new URL("../tools/fly-logs-core.mjs", import.meta.url), "utf8");
  assert.match(cli, /process\.loadEnvFile\(KEY_FILE\)/);
  assert.doesNotMatch(cli + core, /child_process|execSync|spawn|source /);
  assert.doesNotMatch(core, /method: "(POST|PUT|PATCH|DELETE)"/);
  assert.doesNotMatch(cli, /console\.log\([^)]*FLY_API_TOKEN/);
  // Group 2 round 1: the scrub list is every value of the key file (keyFileSecrets), used for every printed line and the error path; the
  // 3-minute exit is there.
  assert.match(cli, /secrets = keyFileSecrets\(readFileSync\(KEY_FILE, "utf8"\)\)/);
  assert.match(cli, /const scrub = makeScrub\(secrets\)/);
  assert.match(cli, /console\.log\(scrub\(printable\(/);
  assert.match(cli, /console\.log\(scrub\(printable\(`pages /, "the summary line too (round 2 note)");
  assert.match(cli, /console\.log\("error", scrub\(printable\(e\?\.message \?\? e\)\)/);
  assert.doesNotMatch(cli, /TOKEN\|KEY\|SECRET/, "no name pattern decides what is scrubbed");
  assert.match(cli, /setTimeout\(\(\) => \{ console\.log\("hard exit"\); process\.exit\(4\); \}, 180_000\)/);
});

test("group 2 round 1: every value of the key file is scrubbed whatever its name, with a macaroon's parts; a value split by a control character is caught after printable", () => {
  // Made-up key file text, no real value (written so the secret scan's patterns do not match).
  const text = ["# made up", "PLAIN_REF=madeup.value.one", "OTHER_PASS=\"made up two quoted\"", "SHORT=abc", "FLY_API_TOKEN=FlyV1 x.y,part.one.long,part.two.long.enough"].join("\n");
  const list = keyFileSecrets(text);
  for (const v of ["madeup.value.one", "made up two quoted", "part.one.long", "part.two.long.enough", "x.y,part.one.long,part.two.long.enough"]) assert.ok(list.includes(v), v);
  assert.ok(!list.includes("abc"), "values under 8 characters are left out");
  assert.deepEqual(tokenPieces("FlyV1 x.y,part.one.long"), ["FlyV1 x.y,part.one.long", "x.y,part.one.long", "part.one.long"]);
  const scrub = makeScrub(list);
  assert.equal(scrub("a madeup.value.one and part.two.long.enough here"), "a <redacted> and <redacted> here");
  assert.equal(scrub(printable("split made up\ttwo quoted")), "split <redacted>");
});


test("group 2 round 2: the core scrubs each part of a macaroon token on its own, with no secrets list given; a whole value goes before its parts", async () => {
  const tok = "FlyV1 x.y,part.one.long,part.two.long.enough";
  const f = fakeFly([{ data: [line("2026-12-13T00:02:26Z", "lone part.two.long.enough here")] }, { data: [] }]);
  const r = await readFlyLogs({ token: tok, app: "sib-tech-cyrus", fetchImpl: f.fetchImpl, sleep: f.sleep });
  assert.equal(r.lines[0]!.message, "lone <redacted> here");
  assert.equal(makeScrub(["part.one.long", "x.y,part.one.long,part.two.long.enough"])("v=x.y,part.one.long,part.two.long.enough"), "v=<redacted>", "longest first: no fragment left");
});
