import { readFileSync, writeFileSync } from "node:fs";
const T = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus/test/full-page-guard-2026-12-21.test.ts";
const t = readFileSync(T, "utf8");
if (t.split("import { ALERT_MAX_WAIT_MS").length !== 2) throw new Error("import");
writeFileSync(T, t.replace("import { ALERT_MAX_WAIT_MS", "import { ALERT_FIRST_WAIT_MS, ALERT_MAX_WAIT_MS"));
const B = "/private/tmp/claude-501/s/586247586514/scratchpad/b-guard/breaks.mjs";
const b = readFileSync(B, "utf8");
const i = b.indexOf("const breaks = [");
const j = b.indexOf("];\nfor (const [name");
writeFileSync(B, b.slice(0, i) + `const breaks = [
  ["New York date in the text", G, "At \${when(new Date(row.at))}, ", "At \${centralClock(new Date(row.at))} on \${row.date}, "],
  ["mark reads side by side", G, "this.limited(this.inTurn(() => this.d.store.getControl<{ postedAt?: unknown }>(key)), ROW_WAIT_MS)", "this.limited(this.d.store.getControl<{ postedAt?: unknown }>(key), ROW_WAIT_MS)"],
  ["mark writes outside the turn", G, "this.inTurn(() => this.d.store.setControl(key, fields))", "this.d.store.setControl(key, fields)"],
  ["rows before marks", G, "const mark = this.marks.shift();", "const mark = this.rows.length > 0 ? undefined : this.marks.shift();"],
  ["a stuck row waits without end", G, "await this.limited(this.d.storeRow(", "await (this.d.storeRow("],
  ["a late yes does not end the full alert's wait", G, "            posted = true;\\n            wake();", "            posted = true;"],
  ["a late yes does not end the early warning's wait", G, "              posted ??= named;\\n              wake();", "              posted ??= named;"],
  ["left-out rows forgotten after a failed write", G, "this.leftOut += leftOut;", ""],
  ["silent after the clock moved back", G, "return ms < 0 || ms >=", "return ms >="],
  ["reads stored during a post dropped", G, "k.told = Math.max(k.told, upTo);", "k.told = k.stored;"],
  ["an unnamed read on the next line", "worker.ts", \`.broker.listOrders("open", undefined, "the mid-day re-screen's check that the account is flat")\`, \`.broker\\n.listOrders("open")\`],
` + b.slice(j));
