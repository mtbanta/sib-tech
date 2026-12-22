// node run.mjs types | full | <test file names...>
import { spawnSync } from "node:child_process";
const cwd = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus";
const a = process.argv.slice(2);
const args = a[0] === "types" ? ["node_modules/typescript/bin/tsc", "--noEmit"] : ["--test", "--test-reporter=dot", "--test-reporter-destination=/dev/null", "--test-reporter=tap", "--test-reporter-destination=stdout", ...(a[0] === "full" ? ["test/**/*.test.ts"] : a.map((f) => `test/${f}`))];
const r = spawnSync(process.execPath, args, { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
if (a[0] === "types") console.log(r.stdout + r.stderr);
else {
  const lines = r.stdout.split("\n");
  lines.forEach((l, i) => {
    if (/^\s*not ok /.test(l)) console.log(lines.slice(i, i + 30).join("\n"));
    else if (/^# (tests|pass|fail|cancelled|skipped|duration_ms)/.test(l)) console.log(l);
  });
  if (r.status !== 0) console.log(r.stderr.slice(0, 2000));
}
process.exit(r.status ?? 1);
