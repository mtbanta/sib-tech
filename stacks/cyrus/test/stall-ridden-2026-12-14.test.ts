// Michael's item 3 of 2026-12-14, evening, word for word: "The short-stall hook, records only: a row when the Alpaca client's own retries
// ride through a stall of about 20 s or more. If it would change how the client sends orders or retries, stop and ask me first."
// These tests prove the hook only records: with it and without it the client sends the same requests, waits the same and answers the same.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AlpacaError, AlpacaTrading, RIDDEN_STALL_MS, type RiddenStall } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import { inRequestScope } from "../src/request-scope.ts";
import { RIDDEN_ROWS_A_DAY, RiddenLog } from "../src/stall-log.ts";
import { FAKE_ENV } from "./fakes.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig } from "./rig.ts";
import { FakeBot } from "./helpers.ts";

const settings = loadSettings({ ...FAKE_ENV });
const T0 = Date.parse("2026-12-14T17:34:00.000Z");

// One scripted answer: how long the try takes on the fake clock, and what it answers.
type Step = { ms: number; ok?: unknown; status?: number; network?: true };
type Observer = "none" | "record" | "throw" | "reject";

function client(steps: Step[], observer: Observer, opts: { retryDelayMs?: number } = {}) {
  const clock = { t: T0 };
  const paths: string[] = [];
  const told: RiddenStall[] = [];
  const queue = [...steps];
  const impl = (async (url: URL | string, init?: RequestInit) => {
    const u = new URL(String(url));
    paths.push(`${init?.method ?? "GET"} ${u.pathname}${u.search}`);
    const s = queue.shift();
    if (!s) throw new Error("unexpected extra call");
    clock.t += s.ms;
    if (s.network) throw new TypeError("fetch failed");
    if (s.status) return new Response(JSON.stringify({ message: `scripted ${s.status}` }), { status: s.status });
    return new Response(JSON.stringify(s.ok ?? {}), { status: 200 });
  }) as typeof fetch;
  const onRiddenStall =
    observer === "none"
      ? undefined
      : observer === "record"
        ? (i: RiddenStall) => void told.push(i)
        : observer === "throw"
          ? (i: RiddenStall) => {
              told.push(i);
              throw new Error("broken observer");
            }
          : ((async (i: RiddenStall) => {
              told.push(i);
              throw new Error("rejecting observer");
            }) as unknown as (i: RiddenStall) => void);
  const c = new AlpacaTrading(settings, { fetchImpl: impl, ...(opts.retryDelayMs !== undefined ? { retryDelayMs: opts.retryDelayMs } : {}), nowMs: () => clock.t, ...(onRiddenStall ? { onRiddenStall } : {}) });
  return { c, raw: c as unknown as { read(path: string, query?: Record<string, string>): Promise<unknown> }, paths, told, clock };
}

const s503 = (ms: number): Step => ({ ms, status: 503 });
const net = (ms: number): Step => ({ ms, network: true });
const ok = (ms: number, body: unknown = { n: 1 }): Step => ({ ms, ok: body });

test("fires on a read answered on its second or third try 20 s or more after its first try began, with what each try answered", async () => {
  // Try 1 times out (10 s), a 0.5 s wait (not on the fake clock: the waits are real and set to 0 here), try 2 answers after 10 s.
  const a = client([net(10_000), ok(10_000)], "record", { retryDelayMs: 0 });
  assert.deepEqual(await a.raw.read("/v2/account"), { n: 1 });
  assert.deepEqual(a.told, [{ path: "/v2/account", startedAt: T0, answeredAt: T0 + 20_000, lengthMs: 20_000, tries: 2, failed: ["network"] }]);
  const b = client([s503(10_000), { ms: 10_000, status: 429 }, ok(1_500)], "record", { retryDelayMs: 0 });
  assert.deepEqual(await b.raw.read("/v2/positions"), { n: 1 });
  assert.deepEqual(b.told, [{ path: "/v2/positions", startedAt: T0, answeredAt: T0 + 21_500, lengthMs: 21_500, tries: 3, failed: [503, 429] }]);
  // Through a public read, with the caller's own note filled in as before.
  const c = client([net(12_000), ok(9_000, { id: "o1", client_order_id: "cid-12345678", symbol: "AAA", side: "buy", qty: "1", filled_qty: "0", status: "new", type: "market" })], "record", { retryDelayMs: 0 });
  const note = { tries: 0, failed: [] as (number | "network")[] };
  const o = await c.c.findOrderByClientId("cid-12345678", note);
  assert.equal(o?.id, "o1");
  assert.deepEqual(note, { tries: 2, failed: ["network"] });
  assert.equal(c.told.length, 1);
  assert.equal(c.told[0]!.path, "/v2/orders:by_client_order_id");
  assert.equal(c.told[0]!.lengthMs, 21_000);
  assert.equal(RIDDEN_STALL_MS, 20_000);
});

