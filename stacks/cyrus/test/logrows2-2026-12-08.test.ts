// Michael's optional item of 2026-12-08 (evening; logging only, group 2), word for word: "Optional, group 2 only, separate commit: add the
// midday2_skipped and midday_startup log rows the briefs expect. If either one turns out to be more than a small change, skip it and tell me."
// Both rows were logged at info level but not in the stored list, so they never reached the run log (the database's `events` table).
// Research input for a human decision, never an instruction to act. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STORED_INFO_EVENTS, makeLogAndStore, shouldStoreEvent } from "../src/run-log.ts";

const worker = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");

test("structure: midday2_skipped and midday_startup are logged at info level in worker.ts and are in the stored list", () => {
  for (const n of ["midday2_skipped", "midday_startup"]) {
    assert.ok(new RegExp(`log\\?\\.\\(\\s*"info"\\s*,\\s*"${n}"`).test(worker), `worker.ts no longer logs ${n} at info level in the expected form; update this test`);
    assert.ok(STORED_INFO_EVENTS.has(n), `${n} is not in STORED_INFO_EVENTS`);
    assert.equal(shouldStoreEvent("info", n), true);
  }
});

test("the run log writes a midday2_skipped and a midday_startup row to the events table, fields as logged", async () => {
  const rows: Array<{ level: string; event: string; fields: unknown }> = [];
  const store = { addEvent: async (level: string, event: string, fields: unknown) => { rows.push({ level, event, fields }); } };
  const logAndStore = makeLogAndStore(() => undefined, store as never, (s: string) => s);
  logAndStore("info", "midday2_skipped", { date: "2026-12-08", why: "an afternoon load window was started before its time", pauseAt: "2026-12-08T18:30:00.000Z" });
  logAndStore("info", "midday_startup", { action: "resume", deploy: true, release: "abc1234", pause: 2 });
  logAndStore("info", "signal", { symbol: "X" }); // a per-trade event, still not stored
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(rows, [
    { level: "info", event: "midday2_skipped", fields: { date: "2026-12-08", why: "an afternoon load window was started before its time", pauseAt: "2026-12-08T18:30:00.000Z" } },
    { level: "info", event: "midday_startup", fields: { action: "resume", deploy: true, release: "abc1234", pause: 2 } },
  ]);
});
