// Builder's breaks for piece 3 round 5 (wording only): each break applied, the two wording test files run, the source restored.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const root = "/private/tmp/claude-501/s/926537292096/scratchpad/wt/p3/stacks/cyrus";
const tests = ["test/list-live-r6-words-2026-12-13.test.ts", "test/list-live-r5-words-2026-12-13.test.ts", "test/list-live-r4-fixes-2026-12-13.test.ts"].map((t) => `${root}/${t}`);
const breaks = [
  ["w1 B2 hold ignored", "src/commands.ts", "const holdOn = listHoldOn(written);", "const holdOn = false;"],
  ["w2 B1 outcome ignored", "src/first-entry.ts", "if (out && out.outcome !== \"done\") {", "if (false) {"],
  ["w3 B3 chances dropped", "src/commands.ts", "return listHoldState(day, { ...base, chances: await this.listChances(day, now) });", "return listHoldState(day, base);"],
  ["w4 B3 second pause skip ignored", "src/commands.ts", "if (secondPauseSkipWhy({ p1, afternoonStarted: false })) return { list: null, afternoon };", ""],
  ["w5 8:15 words as 8:45", "src/list-hold.ts", "out.detail === EMPTY_WATCH_SET_DETAIL ?", "false ?"],
  ["w6 not-armed hold reply removed", "src/commands.ts", "if (!day.phases.armed && holdReply && !beforeLoadWindow(day, now)) return holdReply;", ""],
  ["w7 last-entry hold reply removed", "src/commands.ts", "      if (holdReply) return holdReply;\n      const pause = middayTimes(day)", "      const pause = middayTimes(day)"],
  ["w8 written check dropped", "src/list-hold.ts", "if (!day?.phases || day.phases[LIST_WRITTEN_PHASE]) return null;", "if (!day?.phases) return null;"],
  ["w9 second pause record ignored", "src/commands.ts", "if (p2?.resumedAt && !p2.on) return { list: null, afternoon };", ""],
  ["w10 Armed later-list guard dropped", "src/first-entry.ts", "if (day?.phases[LIST_WRITTEN_PHASE] || day?.phases[MIDDAY_PHASE]) return null;", ""],
  ["w11 last entry check dropped", "src/commands.ts", "if (now >= mt.lastEntryAt) return { list: null, afternoon };", ""],
  ["w12 go after 12:30 still promised", "src/commands.ts", "list: now < at2 ? `the second pause's re-screen (${centralClock(at2)}, if you send \\`go\\` before then)` : null,", "list: `the second pause's re-screen (${centralClock(at2)}, if you send \\`go\\` before then)`,"],
  ["w13 afternoon clause unconditional", "src/commands.ts", "const afternoon = this.d.loadAfternoonEnabled && now < mt.resumeUntil ? centralClock(mt.resumeUntil) : null;", "const afternoon = centralClock(mt.resumeUntil);"],
];
for (const [name, file, from, to] of breaks) {
  const p = `${root}/${file}`;
  const src = readFileSync(p, "utf8");
  if (src.split(from).length !== 2) { console.log(`${name}: ANCHOR NOT FOUND ONCE`); continue; }
  writeFileSync(p, src.replace(from, to));
  const r = spawnSync("node", ["--test", "--test-reporter=dot", ...tests], { encoding: "utf8", timeout: 240000 });
  writeFileSync(p, src);
  const fail = r.status === 0 ? "0" : `exit ${r.status}`;
  console.log(`${name}: ${fail === "0" ? "SURVIVED" : `caught (${fail} failing)`}`);
}
