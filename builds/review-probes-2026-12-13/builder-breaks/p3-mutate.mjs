// The builder's deliberate breaks for piece 3's money-path changes: each alone, the piece's test file run, the file restored.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const R = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p3/stacks/cyrus";
const tests = [`${R}/test/list-live-2026-12-13.test.ts`];
const M = [
  ["gate hold check removed", "src/gate.ts", "if (listHoldOn(day)) return this.refuse(date, symbol, LIST_PENDING);", ""],
  ["hold never cleared by a written list", "src/list-hold.ts", "return Boolean(day.phases[LIST_HOLD_PHASE]) && !day.phases[LIST_WRITTEN_PHASE];", "return Boolean(day.phases[LIST_HOLD_PHASE]);"],
  ["hold not written at Armed", "src/worker.ts", "if (listMode && at(-5) && now < day.closeAt && alive && !current.phases[LIST_HOLD_PHASE] && this.holdRetry.due(now.getTime())) {", "if (false) {"],
  ["provisional stream before the hold", "src/worker.ts", "const set = current.phases[LIST_HOLD_PHASE] ? await this.watchSetFor(date) : null;", "const set = await this.watchSetFor(date);"],
  ["provisional stream on the whole set", "src/worker.ts", "const provisional = set ? set.symbols.slice(0, PROVISIONAL_STREAM_SIZE) : [];", "const provisional = set ? set.symbols : [];"],
  ["no settle wait", "src/worker.ts", "if (wait > 0) await (this.d.sleep", "if (false) await (this.d.sleep"],
  ["hold cleared before the switch", "src/worker.ts", "    // The switch first, with no wait: from here no signal comes from a name that is not on the list.\n", "    // The switch first, with no wait: from here no signal comes from a name that is not on the list.\n    await this.clearListHold(date, \"list_time\", list.length);\n"],
  ["none clears the hold", "src/worker.ts", "      await this.endListStep(date, \"none\", \"0\");\n", "      await this.endListStep(date, \"none\", \"0\");\n      await this.clearListHold(date, \"list_time\", 0);\n"],
  ["none keeps the stream", "src/worker.ts", "    if (this.streamDate === date) {\n      this.endStream();\n      this.streamDate = null;\n    }\n    this.listTry = null;", "    this.listTry = null;"],
  ["list step retries without end", "src/worker.ts", "if (st.tries < 1 + LIST_STEP_WAITS_MS.length) {", "if (true) {"],
  ["retry without a fresh round", "src/worker.ts", "if (st.tries > 0) await this.d.openWatch!.freshRound();", ""],
  ["list mode on a load day", "src/worker.ts", "Boolean(this.d.buildWatchSet && this.d.openWatch) && !isLoadDay(day);", "Boolean(this.d.buildWatchSet && this.d.openWatch);"],
  ["ready without a list-time round", "src/after-open.ts", "    if (last.at < this.listMs) return { state: \"failed\", why: \"no snapshot round at the list time\", rounds: this.rounds };\n", ""],
  ["ready after a failed latest round", "src/after-open.ts", "    if (!last.ok) return { state: \"failed\", why: \"the latest snapshot round failed\", rounds: this.rounds };\n", ""],
  ["re-screen does not clear the hold", "src/worker.ts", "      await this.clearListHold(date, \"rescreen\", list.length);\n", ""],
  ["cushion in percent", "src/worker.ts", "const cushion = shadowCushion(day, this.d.now());", "const cushion = cappedAt(day, this.d.now());"],
  ["prices not carried", "src/worker.ts", "      if (previous) this.strategy.carryPricesFrom(previous);\n", ""],
  ["stream after the list ignores a written list", "src/worker.ts", "if (listMode && !current.phases[LIST_TIME_PHASE] && !current.phases[LIST_WRITTEN_PHASE]) {", "if (listMode && !current.phases[LIST_TIME_PHASE]) {"],
  ["watch busy check removed", "src/after-open.ts", "          if (this.d.busy()) { ok = false; cause = \"busy\"; break; }", ""],
  ["list size not capped at 30", "src/worker.ts", "size: Math.min(this.d.settings.liveListSize, PROVISIONAL_STREAM_SIZE) });", "size: 1000 });"],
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
