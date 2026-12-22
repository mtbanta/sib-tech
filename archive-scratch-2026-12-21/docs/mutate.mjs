// Damage each file in turn, expect the proof to fail, put the file back.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/";
const run = () => spawnSync("node", [W + "builds/session-tools/check-docs-trim.mjs"], { encoding: "utf8" });
const cases = [
  ["a rule's word changed in CLAUDE.md", "CLAUDE.md", (s) => s.replace("Never skip, bypass or disable the secret scan", "Avoid skipping the secret scan")],
  ["a rule line dropped from CLAUDE.md", "CLAUDE.md", (s) => s.replace(/\n- \*\*When limits can change:[^\n]*/, "")],
  ["an open issue dropped from PROJECT_STATE.md", "PROJECT_STATE.md", (s) => s.replace(/\n- \*\*Bot applications per Discord account[^\n]*/, "")],
  ["one character changed in an archived passage", "PROJECT_STATE-archive-trim-1.md", (s) => s.replace("Whole shares only", "Whole share only")],
  ["a passage missing from the archive", "PROJECT_STATE-archive-trim-1.md", (s) => s.replace("<!-- passage P22 begins -->", "")],
  ["a manifest entry removed", "builds/docs-trim-manifest.json", (s) => { const j = JSON.parse(s); j.moved.splice(5, 1); return JSON.stringify(j); }],
  ["a reason emptied", "builds/docs-trim-manifest.json", (s) => { const j = JSON.parse(s); j.moved[5].reason = ""; return JSON.stringify(j); }],
  ["an archive line dropped from the log index", "builds/build-c2-log-index.md", (s) => s.replace("`builds/build-c2-log-archive-9.md`", "`builds/build-c2-log-archive-8.md`")],
];
let bad = 0;
for (const [name, f, change] of cases) {
  const was = readFileSync(W + f, "utf8"), next = change(was);
  if (next === was) { console.log("NO CHANGE MADE", name); bad++; continue; }
  writeFileSync(W + f, next);
  const r = run();
  writeFileSync(W + f, was);
  const caught = r.status !== 0 && /FAIL/.test(r.stdout);
  console.log(caught ? "caught" : "MISSED", name); if (!caught) bad++;
}
console.log(bad ? "SOME MISSED" : "all caught", "| proof after restoring:", run().status === 0 ? "passes" : "FAILS");
