// A split of the log changes "live log" to an archive label in headings and list lines: no hash may change.
import { readFileSync } from "node:fs";
import { splitEntries } from "../wt-docs/builds/session-tools/decisions-index-common.mjs";
const t = readFileSync("/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/c2-decisions-in-force.md", "utf8");
let n = 0;
const u = t.split("\n").map((l) => (/^### \d+\. |^- Entry \d+, /.test(l) ? l.replace(/live log/g, () => (n++, "archive 34")) : l)).join("\n");
const a = splitEntries(t), b = splitEntries(u);
console.log(`labels changed: ${n}; entries ${a.length}; hashes changed: ${a.filter((e, i) => e.hash !== b[i].hash).map((e) => e.n).join(", ") || "none"}`);
