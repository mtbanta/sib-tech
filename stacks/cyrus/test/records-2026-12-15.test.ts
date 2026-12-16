// Michael's decision 5 of 2026-12-15, evening, word for word: "Build the two records-only items: store the worker_stopping row, and write
// the overnight stall row at the open too (group 2)." Records only. Paper trading only; research input for a human decision, never an
// instruction to act.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeShutdown, POOL_END_WAIT_MS, STOP_ROW_WAIT_MS } from "../src/shutdown.ts";
import { RiddenLog } from "../src/stall-log.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import { SimBroker } from "./sim-broker.ts";
import { rig } from "./rig.ts";
import { FakeBot } from "./helpers.ts";

// A fake timer: callbacks run only when the test fires them, so the waits' limits are checked without real time.
function timers() {
  const pending: Array<{ fn: () => void; ms: number; cleared: boolean }> = [];
  return {
    pending,
    setTimer: (fn: () => void, ms: number) => {
      const t = { fn, ms, cleared: false };
      pending.push(t);
      return t;
    },
    clearTimer: (t: unknown) => {
      (t as { cleared: boolean }).cleared = true;
    },
    fireLatest: () => {
      const t = [...pending].reverse().find((x) => !x.cleared);
      if (!t) throw new Error("no live timer");
      t.cleared = true;
      t.fn();
    },
  };
}
const tick = () => new Promise<void>((r) => setImmediate(r));

function deps(over: { addEvent?: () => Promise<void>; endPool?: () => Promise<unknown>; redact?: (s: string) => string; stopWorker?: () => void } = {}) {
  const steps: string[] = [];
  const stored: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const t = timers();
  const d = {
    log: (level: string, event: string, fields?: Record<string, unknown>) => void steps.push(`log ${level} ${event} ${JSON.stringify(fields)}`),
    store: {
      addEvent: (level: string, event: string, data?: Record<string, unknown>) => {
        steps.push(`store ${event}`);
        stored.push({ level, event, ...(data ? { data } : {}) });
        return over.addEvent ? over.addEvent() : Promise.resolve();
      },
    },
    redact: over.redact ?? ((s: string) => s),
    stopWorker: over.stopWorker ?? (() => void steps.push("stop worker")),
    endPool: () => {
      steps.push("end pool");
      return over.endPool ? over.endPool() : Promise.resolve();
    },
    exit: (code: number) => void steps.push(`exit ${code}`),
    setTimer: t.setTimer,
    clearTimer: t.clearTimer,
  };
  return { d, steps, stored, t };
}

test("the stop: Fly's line, the worker stopped, the row stored and waited for, then the pool ended, then exit 0", async () => {
  const { d, steps, stored } = deps();
  await makeShutdown(d as any)("SIGINT");
  assert.deepEqual(steps, ['log info worker_stopping {"why":"SIGINT"}', "stop worker", "store worker_stopping", "end pool", "exit 0"]);
  assert.deepEqual(stored, [{ level: "info", event: "worker_stopping", data: { why: "SIGINT" } }]);
  assert.ok(STORED_INFO_EVENTS.has("worker_stopping"), "the run log keeps the event");
  assert.equal(STOP_ROW_WAIT_MS, 2_000);
  assert.equal(POOL_END_WAIT_MS, 1_500);
  assert.ok(STOP_ROW_WAIT_MS + POOL_END_WAIT_MS < 5_000, "under Fly's 5 s default before a forced stop");
});

test("the pool is not ended until the row's write has answered", async () => {
  let answer!: () => void;
  const { d, steps } = deps({ addEvent: () => new Promise<void>((r) => (answer = r)) });
  const done = makeShutdown(d as any)("SIGTERM");
  await tick();
  assert.deepEqual(steps.slice(-1), ["store worker_stopping"], "waiting on the write");
  answer();
  await done;
  assert.deepEqual(steps.slice(-2), ["end pool", "exit 0"]);
});

test("a write that never answers is given up after STOP_ROW_WAIT_MS, one try only; a pool end that never answers after POOL_END_WAIT_MS", async () => {
  const { d, steps, t } = deps({ addEvent: () => new Promise<void>(() => undefined), endPool: () => new Promise(() => undefined) });
  const done = makeShutdown(d as any)("SIGTERM");
  await tick();
  assert.equal(t.pending.at(-1)!.ms, STOP_ROW_WAIT_MS);
  t.fireLatest();
  await tick();
  assert.equal(t.pending.at(-1)!.ms, POOL_END_WAIT_MS);
  assert.ok(!steps.includes("exit 0"), "waits for the pool, within its limit");
  t.fireLatest();
  await done;
  assert.equal(steps.filter((s) => s === "store worker_stopping").length, 1, "no retry");
  assert.deepEqual(steps.slice(-2), ["end pool", "exit 0"]);
});

