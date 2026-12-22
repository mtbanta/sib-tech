// The passages moved now against those round 2 saw at f8e1285.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs";
const a = JSON.parse(execFileSync("git", ["-C", W, "show", "f8e1285:builds/docs-trim-manifest.json"], { encoding: "utf8" }));
const b = JSON.parse(readFileSync(W + "/builds/docs-trim-manifest.json", "utf8"));
const key = (m) => `${m.id} ${m.sha256} ${m.bytes} ${m.to}`;
console.log("base", b.base, "| passages", a.moved.length, b.moved.length, "| same set:", JSON.stringify(a.moved.map(key)) === JSON.stringify(b.moved.map(key)));
for (const m of b.moved) { const o = a.moved.find((x) => x.id === m.id); if (o?.reason !== m.reason) console.log("reason changed:", m.id, m.reason); if (o?.pointer !== m.pointer) console.log("pointer changed:", m.id); }
b.added.forEach((x, i) => { if (x.text !== a.added[i]?.text) console.log("added line changed:", x.text); });
console.log("backlog paragraph live:", readFileSync(W + "/PROJECT_STATE.md", "utf8").includes("\n**Backlog: paging part 2, shelved"));
