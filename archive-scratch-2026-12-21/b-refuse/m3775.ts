import { scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
for (const [passMs, run] of [[3525, 40_000], [3775, 38_000], [3775, 40_000], [3775, 42_000], [3775, 45_000], [3775, 90_000]] as const) {
  const o = await scenario("mid-day close-out", { held: 5, left: 2, staleMs: 10_000, passMs }, run);
  const t0 = Date.parse(o.refusedAt);
  console.log(`\n${passMs} run ${run}: next ${o.nextOrderS} gone ${o.goneS} held ${o.held} trying ${JSON.stringify(o.trying())} asks ${o.asks.length}`);
  if (run === 45_000) for (const x of o.rows.filter((x) => x.at >= t0 + 15_000)) console.log("  ", (x.at - t0) / 1000, x.event, JSON.stringify(x.data).slice(0, 170));
}
process.exit(0);
