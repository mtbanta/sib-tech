// The builder's round 2 breaks for piece 3 that the main set could not express (two edits in one) or whose anchors changed.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const R = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p3/stacks/cyrus";
const tests = ["list-live-2026-12-13", "list-live-r1-2026-12-13", "list-live-r1-probes-2026-12-13", "first-entry-2026-12-02", "list-live-r2-probe-2026-12-13"].map((n) => `${R}/test/${n}.test.ts`);
const M = [
  ["provisional ignores the marker, both checks (R2 B1)", [
    [" && this.listWrittenDate !== date) {\n        // S1", ") {\n        // S1"],
    ["if (provisional.length > 0 && this.listWrittenDate !== date) this.startStream", "if (provisional.length > 0) this.startStream"],
  ]],
  ["stream after the list ignores a written list", [["if (listMode && !current.phases[LIST_TIME_PHASE] && !current.phases[LIST_WRITTEN_PHASE] && !(current.liveList && current.liveList.length > 0) && this.listWrittenDate !== date) {", "if (listMode && !current.phases[LIST_TIME_PHASE]) {"]]],
  ["provisional during the settle wait (G1 B3)", [[" && !(current.liveList && current.liveList.length > 0) && this.listWrittenDate !== date) {", " && this.listWrittenDate !== date) {"]]],
  ["hold-clear failure ignored", [["        if (!(await this.clearListHold(date, \"list_time\", b.list.length, true))) throw new Error(", "        if (!(await this.clearListHold(date, \"list_time\", b.list.length, true)) && false) throw new Error("]]],
];
let caught = 0;
const p = `${R}/src/worker.ts`;
for (const [name, edits] of M) {
  const orig = fs.readFileSync(p, "utf8");
  let t = orig;
  let bad = false;
  for (const [a, b] of edits) { if (t.split(a).length !== 2) { bad = true; break; } t = t.replace(a, b); }
  if (bad) { console.log(`INVALID ${name}`); continue; }
  fs.writeFileSync(p, t);
  try {
    const r = spawnSync("node", ["--test", "--test-timeout=60000", ...tests], { encoding: "utf8", timeout: 300_000 });
    if (r.status !== 0) caught++;
    console.log(`${r.status !== 0 ? "CAUGHT  " : "SURVIVED"} ${name}`);
  } finally { fs.writeFileSync(p, orig); }
}
console.log(`${caught} of ${M.length} caught`);
