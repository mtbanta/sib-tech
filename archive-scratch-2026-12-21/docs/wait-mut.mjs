// Waits, at most 9 minutes, until the damage run I started has ended; growing waits. This file's own command line does not hold the name.
import { spawnSync } from "node:child_process";
const end = Date.now() + 9 * 60_000;
let gap = 2000;
while (Date.now() < end) {
  if (spawnSync("pgrep", ["-f", "docs/mutate-index[.]mjs"]).status === 1) { console.log("ended"); process.exit(0); }
  await new Promise((r) => setTimeout(r, gap));
  gap = Math.min(gap * 1.5, 15_000);
}
console.log("TIME LIMIT");
process.exit(1);
