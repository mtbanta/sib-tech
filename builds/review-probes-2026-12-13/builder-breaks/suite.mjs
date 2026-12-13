// Runs the stack's full test suite in a given checkout's stacks/cyrus folder; prints totals and failures only.
import { spawnSync } from "node:child_process";
const dir = process.argv[2];
const r = spawnSync("node", ["--test", "--test-reporter=tap", "test/**/*.test.ts"], { cwd: `${dir}/stacks/cyrus`, encoding: "utf8", timeout: 900_000, maxBuffer: 256 * 1024 * 1024 });
const lines = (r.stdout ?? "").split("\n");
const fails = lines.filter((l) => /^\s*not ok /.test(l));
for (const l of lines) if (/^# (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)/.test(l)) console.log(l);
for (const f of fails.slice(0, 40)) console.log(f);
console.log("exit", r.status, r.error ? String(r.error.message).slice(0, 120) : "");
