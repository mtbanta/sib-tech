import { readFileSync, writeFileSync } from "node:fs";
const edit = (p, a, b) => { const s = readFileSync(p, "utf8"); if (s.split(a).length !== 2) throw new Error("not once: " + a); writeFileSync(p, s.replace(a, () => b)); };
edit("/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts", "  await run(runMs - (f.troubleMs ?? 0));\n", `  await run(runMs - (f.troubleMs ?? 0));
  // A close-out's retry that is just then looking whether the account is flat (about 0.3 s) is let finish, at most 5 s.
  await run(5_000, () => !w.liquidator.isLiquidating());
`);
edit("/private/tmp/claude-501/s/586247586514/scratchpad/b-refuse/breaks4.mjs", '"pauseFor(1_000)", "pauseFor(2_000)"', '"await pauseFor(symbols, 1_000);", "await pauseFor(symbols, 2_000);"');
