import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 60)); s = s.replace(a, () => b); };
rep("    for (const end = sim.simMs + ms;", "    busy = 3; // what was started since the last run\n    for (const end = sim.simMs + ms;");
rep(`on a step where a wait, a timer or a pass came due and on the two after it; on
  // any other step nothing is under way, so one turn is enough. (Eight on every step gave the same outcomes, about 4 times slower.)`, `on a step where a wait, a timer or a pass came due, at the start of a run, and
  // on the two steps after it; on any other step nothing is under way. (Letting it through on every step gave the same outcomes, about twice as slow.)`);
writeFileSync(p, s);
