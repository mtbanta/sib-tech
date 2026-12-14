// The tests-and-comments commit (Michael's answer 4 of 2026-12-14): timing-guard pins from group 1 round 1's notes on `b4b783c`, for the
// switched-off list step's watch (OpenWatch, after-open.ts), at the list time after the open and in a pause window. Paper trading only.
//  - M5 (also N-C for OpenWatch, one test): a round skipped because busy is followed by the next one 15 s later, not 30.
//  - M8: OpenWatch's own start bound: no round starts more than 5 s after the window's last read is due (at a pause, no round starts later
//    than 25 s before it), with group 1's probe P1 (a pass 7 s late at the list time) as the case. The worker's own pause-pass bound (M11)
//    and the pause list's first-read slot (M9) are pinned beside the pause list's tests (pause-list-2026-12-13.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "./rig.ts";
import { OpenWatch } from "../src/after-open.ts";
import { pauseWindow } from "../src/pause-list.ts";
import { PRESETS } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const WATCH = ["WAA", "WAB", "WAC"];

// The real OpenWatch on fake snapshots, the clock moved by hand. `pass` runs one pass at a given time and lets its round finish.
function watch(o: { busyAt?: number } = {}) {
  let now = 0;
  const calls: number[] = [];
  const ow = new OpenWatch({
    now: () => new Date(now),
    log: () => undefined,
    busy: () => o.busyAt !== undefined && now === o.busyAt,
    snapshots: async (s) => {
      calls.push(now);
      return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: 51, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 1000, vw: 50 } }])), rateRemaining: 190 };
    },
  });
  const pass = async (at: number) => {
    now = at;
    ow.onPass();
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  const run = async (from: number, until: number) => { for (let t = from; t <= until; t += 5_000) await pass(t); };
  return { ow, calls, pass, run };
}

test("M5 (N-C for OpenWatch): a round skipped because busy is followed by the next one 15 s later, not 30", async () => {
  // The morning: busy only at the pass due at 60 s; the rounds before it are on the 15 s grid.
  const m = watch({ busyAt: OPEN + 60_000 });
  m.ow.begin(D, WATCH, new Date(OPEN), new Date(OPEN + 15 * 60_000));
  await m.run(OPEN, OPEN + 3 * 60_000);
  assert.deepEqual([...new Set(m.calls)].map((t) => (t - OPEN) / 1000).slice(0, 9), [0, 15, 30, 45, 75, 90, 105, 120, 135]);
  // A pause window (the first pause at 10:30 CT): the same.
  const win = pauseWindow(new Date(z("16:30:00").getTime()), PRESETS[0]!);
  const p = watch({ busyAt: win.startMs + 30_000 });
  p.ow.begin(D, WATCH, new Date(win.startMs), new Date(win.listAtMs));
  await p.run(win.startMs, win.startMs + 2 * 60_000);
  assert.deepEqual([...new Set(p.calls)].map((t) => (t - win.startMs) / 1000).slice(0, 6), [0, 15, 45, 60, 75, 90]);
});

test("M8 (group 1's probe P1): a pass 7 s late at the list time starts no round (OpenWatch's own bound, the window's last read plus 5 s); exactly 5 s late still does", async () => {
  // A pause window: the last read is due 30 s before the pause; no round may start later than 25 s before it.
  const win = pauseWindow(new Date(z("16:30:00").getTime()), PRESETS[0]!);
  assert.equal(win.pauseMs - win.listAtMs, 30_000);
  const late = watch();
  late.ow.begin(D, WATCH, new Date(win.startMs), new Date(win.listAtMs));
  await late.run(win.startMs, win.listAtMs - 5_000); // the last pass on time before the list time: the round at the list time is still due
  const before = late.calls.length;
  await late.pass(win.listAtMs + 7_000); // P1: the next pass comes 7 s late (23 s before the pause)
  assert.equal(late.calls.length, before, "no round starts 23 s before the pause");
  await late.pass(win.listAtMs + 12_000);
  assert.equal(late.calls.length, before);
  const r = late.ow.result();
  assert.equal(r.state, "failed");
  assert.match((r as { why: string }).why, /no price read at the list time/);
  // The control: a pass exactly 5 s late (25 s before the pause) starts the list-time round.
  const edge = watch();
  edge.ow.begin(D, WATCH, new Date(win.startMs), new Date(win.listAtMs));
  await edge.run(win.startMs, win.listAtMs - 5_000);
  const n = edge.calls.length;
  await edge.pass(win.listAtMs + 5_000);
  assert.equal(edge.calls.length, n + 1);
  assert.equal(edge.calls.at(-1), win.pauseMs - 25_000);
  assert.equal(edge.ow.result().state, "ready");
  // The morning list time (15 minutes after the open): the same bound.
  const listAt = OPEN + 15 * 60_000;
  const m = watch();
  m.ow.begin(D, WATCH, new Date(OPEN), new Date(listAt));
  await m.run(OPEN, listAt - 5_000);
  const k = m.calls.length;
  await m.pass(listAt + 7_000);
  assert.equal(m.calls.length, k, "no round 7 s after the list time");
  assert.match((m.ow.result() as { why: string }).why, /no price read at the list time/);
});
