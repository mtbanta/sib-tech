// Builder's breaks for piece 5 (round 2), each alone, against piece 5's tests; the source restored after each.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const root = "/private/tmp/claude-501/s/926537292096/scratchpad/wt/p5/stacks/cyrus";
const tests = ["pause-list-2026-12-13", "pause-list-r2-pins-2026-12-13", "pause-list-g1-r1-pins-2026-12-13", "list-live-r6-words-2026-12-13"].map((t) => `${root}/test/${t}.test.ts`);
const breaks = [
  ["k1 no 12:30 list after an empty first list", "src/worker.ts", ": heldLater ? 2 : null;", ": null;"],
  ["k2 held list ignores the pause being on", "src/worker.ts", "if (!pause?.on && heldBy !== n) return;", ""],
  ["k3 held list checks pause 2", "src/worker.ts", "const pause = await readPause(this.d.store, date, heldBy);", "const pause = await readPause(this.d.store, date, n);"],
  ["k4 second window not read while held", "src/worker.ts", "const heldLater = Boolean(p1?.on) && middayFlat(day) && heldForSecondTime(day, { afternoonStarted: afternoonLoadStart(day) !== null });", "const heldLater = false;"],
  ["k5 early go accepted", "src/pause-list.ts", "return goRefusedForNoList(outcome, { afternoon: o.afternoon }) ?? (outcome ? null : goRefusedListNotReady(o.n));", "return goRefusedForNoList(outcome, { afternoon: o.afternoon });"],
  ["k6 held go before list accepted", "src/pause-list.ts", "    return goRefusedListNotReady(1, true);\n", "    return null;\n"],
  ["k7 go on held list refused", "src/pause-list.ts", "if (n === 1 && firstListEmpty(day) && day.phases[rescreenPhase(2)]) return day.phases[rescreenPhase(2)];", ""],
  ["k8 held list switch checks pause 2", "src/worker.ts", "const blocked = await this.rescreenBlocked(date, heldBy, true);", "const blocked = await this.rescreenBlocked(date, n, true);"],
  ["k9 held line dropped", "src/worker.ts", "${skipLine ? `\\n${skipLine}` : \"\"}${held ? `\\n${HELD_LINE}` : \"\"}", "${skipLine ? `\\n${skipLine}` : \"\"}"],
  ["k10 hold words not session-aware", "src/list-hold.ts", "if (k === 1 || k === 2) return pauseHoldState(day, k, o.chances);", ""],
  ["k11 setting off still refuses", "src/commands.ts", "const pauseLists = this.d.pauseLists === true && liveListMinutes(this.d.settings) !== undefined && Boolean(day) && !isLoadDay(day!);", "const pauseLists = this.d.pauseLists === true && Boolean(day) && !isLoadDay(day!);"],
  ["k12 later list not named", "src/pause-list.ts", "{ later: centralClock(o.at2!), afternoon: o.afternoon }", "{ afternoon: o.afternoon }"],
  ["k13 no pause watch still refuses", "src/commands.ts", "const pauseLists = this.d.pauseLists === true && liveListMinutes(this.d.settings) !== undefined && Boolean(day) && !isLoadDay(day!);", "const pauseLists = liveListMinutes(this.d.settings) !== undefined && Boolean(day) && !isLoadDay(day!);"],
  ["k14 held after an afternoon window", "src/pause-list.ts", "return !o.afternoonStarted && firstListEmpty(d)", "return firstListEmpty(d)"],
  ["k15 held after a written session 1 list", "src/pause-list.ts", "firstListEmpty(d) && !d.phases[writtenPhase(1)] && !d.phases[MIDDAY2_PHASE]", "firstListEmpty(d) && !d.phases[MIDDAY2_PHASE]"],
  ["k16 morning late clear counts for go", "src/pause-list.ts", "if (w && w.split(\"|\")[1] !== \"list_time\") return null;", "if (w) return null;"],
  ["k17 morning clear writes the newest session", "src/worker.ts", "this.clearListHold(date, \"list_time\", b.list.length, true, 0)", "this.clearListHold(date, \"list_time\", b.list.length, true)"],
  ["k18 afternoon way left out", "src/pause-list.ts", "const window = o.afternoon ?", "const window = false ?"],
  ["k19 worker lines offer go", "src/worker.ts", "return refusal ? `A \\`go\\` now would be refused: ${refusal}.` : null;", "return null;"],
  ["k20 deploy line ignores the hold", "src/worker.ts", "const h = this.pauseListMode(day) && now < mt.lastEntryAt ?", "const h = false ?"],
  ["k21 pause list clears the newest session", "src/worker.ts", "await this.clearListHold(date, \"rescreen\", list.length, false, n);", "await this.clearListHold(date, \"rescreen\", list.length);"],
  ["k22 held-ended words dropped", "src/commands.ts", "if (p1 !== undefined && !p1?.on) return listHoldState(day, { ...base, chances: { ...chances, heldEnded: true } });", ""],
  ["k23 hold reply offers go", "src/commands.ts", "const goWords = refusal ?", "const goWords = false ?"],
  ["k24 session after a window is pause n's", "src/pause-list.ts", "const s: 1 | 2 = held ? 2 : o.afternoonStarted && newest !== null && newest >= 1 ? (newest as 1 | 2) : o.n;", "const s: 1 | 2 = held ? 2 : o.n;"],
  ["k25 outcome after a window is pause n's", "src/pause-list.ts", "const outcome = o.afternoonStarted ? d.phases[rescreenPhase(s)] : goListOutcome(d, o.n);", "const outcome = o.afternoonStarted ? d.phases[rescreenPhase(o.n)] : goListOutcome(d, o.n);"],
  ["k26 written check ignores held", "src/pause-list.ts", "const s: 1 | 2 = held ? 2 :", "const s: 1 | 2 = false ? 2 :"],
];

for (const [name, file, from, to] of breaks) {
  const p = `${root}/${file}`;
  const src = readFileSync(p, "utf8");
  if (src.split(from).length !== 2) { console.log(`${name}: ANCHOR NOT FOUND ONCE`); continue; }
  writeFileSync(p, src.replace(from, to));
  const r = spawnSync("node", ["--test", "--test-reporter=dot", ...tests], { encoding: "utf8", timeout: 400000 });
  writeFileSync(p, src);
  console.log(`${name}: ${r.status === 0 ? "SURVIVED" : `caught (exit ${r.status})`}`);
}
