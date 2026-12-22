// usage: node run-probes.mjs COPYDIR ; runs only the tests named PROBE and prints their lines, then removes the probe files
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
const cwd = process.argv[2] + "/stacks/cyrus";
for (const f of ["probe-night", "probe-r8", "probe-lines"]) {
  const r = spawnSync(process.execPath, ["--test-name-pattern=^PROBE$", `test/${f}.test.ts`], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  console.log(`== ${f} exit ${r.status}`);
  console.log(r.stdout.split("\n").filter((l) => /PROBE /.test(l) && !/Subtest/.test(l)).map((l) => l.slice(0, 420)).join("\n"));
  if (r.status !== 0) console.log(r.stderr.slice(0, 1500), r.stdout.slice(-1500));
  rmSync(`${cwd}/test/${f}.test.ts`);
}
