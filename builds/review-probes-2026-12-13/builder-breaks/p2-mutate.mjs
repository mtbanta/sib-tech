// Deliberate breaks of the changed money code (gate.ts, pieces 2 and 2b); each must make the piece's test file fail. Restores the file after each.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const root = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p2/stacks/cyrus";
const file = `${root}/src/gate.ts`;
const orig = fs.readFileSync(file, "utf8");
const muts = [
  ["cap compare off by one", "if (!(open < openCap)) return", "if (!(open <= openCap)) return"],
  ["cap never checked", "if (typeof openCap === \"number\" && openCapApplies(day, now)) {", "if (false && typeof openCap === \"number\") {"],
  ["cap on load days too", "  return !isLoadDay(day) && !inAfternoonLoad(day, now);", "  return true;"],
  ["cap ignores the afternoon window", "  return !isLoadDay(day) && !inAfternoonLoad(day, now);", "  return !isLoadDay(day);"],
  ["count ignores working entries", "const open = new Set([...held, ...working.map((o) => o.symbol)]);", "const open = new Set([...held]);"],
  ["count ignores held", "const open = new Set([...held, ...working.map((o) => o.symbol)]);", "const open = new Set([...working.map((o) => o.symbol)]);"],
  ["count includes own symbol", "  open.delete(symbol);\n", ""],
  ["list check never runs", "if (this.d.listCheck === true && !(Array.isArray(day.liveList)", "if (false && !(Array.isArray(day.liveList)"],
  ["list check passes with no list", "!(Array.isArray(day.liveList) && day.liveList.includes(symbol))", "Array.isArray(day.liveList) && !day.liveList.includes(symbol)"],
  ["list check on when off", "if (this.d.listCheck === true && ", "if (this.d.listCheck !== false && "],
  ["cap refusal stored one row each", "const FLOW_REASONS = [/^open positions cap reached$/, ", "const FLOW_REASONS = ["],
];
let caught = 0;
try {
  for (const [name, a, b] of muts) {
    if (orig.split(a).length !== 2) { console.log("NOT FOUND", name); continue; }
    fs.writeFileSync(file, orig.replace(a, b));
    const r = spawnSync("node", ["--test", "--test-reporter=dot", `${root}/test/open-cap-list-check-2026-12-13.test.ts`], { encoding: "utf8", timeout: 120_000 });
    const failed = r.status !== 0;
    if (failed) caught++;
    console.log(failed ? "caught " : "MISSED ", name);
  }
} finally {
  fs.writeFileSync(file, orig);
}
console.log(`caught ${caught} of ${muts.length}`);
