// The builder's deliberate breaks for piece 3 after the round 1 fixes: each alone, the piece's test files run, the file restored.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const R = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p3/stacks/cyrus";
const tests = ["list-live-2026-12-13", "list-live-r1-2026-12-13", "list-live-r1-probes-2026-12-13", "first-entry-2026-12-02", "list-live-r2-probe-2026-12-13"].map((n) => `${R}/test/${n}.test.ts`);
const M = [
  // kept from the first set (anchors updated)
  ["gate hold check removed", "src/gate.ts", "if (listHoldOn(day)) return this.refuse(date, symbol, LIST_PENDING);", ""],
  ["hold never cleared by a written list", "src/list-hold.ts", "return Boolean(day.phases[LIST_HOLD_PHASE]) && !day.phases[LIST_WRITTEN_PHASE];", "return Boolean(day.phases[LIST_HOLD_PHASE]);"],
  ["hold not written at Armed", "src/worker.ts", "if (listMode && at(-5) && now < day.closeAt && alive && !current.phases[LIST_HOLD_PHASE] && this.holdRetry.due(now.getTime())) {", "if (false) {"],
  ["hold write without its backoff (M20)", "src/worker.ts", "!current.phases[LIST_HOLD_PHASE] && this.holdRetry.due(now.getTime())) {", "!current.phases[LIST_HOLD_PHASE]) {"],
  ["provisional stream before the hold", "src/worker.ts", "const set = current.phases[LIST_HOLD_PHASE] ? await this.watchSetFor(date) : null;", "const set = await this.watchSetFor(date);"],
  ["provisional stream on the whole set", "src/worker.ts", "const provisional = set ? set.symbols.slice(0, PROVISIONAL_STREAM_SIZE) : [];", "const provisional = set ? set.symbols : [];"],
  ["no settle wait", "src/worker.ts", "if (wait > 0) await (this.d.sleep", "if (false) await (this.d.sleep"],
  ["no wait for the gate's queue (G1 B1)", "src/worker.ts", "        await this.gate.queueDrained();\n", ""],
  ["none clears the hold", "src/worker.ts", "          await this.endListStep(date, \"none\", \"0\");\n", "          await this.endListStep(date, \"none\", \"0\");\n          await this.clearListHold(date, \"list_time\", 0);\n"],
  ["none keeps the stream (M9)", "src/worker.ts", "    if (this.streamDate === date) {\n      this.endStream();\n      this.streamDate = null;\n    }\n    this.d.log?.(\"info\", outcome", "    this.d.log?.(\"info\", outcome"],
  ["end keeps the stream date (M9)", "src/worker.ts", "      this.endStream();\n      this.streamDate = null;\n    }\n    this.d.log?.(\"info\", outcome", "      this.endStream();\n    }\n    this.d.log?.(\"info\", outcome"],
  ["list step retries without end", "src/worker.ts", "    if (st.tries < 1 + LIST_STEP_WAITS_MS.length) {", "    if (true) {"],
  ["retry without a fresh read", "src/worker.ts", "        if (st.tries > 1) await this.d.openWatch!.freshRound();\n", ""],
  ["a write failure rebuilds the list (G2 B2)", "src/worker.ts", "        st.built = { list, post };\n", ""],
  ["a stopped watch is retried (G2 B4)", "src/worker.ts", "          if (res.state === \"failed\" && res.final) return await this.failListStep(date, why, st);\n", ""],
  ["a stopped watch sends fresh reads", "src/after-open.ts", "    if (!this.date || this.set.length === 0 || this.stopped || this.d.busy()) return;", "    if (!this.date || this.set.length === 0 || this.d.busy()) return;"],
  ["a hold gap posted as none (G2 B3)", "src/worker.ts", "        if (built.holdGap) return await this.failListStep(", "        if (false) return await this.failListStep("],
  ["hold gap never set", "src/shadow-watch.ts", "  const holdGap = holdMin > 0 && !(gridCovered && holdRounds.every((r) => r.ok));", "  const holdGap = false;"],
  ["list mode on a load day", "src/worker.ts", "Boolean(this.d.buildWatchSet && this.d.openWatch) && !isLoadDay(day);", "Boolean(this.d.buildWatchSet && this.d.openWatch);"],
  ["ready without a list-time round", "src/after-open.ts", "    if (last.at < this.listMs) return { state: \"failed\", why: \"no price read at the list time\", rounds: this.rounds };\n", ""],
  ["ready after a failed latest round", "src/after-open.ts", "    if (!last.ok) return { state: \"failed\", why: \"the latest price read failed\", rounds: this.rounds };\n", ""],
  ["re-screen does not clear the hold", "src/worker.ts", "      await this.clearListHold(date, \"rescreen\", list.length);\n", ""],
  ["cushion in percent (M12)", "src/worker.ts", "const cushion = shadowCushion(day, this.d.now());", "const cushion = cappedAt(day, this.d.now());"],
  ["prices not carried", "src/worker.ts", "          if (previous) this.strategy.carryPricesFrom(previous);\n", ""],
  ["stream after the list ignores a written list", "src/worker.ts", "if (listMode && !current.phases[LIST_TIME_PHASE] && !current.phases[LIST_WRITTEN_PHASE] && !(current.liveList && current.liveList.length > 0) && this.listWrittenDate !== date) {", "if (listMode && !current.phases[LIST_TIME_PHASE]) {"],
  ["provisional during the settle wait (G1 B3)", "src/worker.ts", " && !(current.liveList && current.liveList.length > 0) && this.listWrittenDate !== date) {", " && this.listWrittenDate !== date) {"],
  ["the list step starts an unguarded stream (G1 B3)", "src/worker.ts", "            if (s && this.strategy) this.strategy.carryPricesFrom(s);\n          }\n        }\n", "            if (s && this.strategy) this.strategy.carryPricesFrom(s);\n          }\n        } else this.startStream(updated, b.list);\n"],
  ["watch busy check removed", "src/after-open.ts", "          if (this.d.busy()) { ok = false; cause = \"busy\"; break; }", ""],
  ["list size not capped at 30", "src/worker.ts", "size: Math.min(this.d.settings.liveListSize, PROVISIONAL_STREAM_SIZE) });", "size: 1000 });"],
  // new for round 1
  ["list step without the hold (M17)", "src/worker.ts", "    if (now < listAt || now >= day.closeAt || !day.phases[LIST_HOLD_PHASE]) return;", "    if (now < listAt || now >= day.closeAt) return;"],
  ["watch set without the ceiling (M22)", "src/worker.ts", "const r = await this.d.buildWatchSet!(opts?.priceCeilingUsd !== undefined ? { priceCeilingUsd: opts.priceCeilingUsd } : {});", "const r = await this.d.buildWatchSet!({});"],
  ["watch set retried without end (G1 B4, G2 B1)", "src/worker.ts", "        if (st.tries < 1 + WATCH_SET_WAITS_MS.length) {", "        if (true) {"],
  ["watch set back under the screen's retry", "src/worker.ts", "      if (listMode) this.watchSetStep(current, date);\n      else this.background(\"screen\", () => this.screenPhase(date, isLoadDay(current)));", "      this.background(\"screen\", () => (listMode ? this.watchSetPhase(date, current) : this.screenPhase(date, isLoadDay(current))));"],
  ["watch set failure stores nothing", "src/worker.ts", "        await this.endListStep(date, \"failed\", `no watch set: ${why}`)", "        await Promise.resolve(`no watch set: ${why}`)"],
  ["empty watch set leaves the step", "src/worker.ts", "    if (r.symbols.length === 0) await this.endListStep(date, \"none\", \"the watch set is empty\");\n", ""],
  ["list step after a written list (G2 B1)", "src/worker.ts", "!day.phases.screen || day.phases[LIST_TIME_PHASE] || day.phases[LIST_WRITTEN_PHASE]) return;", "!day.phases.screen || day.phases[LIST_TIME_PHASE]) return;"],
  ["no deadline after the list time (G1 B4)", "src/worker.ts", "    if (st.tries === 0 && now.getTime() > listAt.getTime() + LIST_STEP_LATEST_MS) {", "    if (false) {"],
  ["ended step runs again", "src/worker.ts", "    if (this.listTry?.date === day.tradeDate && this.listTry.ended) return;\n", ""],
  ["end not held in memory", "src/worker.ts", "    this.listTry = { date, tries: this.listTry?.date === date ? this.listTry.tries : 0, nextAt: 0, ended: true };\n", ""],
  ["hold-clear failure ignored", "src/worker.ts", "        if (!(await this.clearListHold(date, \"list_time\", b.list.length, true))) throw new Error(", "        if (!(await this.clearListHold(date, \"list_time\", b.list.length, true)) && false) throw new Error("],
  ["hold refusal not a flow reason (M21)", "src/gate.ts", "const FLOW_REASONS = [/^the list for this session is not built yet \\(list pending\\)$/, ", "const FLOW_REASONS = ["],
  ["first entry ignores the list", "src/first-entry.ts", "  if (typeof listMinutes === \"number\" && Number.isFinite(listMinutes) && listMinutes >= m) return", "  if (false) return"],
  // round 2
  ["provisional ignores the marker, both checks (R2 B1)", "src/worker.ts", " && this.listWrittenDate !== date) {\n        // S1", ") {\n        // S1"],
  ["marker never set (R2 B1)", "src/worker.ts", "        this.listWrittenDate = date;\n", ""],
  ["watch set retries without waits (R2 B2, R29)", "src/worker.ts", "st.nextAt = this.d.now().getTime() + WATCH_SET_WAITS_MS[st.tries - 1]!;", "st.nextAt = 0;"],
  ["first pause: no end (R2 note 1)", "src/worker.ts", "      if (day.phases[LIST_HOLD_PHASE] && !(this.listTry?.date === day.tradeDate) && !this.inflight.has(\"listtime\")) {", "      if (false) {"],
  ["first pause guard removed (R33)", "src/worker.ts", "    if (mt && now >= mt.pauseAt) {\n", "    if (false) {\n"],
  ["outcome failure: list not posted (R2 note 2)", "src/worker.ts", "        if (st.built) await this.say(\"trading\", st.built.post).catch(() => undefined);", ""],
  ["hold clear error dropped (R2 note 3)", "src/worker.ts", "      this.holdClearError = (err as Error).message.slice(0, 100);", ""],
  ["hold write failure posts nothing", "src/worker.ts", "        if (this.holdWriteAlerted !== date) {", "        if (false) {"],
];
let caught = 0;
const survived = [];
for (const [name, file, a, b] of M) {
  const p = `${R}/${file}`;
  const orig = fs.readFileSync(p, "utf8");
  const n = orig.split(a).length - 1;
  if (n !== 1) { console.log(`INVALID (${n} matches): ${name}`); continue; }
  const changed = orig.replace(a, b);
  fs.writeFileSync(p, changed);
  try {
    const r = spawnSync("node", ["--test", "--test-timeout=60000", ...tests], { encoding: "utf8", timeout: 240_000 });
    const failed = r.status !== 0;
    if (failed) caught++;
    else survived.push(name);
    console.log(`${failed ? "CAUGHT  " : "SURVIVED"} ${name}`);
  } finally {
    fs.writeFileSync(p, orig);
  }
}
console.log(`${caught} of ${M.length} caught`);
