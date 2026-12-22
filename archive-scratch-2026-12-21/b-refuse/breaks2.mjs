// Deliberate breaks, one at a time: applied to src, the new test file run, the original bytes written back (also on an error).
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const cwd = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus";
const B = [
  ["2b neither the sell gate nor the sale clears the old view after a refusal", "sells.ts", "      const msg = (err as Error).message.slice(0, 200);\n      this.invalidate();\n", "      const msg = (err as Error).message.slice(0, 200);\n", "              this.d.gate.invalidate();\n              if (asPair) {", "              if (asPair) {"],
];
for (const [name, file, ...pairs] of B) {
  const p = `${cwd}/src/${file}`;
  const orig = readFileSync(p, "utf8");
  try {
    let s = orig;
    for (let i = 0; i < pairs.length; i += 2) {
      if (s.split(pairs[i]).length !== 2) throw new Error("text not found once: " + pairs[i].slice(0, 70));
      s = s.replace(pairs[i], () => pairs[i + 1]);
    }
    writeFileSync(p, s);
    const r = spawnSync("node", ["--test", "--test-reporter=tap", "test/oversize-refusal-2026-12-21.test.ts"], { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
    const bad = r.stdout.split("\n").filter((l) => /^not ok /.test(l));
    console.log(`BREAK ${name}: ${bad.length ? "CAUGHT" : "NOT CAUGHT"} (${bad.length} failing)`);
    for (const l of bad) console.log("   ", l.slice(0, 90));
    console.log("   ", (r.stdout.match(/error: .*(\n.*)?/) ?? [""])[0].replace(/\s+/g, " ").slice(0, 260));
  } catch (e) {
    console.log(`BREAK ${name}: SCRIPT ERROR ${e.message}`);
  } finally {
    writeFileSync(p, orig);
    console.log("    restored:", readFileSync(p, "utf8") === orig);
  }
}
