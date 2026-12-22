import { readFileSync, writeFileSync } from "node:fs";
const f = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/sum-r2.txt";
let t = readFileSync(f, "utf8");
const rep = (a, b) => { if (t.split(a).length !== 2) throw new Error(a); t = t.replace(a, () => b); };
rep("\n181|MGR|", "\n181|MR|");
rep("passed group 1 and are in `main`, not deployed yet, required", "passed group 1 and are in `main` (2026-12-21; not in v80), required");
rep(" (so far the documents trim and short-position fixes 1 and 2)", "");
writeFileSync(f, t);
console.log("ok");
