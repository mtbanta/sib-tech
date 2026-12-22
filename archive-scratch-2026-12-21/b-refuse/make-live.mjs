import { readFileSync, writeFileSync } from "node:fs";
const root = "/private/tmp/claude-501/s/586247586514/scratchpad/";
let s = readFileSync(root + "wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts", "utf8");
s = s.replaceAll('from "../src/', 'from "../wt-refuse/stacks/cyrus/src/').replaceAll('from "./', 'from "../wt-refuse/stacks/cyrus/test/');
const a = "if (remainder) sim.partialTakeProfit(id, 1, 55);";
if (s.split(a).length !== 2) throw new Error("not once");
s = s.replace(a, `if (remainder) {
    sim.onOrderEvent = (event, o, atMs) => void r.orderUpdate({ event, order: o, positionQty: event === "fill" || event === "partial_fill" ? sim.heldQty(o.symbol) : null, atMs, price: o.filledAvgPrice, fillQty: null } as any).catch(() => undefined);
    sim.partialTakeProfitLive(id, 1, 55);
  }`);
writeFileSync(root + "b-refuse/rig-live.ts", s);
