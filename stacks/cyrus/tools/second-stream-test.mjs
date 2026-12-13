// The off-hours second-stream test (Michael's answer 8 of 2026-12-13, "Yes: run the off-hours second-stream test (limited tries, growing
// waits, the worker's stream untouched, read only)", and his answer 9, "Run the second-stream test this evening."). Step 0 of
// builds/c2-proposal-2026-12-13-screen-after-open-revised.md. Paper trading only; research input for a human decision, never an instruction.
// What it does: checks Alpaca's clock and calendar and refuses unless the market is closed and today has no session (streamTestAllowed in
// step0-core.mjs; the worker's streams run only from Armed to the close, so on such a day it holds none); then opens one connection to the
// free IEX stream, authenticates and subscribes to one name; then opens a second connection with the same key and records whether it is
// refused (Alpaca documents error 406, "connection limit exceeded") and whether the first is dropped; closes both. Bounds in step0-core.mjs
// (at most 3 connection tries, waits 5 s then 15 s, each connection held at most 30 s, one name), plus a hard exit at 2 minutes that still
// writes what it has.
// The keys are read from stacks/cyrus/.env.local by Node's own reader (never by sourcing it), sent only to Alpaca, never printed; every printed
// or written text has every value of the key file replaced by "<redacted>".
// Run: node stacks/cyrus/tools/second-stream-test.mjs [--symbol SPY] [--out <a new file in a session scratch folder>]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { keyFileSecrets, makeScrub, printable } from "./fly-logs-core.mjs";
import { PAPER_TRADING, boundedGet, etDateOf, outPathAllowed, runStreamTest, streamTestAllowed } from "./step0-core.mjs";

const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local";
const args = process.argv.slice(2);
const value = (n) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith("--") ? args[i + 1] : null; };
const outFile = value("--out");
if (outFile !== null && (!outPathAllowed(outFile) || existsSync(outFile))) {
  console.log("error: --out must be a new file inside a session scratch folder");
  process.exit(2);
}
let secrets;
try {
  process.loadEnvFile(KEY_FILE);
  secrets = keyFileSecrets(readFileSync(KEY_FILE, "utf8"));
} catch {
  console.log("error: the key file could not be read");
  process.exit(3);
}
const scrub = makeScrub(secrets);
const say = (s) => console.log(scrub(printable(String(s))).slice(0, 4000));
const out = { ranAt: new Date().toISOString() };
let saved = false; // the first save creates the file and refuses one that exists ("wx"); later saves replace this run's own file
const save = () => { if (outFile) { writeFileSync(outFile, scrub(JSON.stringify(out, null, 1)), { flag: saved ? "w" : "wx" }); saved = true; } };
const timer = setTimeout(() => { out.error = "hard exit at 2 minutes"; try { save(); } catch { /* nothing more to do */ } console.log("hard exit"); process.exit(4); }, 120_000);
const keyId = process.env.ALPACA_PAPER_API_KEY_ID;
const secretKey = process.env.ALPACA_PAPER_API_SECRET_KEY;
let code = 0;
try {
  if (!keyId || !secretKey) throw new Error("the paper keys are missing from the key file");
  const clock = await boundedGet(`${PAPER_TRADING}/v2/clock`, { keyId, secretKey });
  const today = new Date();
  const etDate = etDateOf(today);
  const cal = await boundedGet(`${PAPER_TRADING}/v2/calendar?start=${etDate}&end=${etDate}`, { keyId, secretKey });
  const allowed = streamTestAllowed(clock, cal, today);
  out.guard = { etDate, clockStatus: clock.status, is_open: clock.body?.is_open ?? null, next_open: clock.body?.next_open ?? null, calendarStatus: cal.status, sessionsToday: Array.isArray(cal.body) ? cal.body.length : null, allowed: allowed.ok };
  say(`guard: ${JSON.stringify(out.guard)}`);
  if (!allowed.ok) throw new Error(allowed.why);
  out.symbol = value("--symbol") ?? "SPY";
  out.result = await runStreamTest({ makeSocket: (u) => new WebSocket(u), keyId, secretKey, symbol: out.symbol });
  say(JSON.stringify(out.result, null, 1));
  say(`VERDICT: ${out.result.verdict}`);
} catch (e) {
  code = 3;
  out.error = String(e?.message ?? e).slice(0, 200);
  say(`error ${out.error}`);
} finally {
  clearTimeout(timer);
  save();
}
process.exitCode = code;
setTimeout(() => process.exit(code), 500).unref();