test("does not fire under 20 s, on a first-try answer however slow, on a read that fails after its tries, or on a refusal not retried", async () => {
  const under = client([net(10_000), ok(9_999)], "record", { retryDelayMs: 0 });
  await under.raw.read("/v2/account");
  assert.equal(under.told.length, 0, "19.999 s");
  const first = client([ok(25_000)], "record", { retryDelayMs: 0 });
  await first.raw.read("/v2/account");
  assert.equal(first.told.length, 0, "answered on the first try");
  const failed = client([net(10_000), net(10_000), net(10_000)], "record", { retryDelayMs: 0 });
  await assert.rejects(failed.raw.read("/v2/account"), /fetch failed/);
  assert.equal(failed.told.length, 0, "failed after its tries");
  const refused = client([{ ms: 25_000, status: 400 }], "record", { retryDelayMs: 0 });
  await assert.rejects(refused.raw.read("/v2/account"), (e: unknown) => e instanceof AlpacaError && e.status === 400);
  assert.equal(refused.told.length, 0, "a 400 is not retried");
  // A try whose client retries are limited and has no room: one try only, so nothing rides through.
  const once = client([s503(25_000), ok(1)], "record", { retryDelayMs: 0 });
  const noRoom = { tag: "P1" as const, reservation: { charge: () => undefined, retryRoomLeft: () => 0 } };
  await assert.rejects(inRequestScope(noRoom, () => once.raw.read("/v2/account")), (e: unknown) => e instanceof AlpacaError && e.status === 503);
  assert.equal(once.told.length, 0);
  assert.equal(once.paths.length, 1);
});

test("an observer that throws, or returns a promise that rejects, changes nothing: same sends, same answer, no stray rejection", async () => {
  const stray: unknown[] = [];
  const onStray = (e: unknown) => void stray.push(e);
  process.on("unhandledRejection", onStray);
  try {
    for (const kind of ["throw", "reject"] as const) {
      const x = client([net(10_000), s503(10_000), ok(1_000, { v: kind })], kind, { retryDelayMs: 0 });
      assert.deepEqual(await x.raw.read("/v2/account"), { v: kind });
      assert.equal(x.told.length, 1, `${kind}: the observer was told`);
      assert.equal(x.paths.length, 3, `${kind}: no extra try`);
    }
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
  } finally {
    process.off("unhandledRejection", onStray);
  }
  assert.deepEqual(stray, []);
});

