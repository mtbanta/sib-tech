// usage: node make-variant.mjs N NAME ; a copy of the merged src and test with the room rule counting N requests a running sale
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const [n, name] = process.argv.slice(2);
const from = "/private/tmp/claude-501/s/586247586514/scratchpad/throwaway-paging/stacks/cyrus";
const to = `/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/${name}/stacks/cyrus`;
mkdirSync(to, { recursive: true });
for (const d of ["src", "test", "package.json", "tsconfig.json"]) cpSync(`${from}/${d}`, `${to}/${d}`, { recursive: true });
const f = `${to}/src/sells.ts`;
const s = readFileSync(f, "utf8");
const a = "export const SALE_LINE_REQUESTS = FIRST_TRY_MOST;";
if (!s.includes(a)) throw new Error("no constant");
writeFileSync(f, s.replace(a, `export const SALE_LINE_REQUESTS = ${n};`));
