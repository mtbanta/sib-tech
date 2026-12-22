// Waits until the full run's result file has text, at most 9 minutes.
import { readFileSync } from "node:fs";
const end = Date.now() + 540_000;
while (Date.now() < end) {
  const t = readFileSync("/private/tmp/claude-501/s/586247586514/scratchpad/b-guard/out-full5.txt", "utf8");
  if (/# duration_ms/.test(t)) { console.log(t.slice(0, 4000)); process.exit(0); }
  await new Promise((r) => setTimeout(r, 5000));
}
console.log("no result in 9 minutes");
process.exit(1);
