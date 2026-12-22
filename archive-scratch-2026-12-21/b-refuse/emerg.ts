import { scenario, type Trouble } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
for (const trouble of ["pass stuck", "database down", "database down, no copy of the day"] as Trouble[])
  for (const [staleMs, troubleMs, run] of [[10_000, undefined, 1_200_000], [10_000, 60_000, 300_000], [10_000, 900_000, 1_800_000]] as const) {
    const t = Date.now();
    const o = await scenario("regular close-out", { held: 5, left: 2, staleMs, trouble, troubleMs }, run);
    console.log(`\n== ${trouble} stale ${staleMs} ends ${troubleMs} | refused ${o.refusedAt} ended ${o.endedAt} | next ${o.nextOrderS} gone ${o.goneS} bare ${o.bareS} held ${o.held} asks ${o.asks.length} reread ${o.rereadS} | ${Date.now() - t} ms real`);
    for (const p of o.posts) console.log("  - " + p.replaceAll("\n", " // ").slice(0, 420));
    console.log("  last pings", o.pings.slice(-3).join(","));
  }
process.exit(0);
