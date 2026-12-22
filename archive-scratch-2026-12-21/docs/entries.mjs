// Print the headings that match, and chosen entries of the decisions file, cut to a length.
import { readFileSync } from "node:fs";
const t = readFileSync("/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/c2-decisions-in-force.md", "utf8");
const want = process.argv[2].split(",").map(Number);
const max = Number(process.argv[3] ?? 1500);
const parts = t.split(/\n(?=#{2,4} )/);
if (want[0] === 0) { console.log(parts.map((p) => `${Buffer.byteLength(p)} ${p.split("\n")[0].slice(0, 150)}`).slice(0, Number(process.argv[4] ?? 40)).join("\n")); process.exit(0); }
for (const n of want) {
  const hit = parts.filter((p) => new RegExp(`^#{2,4} (Entry )?${n}[.:) ]`).test(p));
  console.log(`===== ${n} (${hit.length})`);
  for (const h of hit) console.log(h.slice(0, max));
}
