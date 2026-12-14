// Builder's breaks for piece 4 round 5: the in-memory path of storedTurnDownFor (round 4's B7), checked against the new pins.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const root = "/private/tmp/claude-501/s/926537292096/scratchpad/wt/p4/stacks/cyrus";
const tests = [`${root}/test/turn-down-r5-pins-2026-12-13.test.ts`];
const breaks = [
  ["B7 memory path drops the turned names", "src/worker.ts", "sameList(this.turnDownState.state.list, list) ? this.turnDownState.state : null;", "sameList(this.turnDownState.state.list, list) ? { ...this.turnDownState.state, turned: {} } : null;"],
  ["B1 stored state never taken", "src/worker.ts", "return state && sameList(state.list, list) ? state : null;", "return null;"],
];
for (const [name, file, from, to] of breaks) {
  const p = `${root}/${file}`;
  const src = readFileSync(p, "utf8");
  if (src.split(from).length !== 2) { console.log(`${name}: ANCHOR NOT FOUND ONCE`); continue; }
  writeFileSync(p, src.replace(from, to));
  const r = spawnSync("node", ["--test", "--test-reporter=dot", ...tests], { encoding: "utf8", timeout: 240000 });
  writeFileSync(p, src);
  console.log(`${name}: ${r.status === 0 ? "SURVIVED" : `caught (exit ${r.status})`}`);
}
