// The same sweep with every async method of the classes in play tracked: what is pending in the last run when Node runs out of work.
import { CachingStore } from "../wt-refuse/stacks/cyrus/src/caching-store.ts";
import { MemoryStore } from "../wt-refuse/stacks/cyrus/src/store.ts";
import { Worker } from "../wt-refuse/stacks/cyrus/src/worker.ts";
import { CommandProcessor } from "../wt-refuse/stacks/cyrus/src/commands.ts";
import { SimBroker } from "../wt-refuse/stacks/cyrus/test/sim-broker.ts";
import { FakeBot } from "../wt-refuse/stacks/cyrus/test/helpers.ts";
import { scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let run = 0, seq = 0;
const pending = new Map();
for (const C of [CachingStore, MemoryStore, Worker, CommandProcessor, SimBroker, FakeBot])
  for (const k of Object.getOwnPropertyNames(C.prototype)) {
    const d = Object.getOwnPropertyDescriptor(C.prototype, k);
    if (k === "constructor" || typeof d.value !== "function") continue;
    const f = d.value;
    C.prototype[k] = function (...a) {
      const x = f.apply(this, a);
      if (x && typeof x.then === "function") {
        const id = ++seq;
        pending.set(id, `${run} ${C.name}.${k}(${typeof a[0] === "string" ? a[0] : ""})`);
        const off = () => pending.delete(id);
        x.then(off, off);
      }
      return x;
    };
  }
process.on("exit", (c) => { if (c) console.log("\npending at run", run, "\n  " + [...pending.values()].filter((x) => x.startsWith(run + " ")).join("\n  "), "\nrecent settled seq", seq); });
for (let k = 0; k < 2; k++)
  for (let x = 0; x < 5_000; x += 25) {
    run++;
    await scenario("mid-day close-out", { held: 5, left: 2, staleMs: 10_000, passMs: x });
  }
console.log("no hang in", run);
process.exit(0);
