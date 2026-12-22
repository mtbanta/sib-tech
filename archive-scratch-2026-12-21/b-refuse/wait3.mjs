// As wait.mjs, ends after 170 s.
import { readFileSync } from "node:fs";
const [file, text] = process.argv.slice(2);
const end = Date.now() + 170_000;
const has = () => { try { return readFileSync(file, "utf8").includes(text); } catch { return false; } };
while (Date.now() < end && !has()) await new Promise((r) => setTimeout(r, 2_000));
console.log(has() ? "done" : "still running");
