// Makes a marked scratch copy of the rig, runs the same sweep on it, and prints where it stood when Node ran out of work.
import { readFileSync, writeFileSync } from "node:fs";
const base = "/private/tmp/claude-501/s/586247586514/scratchpad/";
let s = readFileSync(base + "wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts", "utf8");
s = s.replaceAll('from "../src/', 'from "../wt-refuse/stacks/cyrus/src/').replaceAll('from "./', 'from "../wt-refuse/stacks/cyrus/test/');
let n = 0;
s = s.split("\n").map((l) => (/^\s*(const \w+ = )?await |^\s*for \(.*\) await |^\s*(if|else) .*await /.test(l) && !/=> await/.test(l) && !/^\s*(else|const)/.test(l) ? `(globalThis as any).mark = ${++n}; /* ${n} */ ${l}` : l)).join("\n");
s = s.replace("  const run = async", "  (globalThis as any).peek = () => ({ now: new Date(sim.simMs).toISOString(), timed, sleepers: sleepers.length, inflight: [...w.inflight], ticking: w.ticking });\n  const run = async");
s = s.replace("  const w = r.worker as any;", "  const w = r.worker as any;\n  (globalThis as any).peek = () => ({ early: true, now: new Date(sim.simMs).toISOString(), inflight: [...w.inflight], ticking: w.ticking, last: logs.slice(-5) });");
writeFileSync(base + "b-refuse/rig-marked.ts", s);
const { scenario } = await import("./rig-marked.ts");
process.on("exit", (c) => { if (c) console.log("\nstood at mark", globalThis.mark, JSON.stringify(globalThis.peek?.())); });
let i = 0;
for (let k = 0; k < 2; k++)
  for (let x = 0; x < 5_000; x += 25) {
    i++;
    globalThis.t = Date.now();
    await scenario("mid-day close-out", { held: 5, left: 2, staleMs: 10_000, passMs: x });
    if (i % 50 === 0) console.log(i, Math.round(process.uptime()), "s", Math.round(process.memoryUsage().heapUsed / 1e6), "MB");
  }
process.exit(0);
