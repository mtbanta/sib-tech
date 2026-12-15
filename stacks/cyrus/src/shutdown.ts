// THE WORKER'S STOP (Michael's decision 5 of 2026-12-15, evening, word for word: "Build the two records-only items: store the worker_stopping
// row, and write the overnight stall row at the open too (group 2)."; and of that night: "store the worker_stopping row before the worker
// exits"). Records only: nothing here changes what the worker does, sends or refuses. Paper trading only; research input for a human
// decision, never an instruction to act.
//
// Before this change main.ts wrote `worker_stopping` to Fly's log only (the plain logger), then ended the database pool at once, so the
// row never reached the run log (the end-of-day reviews of 2026-12-14 and 2026-12-15: v70's and v72's stop rows were in Fly's log only).
// Now, on SIGTERM or SIGINT:
//  1. the line goes to Fly's log as before;
//  2. the worker is stopped (its passes end; as before);
//  3. the row is stored in the run log by ONE write, waited on for at most STOP_ROW_WAIT_MS (no retry: a failed or slow write is dropped,
//     and the line is still in Fly's log), redacted like every stored row;
//  4. the database pool is ended, waited on for at most POOL_END_WAIT_MS;
//  5. the process exits with code 0, as before.
// So the stop takes at most about STOP_ROW_WAIT_MS + POOL_END_WAIT_MS (3.5 s) before the exit, under Fly's default 5 s between its stop
// signal and a forced stop (fly.toml sets no kill_timeout; the 5 s default is Fly's documented value, not measured here). A second signal
// while the stop runs does nothing (the stop runs once).
import type { Logger } from "./log.ts";
import type { Redactor } from "./redact.ts";
import type { Store } from "./store.ts";

export const STOP_ROW_WAIT_MS = 2_000;
export const POOL_END_WAIT_MS = 1_500;

export type ShutdownDeps = {
  log: Logger;
  store: Pick<Store, "addEvent">;
  redact: Redactor;
  stopWorker: () => void;
  endPool: () => Promise<unknown>;
  exit: (code: number) => void;
  // For tests: the timer used for both waits (real setTimeout by default).
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
};

// Waits for `p` for at most `ms`; never throws. Resolves "done", "failed" or "timed out".
async function within(p: () => Promise<unknown>, ms: number, d: ShutdownDeps): Promise<"done" | "failed" | "timed out"> {
  const setT = d.setTimer ?? ((fn: () => void, t: number) => setTimeout(fn, t));
  const clearT = d.clearTimer ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));
  let timer: unknown;
  const limit = new Promise<"timed out">((resolve) => {
    timer = setT(() => resolve("timed out"), ms);
  });
  let run: Promise<"done" | "failed">;
  try {
    run = p().then(
      () => "done" as const,
      () => "failed" as const,
    );
  } catch {
    run = Promise.resolve("failed" as const);
  }
  const out = await Promise.race([run, limit]);
  clearT(timer);
  return out;
}

export function makeShutdown(d: ShutdownDeps): (why: string) => Promise<void> {
  let started = false;
  return async (why: string) => {
    if (started) return;
    started = true;
    try {
      d.log("info", "worker_stopping", { why });
    } catch {
      /* records only */
    }
    try {
      d.stopWorker();
    } catch {
      /* the stop goes on to the exit */
    }
    let fields: Record<string, unknown> = { why };
    try {
      fields = JSON.parse(d.redact(JSON.stringify({ why })));
    } catch {
      /* keep the plain reason, as stored rows are redacted only for secrets and `why` is a signal name */
    }
    await within(() => d.store.addEvent("info", "worker_stopping", fields), STOP_ROW_WAIT_MS, d);
    await within(() => d.endPool(), POOL_END_WAIT_MS, d);
    d.exit(0);
  };
}
