// Every scenario of the test file, one line each with all it measured: to show a faster rig gives the same outcomes.
import { writeFileSync } from "node:fs";
import { KINDS, scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
const jobs: Array<[any, any, number?]> = [];
for (const k of KINDS) {
  for (const cause of ["hand", "exit"]) {
    for (const [held, left] of [[5, 2], [5, 0], [50, 49]]) jobs.push([k, { held, left, cause }]);
    for (const staleMs of [500, 2000, 10000]) for (const left of staleMs === 10000 ? [2, 0] : [2]) jobs.push([k, { held: 5, left, cause, staleMs }]);
  }
  jobs.push([k, { held: 5, left: 2, status: 422 }], [k, { held: 5, left: 2, staleMs: 1_000_000 }, 180_000]);
}
for (const k of ["loss stop", "flatten", "mid-day close-out", "regular close-out"]) for (const staleMs of [0, 10000]) jobs.push([k, { held: 5, left: 2, others: 3, staleMs }]);
for (let b = 21_000; b < 30_000; b += 2_000) jobs.push(["quick", { held: 5, left: 2, beforeMs: b }]);
const lines: string[] = [];
const t = Date.now();
for (const [k, f, ms] of jobs) {
  const o = await scenario(k, f, ms);
  const t0 = o.asks[0]!.at;
  lines.push(JSON.stringify([k, f, o.rereadS, o.nextOrderS, o.goneS, o.stopS, o.bareS, o.sellingS, o.held, o.account, o.trying(), o.asks.map((x) => [x.at - t0, x.type, x.qty, x.ok]), o.alerts, o.commands, o.rows.map((x) => [x.at - t0, x.event, x.data?.qty ?? null])]));
}
console.log(jobs.length, "scenarios in", (Date.now() - t) / 1000, "s");
writeFileSync(process.argv[2]!, lines.join("\n"));
process.exit(0);
