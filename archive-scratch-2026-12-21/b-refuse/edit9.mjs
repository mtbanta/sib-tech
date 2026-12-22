import { readFileSync, writeFileSync } from "node:fs";
const dir = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/";
const edit = (name, pairs) => {
  let s = readFileSync(dir + name, "utf8");
  for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 80)); s = s.replace(a, () => b); }
  writeFileSync(dir + name, s);
};
edit("oversize-refusal-rig.ts", [
  ["  const saleReads: number[] = [];", "  const saleReads: number[] = [];\n  const anyReads: number[] = [];"],
  [`    if (sim.simMs >= goneAt && within.getStore() === "sale") saleReads.push(sim.simMs);`, `    if (sim.simMs >= goneAt) (within.getStore() === "sale" ? [saleReads, anyReads] : [anyReads]).forEach((x) => x.push(sim.simMs));`],
  ["// the first positions read made for a sale after it\n", "// the first positions read a sale made for itself after it\n    accountReadS: s(anyReads.find((x) => x > goneAt)), // the first by any part of the worker (the account view's routine refresh too)\n"],
]);
edit("oversize-refusal-2026-12-21.test.ts", [
  ["  assert.ok(o.rereadS !== null, `${label}: the sale itself reads the holding again after the refusal`);\n", `  // With shares left, the sale's own new read. With none left there may be no further sale: another read of the account (the order sync's, the loss
  // stop's) sees it first, and nothing is sold.
  if (f.left > 0) assert.ok(o.rereadS !== null, \`\${label}: the sale itself reads the holding again after the refusal\`);
  else assert.ok(o.accountReadS !== null, \`\${label}: the holding is read again after the refusal\`);
`],
  [`  sim.positionsMap.set("AAA", { qty: 5, avg: 50 });
  sim.positionsMap.set("BBB", { qty: 5, avg: 50 });
`, `  const positions: Map<string, { qty: number; avg: number }> = (sim as any).positionsMap;
  for (const symbol of ["AAA", "BBB"]) positions.set(symbol, { qty: 5, avg: 50 });
`],
  [`sim.positionsMap.get("AAA")!.qty = 2;`, `positions.get("AAA")!.qty = 2;`],
  [`// The quick sale has one round and its own 2 s retry time wakes nothing (worker.ts fastLostExit), so the next try is the order sync's (every 10 s).
test("the quick sale: whatever moment of the 10 s order sync it is refused at, that sync sells what is left (up to about 8.4 s later)", async () => {`, `// The quick sale has one round and its own 2 s retry time wakes nothing (worker.ts fastLostExit), so the next try is the order sync's. That sync is meant to
// run every 10 s, but in the settled state it runs every 15: a pass (every 5 s) compares its own START with the time the last sync started, which is
// later in its pass, so the pass 10 s on finds it a fraction of a second too young and leaves it to the next one. Measured over the whole 15 s cycle
// (every 25 ms around the worst): the worst is a refusal just after a sync has read the account, 14.5 s to the next order and 16.0 s without a stop.
test("the quick sale: refused at any moment of the order sync's real 15 s cycle, the next sync sells what is left (up to 14.5 s later, 16.0 s without a stop)", async () => {`],
  ["beforeMs = 21_000; beforeMs < 30_000; beforeMs += 2_000", "beforeMs = 15_000; beforeMs < 30_000; beforeMs += 250"],
  ["${beforeMs} ms in`, 11);", "${beforeMs} ms in`, 14.7);"],
]);
