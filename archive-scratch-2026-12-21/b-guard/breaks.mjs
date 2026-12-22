import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const SRC = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus/src/";
const RUN = "/private/tmp/claude-501/s/586247586514/scratchpad/b-guard/run.mjs";
const G = "open-orders-guard.ts";
const breaks = [
  ["New York date in the text", G, "At ${when(new Date(row.at))}, ", "At ${centralClock(new Date(row.at))} on ${row.date}, "],
  ["mark reads side by side", G, "this.limited(this.inTurn(() => this.d.store.getControl<{ postedAt?: unknown }>(key)), ROW_WAIT_MS)", "this.limited(this.d.store.getControl<{ postedAt?: unknown }>(key), ROW_WAIT_MS)"],
  ["mark writes outside the turn", G, "this.inTurn(() => this.d.store.setControl(key, fields))", "this.d.store.setControl(key, fields)"],
  ["rows before marks", G, "const mark = this.marks.shift();", "const mark = this.rows.length > 0 ? undefined : this.marks.shift();"],
  ["a stuck row waits without end", G, "await this.limited(this.d.storeRow(", "await (this.d.storeRow("],
  ["a late yes does not end the full alert's wait", G, "            posted = true;\n            wake();", "            posted = true;"],
  ["a late yes does not end the early warning's wait", G, "              posted ??= named;\n              wake();", "              posted ??= named;"],
  ["left-out rows forgotten after a failed write", G, "this.leftOut += leftOut;", ""],
  ["silent after the clock moved back", G, "return ms < 0 || ms >=", "return ms >="],
  ["reads stored during a post dropped", G, "k.told = Math.max(k.told, upTo);", "k.told = k.stored;"],
  ["an unnamed read on the next line", "worker.ts", `.broker.listOrders("open", undefined, "the mid-day re-screen's check that the account is flat")`, `.broker\n.listOrders("open")`],
];
for (const [name, file, a, b] of breaks) {
  const was = readFileSync(SRC + file, "utf8");
  if (name.startsWith("observer")) was.includes("readonly Order[]");
  if (process.argv[2] && !name.includes(process.argv[2])) continue;
  if (was.split(a).length !== 2) { console.log("NOT APPLIED", name); continue; }
  try {
    writeFileSync(SRC + file, was.replace(a, () => b));
    const r = spawnSync(process.execPath, [RUN, "full-page-guard-2026-12-21.test.ts"], { encoding: "utf8", timeout: 60_000 });
    console.log(r.status === 0 ? "MISSED" : "caught", name, (r.stdout.match(/^# fail \d+/m) ?? [""])[0]);
  } finally {
    writeFileSync(SRC + file, was);
  }
  if (readFileSync(SRC + file, "utf8") !== was) console.log("NOT RESTORED", name);
}
