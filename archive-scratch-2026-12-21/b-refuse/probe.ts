import { KINDS, scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
const only = process.argv[2];
const verbose = process.argv[3] === "v";
for (const kind of KINDS) {
  if (only && only !== "all" && !only.split(",").includes(kind)) continue;
  const faults: any[] = verbose ? [{ held: 5, left: 2, cause: process.argv[4] ?? "hand", staleMs: Number(process.argv[5] ?? 0) }] : [
    { held: 5, left: 2, cause: "hand" }, { held: 5, left: 2, cause: "exit" }, { held: 5, left: 0, cause: "hand" }, { held: 5, left: 0, cause: "exit" }, { held: 50, left: 49, cause: "hand" }, { held: 50, left: 49, cause: "exit" },
    ...[500, 2000, 10000].flatMap((staleMs) => (["hand", "exit"] as const).map((cause) => ({ held: 5, left: 2, cause, staleMs }))),
    ...[10000].flatMap((staleMs) => (["hand", "exit"] as const).map((cause) => ({ held: 5, left: 0, cause, staleMs }))),
  ];
  for (const f of faults) {
    try {
      const o = await scenario(kind, f);
      console.log(kind, JSON.stringify(f), "| read", o.rereadS, "next", o.nextOrderS, "gone", o.goneS, "stop", o.stopS, "bare", o.bareS, "selling", o.sellingS, "held", o.held, "asks", o.asks.map((x) => `${x.type}${x.qty}${x.ok ? "+" : "-"}@${(x.at - o.asks[0]!.at) / 1000}`).join(" "), JSON.stringify(o.trying()));
      if (verbose) {
        const t0 = o.asks[0]!.at;
        for (const x of o.rows) if (!/minute|request_budget|missing_exit_sale_checks/.test(x.event)) console.log("   row", (x.at - t0) / 1000, x.level, x.event, JSON.stringify(x.data ?? {}).slice(0, 330));
        for (const e of o.events) console.log("   ev", e.level, e.event, JSON.stringify(e.data ?? {}).slice(0, 260));
      }
      for (const a of o.alerts) console.log("   ALERT", a);
      if (verbose) for (const a of o.commands) console.log("   CMD", a);
    } catch (e) {
      console.log(kind, JSON.stringify(f), "THROW", (e as Error).stack?.slice(0, 500));
    }
  }
}
process.exit(0);