// The equivalence test: every scripted answer sequence, run with no observer, a recording one, a throwing one and a rejecting one, sends the
// same requests in the same order, waits the same (the client's own waits, recorded from setTimeout at their real values, then run at 0),
// and returns the same value or throws the same error.
test("with and without the observer the client sends the same requests, waits the same and returns or throws the same", async () => {
  // waits: the client's own waits each script must show; told: how many times the observer is told (it rides through 20 s or more).
  const scripts: Array<{ name: string; steps: Step[]; scoped?: true; waits: number[]; told: number }> = [
    { name: "ok on try 1", steps: [ok(25_000)], waits: [], told: 0 },
    { name: "503 then ok", steps: [s503(10_000), ok(11_000)], waits: [500], told: 1 },
    { name: "network, network, ok", steps: [net(10_000), net(10_000), ok(5_000)], waits: [500, 1000], told: 1 },
    { name: "429 then ok", steps: [{ ms: 15_000, status: 429 }, ok(6_000)], waits: [500], told: 1 },
    { name: "400, not retried", steps: [{ ms: 21_000, status: 400 }], waits: [], told: 0 },
    { name: "three 503s", steps: [s503(10_000), s503(10_000), s503(10_000)], waits: [500, 1000], told: 0 },
    { name: "network then 404", steps: [net(15_000), { ms: 6_000, status: 404 }], waits: [500], told: 0 },
    { name: "a try with no retry room", steps: [s503(25_000)], scoped: true, waits: [], told: 0 },
    { name: "quick retry under 20 s", steps: [s503(100), ok(100)], waits: [500], told: 0 },
  ];
  const realSetTimeout = globalThis.setTimeout;
  for (const sc of scripts) {
    const runs: unknown[] = [];
    for (const obs of ["none", "record", "throw", "reject"] as const) {
      const waits: number[] = [];
      const x = client(sc.steps, obs); // the client's real waits (500 ms, then 1 s), recorded below and run at 0
      globalThis.setTimeout = ((fn: (...a: unknown[]) => void, ms?: number, ...rest: unknown[]) => {
        waits.push(ms ?? 0);
        return realSetTimeout(fn, 0, ...rest);
      }) as typeof setTimeout;
      let outcome: unknown;
      try {
        const run = () => x.raw.read("/v2/account", { a: "1" });
        const v = sc.scoped ? await inRequestScope({ tag: "P1", reservation: { charge: () => undefined, retryRoomLeft: () => 0 } }, run) : await run();
        outcome = { value: v };
      } catch (e) {
        outcome = { error: { cls: (e as Error).constructor.name, status: (e as AlpacaError).status, message: (e as Error).message } };
      } finally {
        globalThis.setTimeout = realSetTimeout;
      }
      runs.push({ paths: x.paths, waits, outcome, clock: x.clock.t });
      assert.equal(x.told.length, obs === "none" ? 0 : sc.told, `${sc.name}, ${obs}: told`);
    }
    for (let i = 1; i < runs.length; i++) assert.deepEqual(runs[i], runs[0], `${sc.name}: variant ${i} differs`);
    assert.deepEqual((runs[0] as { waits: number[] }).waits, sc.waits, `${sc.name}: the client's own waits`);
    assert.equal((runs[0] as { paths: string[] }).paths.length, sc.steps.length, `${sc.name}: every scripted try sent`);
  }
  await new Promise((r) => setImmediate(r));
});

