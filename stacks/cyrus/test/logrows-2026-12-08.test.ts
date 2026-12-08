// Michael's item of 2026-12-08 (logging only, group 2): the mid-day re-screens (`rescreen_*`) and the second pause's close-out
// (`midday2_closeout`) never reached the run log (the database's `events` table), because their info rows were not in the stored list.
// A structure test: every such name the worker logs is stored, and the run log really writes them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STORED_INFO_EVENTS, makeLogAndStore, shouldStoreEvent } from "../src/run-log.ts";

const worker = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");

function loggedNames(): Set<string> {
  const names = new Set<string>();
  for (const m of worker.matchAll(/log\?\.\(\s*"(?:info|warn|error)"\s*,\s*"((?:rescreen_[a-z0-9_]+)|midday2_closeout)"/g)) names.add(m[1]!);
  return names;
}

test("structure: every rescreen_* and midday2_closeout name logged in worker.ts is in the stored list", () => {
  const names = loggedNames();
  // The names found on 2026-12-08 (a guard that the pattern still finds them).
  for (const n of ["rescreen_done", "rescreen_failed", "rescreen_skipped", "rescreen_list_restored", "rescreen_restore_failed", "rescreen_phase_write_failed", "rescreen_step_failed", "midday2_closeout"]) {
    assert.ok(names.has(n), `worker.ts no longer logs ${n} in the expected form; update this test`);
  }
  // Any rescreen_ name in worker.ts at all (in any form) is caught by the pattern above, so a new one in a different shape is not missed.
  const anyRescreen = new Set([...worker.matchAll(/"(rescreen_[a-z0-9_]+)"/g)].map((m) => m[1]!));
  for (const n of anyRescreen) assert.ok(names.has(n), `${n} appears in worker.ts but not as a log call this test recognises`);
  for (const n of names) {
    assert.ok(STORED_INFO_EVENTS.has(n), `${n} is not in STORED_INFO_EVENTS`);
    assert.equal(shouldStoreEvent("info", n), true);
  }
});

test("the run log writes a rescreen_done and a midday2_closeout row to the events table", async () => {
  const rows: Array<{ level: string; event: string; fields: unknown }> = [];
  const store = { addEvent: async (level: string, event: string, fields: unknown) => { rows.push({ level, event, fields }); } };
  const logAndStore = makeLogAndStore(() => undefined, store as never, (s: string) => s);
  logAndStore("info", "rescreen_done", { date: "2026-12-08", pause: 1, size: 30 });
  logAndStore("info", "midday2_closeout", { date: "2026-12-08", step: "first", flat: true, remaining: 0 });
  logAndStore("info", "signal", { symbol: "X" }); // a per-trade event, still not stored
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(rows.map((r) => r.event), ["rescreen_done", "midday2_closeout"]);
});
