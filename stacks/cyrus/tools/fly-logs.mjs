// Read-only Fly check: stack C's recent log lines (Michael's approval of 2026-12-12, word for word: "Fly logs without my sign-in: approved, read
// only, same rules as the Fly script."; the Fly script's rules, his approval of 2026-12-08: "Keep it read-only, never print, copy or log the
// token, and use it only for deploys and Fly checks."). Paper trading only. A sibling of fly-releases.mjs; the paging, retry bounds and
// scrubbing are in fly-logs-core.mjs. It changes nothing at Fly: GET requests only.
// The token is read from stacks/cyrus/.env.local by Node's own key-file reader (never by sourcing the file in the shell); it is sent only to
// https://api.fly.io as the Authorization header; it is never printed, copied or logged. Every printed text has every secret value of the key file
// replaced by "<redacted>".
// Run: node stacks/cyrus/tools/fly-logs.mjs [--since <ISO time>] [--until <ISO time>] [--match <text>] [--max-pages <n>]
// Fly keeps only recent lines; lines older than its buffer are not returned.
import { readFileSync } from "node:fs";
import { keyFileSecrets, makeScrub, printable, readFlyLogs } from "./fly-logs-core.mjs";

const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local";
const APP = "sib-tech-cyrus";
const args = process.argv.slice(2);
const value = (n) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith("--") ? args[i + 1] : null; };
const time = (n) => { const v = value(n); if (v === null) return undefined; const t = Date.parse(v); if (!Number.isFinite(t)) { console.log(`error: ${n} is not a time`); process.exit(2); } return t; };
// The key file is read with Node's own readers: process.loadEnvFile for the token, and util.parseEnv (in keyFileSecrets) on the same text
// for the list of every value to scrub, whatever its name (group 2 round 1 of 2026-12-12).
let secrets;
try {
  process.loadEnvFile(KEY_FILE);
  secrets = keyFileSecrets(readFileSync(KEY_FILE, "utf8"));
} catch {
  console.log("error: the key file could not be read");
  process.exit(3);
}
const scrub = makeScrub(secrets);
const timer = setTimeout(() => { console.log("hard exit"); process.exit(4); }, 180_000);
let code = 0;
try {
  const sinceMs = time("--since");
  const untilMs = time("--until");
  const maxPages = value("--max-pages") === null ? undefined : Number(value("--max-pages"));
  const match = value("--match") ?? undefined;
  const r = await readFlyLogs({ token: process.env.FLY_API_TOKEN, app: APP, secrets, ...(sinceMs !== undefined ? { sinceMs } : {}), ...(untilMs !== undefined ? { untilMs } : {}), ...(match ? { match } : {}), ...(maxPages !== undefined ? { maxPages } : {}) });
  for (const l of r.lines) console.log(scrub(printable(`${l.timestamp} ${l.region} ${l.instance} ${l.level} ${l.message}`)).slice(0, 460)); // scrubbed again after printable joins any split text
  console.log(scrub(printable(`pages ${r.pages}, requests ${r.requests}, lines ${r.lines.length}, stopped: ${r.stoppedBy}`)));
} catch (e) {
  code = 3;
  console.log("error", scrub(printable(e?.message ?? e)).slice(0, 200));
} finally {
  clearTimeout(timer);
}
process.exitCode = code;
