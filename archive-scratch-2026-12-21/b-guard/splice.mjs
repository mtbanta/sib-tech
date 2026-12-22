import { readFileSync, writeFileSync } from "node:fs";
const D = "/private/tmp/claude-501/s/586247586514/scratchpad/b-guard/";
const T = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus/test/full-page-guard-2026-12-21.test.ts";
let t = readFileSync(T, "utf8");
const at = (s) => {
  if (t.split(s).length !== 2) throw new Error("matches: " + s);
  return t.indexOf(s);
};
const put = (from, to, by) => { t = t.slice(0, at(from)) + by + t.slice(at(to)); };
put("type Over = ", 'test("399 counted legs', readFileSync(D + "mid.txt", "utf8"));
put('test("seen returns before', "// ---- structure ----", readFileSync(D + "tests.txt", "utf8"));
const sub = (a, b) => { at(a); t = t.replace(a, () => b); };
sub("import { ALERT_MAX_WAIT_MS, ALERT_TRIES_MAX, OpenOrdersGuard, ROWS_WAITING_MAX, STEP_LIMIT_MS, openOrdersAlertKey, openOrdersAlertText }", "import { ALERT_MAX_WAIT_MS, ALERT_TRIES_MAX, FULL_ALERT_GAP_MS, OpenOrdersGuard, POST_GAP_MS, ROW_WAIT_MS, ROWS_WAITING_MAX, STEP_LIMIT_MS, earlyWarningText, fullAlertText, openOrdersAlertKey, openOrdersFullAlertKey }");
sub("and one alert a day naming the read and the count. Records and an alert only:", "one early warning a day at 400 to 499, and at\n// 500 or more at most one alert per kind of read every 5 minutes. Records and alerts only:");
// The sale test: an early-warning read and a full one, both through the hostile guards.
sub("const sale = async (g?: OpenOrdersGuard) => {", "const sale = async (legs: number, g?: OpenOrdersGuard) => {");
sub("client([page(140, 260)], g ?", "client([page(140, legs)], g ?");
sub("  const want = await sale();\n  assert.equal(want.r.status, \"sent\");\n", "  const wants = new Map([[260, await sale(260)], [400, await sale(400)]]);\n  for (const w of wants.values()) assert.equal(w.r.status, \"sent\");\n");
sub("    for (const f of [boom, reject, hang]) {", "    for (const f of [boom, reject, hang]) for (const [legs, want] of wants) {");
sub("await sale(g), want, f.name", "await sale(legs, g), want, f.name");
sub("assert.deepEqual(await sale(clockless), want);", "for (const [legs, want] of wants) assert.deepEqual(await sale(legs, clockless), want);");
writeFileSync(T, t);

const B = D + "breaks.mjs";
let b = readFileSync(B, "utf8");
const i = b.indexOf("const breaks = [");
const j = b.indexOf("];\nfor (const [name");
b = b.slice(0, i) + `const G = "open-orders-guard.ts";
const breaks = [
  ["gap one second short", G, "ms >= FULL_ALERT_GAP_MS;", "ms >= FULL_ALERT_GAP_MS - 1000;"],
  ["gap one ms long", G, "ms >= FULL_ALERT_GAP_MS;", "ms > FULL_ALERT_GAP_MS;"],
  ["one gap for all kinds", G, "this.kinds.get(row.read);", "[...this.kinds.values()][0];"],
  ["500 counted as an early warning", G, "row.total >= ALPACA_ORDERS_PAGE_LIMIT;", "row.total > ALPACA_ORDERS_PAGE_LIMIT;"],
  ["unstored reads counted", G, "if (stored) kind.stored++;", "kind.stored++;"],
  ["number never starts again", G, "k.told = Math.max(k.told, upTo);", ""],
  ["old numbers on a retry", G, "            row = k.latest;\\n", ""],
  ["full mark not written", G, "            this.mark(key, fields);\\n", ""],
  ["posts side by side", G, "const run = this.lane.then(async", "const run = Promise.resolve().then(async"],
  ["second pages alert", G, "if (row.page !== 1)", "if (row.page > 9)"],
  ["no wait after giving up", G, " || !kind.backoff.due(this.d.now().getTime())", ""],
  ["early mark not read", G, "if (await this.limited(this.d.store.getControl(key))) return;", "await this.limited(this.d.store.getControl(key));"],
` + b.slice(j);
writeFileSync(B, b);
