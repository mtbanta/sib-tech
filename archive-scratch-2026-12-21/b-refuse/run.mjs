// node run.mjs type | one <file> | full : runs from the stack folder, prints totals and failures only.
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
const cwd = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus";
const [mode, file] = process.argv.slice(2);
if (mode === "type") {
  const r = spawnSync("node_modules/.bin/tsc", ["--noEmit"], { cwd, encoding: "utf8" });
  console.log(r.stdout, r.stderr, "tsc exit", r.status);
} else {
  const files = mode === "one" ? [file] : globSync("test/**/*.test.ts", { cwd });
  const r = spawnSync("node", ["--test", "--test-reporter=tap", ...files], { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
  const lines = r.stdout.split("\n");
  lines.forEach((l, i) => {
    if (/^\s*not ok /.test(l)) console.log(lines.slice(i, i + 14).join("\n").slice(0, 1500));
    if (/^# (tests|pass|fail|cancelled|skipped|todo|duration_ms) /.test(l)) console.log(l);
  });
  console.log("test exit", r.status);
}