test("a write that fails or throws, a worker stop that throws, or a pool end that fails still exits 0", async () => {
  for (const variant of ["reject", "throw"] as const) {
    const { d, steps } = deps({
      addEvent: variant === "reject" ? () => Promise.reject(new Error("db down")) : () => { throw new Error("sync throw"); },
      endPool: () => Promise.reject(new Error("pool")),
      stopWorker: () => { throw new Error("stop"); },
    });
    await makeShutdown(d as any)("SIGTERM");
    assert.deepEqual(steps.slice(-2), ["end pool", "exit 0"], variant);
  }
});

test("a second signal while the stop runs does nothing; the stored row is redacted", { timeout: 5_000 }, async () => {
  let answer!: () => void;
  const { d, steps, stored } = deps({ addEvent: () => new Promise<void>((r) => (answer = r)), redact: (s) => s.replace("SIGTERM", "[r]") });
  const stop = makeShutdown(d as any);
  const first = stop("SIGTERM");
  await stop("SIGINT");
  answer();
  await first;
  assert.equal(steps.filter((s) => s.startsWith("log ")).length, 1);
  assert.equal(steps.filter((s) => s === "exit 0").length, 1);
  assert.deepEqual(stored[0]!.data, { why: "[r]" });
});

test("main.ts stops through makeShutdown on SIGTERM and SIGINT, with the store and the pool", () => {
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /const shutdown = makeShutdown\(\{ log, store, redact, stopWorker: \(\) => worker\.stop\(\), endPool: \(\) => pool\.end\(\), exit: \(code\) => process\.exit\(code\) \}\);/);
  assert.match(main, /process\.on\("SIGTERM", \(\) => void shutdown\("SIGTERM"\)\);/);
  assert.match(main, /process\.on\("SIGINT", \(\) => void shutdown\("SIGINT"\)\);/);
  assert.doesNotMatch(main, /pool\.end\(\)\.finally/);
});

const info = (iso: string) => ({ path: "/v2/positions", startedAt: Date.parse(iso) - 21_710, answeredAt: Date.parse(iso), lengthMs: 21_710, tries: 3, failed: ["network" as const, "network" as const] });

test("the record: takeAnsweredBefore takes only the rows answered before the time, once; the rest stay for the close", () => {
  const log = new RiddenLog();
  log.add("2026-12-15", info("2026-12-15T08:05:26.949Z"));
  log.add("2026-12-15", info("2026-12-15T14:29:59.999Z"));
  log.add("2026-12-15", info("2026-12-15T14:30:00.000Z"));
  const open = Date.parse("2026-12-15T14:30:00.000Z");
  const atOpen = log.takeAnsweredBefore(open);
  assert.deepEqual(atOpen.map((r) => r.answeredAt), ["2026-12-15T08:05:26.949Z", "2026-12-15T14:29:59.999Z"]);
  assert.deepEqual(log.takeAnsweredBefore(open), [], "written once");
  assert.deepEqual(log.take("2026-12-15", false), []);
  assert.deepEqual(log.take("2026-12-15", true).map((r) => r.answeredAt), ["2026-12-15T14:30:00.000Z"]);
  assert.deepEqual(new RiddenLog().takeAnsweredBefore(open), []);
});

async function worker() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const bot = new FakeBot();
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (level, event, data) => void logs.push({ level, event, ...(data ? { data } : {}) }) });
  await r.at("2026-11-01T22:10:00Z");
  return { r, k: r.worker as any, logs };
}
const ridden = <T extends { event: string }>(logs: T[]): T[] => logs.filter((l) => l.event === "alpaca_stall_ridden");

test("through the worker: a row from the night is written at the open (the day not approved), a row from the session waits for the close, each once", async () => {
  const { r, k, logs } = await worker();
  // Monday 2026-11-02: the open is 9:30 AM New York, 14:30Z. A read at 3:05 AM New York (08:05Z) rode through 21.7 s, as on 2026-12-15.
  await r.at("2026-11-02T08:10:00Z");
  k.noteRiddenStall(info("2026-11-02T08:05:26.949Z"));
  await r.at("2026-11-02T14:29:55Z");
  assert.equal(ridden(logs).length, 0, "not before the open");
  await r.at("2026-11-02T14:30:05Z");
  const atOpen = ridden(logs);
  assert.equal(atOpen.length, 1, "written at the open");
  assert.deepEqual(atOpen[0], { level: "warn", event: "alpaca_stall_ridden", data: { date: "2026-11-02", path: "/v2/positions", startAt: "2026-11-02T08:05:05.239Z", answeredAt: "2026-11-02T08:05:26.949Z", lengthMs: 21_710, tries: 3, failed: ["network", "network"] } });
  k.noteRiddenStall(info("2026-11-02T16:00:22Z"));
  await r.at("2026-11-02T20:30:00Z");
  assert.equal(ridden(logs).length, 1, "a row from the session waits for the close");
  await r.at("2026-11-02T21:00:05Z");
  assert.deepEqual(ridden(logs).map((l) => l.data!.answeredAt), ["2026-11-02T08:05:26.949Z", "2026-11-02T16:00:22.000Z"], "the night's row is not written again at the close");
  await r.at("2026-11-02T21:10:00Z");
  assert.equal(ridden(logs).length, 2);
});
