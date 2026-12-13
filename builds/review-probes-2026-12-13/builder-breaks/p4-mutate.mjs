// The builder's deliberate breaks for piece 4 ("turns down"): each alone, the piece's test file run, the file restored.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const R = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p4/stacks/cyrus";
const tests = [`${R}/test/turn-down-2026-12-13.test.ts`];
const M = [
  ["the band edge counts as down", "src/turn-down.ts", "return ((ref - price) / ref) * 100 > pct;", "return ((ref - price) / ref) * 100 >= pct;"],
  ["not sticky (while below)", "src/strategy.ts", "      if (this.turned.has(t.symbol)) return null;\n", ""],
  ["the turning trade still signals", "src/strategy.ts", "          /* a listener must never break the stream */\n        }\n        return null;", "          /* a listener must never break the stream */\n        }"],
  ["listener unguarded", "src/strategy.ts", "        try {\n          this.turnDown.onTurn?.(t.symbol, t.price, ref, time);\n        } catch {\n          /* a listener must never break the stream */\n        }", "        this.turnDown.onTurn?.(t.symbol, t.price, ref, time);"],
  ["already-turned names not applied", "src/strategy.ts", "    for (const s of opts.turnDown?.already ?? []) this.turned.add(s);\n", ""],
  ["on with the list time off", "src/worker.ts", "    if (!this.listMode(day)) return null;\n    const c = this.turnDownState;", "    const c = this.turnDownState;"],
  ["any list takes the stored state", "src/worker.ts", "if (!c || c.date !== day.tradeDate || !c.state || !sameList(c.state.list, symbols)) return null;", "if (!c || c.date !== day.tradeDate || !c.state) return null;"],
  ["no read after a restart", "src/worker.ts", "        if (listMode) await this.ensureTurnDown(date);\n", ""],
  ["turned names not stored", "src/worker.ts", "        void this.writeTurnDown(day.tradeDate, st);", "        void 0;"],
  ["state not stored at the list step", "src/worker.ts", "        await this.writeTurnDown(date, b.td);", "        void 0;"],
  ["reference from the live price", "src/worker.ts", "      const o = lastRound.reads.get(s)?.dayO;", "      const o = lastRound.reads.get(s)?.p;"],
  ["always the aggressive Y", "src/worker.ts", "pct: preset.downPct,", "pct: 1.0,"],
  ["writes not chained", "src/worker.ts", "    const tail = prev.then(() => this.d.store", "    const tail = Promise.resolve().then(() => this.d.store"],
  ["re-screen keeps the morning turn-down", "src/worker.ts", "      this.dropTurnDown(date, \"rescreen\");\n", ""],
  ["superseded mark not written", "src/worker.ts", "    void this.writeTurnDown(date, { superseded: by, at: this.d.now().toISOString() });", "    void 0;"],
  ["restart ignores the day's later list", "src/worker.ts", "      const later = Boolean(day && laterListOn(day, afternoonLoadStart(day) !== null));", "      const later = false;"],
  ["a rescreen failure counts as a later list", "src/turn-down.ts", "String(day.phases[rescreenPhase(n)] ?? \"\").startsWith(\"done|\")", "Boolean(day.phases[rescreenPhase(n)])"],
  ["no writer check", "src/turn-down.ts", "  if (o.by !== \"list_time\") return null;\n", ""],
  ["turn-down inside a load window", "src/strategy.ts", "    if (this.turnDown && !load) {", "    if (this.turnDown) {"],
  ["reference from the first good round", "src/worker.ts", "    const lastRound = okRounds[okRounds.length - 1]!;", "    const lastRound = okRounds[0]!;"],
  ["state written after the switch", "src/worker.ts", "        await this.writeTurnDown(date, b.td);\n", "        void Promise.resolve().then(() => this.writeTurnDown(date, b.td));\n"],
  ["afternoon switch keeps the turn-down", "src/worker.ts", "    this.dropTurnDown(date, \"load_afternoon\");\n", ""],
  ["a superseded mark warned as lost", "src/worker.ts", "if (!later && !state && !isSuperseded(v) && ", "if (!later && !state && "],
  ["no warn row when the state is missing", "src/worker.ts", "this.d.log?.(\"warn\", \"turn_down_state_missing\", { date });", "void 0;"],
  ["turned names not recorded in the state", "src/worker.ts", "        st.turned[symbol] = at.toISOString();\n", ""],
];
let caught = 0;
for (const [name, file, a, b] of M) {
  const p = `${R}/${file}`;
  const orig = fs.readFileSync(p, "utf8");
  const n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`INVALID (${n} matches): ${name}`); continue; }
  fs.writeFileSync(p, orig.replace(a, b));
  try {
    const r = spawnSync("node", ["--test", "--test-timeout=30000", ...tests], { encoding: "utf8", timeout: 180_000 });
    const failed = r.status !== 0;
    if (failed) caught++;
    console.log(`${failed ? "CAUGHT  " : "SURVIVED"} ${name}`);
  } finally {
    fs.writeFileSync(p, orig);
  }
}
console.log(`${caught} of ${M.length} caught`);
