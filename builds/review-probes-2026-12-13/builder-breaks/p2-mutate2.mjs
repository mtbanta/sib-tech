// The five breaks that survived round 1 of group 1, against the strengthened test file. Restores gate.ts after each.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const root = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p2/stacks/cyrus";
const file = `${root}/src/gate.ts`;
const orig = fs.readFileSync(file, "utf8");
const capBlock = "    const openCap = this.d.maxOpenPositions;\n    if (typeof openCap === \"number\" && openCapApplies(day, now)) {\n      const open = openSymbolCount(held, working, symbol);\n      if (!(open < openCap)) return this.refuse(date, symbol, OPEN_CAP_REACHED, { open, cap: openCap });\n    }\n";
const listLine = "    if (this.d.listCheck === true && !(Array.isArray(day.liveList) && day.liveList.includes(symbol))) return this.refuse(date, symbol, NOT_ON_LIST);\n";
const muts = [
  ["cap after the governor slot", (t) => t.replace(capBlock, "").replace("    if (!slot.ok) return this.refuse(date, symbol, slot.reason);\n", "    if (!slot.ok) return this.refuse(date, symbol, slot.reason);\n" + capBlock)],
  ["list check after the snapshot", (t) => t.replace(listLine, "").replace("    this.storedOrders = idx.size;\n", "    this.storedOrders = idx.size;\n" + listLine)],
  ["cap ahead of checkEntry", (t) => t.replace(capBlock, "").replace("    const checked = checkEntry(ctx);\n", capBlock + "    const checked = checkEntry(ctx);\n")],
  ["intent rows not counted", (t) => t.replace("const open = openSymbolCount(held, working, symbol);", "const open = openSymbolCount(held, working.filter((o) => o.status !== \"intent\"), symbol);")],
  ["filled rows not counted", (t) => t.replace("const open = openSymbolCount(held, working, symbol);", "const open = openSymbolCount(held, working.filter((o) => o.status !== \"filled\"), symbol);")],
];
let caught = 0;
try {
  for (const [name, fn] of muts) {
    const m = fn(orig);
    if (m === orig) { console.log("NOT APPLIED", name); continue; }
    fs.writeFileSync(file, m);
    const r = spawnSync("node", ["--test", "--test-reporter=dot", `${root}/test/open-cap-list-check-2026-12-13.test.ts`], { encoding: "utf8", timeout: 120_000 });
    if (r.status !== 0) caught++;
    console.log(r.status !== 0 ? "caught " : "MISSED ", name);
  }
} finally {
  fs.writeFileSync(file, orig);
}
console.log(`caught ${caught} of ${muts.length}`);
