import { KINDS, scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
const show = (label: string, o: any) => {
  const gaps = o.asks.map((x: any, i: number) => (i ? Math.round((x.at - o.asks[i - 1].at) / 100) / 10 : 0));
  console.log(label, "| next", o.nextOrderS, "gone", o.goneS, "stop", o.stopS, "bare", o.bareS, "held", o.held, "account", o.account, "asks", o.asks.length, "gaps", gaps.join(" "), JSON.stringify(o.trying()));
};
// The positions answer stays old for the whole run: the number of tries and their gaps.
for (const kind of KINDS) {
  const o = await scenario(kind, { held: 5, left: 2, staleMs: 1_000_000 }, 180_000);
  show(`LONG ${kind}`, o);
}
// 422
for (const kind of KINDS) show(`422 ${kind}`, await scenario(kind, { held: 5, left: 2, status: 422 }));
// other positions
for (const kind of ["loss stop", "flatten", "mid-day close-out", "regular close-out"] as const) for (const staleMs of [0, 10_000]) show(`OTHERS3 ${kind} ${staleMs}`, await scenario(kind, { held: 5, left: 2, others: 3, staleMs }));
// slower and faster requests
for (const kind of KINDS) for (const lagMs of [50, 250]) show(`LAG${lagMs} ${kind}`, await scenario(kind, { held: 5, left: 2, lagMs }));
process.exit(0);
