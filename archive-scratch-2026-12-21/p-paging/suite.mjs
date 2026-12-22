// usage: node suite.mjs COPYDIR LABEL [test file names...]; prints totals and failures only
import { spawnSync } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [dir, label, ...only] = process.argv.slice(2);
const here = "/private/tmp/claude-501/s/586247586514/scratchpad/p-paging";
const cwd = join(dir, "stacks/cyrus");
const files = only.length ? only.map((f) => "test/" + f) : readdirSync(join(cwd, "test")).filter((f) => f.endsWith(".test.ts")).map((f) => "test/" + f);
if (!only.length) {
  const t = spawnSync(join(cwd, "node_modules/.bin/tsc"), ["--noEmit"], { cwd, encoding: "utf8" });
  console.log("tsc exit", t.status, t.stdout.slice(0, 3000));
}
const t0 = Date.now();
const args = ["--test", "--test-reporter=tap", ...(process.env.CONC ? ["--test-concurrency=" + process.env.CONC] : []), ...files];
const r = spawnSync(process.execPath, args, { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
writeFileSync(join(here, `tap-${label}.txt`), r.stdout + "\n--stderr--\n" + r.stderr);
const lines = r.stdout.split("\n");
const fails = [];
for (let i = 0; i < lines.length; i++) {
  const m = /^(\s*)not ok \d+ - (.*)$/.exec(lines[i]);
  if (!m) continue;
  let err = "", loc = "", type = "";
  for (let j = i + 1; j < Math.min(i + 40, lines.length); j++) {
    if (/^\s*\.\.\.$/.test(lines[j])) break;
    if (/location:/.test(lines[j])) loc = lines[j].replace(/.*test\//, "").replace("'", "");
    if (/failureType:/.test(lines[j])) type = lines[j].trim();
    if (/error:/.test(lines[j])) err = lines.slice(j, j + 7).map((s) => s.trim()).join(" ").slice(0, 420);
  }
  if (/subtestsFailed/.test(type)) continue;
  fails.push(`${loc} | ${m[2]}\n      ${err}`);
}
console.log(label, "secs", Math.round((Date.now() - t0) / 1000));
console.log(lines.filter((l) => /^# (tests|pass|fail|cancelled|skipped)/.test(l)).join("\n"));
console.log("FAILS", fails.length);
for (const f of fails) console.log(" - " + f);
