import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 80)); s = s.replace(a, () => b); };
rep("passMs?: number; trouble?: Trouble }", "passMs?: number; trouble?: Trouble; troubleMs?: number }");
rep(`or that and a worker that holds no copy of today's record.
`, `or that and a worker that holds no copy of today's record.
// \`troubleMs\`: it ends this long after the refusal (absent: never).
`);
rep("  let hung = false;\n", "  let hung = false;\n  let answers: () => void = () => undefined;\n  const answered = new Promise<void>((go) => (answers = go));\n");
rep("await new Promise(() => undefined); // never answers", "await answered; // no answer until the trouble ends");
rep("  await run(runMs);\n", `  if (f.troubleMs !== undefined) {
    await run(f.troubleMs);
    down = hung = false;
    answers();
  }
  await run(runMs - (f.troubleMs ?? 0));
`);
rep("    account: sim.positionsCount(),\n", "    account: sim.positionsCount(),\n    refusedAt: new Date(goneAt).toISOString(),\n    endedAt: new Date(sim.simMs).toISOString(),\n");
writeFileSync(p, s);
