// Lookups by id that hang, on the simulator's clock, as Alpaca's client makes them: an attempt that gets no answer is given up after 10 s; outside a
// raise's own scope (and while the reservation allows a retry) a second follows 0.5 s later and a third 1 s later. Every attempt is charged to the scope
// of whoever asked, also when that try has gone on without it. `attemptMs`: how long one attempt takes (10 s; 0: a 503 at once, which the client also
// retries, so it ends after 1.5 s). `hangMs`: the lookup ends (with an error, or as `late` says) this long after it began;
// Infinity: never. Anything due is run as the simulator's clock moves.
import { requestScope, retryAllowedInScope } from "../src/request-scope.ts";
import type { Order } from "../src/alpaca-trading.ts";
import type { SimBroker } from "./sim-broker.ts";

export interface Hang {
  asked: Array<{ at: number; id: string; tag: string }>;
  inAir: number;
  mostInAir: number;
  attempts: number[]; // when each request was sent
  ended: number[];
}
// Change 1 of 2026-12-21 (sales of different stocks run side by side): the simulator's own `sleep` moves the one shared clock itself, so the pauses
// of two sales at once would add up. With this, a pause waits for the clock and does not move it, so pauses overlap as they do live. Call it
// before the rig that is to use it is built (the rig keeps the `sleep` it was given).
export function overlapPauses(sim: SimBroker): void {
  const due: Array<{ at: number; go: () => void }> = [];
  const advance = (sim as any).advance.bind(sim);
  (sim as any).advance = (ms: number) => {
    advance(ms);
    for (const x of due.filter((y) => y.at <= sim.simMs)) {
      due.splice(due.indexOf(x), 1);
      x.go();
    }
  };
  sim.sleep = (ms: number) => new Promise<void>((go) => void due.push({ at: sim.simMs + ms, go }));
}
export function hangLookups(sim: SimBroker, hangMs: number, o: { when?: (id: string) => boolean; late?: (id: string) => Promise<Order | null>; attemptMs?: number } = {}): Hang {
  const h: Hang = { asked: [], inAir: 0, mostInAir: 0, attempts: [], ended: [] };
  const due: Array<{ at: number; run: () => void }> = [];
  const advance = sim.advance.bind(sim);
  (sim as any).advance = (ms: number) => {
    advance(ms);
    for (;;) {
      due.sort((a, b) => a.at - b.at);
      if (due.length === 0 || due[0]!.at > sim.simMs) return;
      due.shift()!.run();
    }
  };
  const one = o.attemptMs ?? 10_000;
  const real = sim.getOrderById.bind(sim);
  (sim as any).getOrderById = (id: string): Promise<Order | null> => {
    if (o.when && !o.when(id)) return real(id);
    const scope = requestScope.getStore();
    const inScope = <T>(fn: () => T): T => (scope ? requestScope.run(scope, fn) : requestScope.exit(fn));
    const raise = scope?.tag === "raise";
    const from = sim.simMs;
    h.asked.push({ at: from, id, tag: scope?.tag ?? "routine" });
    h.inAir++;
    h.mostInAir = Math.max(h.mostInAir, h.inAir);
    const send = () =>
      inScope(() => {
        h.attempts.push(sim.simMs);
        try {
          (sim as any).spend("plain");
        } catch {
          /* a refused attempt is an attempt */
        }
      });
    send();
    return new Promise((resolve, reject) => {
      const again = (k: number, at: number): void => {
        if (k > 2 || (at - from >= hangMs && one > 0) || raise) return;
        due.push({
          at,
          run: () => {
            if (!inScope(retryAllowedInScope)) return;
            send();
            again(k + 1, at + one + 500 * 2 ** k);
          },
        });
      };
      again(1, from + one + 500);
      const ms = raise ? Math.min(hangMs, one) : hangMs;
      if (ms === Infinity) return;
      due.push({
        at: from + ms,
        run: () => {
          h.inAir--;
          h.ended.push(sim.simMs);
          if (o.late) o.late(id).then(resolve, reject);
          else reject(new Error("timeout (test)"));
        },
      });
    });
  };
  return h;
}
