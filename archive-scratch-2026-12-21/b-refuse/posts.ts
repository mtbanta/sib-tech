// node posts.ts : the posts in order, for items 1, 4 and 5.
import { scenario, type Fault, type Kind } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
const show = async (kind: Kind, f: Fault, runMs = 60_000) => {
  const o = await scenario(kind, f, runMs);
  console.log(`\n==== ${kind} ${JSON.stringify(f)} run ${runMs / 1000}: next ${o.nextOrderS} gone ${o.goneS} stop ${o.stopS} bare ${o.bareS} held ${o.held} asks ${o.asks.map((x) => `${(x.at - o.asks[0]!.at) / 1000}:${x.qty}${x.ok ? "ok" : "no"}`).join(" ")}`);
  for (const p of o.posts) console.log("  - " + p.replaceAll("\n", " // "));
  if (f.trouble) console.log("  pings " + JSON.stringify(o.pings.slice(-12)) + " rows " + [...new Set(o.rows.map((x) => x.event))].join(",") + " trying " + JSON.stringify(o.trying()));
};
for (const k of ["regular close-out", "mid-day close-out", "flatten"] as const) await show(k, { held: 5, left: 2, staleMs: 10_000 }, 90_000);
for (const k of ["fresh stop", "exit pair"] as const) for (const staleMs of [0, 2_000, 10_000]) await show(k, { held: 5, left: 2, staleMs });
for (const trouble of ["pass stuck", "database down", "database down, no copy of the day"] as const) for (const staleMs of [0, 1_000_000]) await show("regular close-out", { held: 5, left: 2, staleMs, trouble }, 1_800_000);
process.exit(0);
