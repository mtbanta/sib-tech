import { readFileSync } from "node:fs";
const t = readFileSync("/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/c2-decisions-in-force.md", "utf8");
const parts = t.slice(t.indexOf("\n## In force\n"), t.indexOf("\n## Superseded\n")).split(/\n(?=### )/).slice(1);
const notes = parts.map((p) => /\nBuilder's note \(not Michael's words\): (.*)/.exec(p)[1]);
const mark = / (?:Superseded|Replaced) in part \(/;
const tok = (n) => Math.round(n / (62968 / 23400));
const sum = (a) => a.reduce((n, s) => n + s.length, 0);
console.log("whole notes", tok(sum(notes)), "| notes up to the mark", tok(sum(notes.map((n) => n.split(mark)[0]))), "| marked", notes.filter((n) => mark.test(n)).length);
console.log("other mark wordings:", notes.map((n, i) => [parts[i].slice(4, 8), n]).filter(([, n]) => !mark.test(n) && /in part|superseded|replaced|not built/i.test(n)).map(([k, n]) => `${k} ${n.match(/.{0,50}(in part|superseded|replaced|not built).{0,50}/i)[0]}`).join("\n"));
