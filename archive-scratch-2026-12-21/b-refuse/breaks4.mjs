// Deliberate breaks, one at a time: applied to src, the new test file run, the original bytes written back (also on an error).
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const cwd = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus";
const B = [
  ["1 no new read of the holding inside a sale after the refusal", "sells.ts", "    const heldNow = async (): Promise<Position[]> => {\n", "    let firstHeld: Position[] | null = null;\n    const heldNow = async (): Promise<Position[]> => {\n      if (firstHeld) return firstHeld;\n", "      noteShorts(this.d.onShort, ps, \"sale\");\n      return ps;\n", "      noteShorts(this.d.onShort, ps, \"sale\");\n      return (firstHeld = ps);\n"],
  ["2 the sell gate keeps its old view after a refusal", "sells.ts", "      const msg = (err as Error).message.slice(0, 200);\n      this.invalidate();\n", "      const msg = (err as Error).message.slice(0, 200);\n"],
  ["3 the sale is sized from the old count, not what is held", "sells.ts", "      return Math.min(need(sym), Math.max(0, heldQty - ownOpenSellQty(open, sym)));", "      return need(sym);"],
  ["4 the stuck sale is never tried again", "risk.ts", "    st.nextAt = now + STUCK_RETRY_MIN_GAP_MS;", "    st.nextAt = now + 1e12;"],
  ["5 the loss stop never sells again", "risk.ts", "  await withReservation(res, () => retryLossStopCheck(d, day, mem));", "  res.end();"],
  ["6 the loss stop's refused re-sells have no backoff", "risk.ts", "  else if (failed.length > 0 && sent === 0) {", "  else if (failed.length > 1e9 && sent === 0) {"],
  ["7 a refusal leaves no sell_failed row", "sells.ts", "if (req.stopPrice === undefined) this.d.log?.(\"sell_failed\"", "if (req.stopPrice === undefined && msg === \"\") this.d.log?.(\"sell_failed\""],
  ["8 slower: the order sync is due after 15 s, not 10 (one pass later in practice)", "worker.ts", "export const SYNC_EVERY_MS = 10_000;", "export const SYNC_EVERY_MS = 15_000;"],
  ["9 slower: the close-out's retry after 25 s, not 20", "worker.ts", "const CLOSEOUT_RETRY_MS = 20_000;", "const CLOSEOUT_RETRY_MS = 25_000;"],
  ["10 slower: the mid-day retry after 25 s, not 20", "midday.ts", "export const MIDDAY_RETRY_MS = 20_000;", "export const MIDDAY_RETRY_MS = 25_000;"],
  ["11 slower: the liquidator's wait between rounds 2 s, not 1", "sells.ts", "await pauseFor(symbols, 1_000);", "await pauseFor(symbols, 2_000);"],
  ["12 the emergency close-out may try again the same day (the known gap closed)", "worker.ts", "    this.emergencyDate = date;\n", ""],
  ["13 the emergency close-out never runs", "worker.ts", "    if (!clock.isOpen || minutesToClose > this.d.settings.closeoutMinutesBeforeClose) return;\n", "    return;\n"],
];
for (const [name, file, ...pairs] of B) {
  const p = `${cwd}/src/${file}`;
  const orig = readFileSync(p, "utf8");
  try {
    let s = orig;
    for (let i = 0; i < pairs.length; i += 2) {
      if (s.split(pairs[i]).length !== 2) throw new Error("text not found once: " + pairs[i].slice(0, 70));
      s = s.replace(pairs[i], () => pairs[i + 1]);
    }
    writeFileSync(p, s);
    const r = spawnSync("node", ["--test", "--test-reporter=tap", "test/oversize-refusal-2026-12-21.test.ts"], { cwd, encoding: "utf8", maxBuffer: 1 << 30 });
    const bad = r.stdout.split("\n").filter((l) => /^not ok /.test(l));
    console.log(`BREAK ${name}: ${bad.length ? "CAUGHT" : "NOT CAUGHT"} (${bad.length} failing)`);
    for (const l of bad) console.log("   ", l.slice(0, 90));
    console.log("   ", (r.stdout.match(/error: .*(\n.*)?/) ?? [""])[0].replace(/\s+/g, " ").slice(0, 260));
  } catch (e) {
    console.log(`BREAK ${name}: SCRIPT ERROR ${e.message}`);
  } finally {
    writeFileSync(p, orig);
    console.log("    restored:", readFileSync(p, "utf8") === orig);
  }
}
