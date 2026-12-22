import { scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
for (const kind of ["quick", "exit pair", "fresh stop", "missing exit", "stuck retry", "loss stop", "loss stop re-sell"] as const) {
  for (let b = 20_000; b < 30_000; b += 1_000) {
    try {
      const o = await scenario(kind, { held: 5, left: 2, beforeMs: b });
      console.log(kind, b, "| next", o.nextOrderS, "gone", o.goneS, "stop", o.stopS, "bare", o.bareS, "held", o.held, o.asks.map((x) => `${x.type}${x.qty}${x.ok ? "+" : "-"}`).join(" "));
    } catch (e) { console.log(kind, b, "THROW", (e as Error).message.slice(0, 200)); }
  }
}
process.exit(0);
