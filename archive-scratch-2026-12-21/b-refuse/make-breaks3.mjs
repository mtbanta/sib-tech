import { readFileSync, writeFileSync } from "node:fs";
const d = "/private/tmp/claude-501/s/586247586514/scratchpad/b-refuse/";
const s = readFileSync(d + "breaks.mjs", "utf8");
const i = s.indexOf("const B = [");
const j = s.indexOf("\n];\n", i);
const B = `const B = [
  ["W1 the short half of covered removed", "closeout.ts", "ps.every((p) => p.qty > 1e-9 && ownOpenSellQty", "ps.every((p) => ownOpenSellQty"],
  ["W2 the sales' onShort cut", "worker.ts", "      onShort: (symbol, qty, where) => this.shortWatch.seen(symbol, qty, where),\\n", ""],
  ["W3 the account view's onShort cut", "worker.ts", "() => deps.now().getTime(), (symbol, qty, where) => this.shortWatch.seen(symbol, qty, where));", "() => deps.now().getTime());"],
  ["W4 the live updates' onShort cut", "worker.ts", "      onShort: (symbol, qty) => this.shortWatch.seen(symbol, qty, \\"live update\\"),\\n", ""],`;
writeFileSync(d + "breaks3.mjs", (s.slice(0, i) + B + s.slice(j)).replace("test/oversize-refusal-2026-12-21.test.ts", "test/short-position-wiring-2026-12-21.test.ts"));
