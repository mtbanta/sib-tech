import { readFileSync, writeFileSync } from "node:fs";
const S = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/";
const one = (f, a, b) => { const t = readFileSync(S + f, "utf8"); if (t.split(a).length !== 2) throw new Error(f + ": " + a); writeFileSync(S + f, t.replace(a, () => b)); };
one("sum-7.txt", "alert rule are in entries 220 and 223.", "alert rule are in entries 220, 223 and 224.");
one("sum-7.txt", "(how often: entry 223)", "(how often: entries 223 and 224)");
one("sum-7.txt", "for reads of 400 to 499 counted legs, and an alert for every read of 500 or more, even after that day's warning; the merged close-out lines of its branch get a group 1 review, the rest group 2.",
  "for reads of 400 to 499 counted legs, and reads of 500 or more still alert after that day's warning; the merged close-out lines of its branch get a group 1 review, the rest group 2. Part replaced: reads of 500 or more alert at most once per kind of read every 5 minutes (entry 224).");
writeFileSync(S + "sum-7.txt", readFileSync(S + "sum-7.txt", "utf8") + "224|G|The full-page guard's reads of 500 or more counted legs post at most one alert per kind of read every 5 minutes, naming the count and how many such reads were stored since the last alert; every read of 400 or more is still stored; the early warning at 400 to 499 stays at most once a day.\n");
one("index-head.md", "the entry says what. Retired", "the entry says what. An entry has an area when something in force in it must be followed or known by whoever plans, builds or reviews that kind of work; a working rule that fits no single area has all five. Retired");
one("mutate-index.mjs", "row(s, 223) + \"\\n\", \"\"), /entry 223 ", "row(s, 224) + \"\\n\", \"\"), /entry 224 ");
one("mutate-index.mjs", "### 224. 2026-12-21, live log: \\\"X\\\"\\n\\nBuilder's note (not Michael's words): x.\\n\\n## Superseded\\n\"), /entry 224 ", "### 225. 2026-12-21, live log: \\\"X\\\"\\n\\nBuilder's note (not Michael's words): x.\\n\\n## Superseded\\n\"), /entry 225 ");
one("mutate-index.mjs", "1 of 221", "1 of 222");
// Second pass over the areas: what is in force in the entry must be followed or known by that kind of work.
const A = { 6: "R", 21: "G", 22: "MG", 28: "M", 33: "MG", 39: "R", 47: "M", 48: "MR", 56: "R", 60: "R", 61: "R", 66: "RD", 70: "R", 95: "R", 106: "R", 109: "G", 121: "R", 136: "G", 146: "R", 151: "R", 152: "R", 154: "R",
  157: "R", 158: "R", 167: "MRD", 171: "RD", 172: "MGR", 174: "G", 181: "R", 182: "R", 189: "R", 190: "MR", 198: "D", 203: "R", 204: "MD", 205: "R", 206: "RD", 208: "MD", 209: "RDA", 211: "RA", 212: "MRA", 213: "G", 219: "MGD", 220: "G", 222: "MA" };
one("make-index.mjs", "const entries = splitEntries(", `for (const [n, a] of Object.entries(${JSON.stringify(A)})) fix(+n, a);\nconst entries = splitEntries(`);
