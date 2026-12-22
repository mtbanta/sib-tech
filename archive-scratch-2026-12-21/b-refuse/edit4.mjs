import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 60)); s = s.replace(a, () => b); };
rep("  let lastPass = sim.simMs;\n  const step = async () => {\n", `  let lastPass = sim.simMs;
  // The worker's own work is let through (8 turns of Node's loop) on a step where a wait, a timer or a pass came due and on the two after it; on
  // any other step nothing is under way, so one turn is enough. (Eight on every step gave the same outcomes, about 4 times slower.)
  let busy = 3;
  const step = async () => {
    if (r.timers().some((due) => due <= sim.simMs + STEP)) busy = 3;
`);
rep("      s.go();\n", "      s.go();\n      busy = 3;\n");
rep("      void r.worker.tick(); // the worker's pass every 5 s, never waited for\n", "      void r.worker.tick(); // the worker's pass every 5 s, never waited for\n      busy = 3;\n");
rep("    await settle();\n    look();", "    await settle(busy > 0 ? 8 : 1);\n    busy--;\n    look();");
writeFileSync(p, s);
