// Which scenario never finishes, and is it the scenario or the number of runs before it?
import { writeSync } from "node:fs";
import { scenario } from "../wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
const [from, to, kind] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4] ?? "mid-day close-out"];
for (let x = from; x < to; x += 25) {
  writeSync(1, `${x} `);
  const o = await scenario(kind as any, { held: 5, left: 2, staleMs: 10_000, passMs: x });
  writeSync(1, `${o.nextOrderS}/${o.bareS}\n`);
}
process.exit(0);
