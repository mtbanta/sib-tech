// The builder's deliberate breaks for piece 5: each alone, the piece's test files run, the file restored.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const R = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p5/stacks/cyrus";
const tests = ["pause-list-2026-12-13", "list-live-2026-12-13", "list-live-r1-2026-12-13", "turn-down-2026-12-13", "three-sessions-2026-12-06", "three-sessions-r2-2026-12-06"].map((n) => `${R}/test/${n}.test.ts`);
const M = [
  ["hold: only the morning's counts", "src/list-hold.ts", "  const k = holdSession(day);\n  return k !== null && !day!.phases[writtenPhase(k)];", "  return Boolean(day?.phases?.[LIST_HOLD_PHASE]) && !day!.phases[LIST_WRITTEN_PHASE];"],
  ["hold: the earliest session counts", "src/list-hold.ts", "for (const k of [2, 1, 0] as const)", "for (const k of [0, 1, 2] as const)"],
  ["clear writes the morning's phase", "src/worker.ts", "writtenPhase(holdSession(day) ?? 0), listWrittenValue", "LIST_WRITTEN_PHASE, listWrittenValue"],
  ["pause hold not written at the flat mark (1)", "src/worker.ts", "      await this.writePauseHold(date, 1);", "      void 0;"],
  ["pause hold never written", "src/worker.ts", "      const w = await setPhase(this.d.store, date, holdPhase(n), this.d.now().toISOString());", "      const w = await this.d.store.getDay(date) as DayRecord;"],
  ["pause hold after an afternoon window", "src/worker.ts", "if (!day || !this.pauseListMode(day) || afternoonLoadStart(day) || day.phases[holdPhase(n)]) return true;", "if (!day || !this.pauseListMode(day) || day.phases[holdPhase(n)]) return true;"],
  ["daily-bar screen in pause-list mode", "src/worker.ts", "(this.pauseListMode(day) ? this.pauseListPhase(date, n, state) : this.rescreenPhase(date, n, state))", "this.rescreenPhase(date, n, state)"],
  ["pause-list mode without the watches", "src/worker.ts", "return this.listMode(day) && Boolean(this.d.pauseWatch);", "return this.listMode(day);"],
  ["window begins at the open watch's times", "src/pause-list.ts", "startMs: pauseMs - preset.windowMinutes * 60_000,", "startMs: pauseMs - 20 * 60_000,"],
  ["last read at the pause", "src/pause-list.ts", "listAtMs: pauseMs - PAUSE_LIST_LAST_READ_BEFORE_MS", "listAtMs: pauseMs"],
  ["no window reads", "src/worker.ts", "    if (listMode) await this.pauseWindowPass(current, now);", ""],
  ["no list: the stream kept", "src/worker.ts", "    if (this.streamDate === date) {\n      this.endStream();\n      this.streamDate = null;\n    }\n    this.dropTurnDown(date, \"rescreen\");\n    try {\n      const w = await this.d.store.updateDay(date, { liveList: [] });", "    this.dropTurnDown(date, \"rescreen\");\n    try {\n      const w = await this.d.store.updateDay(date, { liveList: [] });"],
  ["no list: the day's list kept", "src/worker.ts", "      const w = await this.d.store.updateDay(date, { liveList: [] });\n      this.lastDay = w;", "      const w = (await this.d.store.getDay(date))!;\n      this.lastDay = w;"],
  ["first read missing taken as fine", "src/worker.ts", "if (!first || !first.ok || first.at >= win.startMs + WATCH_POLL_MS) {", "if (!first) {"],
  ["hold gap ignored", "src/worker.ts", "      if (built.holdGap) {\n        const why = `a price read in the last ${hm} minutes of the window", "      if (false) {\n        const why = `a price read in the last ${hm} minutes of the window"],
  ["failed reads retried", "src/worker.ts", "if (res.state === \"failed\") return await noList(\"nolist\", res.why, { alert: failAlert(res.why) });", "if (res.state === \"failed\") throw new Error(res.why);"],
  ["pending: no limit", "src/worker.ts", "      const final = state.tries >= RESCREEN_MOST_TRIES;\n      state.lastError = why;\n      this.d.log?.(\"info\", \"rescreen_failed\", { date, pause: n, source: \"window\"", "      const final = false;\n      state.lastError = why;\n      this.d.log?.(\"info\", \"rescreen_failed\", { date, pause: n, source: \"window\""],
  ["pause list: no turn-down", "src/worker.ts", "      this.turnDownState = { date, state: td };\n      await this.writeTurnDown(date, td);\n      const oldList", "      const oldList"],
  ["pause list: refs from the last read", "src/worker.ts", "        const p = first.reads.get(s)?.p;", "        const p = res.rounds[res.rounds.length - 1]!.reads.get(s)?.p;"],
  ["pause list: hold not cleared", "src/worker.ts", "      await this.clearListHold(date, \"rescreen\", list.length);\n      const change = listChange(oldList, list);\n      this.d.log?.(\"info\", \"rescreen_done\", { date, pause: n, source: \"window\"", "      const change = listChange(oldList, list);\n      this.d.log?.(\"info\", \"rescreen_done\", { date, pause: n, source: \"window\""],
  ["pause list: stream not switched","src/worker.ts","    this.strategy = this.makeStrategy(updated, list);\n    if (this.stream.setSymbols) this.stream.setSymbols(list);\n    else {\n      this.endStream();\n      this.startStream(updated, list);\n    }\n  }","  }"],
  ["go refusal removed", "src/commands.ts", "        if (noList) {\n          await this.say(`Not resumed: ${noList}.`);", "        if (false) {\n          await this.say(`Not resumed: ${noList}.`);"],
  ["go refused after today's failure too", "src/pause-list.ts", "  if (v.startsWith(\"none|\")) return", "  if (v.startsWith(\"none|\") || v.startsWith(\"failed|\")) return"],
  ["resumed before the list: no list kept","src/worker.ts","        await this.noPauseList(date);\n      }\n      return endWith(","      }\n      return endWith("],
  ["restart: any stored state put back", "src/worker.ts", "      const state = parsed && by && parsed.by === by ? parsed : null;", "      const state = parsed;"],
  ["latest list: first pause wins", "src/turn-down.ts", "for (const n of [2, 1] as const) if (String(day.phases[rescreenPhase(n)] ?? \"\").startsWith(\"done|\"))", "for (const n of [1, 2] as const) if (String(day.phases[rescreenPhase(n)] ?? \"\").startsWith(\"done|\"))"],
  ["second window whatever the first pause", "src/worker.ts", "if (n === 2 && (day.phases[MIDDAY2_SKIPPED_PHASE] || secondPauseSkipWhy({ p1: await readPause(this.d.store, day.tradeDate).catch(() => null), afternoonStarted: false }))) continue;", "if (n === 2 && day.phases[MIDDAY2_SKIPPED_PHASE]) continue;"],
  ["window reads after an afternoon window", "src/worker.ts", "if (!this.pauseListMode(day) || !day.openAt || afternoonLoadStart(day)) return;", "if (!this.pauseListMode(day) || !day.openAt) return;"],
  ["main: no pause watches", "src/main.ts", "openWatch, pauseWatch: (n: 1 | 2) => pauseWatches[n - 1]! }", "openWatch }"],
  ["(c) hold not written after a go","src/worker.ts","        if (!day.phases[holdPhase(n)]) await this.writePauseHold(date, n);\n",""],
  ["(a) second pause worded as the first","src/worker.ts","const after = (): string => `${n === 1 ?","const after = (): string => `${true ?"],
  ["(a) afternoon window not named","src/worker.ts","      if (times) until = centralClock(times.resumeUntil);",""],
  ["(b) go reply ignores the pending list","src/commands.ts","        const listPending = Boolean(day?.phases[holdPhase(cur.n)])","        const listPending = false && Boolean(day?.phases[holdPhase(cur.n)])"],
  ["(d) no mark written","src/worker.ts","      await setPhase(this.d.store, date, pauseListMarkPhase(n), pauseListMarkValue(this.d.now(), list));\n",""],
  ["(d) mark ignored","src/worker.ts","      const marked = pauseListMarked(day, n);","      const marked = null as string[] | null;"],
  ["(d) stored turn-down not kept","src/worker.ts","        this.turnDownState = { date, state: kept };","        this.turnDownState = { date, state: null };"],
  ["(d) mark path: hold not cleared","src/worker.ts","        await this.clearListHold(date, \"rescreen\", marked.length);",""],
  ["(d) mark path: list not written","src/worker.ts","        const updatedM = sameList(day.liveList ?? [], marked) ? day : await this.d.store.updateDay(date, { liveList: marked });","        const updatedM = day;"],
  ["(d) mark parse accepts bad names","src/pause-list.ts","  return list.length > 0 && list.length === parts.length ? list : null;","  return list.length > 0 ? list : null;"],
  ["(e) prices carried","src/worker.ts","    this.strategy = this.makeStrategy(updated, list);\n    if (this.stream.setSymbols) this.stream.setSymbols(list);\n    else {\n      this.endStream();","    { const prev = this.strategy; this.strategy = this.makeStrategy(updated, list); if (prev) this.strategy.carryPricesFrom(prev); }\n    if (this.stream.setSymbols) this.stream.setSymbols(list);\n    else {\n      this.endStream();"],
];
let caught = 0;
const survived = [];
for (const [name, file, a, b] of M.filter((x) => x[0] === process.argv[2])) {
  const p = `${R}/${file}`;
  const orig = fs.readFileSync(p, "utf8");
  const n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`INVALID (${n} matches): ${name}`); continue; }
  fs.writeFileSync(p, orig.replace(a, b));
  try {
    const r = spawnSync("node", ["--test", "--test-timeout=60000", ...tests], { encoding: "utf8", timeout: 300_000 });
    const failed = r.status !== 0;
    if (failed) caught++; else survived.push(name);
    console.log(`${failed ? "CAUGHT  " : "SURVIVED"} ${name}`);
  } finally { fs.writeFileSync(p, orig); }
}
console.log(`${caught} of ${M.length} caught`);
