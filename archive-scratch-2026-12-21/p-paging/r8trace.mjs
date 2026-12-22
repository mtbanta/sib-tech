import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
const cwd = process.argv[2] + "/stacks/cyrus";
let s = readFileSync(cwd + "/test/trail-r8-2026-12-01.test.ts", "utf8");
s = s.replace("    return { at: NAMES.slice(0, o.n)", `    if (on) {
      const reqs = (globalThis as any).REQ ?? [];
      for (const e of ((w as any).store.events as any[]).slice(-80)) if (/CCC|DDD|budget|overdraft|rate/.test(e.event + JSON.stringify(e.data ?? {}))) console.log("TRACE", e.event, JSON.stringify(e.data).slice(0, 1500));
      console.log("TRACE budget", JSON.stringify((w.r.worker as any).budget.totals), "remaining", w.sim.tokens, "lowest", w.sim.lowestTokens, "429", w.sim.rejected429);
      for (const e of [...w.sim.sellLog]) console.log("TRACE sell", e.symbol, e.at - t0);
    }
    return { at: NAMES.slice(0, o.n)`);
s = s.slice(0, s.indexOf("for (const live of [false, true]) for (const kind of")) + `
test("PROBE", async () => { const x = await losses({ n: 6, kind: "both exits gone", hangMs: 30_750, live: false, moment: 3_000, restart: true }); console.log("TRACE", x.on.join(), x.off.join()); });
`;
if (process.argv[3] === "plenty") s = s.replace("    roomAlways(w);\n", "    roomAlways(w); w.sim.refillPerMinute = 60_000;\n");
s = s.replace("slice(-80)", "slice(-0, 0)");
const f = cwd + "/test/probe-r8t.test.ts";
writeFileSync(f, s);
const r = spawnSync(process.execPath, ["test/probe-r8t.test.ts"], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
rmSync(f);
console.log("exit", r.status, r.stdout.split("\n").filter((l) => /TRACE/.test(l)).join("\n"), r.status ? r.stdout.slice(-1500) + r.stderr.slice(0, 800) : "");
