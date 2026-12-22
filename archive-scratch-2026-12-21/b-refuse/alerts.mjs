import { readFileSync } from "node:fs";
let show = false;
for (const l of readFileSync("/private/tmp/claude-501/s/586247586514/scratchpad/b-refuse/out-probe1.txt", "utf8").split("\n")) {
  if (l.includes("| read")) {
    const q = l.startsWith("quick") || l.startsWith("fresh") || l.startsWith("exit pair");
    show = (l.includes('"staleMs":10000') || l.includes('"left":0')) && (q || l.includes('"cause":"hand"'));
    if (show) console.log(l.split("|")[0]);
  } else if (show && !l.startsWith("Paper trading")) console.log(l.slice(0, 430));
}
