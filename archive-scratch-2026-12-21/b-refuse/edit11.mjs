import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-2026-12-21.test.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 80)); s = s.replace(a, () => b); };
rep("simulated seconds after the refusal, with 100 ms a request and 1.5 s for a market sell to fill;", "simulated seconds after the refusal, with 100 ms a request to Alpaca or Discord, 25 ms a database call and 1.5 s for a market sell to fill;");
rep("2 s old, 10 s old.\n", `2 s old, 10 s old.
// Each is for the one moment these scenarios start at. Swept over the worker's 15 s cycle, six paths do not depend on the moment (0.03 s at most); the
// quick sale, and with a 10 s old answer flatten and the two close-outs, do: they have their own tests over the cycle below.
`);
rep("// The positions answer never comes true (3 minutes)", `// Their first four rounds end before a 10 s old answer comes true; what sells then is the order sync (flatten) or the close-out's retry, started by a pass.
test("positions 10 s old, refused at any moment of the pass and the order sync: flatten sells what is left within 19.6 s, the close-outs within 25.4 s", async () => {
  const f: Fault = { held: 5, left: 2, staleMs: 10_000 };
  const moments = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
  const check = async (kind: Kind, at: Partial<Fault>, limitS: number) => {
    const o = await scenario(kind, { ...f, ...at });
    recovered(o, \`\${name(kind, f)}, \${JSON.stringify(at)}\`);
    within(o, \`\${name(kind, f)}, \${JSON.stringify(at)}\`, limitS);
  };
  for (const beforeMs of moments(15_000, 30_000, 500)) await check("flatten", { beforeMs }, 19.8);
  for (const kind of ["mid-day close-out", "regular close-out"] as const) for (const passMs of moments(25, 5_000, 250)) await check(kind, { passMs }, 25.6);
});

// The positions answer never comes true (3 minutes)`);
writeFileSync(p, s);
