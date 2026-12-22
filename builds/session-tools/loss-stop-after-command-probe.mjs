// The probe of 2026-12-22 (Michael's answer 2, entry 226): what happens to the daily loss stop's unsold positions after his `stop` or `flatten`.
// Paper trading only; the simulated Alpaca, no real request. It writes two files into a COPY of stacks/cyrus (made at bd514d4), never the repo:
// (Make the copy with builds/session-tools/copy-for-tests.mjs, which never copies a key file.)
//   node builds/session-tools/loss-stop-after-command-probe.mjs <copy of stacks/cyrus>
//   node <copy>/test/zz-loss.ts stop,60,4,no,150     (none, stop or flatten; seconds of refusals after it; other positions; late or no; seconds after)
import { readFileSync, writeFileSync } from "node:fs";
const T = process.argv[2] + "/test/";
let t = readFileSync(T + "oversize-refusal-rig.ts", "utf8");
const rep = (a, b) => { if (t.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 70)); t = t.replace(a, () => b); };
rep("troubleMs?: number }", "troubleMs?: number; say?: string; sayMs?: number; refuseMs?: number; late?: boolean }");
// Every stock's market sell is refused while heldBack; each ask is written down.
rep("    if (s.symbol !== SYM) return submit(s);\n", `    const note = { at: sim.simMs, symbol: s.symbol, id: s.clientOrderId, reason: s.reason, ok: !heldBack };
    tries.push(note);
    if (heldBack) throw new AlpacaError("refused for another reason (test)", 403);
    if (s.symbol !== SYM) return submit(s);\n`);
rep("  let armed = false;\n", "  let armed = false;\n  const tries: any[] = [];\n  const lateLook: any[] = [];\n");
const a = t.indexOf(`  if (kind === "stuck retry" || kind === "loss stop re-sell") {`);
const b = t.indexOf("  const s = (ms: number | null | undefined)");
if (a < 0 || b < a) throw new Error("body");
t = t.slice(0, a) + `  heldBack = true;
  goneAt = sim.simMs; // the clock of the results: the moment the loss passed the limit
  lossLine();
  await run(60_000, () => tries.length > (f.others ?? 0));
  const firstRefusal = sim.simMs;
  await run(f.sayMs ?? 8_000);
  if (f.late) { void buy("LATE", 5); await run(200); }
  const saidAt = sim.simMs;
  if (f.say) r.ownerSays(f.say, new Date(sim.simMs).toISOString());
  await run(f.refuseMs ?? 30_000);
  heldBack = false;
  const allowedAt = sim.simMs;
  let flatAt: number | null = null;
  await run(runMs, () => { if (sim.positionsCount() === 0) flatAt ??= sim.simMs; return false; });
  for (const o of sim.orders.flatMap((x) => [x, ...x.legs])) if (WORKING.has(o.status)) lateLook.push(o.symbol + " " + o.side + " " + o.type + " " + o.status);
  const flag = await Promise.resolve((db as any).control?.get?.("stop") ?? null);
` + t.slice(b);
rep("  return {\n    sim, r, w,", "  const rel = (x: number | null) => (x === null ? null : Math.round((x - goneAt) / 100) / 10);\n  return {\n    probe: { firstRefusal: rel(firstRefusal), said: rel(saidAt), allowed: rel(allowedAt), flat: rel(flatAt), left: sim.positionsCount(), working: lateLook, flag, tries: tries.map((x) => ({ ...x, at: rel(x.at) })) },\n    sim, r, w,");
writeFileSync(T + "zz-loss-rig.ts", t);
writeFileSync(T + "zz-loss.ts", `import { scenario } from "./zz-loss-rig.ts";
const which = process.argv[2]!;
const [say, refuse, others, late, runMs] = which.split(",");
const x: any = await scenario("loss stop re-sell", { held: 5, left: 0, others: Number(others), refuseMs: Number(refuse) * 1000, late: late === "late", ...(say !== "none" ? { say } : {}) }, Number(runMs) * 1000);
const p = x.probe;
console.log("=== " + which + "  first refusal " + p.firstRefusal + ", said " + p.said + ", sells allowed again " + p.allowed + ", flat " + p.flat + ", left " + p.left + " working " + JSON.stringify(p.working) + " AAA longest without stop " + x.bareS);
console.log("tries: " + p.tries.map((t: any) => t.at + (t.ok ? "+" : "-") + t.symbol + " " + String(t.id).slice(0, 8) + (/-r$/.test(t.id) ? "-r" : "")).join(" | "));
for (const y of x.posts) console.log("  " + y.slice(0, 330));
console.log("  events: " + x.events.map((e: any) => e.event).join(","));
const rows: any = {}; for (const e of x.rows) rows[e.event] = (rows[e.event] ?? 0) + 1;
console.log("  rows: " + JSON.stringify(rows));
process.exit(0);
`);
