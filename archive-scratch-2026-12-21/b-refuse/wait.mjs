// node wait.mjs FILE TEXT COUNT : ends when FILE holds TEXT COUNT times, or after 570 s.
import { readFileSync } from "node:fs";
const [file, text, count] = process.argv.slice(2);
const end = Date.now() + 570_000;
const n = () => { try { return readFileSync(file, "utf8").split(text).length - 1; } catch { return 0; } };
while (Date.now() < end && n() < Number(count)) await new Promise((r) => setTimeout(r, 3_000));
console.log(`${n()} of ${count}`);
