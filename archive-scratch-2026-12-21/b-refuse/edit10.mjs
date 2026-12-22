import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 80)); s = s.replace(a, () => b); };
rep("  let down = false;\n", "  let down = false;\n  let over = false;\n");
rep("      if (timed) await after(DATABASE_MS);\n", "      if (timed && !over) await after(DATABASE_MS, true);\n");
rep("  const sleepers: Array<{ at: number; go: () => void }> = [];", "  const sleepers: Array<{ at: number; go: () => void; db: boolean }> = [];");
rep("const after = (ms: number) => new Promise<void>((go) => void sleepers.push({ at: sim.simMs + ms, go }));", "const after = (ms: number, db = false) => new Promise<void>((go) => void sleepers.push({ at: sim.simMs + ms, go, db }));");
rep("  const good = asks.find((x) => x.ok);\n", `  const good = asks.find((x) => x.ok);
  const trying = { stuck: w.syncMemory.stuck.size, wakes: w.loop.pendingWakes().size, liquidating: w.liquidator.isLiquidating() };
  const posts = r.bot.posts.slice(from.posts);
  // The end: database calls under way finish. store.ts keeps one queue of phase writes per date for the whole process, so a write left hanging here
  // would hang the next scenario. Nothing else is answered any more, so no order can follow.
  over = true;
  for (const x of sleepers) if (x.db) x.go();
  await settle();
`);
rep("r.bot.posts.slice(from.posts).map(", "posts.map(");
rep(`r.bot.posts.slice(from.posts).filter((p) => p.channel === "alerts")`, `posts.filter((p) => p.channel === "alerts")`);
rep(`r.bot.posts.slice(from.posts).filter((p) => p.channel === "commands")`, `posts.filter((p) => p.channel === "commands")`);
rep("    trying: () => ({ stuck: w.syncMemory.stuck.size, wakes: w.loop.pendingWakes().size, liquidating: w.liquidator.isLiquidating() }),", "    trying: () => trying,");
writeFileSync(p, s);
