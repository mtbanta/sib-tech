import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/b-refuse/breaks.mjs";
let s = readFileSync(p, "utf8");
const i = s.indexOf("const B = [");
const j = s.indexOf("\n];\n", i);
s = s.slice(0, i) + `const B = [
  ["2b neither the sell gate nor the sale clears the old view after a refusal", "sells.ts", "      const msg = (err as Error).message.slice(0, 200);\\n      this.invalidate();\\n", "      const msg = (err as Error).message.slice(0, 200);\\n", "              this.d.gate.invalidate();\\n              if (asPair) {", "              if (asPair) {"],` + s.slice(j);
writeFileSync(p.replace("breaks", "breaks2"), s);
