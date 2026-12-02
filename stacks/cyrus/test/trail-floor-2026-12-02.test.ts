// The slow allowance below the floor (a proposal for Michael on its own branch, never in a review commit): whole-copy lookups under 83 remaining
// go out at a bounded pace, at most WHOLE_SLOW_PER_MINUTE requests a minute account-wide, and none under WHOLE_SLOW_FLOOR.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SyncMemory, WHOLE_LOOKUP_MIN_REMAINING, WHOLE_SLOW_FLOOR, WHOLE_SLOW_PER_MINUTE } from "../src/risk.ts";

test("below 83: two turns a minute (three requests each), the third waits for the minute; under the slow floor none; at 83 and over as before", () => {
  assert.deepEqual([WHOLE_LOOKUP_MIN_REMAINING, WHOLE_SLOW_PER_MINUTE, WHOLE_SLOW_FLOOR], [83, 6, 40]);
  const m = new SyncMemory();
  const T = 1_000_000;
  assert.equal(m.wholeTurnInMs("a", T, 75, "untracked"), 0);
  assert.equal(m.wholeTurnInMs("b", T + 10_000, 75, "untracked"), 0);
  const wait = m.wholeTurnInMs("c", T + 20_000, 75, "untracked");
  assert.ok(wait > 0 && wait <= 10_000, String(wait));
  assert.equal(m.wholeSlow.length, 6);
  assert.equal(m.wholeTurnInMs("c", T + 60_001, 75, "untracked"), 0, "a minute after the first");
  const n = new SyncMemory();
  assert.equal(n.wholeRoomInMs(T, 39, "untracked"), 1_000, "under the slow floor: none");
  assert.equal(n.wholeRoomInMs(T, 83, "untracked"), 0, "at 83: the usual limits");
  for (let i = 0; i < 6; i++) n.wholeSlow.push(T);
  assert.equal(n.wholeRoomInMs(T, 83, "untracked"), 0, "the slow count does not apply at 83 and over");
  // Attempts sent below the floor are counted in the slow minute too.
  let pace = 0;
  for (let s = 0; s < 600; s++) if (m.wholeTurnInMs(`x${s}`, T + 100_000 + s * 1_000, 75, "tracked") === 0) pace++;
  assert.ok(pace <= 2 * 10 + 1, `turns in 10 minutes: ${pace}`);
});
