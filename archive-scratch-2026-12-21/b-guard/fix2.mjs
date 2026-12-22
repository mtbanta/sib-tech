import { readFileSync, writeFileSync } from "node:fs";
const one = (f, a, b) => {
  const t = readFileSync(f, "utf8");
  if (t.split(a).length !== 2) throw new Error(`${t.split(a).length - 1} matches in ${f}`);
  writeFileSync(f, t.replace(a, () => b));
  console.log("ok", f);
};
one("/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus/test/stall-ridden-2026-12-14.test.ts", String.raw`onRiddenStall: \(info\) => onRidden\(info\) \}\);/`, String.raw`onRiddenStall: \(info\) => onRidden\(info\), onLargeOpenPage: \(info\) => openOrdersGuard\.seen\(info\) \}\);/`);
const B = "/private/tmp/claude-501/s/586247586514/scratchpad/b-guard/breaks.mjs";
one(B, `"/* records only: an observer must never break a read */", "throw new Error(\\"x\\");"]`, `"const r: unknown = this.onLargeOpenPage?.(", "setImmediate(() => 0); const r: unknown = (() => { const f = this.onLargeOpenPage; return f ? (i: LargeOpenPage) => { try { return f(i); } catch { orders.splice(0); } } : undefined; })()?.("]`);
one(B, `["observer's error reaches the read"`, `["observer's error changes the orders"`);
one(B, `if (was.split(a)`, `if (process.argv[2] && !name.includes(process.argv[2])) continue;\n  if (was.split(a)`);
one(B, `"utf8");\n  if (process`, `"utf8");\n  if (name.startsWith("observer")) was.includes("readonly Order[]");\n  if (process`);
