// THE RE-SCREEN AT EACH MID-DAY PAUSE (Michael's request A of 2026-12-06: "the screen re-runs at each pause while flat, using the 8:15
// ranking, so each session gets its own list"; his earlier words of 2026-12-03: "no spares, no swaps during a session ... A re-screen at the
// 10:30 pause while flat gives the afternoon its own 25 names, using the same ranking as the 8:15 screen, reusing the load afternoon route").
//
// Once a pause's close-out has finished flat and while that pause is still on, the worker runs the 8:15 screen again (the same function,
// filters, ranking, the normal-day list size and the day's price ceiling, through the same tradable check) and switches the live list and the
// strategy through the same steps the afternoon load window's switch uses (worker.ts, rescreenPhase): flat and paused checked, the new list
// written to the day record first, checked again, then the strategy replaced and the price feed's symbols set; the old list written back on
// any failure. A failed screen keeps the current list, alerts once and is tried again at most twice (30 s, then 60 s), never while not flat or
// not paused. Normal days only: on a load day the re-screen does not run at either pause and the load day's 30-name list stays all day (CC's
// choice (c) of 2026-12-06, builder's reading for Michael to confirm), so `load afternoon` and its load-day short-circuits are unchanged.
//
// Each pause's outcome is kept in a day phase (`rescreen1`, `rescreen2`), so it runs at most once per pause and a restart or a deploy never
// repeats it: "done|<time>|<names>", "failed|<time>|<why>" or "skipped|<time>|<why>".
import type { PauseNo } from "./midday.ts";
import { centralClock } from "./time.ts";

export const rescreenPhase = (n: PauseNo): string => `rescreen${n}`;
// The waits before the second and third tries (Michael's standing rule of 2026-11-13: a limit and a backoff): at most 3 tries in all.
export const RESCREEN_RETRY_WAITS_MS = [30_000, 60_000] as const;
export const RESCREEN_MOST_TRIES = 1 + RESCREEN_RETRY_WAITS_MS.length;

export type RescreenOutcome = "done" | "failed" | "skipped";
export function rescreenValue(outcome: RescreenOutcome, at: Date, detail: string): string {
  return `${outcome}|${at.toISOString()}|${detail.replace(/\|/g, "/")}`;
}

// The summary's words for a stored outcome.
export function rescreenWords(v: string): string {
  const [outcome, iso, ...rest] = v.split("|");
  const detail = rest.join("|");
  const at = iso && !Number.isNaN(Date.parse(iso)) ? centralClock(new Date(iso)) : "?";
  if (outcome === "done") return `switched the live list to ${detail} names at ${at}`;
  if (outcome === "failed") return `failed at ${at} after its tries (${detail}), so the earlier list stayed`;
  if (outcome === "skipped") return `did not run (${detail})`;
  return v;
}

// The names that came in and went out.
export function listChange(oldList: readonly string[], newList: readonly string[]): { in: string[]; out: string[] } {
  const was = new Set(oldList);
  const now = new Set(newList);
  return { in: newList.filter((s) => !was.has(s)), out: oldList.filter((s) => !now.has(s)) };
}
