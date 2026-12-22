import { readFileSync, readdirSync } from "node:fs";
const d = "/private/tmp/claude-501/s/586247586514/scratchpad/b-refuse/prof/";
const p = JSON.parse(readFileSync(d + readdirSync(d).at(-1), "utf8"));
const self = new Map();
const byId = new Map(p.nodes.map((n) => [n.id, n]));
p.samples.forEach((id, i) => { const n = byId.get(id).callFrame; const k = `${n.functionName} ${n.url.split("/").at(-1)}:${n.lineNumber}`; self.set(k, (self.get(k) ?? 0) + p.timeDeltas[i]); });
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 22)) console.log((v / 1e6).toFixed(2), k);
