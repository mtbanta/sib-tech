import { readFileSync, writeFileSync } from "node:fs";
const dir = "/private/tmp/claude-501/s/586247586514/scratchpad/r-refuse2/copy/stacks/cyrus/test/";
let t = readFileSync(dir + "oversize-refusal-rig.ts", "utf8");
const rep = (a, b) => { if (!t.includes(a)) throw new Error("anchor " + a); t = t.replace(a, b); };
rep('f.trouble ? "20:52:00"', '(f as any).at ? (f as any).at : f.trouble ? "20:52:00"');
rep("if (f.troubleMs !== undefined) {", "if ((f as any).mid) { await run(20_000); (f as any).mid({ r, w, sim }); }\n  if (f.troubleMs !== undefined) {");
writeFileSync(dir + "emergency-rig.ts", t);
const { scenario } = await import(dir + "emergency-rig.ts");
const show = async (label, f, ms = 1200000) => {
  try {
    const o = await scenario("regular close-out", { held: 5, left: 2, ...f }, ms);
    console.log("\n== " + label, JSON.stringify({ refusedAt: o.refusedAt, endedAt: o.endedAt, held: o.held, next: o.nextOrderS, bare: o.bareS, asks: o.asks.map((a) => [(a.at - o.asks[0].at) / 1000, a.qty, a.ok]), results: o.events.filter((e) => e.event === "closeout_result").map((e) => [e.data.path, e.data.flat]), logs: [...new Set(o.rows.map((x) => x.event))].slice(0, 30), pings: o.pings.slice(-5) }));
    for (const p of o.posts) console.log("   " + p.replaceAll("\n", " / ").slice(0, 170));
  } catch (e) { console.log("\n== " + label + " ERROR " + String(e.message).slice(0, 200)); }
};
const stuck = "pass stuck", nocopy = "database down, no copy of the day", down = "database down";
for (const trouble of [stuck, nocopy]) for (const staleMs of [0, 5000, 6000, 7000, 7500, 8000, 10000]) {
  const o = await scenario("regular close-out", { held: 5, left: 2, trouble, staleMs }, 60000);
  console.log(trouble, "stale", staleMs, "held", o.held, "next", o.nextOrderS, "asks", o.asks.length);
}
await show("stuck, 10 s old", { trouble: stuck, staleMs: 10000 });
await show("no copy, 10 s old", { trouble: nocopy, staleMs: 10000 });
await show("stuck from 4 s before the close-out time (its timer set)", { trouble: stuck, staleMs: 10000, at: "20:54:50", beforeMs: 6000 });
await show("stuck, old 10 s, then the loss line crossed 20 s on", { trouble: stuck, staleMs: 10000, mid: ({ w }) => { w.lastDay.dayStartEquity = 1000000; } });
await show("no copy, old 10 s, then flatten by Michael 20 s on", { trouble: nocopy, staleMs: 10000, mid: ({ r, sim }) => r.ownerSays("flatten", new Date(sim.simMs).toISOString()) }, 120000);
await show("no copy, database back 60 s on", { trouble: nocopy, staleMs: 10000, troubleMs: 60000 }, 120000);
await show("database down with copy, 10 s old", { trouble: down, staleMs: 10000 }, 120000);
process.exit(0);
