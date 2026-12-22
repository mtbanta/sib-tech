// adds a print of the time to flat to midday.test.ts in each copy named, runs that one test, puts the file back
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
for (const dir of process.argv.slice(2)) {
  const cwd = dir + "/stacks/cyrus";
  const f = cwd + "/test/midday.test.ts";
  const s = readFileSync(f, "utf8");
  const a = "  assert.ok(t - acceptedAt <= 150_000,";
  if (s.split(a).length !== 2) throw new Error("anchor");
  writeFileSync(f, s.replace(a, '  console.log("PROBE flat after s", (t - acceptedAt) / 1000, "retry costs", JSON.stringify(r.store.events.filter((e: any) => e.event === "closeout_result").length), "worst minute", worst);\n' + a));
  const r = spawnSync(process.execPath, ["--test-name-pattern=ruling on a mid-day close-out that cannot get flat", "test/midday.test.ts"], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  writeFileSync(f, s);
  console.log(dir.split("/").pop(), "exit", r.status, r.stdout.split("\n").filter((l) => l.includes("PROBE")).join(" "));
}
