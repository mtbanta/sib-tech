// The slow allowance below the floor (a proposal for Michael on its own branch, never in a review commit): whole-copy lookups under 83 remaining
// go out at a bounded pace, at most WHOLE_SLOW_PER_MINUTE requests a minute account-wide, and none under WHOLE_SLOW_FLOOR.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SyncMemory, WHOLE_LOOKUP_MIN_REMAINING, WHOLE_SLOW_FLOOR, WHOLE_SLOW_PER_MINUTE } from "../src/risk.ts";

test("below 83: four turns a minute (three requests each), the fifth waits for the minute; under the slow floor none; at 83 and over as before; fair across both kinds", () => {
  assert.deepEqual([WHOLE_LOOKUP_MIN_REMAINING, WHOLE_SLOW_PER_MINUTE, WHOLE_SLOW_FLOOR], [83, 12, 40]);
  const m = new SyncMemory();
  const T = 1_000_000;
  for (let i = 0; i < 4; i++) assert.equal(m.wholeTurnInMs(`a${i}`, T + i * 6_000, 75, "untracked"), 0, `turn ${i + 1}`);
  const wait = m.wholeTurnInMs("c", T + 30_000, 75, "untracked");
  assert.ok(wait > 0 && wait <= 10_000, String(wait));
  assert.equal(m.wholeSlow.length, 12);
  assert.equal(m.wholeTurnInMs("c", T + 60_001, 75, "untracked"), 0, "a minute after the first");
  const n = new SyncMemory();
  assert.equal(n.wholeRoomInMs(T, 39, "untracked"), 1_000, "under the slow floor: none");
  assert.equal(n.wholeRoomInMs(T, 83, "untracked"), 0, "at 83: the usual limits");
  for (let i = 0; i < 12; i++) n.wholeSlow.push(T);
  assert.equal(n.wholeRoomInMs(T, 83, "untracked"), 0, "the slow count does not apply at 83 and over");
  // Fair across both kinds below 83: an untracked entry never looked up goes before a tracked one looked up before.
  const k = new SyncMemory();
  assert.equal(k.wholeTurnInMs("t", T, 200, "tracked"), 0);
  assert.ok(k.wholeTurnInMs("u", T + 120_000, 30, "untracked") > 0, "under the slow floor: waits, and waits its turn");
  assert.ok(k.wholeTurnInMs("t", T + 120_001, 75, "tracked") > 0, "the tracked entry looked up before gives way");
  assert.equal(k.wholeTurnInMs("u", T + 120_002, 75, "untracked"), 0);
  // At most 12 a minute over 10 minutes.
  const p = new SyncMemory();
  let turns = 0;
  for (let s = 0; s < 600; s++) if (p.wholeTurnInMs(`x${s}`, T + s * 1_000, 75, "tracked") === 0) turns++;
  assert.ok(turns <= 4 * 10 + 1, `turns in 10 minutes: ${turns}`);
});
