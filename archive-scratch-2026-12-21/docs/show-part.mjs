import { readFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/";
const idx = readFileSync(W + "c2-decisions-index.md", "utf8").split("\n");
const list = readFileSync(W + "c2-decisions-in-force.md", "utf8").split("\n").filter((l) => /^- Entry \d+, /.test(l));
for (const l of idx.filter((x) => x.endsWith(" Part replaced."))) {
  const n = /^- (\d+)/.exec(l)[1];
  console.log(`[${n}] ${l.split(" | ").slice(4).join(" | ")}`);
  for (const p of list.filter((x) => x.startsWith(`- Entry ${n}, `))) console.log(`     ${p.slice(p.indexOf("replaced in part by"), p.indexOf("replaced in part by") + 420)}`);
}
console.log("lines ending in the added words:", idx.filter((x) => x.endsWith(" Part replaced.")).length, "| dashes:", idx.filter((x) => /[\u2013\u2014]/.test(x)).length);
