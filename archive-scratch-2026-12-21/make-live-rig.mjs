// A second rig in the scratch copy: the loss is told by a live update's own wake (worker.ts onExitsLost and onStopCancelled), not found by the sync.
import { readFileSync, writeFileSync } from "node:fs";
const dir = "/private/tmp/claude-501/s/586247586514/scratchpad/r-refuse2/copy/stacks/cyrus/test/";
let t = readFileSync(dir + "oversize-refusal-rig.ts", "utf8");
const a = 'if (remainder) sim.partialTakeProfit(id, 1, 55);';
if (!t.includes(a)) throw new Error("anchor");
t = t.replace(a, a + `
  if (kind === "missing exit" || kind === "stuck retry") {
    w.syncMemory.mustLook.add(id); w.syncMemory.tellLoss(id);
    w.protectFirst.mark(id, SYM, "both exits lost");
    w.lostExitsPending.set(id, { symbol: SYM, at: sim.simMs, tries: 0 });
    w.loop.wake(id, sim.simMs, "protect");
  }
  if (remainder) {
    w.syncMemory.liveStopCancelled.set(id, sim.simMs); w.syncMemory.tellLoss(id);
    w.protectFirst.mark(id, SYM, "a remainder's stop was cancelled");
    w.stopCancelPending.set(id, { symbol: SYM, at: sim.simMs, tries: 0 });
    w.loop.wake(id, sim.simMs, "protect");
  }
  const askedAt = sim.simMs;`);
t = t.replace("nextOrderS: s(good?.at),", "nextOrderS: s(good?.at), delayS: (goneAt - askedAt) / 1000,");
writeFileSync(dir + "live-rig.ts", t);
