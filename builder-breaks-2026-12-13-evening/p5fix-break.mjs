import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const p = "/private/tmp/claude-501/s/926537292096/scratchpad/wt/p5fix/stacks/cyrus/src/commands.ts";
const src = readFileSync(p, "utf8");
const from = "day.phases[holdPhase(2)] && firstListEmpty(day) && !day.phases[MIDDAY2_PHASE]";
if (src.split(from).length !== 2) { console.log("ANCHOR"); process.exit(1); }
writeFileSync(p, src.replace(from, "day.phases[holdPhase(2)] && !day.phases[MIDDAY2_PHASE]"));
const r = spawnSync("node", ["--test", "--test-reporter=dot", "/private/tmp/claude-501/s/926537292096/scratchpad/wt/p5fix/stacks/cyrus/test/pause-list-r2-pins-2026-12-13.test.ts"], { encoding: "utf8", timeout: 300000 });
writeFileSync(p, src);
console.log(r.status === 0 ? "SURVIVED" : `caught (exit ${r.status})`);
