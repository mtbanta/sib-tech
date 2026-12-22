import { readFileSync, writeFileSync } from "node:fs";
const S = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/";
const one = (f, a, b) => { const t = readFileSync(S + f, "utf8"); if (t.split(a).length !== 2) throw new Error(f + ": " + a); writeFileSync(S + f, t.replace(a, () => b)); };
one("sum-7.txt", "instead a guard, records and alert only, no change to any sell decision, stores a row and posts one alert a day when an open-orders read is too full. Part replaced: the guard's figure is 400 counted legs (entry 220).",
  "instead a guard, records and alerts only, no change to any sell decision, for an open-orders read that comes near a full page; the position cap applies on normal days only. Part replaced: the guard's figure and alert rule are in entries 220 and 223.");
one("sum-7.txt", "The full-page guard alerts at 400 counted legs (parents plus the exits returned with them), the count stored on every alert;", "The full-page guard alerts from 400 counted legs (parents plus the exits returned with them), the count stored on every alert (how often: entry 223);");
writeFileSync(S + "sum-7.txt", readFileSync(S + "sum-7.txt", "utf8") + "223|MGR|The full-page guard posts at most one early warning a day for reads of 400 to 499 counted legs, and an alert for every read of 500 or more, even after that day's warning; the merged close-out lines of its branch get a group 1 review, the rest group 2.\n");
one("mutate-index.mjs", "row(s, 222) + \"\\n\", \"\"), /entry 222 ", "row(s, 223) + \"\\n\", \"\"), /entry 223 ");
one("mutate-index.mjs", "### 223. 2026-12-21, live log: \\\"X\\\"\\n\\nBuilder's note (not Michael's words): x.\\n\\n## Superseded\\n\"), /entry 223 ", "### 224. 2026-12-21, live log: \\\"X\\\"\\n\\nBuilder's note (not Michael's words): x.\\n\\n## Superseded\\n\"), /entry 224 ");
one("mutate-index.mjs", "1 of 220", "1 of 221");
