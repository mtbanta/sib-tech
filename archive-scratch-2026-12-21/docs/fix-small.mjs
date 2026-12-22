import { readFileSync, writeFileSync } from "node:fs";
const S = "/private/tmp/claude-501/s/586247586514/scratchpad/";
const one = (f, a, b) => { const t = readFileSync(S + f, "utf8"); if (t.split(a).length !== 2) throw new Error(f + ": " + a); writeFileSync(S + f, t.replace(a, () => b)); };
one("docs/sum-7.txt", "from Alpaca's live update) leaves the backlog;", "from Alpaca's live update) left the backlog and is live since v77 (entry 207);");
one("wt-docs/builds/session-tools/startup-size.mjs", 'encoding: "utf8", maxBuffer: 1 << 26 });', 'encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });');
