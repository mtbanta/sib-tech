import { scenario } from "./rig-live.ts";
for (const kind of ["exit pair", "fresh stop"] as const)
  for (const staleMs of [0, 10_000])
    for (let b = 20_000; b < 30_000; b += 500) {
      const o = await scenario(kind, { held: 5, left: 2, beforeMs: b, staleMs });
      const found = o.rows.find((x) => x.event === "bare_remainder")?.data?.foundBy;
      console.log(kind, staleMs, b, "| next", o.nextOrderS, "gone", o.goneS, "stop", o.stopS, "bare", o.bareS, "held", o.held, "over", o.sold.reduce((n, x) => n + x.qty, 0) > 2, JSON.stringify(o.trying()), found, o.asks.map((x) => `${x.type}${x.qty}${x.ok ? "+" : "-"}`).join(" "));
    }
process.exit(0);
