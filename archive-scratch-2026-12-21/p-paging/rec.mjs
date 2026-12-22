// usage: node rec.mjs DIR LABEL ; records every reservation's size and use over the full suite (the copy only), prints a table, puts the file back
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
const [dir, label] = process.argv.slice(2);
const cwd = dir + "/stacks/cyrus";
const out = `/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/rec-${label}.txt`;
writeFileSync(out, "");
const f = cwd + "/src/request-budget.ts";
const s = readFileSync(f, "utf8");
const a = "    this.ended = true;\n    this.budget.release(this);";
if (s.split(a).length !== 2) throw new Error("anchor");
writeFileSync(f, 'import { appendFileSync } from "node:fs";\n' + s.replace(a, `    if (this.used > 0) appendFileSync(${JSON.stringify(out)}, [this.label, this.cls ?? "first", this.size, this.used, (process.argv[1] ?? "").split("/").pop()].join("|") + "\\n");\n` + a));
const files = readdirSync(cwd + "/test").filter((x) => x.endsWith(".test.ts")).map((x) => "test/" + x);
const r = spawnSync(process.execPath, ["--test", "--test-reporter=tap", ...files], { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
writeFileSync(f, s);
console.log(r.stdout.split("\n").filter((l) => /^# (pass|fail)/.test(l)).join(" "));
const by = new Map();
for (const l of readFileSync(out, "utf8").split("\n").filter(Boolean)) {
  const [lab, cls, size, used, file] = l.split("|");
  const k = lab.replace(/ \(.*/, "") + " " + cls;
  const x = by.get(k) ?? by.set(k, { n: 0, over: 0, uses: [], worst: 0, file: "", sizes: new Set() }).get(k);
  x.n++; x.uses.push(+used); x.sizes.add(size);
  if (+used > +size) x.over++;
  if (+used > x.worst) { x.worst = +used; x.file = file; }
}
for (const [k, x] of by) { x.uses.sort((p, q) => p - q); console.log(k.slice(0, 50).padEnd(50), "sizes", [...x.sizes].slice(0, 6).join(","), "n", x.n, "over", x.over, "median", x.uses[x.n >> 1], "p90", x.uses[Math.floor(x.n * 0.9)], "most", x.worst, x.file); }
