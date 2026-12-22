// Writes builds/c2-decisions-index.md: one line for each entry of builds/c2-decisions-in-force.md (number, date, the whole of the builder's
// note on what is in force, never cut: a cut note can say "in force" and lose "replaced in part"). It only reads the decisions file. Run it after every change to that file.
// Usage: node builds/session-tools/decisions-index.mjs          write it
//        node builds/session-tools/decisions-index.mjs --check  exit 1 if the index on disk is not what the decisions file gives
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const builds = path.resolve(import.meta.dirname, "..");
const text = readFileSync(path.join(builds, "c2-decisions-in-force.md"), "utf8");
const rows = [];
const inForce = text.slice(text.indexOf("\n## In force\n"), text.indexOf("\n## Superseded\n"));
for (const part of inForce.split(/\n(?=### )/).slice(1)) {
  const head = /^### (\d+)\. ([^,]+), [^:]*: /.exec(part);
  const note = /\nBuilder's note \(not Michael's words\): (.*)/.exec(part)?.[1];
  if (!head || !note) throw new Error(`an entry that does not parse: ${part.slice(0, 100)}`);
  rows.push(`- ${head[1]}. ${head[2]}: ${note}`);
}
const out = `# Index of Michael's decisions in force (made by script; do not edit)

One line for each entry of \`builds/c2-decisions-in-force.md\`: its number, its date, and the whole of the builder's note on what is in force, superseded or spent (the builder's words, not Michael's). It is a finding aid only: act on the entry itself, which holds the decision, never on this line. Made by \`node builds/session-tools/decisions-index.mjs\`. ${rows.length} entries.

${rows.join("\n")}
`;
const file = path.join(builds, "c2-decisions-index.md");
if (process.argv[2] === "--check") {
  const ok = readFileSync(file, "utf8") === out;
  console.log(ok ? `PASS: the index matches the decisions file (${rows.length} entries)` : "FAIL: the index is stale; run decisions-index.mjs");
  process.exit(ok ? 0 : 1);
}
writeFileSync(file, out);
console.log(`${rows.length} entries, ${Buffer.byteLength(out)} bytes`);
