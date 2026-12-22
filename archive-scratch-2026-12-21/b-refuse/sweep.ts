// node sweep.ts STEP_MS KINDS(,|all) STALES(,) FROM TO : the worst case over the phase of the pass and sync.
import { KINDS, scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
const [stepMs, kinds, stales, from, to] = [Number(process.argv[2]), process.argv[3]!, process.argv[4]!.split(",").map(Number), Number(process.argv[5]), Number(process.argv[6])];
for (const kind of KINDS) {
  if (kinds !== "all" && !kinds.split(",").includes(kind)) continue;
  for (const staleMs of stales) {
    const t = Date.now();
    const rows: Array<[number, any]> = [];
    const co = kind.endsWith("close-out");
    for (let x = co ? 0 : from; x < (co ? 5_000 : to); x += stepMs) {
      const o = await scenario(kind, { held: 5, left: 2, staleMs, ...(co ? { passMs: x } : { beforeMs: x }) });
      rows.push([x, o]);
    }
    const by = (f: (o: any) => number | null) => { const v = rows.map(([x, o]) => [f(o) ?? Infinity, x] as const).sort((a, b) => a[0] - b[0]); return `${v[0]![0]} to ${v.at(-1)![0]} (at ${v.at(-1)![1]})`; };
    console.log(`${kind} | stale ${staleMs} | reread ${by((o) => o.rereadS)} | next ${by((o) => o.nextOrderS)} | bare ${by((o) => o.bareS)} | held ${[...new Set(rows.map(([, o]) => o.held))]} | stuck ${rows.filter(([, o]) => o.trying().stuck).length} | ${rows.length} runs ${Date.now() - t} ms`);
    if (process.argv[7]) console.log("   ", rows.map(([x, o]) => `${x}:${o.nextOrderS}/${o.bareS}`).join(" "));
  }
}
process.exit(0);
