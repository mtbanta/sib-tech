// Michael's answers of 2026-12-14 (before 9:56 AM CT), words and display only: in `status`, a "Last problem" text over 80 characters shows its
// first 80 and "... (full text in the run log)"; "Store the full text in the run log once per distinct problem, not on every status call."
// Simulated day 2026-11-02: open 14:30 UTC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SimBroker } from "./sim-broker.ts";
import { rig } from "./rig.ts";
import { FakeBot } from "./helpers.ts";
import { LAST_PROBLEM_POINTER, LAST_PROBLEM_SHOWN, LAST_PROBLEMS_REMEMBERED, lastProblemLine } from "../src/worker.ts";

test("last problem: a text of 80 characters or fewer is shown whole; a longer one is cut to 80 with the pointer", () => {
  const short = "x".repeat(LAST_PROBLEM_SHOWN);
  assert.deepEqual(lastProblemLine(short), { line: `Last problem: ${short}`, cut: false });
  const long = `protection (stop for ABCD): ${"y".repeat(150)}`;
  const { line, cut } = lastProblemLine(long);
  assert.equal(cut, true);
  assert.equal(line, `Last problem: ${long.slice(0, 80)}... (full text in the run log)`);
  assert.equal(LAST_PROBLEM_POINTER, "... (full text in the run log)");
  assert.ok(line.length <= 14 + 80 + LAST_PROBLEM_POINTER.length);
  assert.equal(LAST_PROBLEMS_REMEMBERED, 100);
});

async function worker() {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const bot = new FakeBot();
  const logs: Array<{ level: string; event: string; data?: Record<string, unknown> }> = [];
  const r = rig<SimBroker, any>({ broker: sim, sleep: sim.sleep, simClock: sim, bot, log: (level, event, data) => void logs.push({ level, event, ...(data ? { data } : {}) }) });
  await r.at("2026-11-01T22:10:00Z");
  const k: any = r.worker;
  const stored = () => logs.filter((l) => l.event === "last_problem_full");
  return { k, stored };
}

test("last problem: the full text is stored in the run log once per distinct problem, not on every status call", async () => {
  const { k, stored } = await worker();
  const a = `limits flow: ${"a".repeat(120)}`;
  const b = `broker view: ${"b".repeat(120)}`;
  k.lastTickError = a;
  for (let i = 0; i < 3; i++) {
    const lines: string[] = k.statusLines();
    assert.ok(lines.includes(`Last problem: ${a.slice(0, 80)}... (full text in the run log)`), lines.join("\n"));
  }
  assert.equal(stored().length, 1, "three `status` calls, one store");
  assert.deepEqual(stored()[0], { level: "warn", event: "last_problem_full", data: { text: a } });
  k.lastTickError = b;
  k.statusLines();
  k.statusLines();
  assert.equal(stored().length, 2, "a second distinct problem is stored once");
  assert.deepEqual(stored()[1]!.data, { text: b });
  k.lastTickError = a;
  k.statusLines();
  assert.equal(stored().length, 2, "the first problem again: already stored");
});

test("last problem: a short text is shown whole and not stored again; no problem, no line", async () => {
  const { k, stored } = await worker();
  k.lastTickError = "a pass has been running for 75 seconds";
  assert.ok((k.statusLines() as string[]).includes("Last problem: a pass has been running for 75 seconds"));
  assert.equal(stored().length, 0);
  k.lastTickError = null;
  assert.ok(!(k.statusLines() as string[]).some((l) => l.startsWith("Last problem")));
});

test("last problem: the remembered set is bounded; after it is emptied a problem may be stored again", async () => {
  const { k, stored } = await worker();
  for (let i = 0; i <= LAST_PROBLEMS_REMEMBERED; i++) {
    k.lastTickError = `problem ${String(i).padStart(3, "0")}: ${"z".repeat(100)}`;
    k.statusLines();
  }
  assert.equal(stored().length, LAST_PROBLEMS_REMEMBERED + 1);
  assert.ok(k.problemsStored.size <= LAST_PROBLEMS_REMEMBERED);
});
