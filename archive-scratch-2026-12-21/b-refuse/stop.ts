import { scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
for (const kind of ["fresh stop", "exit pair"] as const) {
  const o = await scenario(kind, { held: 5, left: 2, staleMs: 500 }, 40_000);
  for (const x of o.sim.orders) console.log(kind, x.clientOrderId, x.type, x.qty, x.status, x.stopPrice, x.legs.map((l: any) => `${l.type} ${l.qty} ${l.status} ${l.filledQty}`).join(" / "));
}
process.exit(0);