// The structure check: read() is the reviewed body of 8f631cd plus only the lines marked "ridden stall" and the one return split in two.
test("read()'s retry loop is unchanged apart from the observer lines", () => {
  const ORIGINAL = [
    "  private async read(path: string, query?: Record<string, string>, note?: ReadNote): Promise<unknown> {",
    "    let last: unknown;",
    "    for (let attempt = 0; attempt < 3; attempt++) {",
    "      if (note) note.tries = attempt + 1;",
    "      try {",
    '        return await this.once("GET", path, query);',
    "      } catch (err) {",
    "        last = err;",
    '        if (note) note.failed.push(err instanceof AlpacaError ? err.status : "network");',
    "        const retryable = !(err instanceof AlpacaError) || err.status === 429 || err.status >= 500;",
    "        // Item 2 of 2026-11-13 and the redesign of 2026-11-14: inside a budgeted try, a retry is sent only while its reservation has room.",
    "        if (!retryable || attempt === 2 || !retryAllowedInScope()) break;",
    "        await sleep(this.retryDelayMs * 2 ** attempt);",
    "      }",
    "    }",
    "    throw last;",
    "  }",
  ].join("\n");
  const src = readFileSync(new URL("../src/alpaca-trading.ts", import.meta.url), "utf8");
  const start = src.indexOf("  private async read(");
  assert.ok(start > 0);
  const end = src.indexOf("\n  }\n", start) + "\n  }".length;
  const body = src.slice(start, end);
  const marked = body.split("\n").filter((l) => l.includes("// ridden stall"));
  assert.equal(marked.length, 3, "three marked lines");
  const rest = body
    .split("\n")
    .filter((l) => !l.includes("// ridden stall"))
    .join("\n")
    .replace('        const value = await this.once("GET", path, query);\n        return value;', '        return await this.once("GET", path, query);');
  assert.equal(rest, ORIGINAL);
  // The marked lines only note the start, note a failed answer, and tell the observer (through tellRidden, which catches everything).
  assert.match(marked[0]!, /^    const ridden = this\.onRiddenStall \? \{ startedAt: this\.clock\(\), failed: \[\] as \(number \| "network"\)\[\] \} : null; \/\/ ridden stall$/);
  assert.match(marked[1]!, /^        if \(ridden && attempt > 0\) this\.tellRidden\(path, ridden\.startedAt, attempt \+ 1, ridden\.failed\); \/\/ ridden stall$/);
  assert.match(marked[2]!, /^        if \(ridden\) ridden\.failed\.push\(err instanceof AlpacaError \? err\.status : "network"\); \/\/ ridden stall$/);
  // Only read() tells the observer: once(), the writes and the cancel loops never do.
  assert.equal(src.split("this.tellRidden(").length - 1, 1);
  assert.equal(src.split("this.onRiddenStall?.(").length - 1, 1);
  const tell = src.slice(src.indexOf("  private tellRidden("), src.indexOf("\n  }\n", src.indexOf("  private tellRidden(")));
  assert.match(tell, /^  private tellRidden\(.*\): void \{\n    try \{\n/, "its whole body is inside one try");
  assert.match(tell, /\n    \} catch \{\n.*\n    \}$/s);
});

test("no row from a write: a slow order send after a 429 and a slow cancel after a 503 never tell the observer", async () => {
  const order = { id: "o1", client_order_id: "cid-12345678", symbol: "AAA", side: "sell", qty: "1", filled_qty: "0", status: "new", type: "market" };
  const sell = client([{ ms: 15_000, status: 429 }, ok(10_000, order)], "record", { retryDelayMs: 0 });
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: (...a: unknown[]) => void, _ms?: number, ...rest: unknown[]) => realSetTimeout(fn, 0, ...rest)) as typeof setTimeout;
  try {
    assert.equal((await sell.c.submitSell({ symbol: "AAA", qty: 1, clientOrderId: "cid-12345678" })).id, "o1");
    const cancel = client([s503(15_000), { ms: 10_000, ok: null }], "record", { retryDelayMs: 0 });
    await cancel.c.cancelOrder("0123abcd-0123-0123-0123-0123456789ab");
    const all = client([s503(15_000), ok(10_000, [])], "record", { retryDelayMs: 0 });
    await all.c.cancelAllOrders();
    assert.deepEqual([sell.paths.length, cancel.paths.length, all.paths.length], [2, 2, 2]);
    assert.deepEqual([sell.told, cancel.told, all.told], [[], [], []]);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
});

test("the record: at most 20 rows a date, the 20th says so; the next date counts again; rows of an earlier date are due at once, all at the close", () => {
  const log = new RiddenLog();
  const info = (i: number, day: string) => ({ path: "/v2/account", startedAt: Date.parse(`${day}T15:00:00Z`) + i * 60_000, answeredAt: Date.parse(`${day}T15:00:21Z`) + i * 60_000, lengthMs: 21_000, tries: 3, failed: ["network" as const, 503] });
  for (let i = 0; i < RIDDEN_ROWS_A_DAY + 5; i++) log.add("2026-12-14", info(i, "2026-12-14"));
  assert.deepEqual(log.take("2026-12-14", false), [], "same date, not closed: kept");
  const rows = log.take("2026-12-15", false);
  assert.equal(rows.length, RIDDEN_ROWS_A_DAY);
  assert.equal(rows.filter((r) => r.lastRowToday).length, 1);
  assert.equal(rows[RIDDEN_ROWS_A_DAY - 1]!.lastRowToday, true);
  assert.deepEqual(rows[0], { date: "2026-12-14", path: "/v2/account", startAt: "2026-12-14T15:00:00.000Z", answeredAt: "2026-12-14T15:00:21.000Z", lengthMs: 21_000, tries: 3, failed: ["network", 503] });
  assert.deepEqual(log.take("2026-12-15", true), [], "nothing left");
  log.add("2026-12-15", info(0, "2026-12-15"));
  log.add("2026-12-15", info(1, "2026-12-15"));
  assert.deepEqual(log.take("2026-12-15", false), []);
  const closed = log.take("2026-12-15", true);
  assert.equal(closed.length, 2, "the next date counts again; at the close every kept row");
  assert.ok(closed.every((r) => !r.lastRowToday));
  assert.equal(RIDDEN_ROWS_A_DAY, 20);
});

