// The builder's deliberate breaks for piece 1's round 1 fixes: each is applied alone, the piece's two test files run, the file restored.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const R = "/private/tmp/claude-501/s/155250461374/scratchpad/wt-p1/stacks/cyrus";
const tests = [`${R}/test/shadow-watch-2026-12-13.test.ts`, `${R}/test/shadow-busy-2026-12-13.test.ts`];
const M = [
  ["cushion not divided", "src/shadow-watch.ts", "return pct === null ? null : pct / 100;", "return pct;"],
  ["row not written at once", "src/shadow-watch.ts", "if (w.nextAt === Infinity && !w.done && this.lastCtx && this.lastCtx.date === this.date) {", "if (false) {"],
  ["fallback 5 s later", "src/shadow-watch.ts", "(w.nextAt === Infinity || now >= w.deadlineMs)", "(now > w.deadlineMs + WATCH_PASS_SLACK_MS)"],
  ["grid not required", "src/shadow-watch.ts", "const held = gridCovered && ", "const held = "],
  ["list-time round not required", "src/shadow-watch.ts", "const last = lastAny && lastAny.ok && (o.listAtMs === undefined || lastAny.at >= o.listAtMs) ? lastAny : undefined;", "const last = [...inWin].reverse().find((r) => r.ok);"],
  ["list time not passed", "src/shadow-watch.ts", "endMs, listAtMs: w.endMs, tradeDate", "endMs, tradeDate"],
  ["missing minute bar passes", "src/shadow-watch.ts", "if (now.mL === null || now.mT === null) { skip(\"no minute bar\"); continue; }", ""],
  ["failed first round still a reference", "src/shadow-watch.ts", "else ref = first && first.ok ? (first.reads.get(sym)?.p ?? null) : null;", "else ref = inWin.find((r) => r.ok)?.reads.get(sym)?.p ?? null;"],
  ["pause volume day not checked", "src/shadow-watch.ts", "const today = (x: NameRead | undefined) => x !== undefined && x.dayV !== null && x.dayT !== null && dayIsToday(x.dayT, o.tradeDate);", "const today = (x: NameRead | undefined) => x !== undefined && x.dayV !== null;"],
  ["busy abandon counts as failure", "src/shadow-watch.ts", "} else if (cause === \"busy\") {", "} else if (false) {"],
  ["request limit unbounded", "src/shadow-watch.ts", "const left = Math.max(1_000, Math.min(WATCH_REQUEST_TIMEOUT_MS, WATCH_ROUND_LIMIT_MS - (this.clock() - t0)));", "const left = 600_000;"],
  ["round limit not enforced", "src/shadow-watch.ts", "if (ok && this.clock() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; cause = \"time limit\"; }", ""],
  ["pre-filter until an hour after the open", "src/shadow-watch.ts", "now < open - 2 * 60_000 && now >= pf.nextAt", "now < open + 60 * 60_000 && now >= pf.nextAt"],
  ["pass errors unlimited", "src/shadow-watch.ts", "if (this.passErrors <= 5) this.d.log(", "if (true) this.d.log("],
  ["round catch removed", "src/shadow-watch.ts", "this.runRound(w).catch(() => undefined);", "void this.runRound(w);"],
  ["assets 10 s", "src/alpaca-trading.ts", "undefined, ASSETS_TIMEOUT_MS)", "undefined)"],
  ["assets through read (3 tries)", "src/alpaca-trading.ts", "(await this.once(\"GET\", \"/v2/assets\", { status: \"active\", asset_class: \"us_equity\" }, undefined, ASSETS_TIMEOUT_MS))", "(await this.read(\"/v2/assets\", { status: \"active\", asset_class: \"us_equity\" }))"],
  ["shadowBusy ignores the liquidator", "src/worker.ts", "this.inflight.has(\"midday\") || this.liquidator.isLiquidating()) return true;", "this.inflight.has(\"midday\")) return true;"],
  ["worker onTrade unguarded", "src/worker.ts", "      try {\n        this.d.shadow.onTrade(t.symbol, t.time); // logging only; its own guard too\n      } catch {\n        /* logging only */\n      }\n", "      this.d.shadow.onTrade(t.symbol, t.time);\n"],
  ["pause reference: first grid time not required", "src/shadow-watch.ts", "const first = inWin[0] && inWin[0].at < firstGrid + WATCH_POLL_MS ? inWin[0] : undefined;", "const first = inWin[0];"],
  ["off-grid list time not a grid point", "src/shadow-watch.ts", "  if (holdMin > 0 && o.listAtMs !== undefined && o.listAtMs > gridEnd && o.listAtMs <= o.endMs) gridTimes.push(o.listAtMs);\n", ""],
  ["warm-up counter only at the row", "src/shadow-watch.ts", "    if (!this.warm) this.warm = { since: listAt,", "    if (false) this.warm = { since: listAt,"],
  ["round limit inside the loop removed", "src/shadow-watch.ts", "        if (this.clock() - t0 > WATCH_ROUND_LIMIT_MS) { ok = false; cause = \"time limit\"; break; }\n", ""],
  ["snapshot feed dropped", "src/alpaca-data.ts", "    url.searchParams.set(\"feed\", this.feed);\n    url.searchParams.set(\"symbols\", list.join(\",\"));\n    const res = await this.fetchImpl(url, {\n      headers: { \"APCA-API-KEY-ID\": this.settings.alpaca.keyId, \"APCA-API-SECRET-KEY\": this.settings.alpaca.secretKey },\n      signal: AbortSignal.timeout(timeoutMs),", "    url.searchParams.set(\"symbols\", list.join(\",\"));\n    const res = await this.fetchImpl(url, {\n      headers: { \"APCA-API-KEY-ID\": this.settings.alpaca.keyId, \"APCA-API-SECRET-KEY\": this.settings.alpaca.secretKey },\n      signal: AbortSignal.timeout(10_000),"],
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
