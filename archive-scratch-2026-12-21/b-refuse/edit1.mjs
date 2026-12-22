import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 60)); s = s.replace(a, () => b); };
rep("others?: number; lagMs?: number }", "others?: number; lagMs?: number; beforeMs?: number }");
rep("  const lossLine = () =>", "  // `beforeMs`: the worker runs this long first, so the loss falls at another moment of its 5 s pass and 10 s order sync.\n  if (f.beforeMs) await run(f.beforeMs);\n  const lossLine = () =>");
writeFileSync(p, s);