async function worker() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const bot = new FakeBot();
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (level, event, data) => void logs.push({ level, event, ...(data ? { data } : {}) }) });
  await r.at("2026-11-01T22:10:00Z");
  return { r, k: r.worker as any, logs, bot };
}
const ridden = <T extends { event: string }>(logs: T[]): T[] => logs.filter((l) => l.event === "alpaca_stall_ridden");

test("through the worker: a ridden read is only kept when handed over, and written as a warn row by the pass after the close", async () => {
  const { r, k, logs } = await worker();
  const before = logs.length;
  k.noteRiddenStall({ path: "/v2/account", startedAt: Date.parse("2026-11-02T16:00:00Z"), answeredAt: Date.parse("2026-11-02T16:00:22Z"), lengthMs: 22_000, tries: 3, failed: ["network", "network"] });
  assert.equal(logs.length, before, "nothing is written from inside the read");
  await r.at("2026-11-02T20:30:00Z");
  assert.equal(ridden(logs).length, 0, "not before the close");
  await r.at("2026-11-02T21:00:05Z");
  const rows = ridden(logs);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { level: "warn", event: "alpaca_stall_ridden", data: { date: "2026-11-02", path: "/v2/account", startAt: "2026-11-02T16:00:00.000Z", answeredAt: "2026-11-02T16:00:22.000Z", lengthMs: 22_000, tries: 3, failed: ["network", "network"] } });
  assert.equal(logs.filter((l) => l.event === "alpaca_stall").length, 0, "no alpaca_stall row from it");
  await r.at("2026-11-02T21:05:00Z");
  assert.equal(ridden(logs).length, 1, "written once");
});

test("through the worker: a row kept from an earlier date is written by the first pass on the next date", async () => {
  const { r, k, logs } = await worker();
  // 5:20 PM New York on Sunday 2026-11-01 (after any close): kept.
  k.noteRiddenStall({ path: "/v2/clock", startedAt: Date.parse("2026-11-01T22:20:00Z"), answeredAt: Date.parse("2026-11-01T22:20:25Z"), lengthMs: 25_000, tries: 2, failed: [503] });
  await r.at("2026-11-02T04:55:00Z"); // 11:55 PM New York, still 2026-11-01
  assert.equal(ridden(logs).length, 0);
  await r.at("2026-11-02T05:00:10Z"); // 12:00:10 AM New York on 2026-11-02
  const rows = ridden(logs);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.data!.date, "2026-11-01");
});

test("through the worker: a record that throws never breaks the handover; main.ts hands the client's observer to the worker", async () => {
  const { k } = await worker();
  k.riddenLog.add = () => {
    throw new Error("broken record");
  };
  assert.doesNotThrow(() => k.noteRiddenStall({ path: "/v2/account", startedAt: 0, answeredAt: 21_000, lengthMs: 21_000, tries: 2, failed: [503] }));
  k.riddenLog.take = () => {
    throw new Error("broken record");
  };
  assert.doesNotThrow(() => k.writeRidden("2026-11-02", true));
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /new AlpacaTrading\(settings, \{ onRate: \(info\) => governor\.observe\(info\), onSend: \(path\) => budget\.onSend\(path\), onRiddenStall: \(info\) => onRidden\(info\), onLargeOpenPage: \(info\) => openOrdersGuard\.seen\(info\) \}\);/);
  assert.match(main, /\n\}\);\nonRidden = \(info\) => worker\.noteRiddenStall\(info\);\n/);
});
