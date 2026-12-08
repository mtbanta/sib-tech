// Copied from builds/build-c2-log-archive-4.md (the reviewed phase-wait.mjs), with kind midday2 added on 2026-12-08.
// Bounded wait for a day phase of stack C (read only). Usage:
//   node phase-wait.mjs <name> <tradeDate> <kind: midday|midday2|summary> <firstLookIso> <firstGapMs> <maxGapMs> <giveUpIso> <hardExitIso>
// It sleeps until the first look, then reads trading_days.phases for the date in a read-only transaction,
// waiting firstGap, growing by half each time, to at most maxGap. It ends by itself: success (exit 0,
// writes <name>.result), gives up at giveUp (exit 3), or a hard exit timer (exit 4). It never prints a key.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";

const [name, tradeDate, kind, firstIso, firstGapS, maxGapS, giveUpIso, hardIso] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const repo = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus";
const require = createRequire(path.join(repo, "package.json"));
const pg = require("pg");
process.loadEnvFile(path.join(repo, ".env.local"));
const url = process.env.SUPABASE_DB_URL;
const first = Date.parse(firstIso), giveUp = Date.parse(giveUpIso), hard = Date.parse(hardIso);
const resultFile = path.join(here, `${name}.result`);
const log = (s) => console.log(`${new Date().toISOString()} ${name}: ${s}`);

setTimeout(() => { log("hard exit"); writeFileSync(resultFile, `hard-exit ${new Date().toISOString()}\n`); process.exit(4); }, Math.max(0, hard - Date.now()));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function look() {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000, statement_timeout: 10_000, query_timeout: 15_000 });
  try {
    await client.connect();
    await client.query("begin read only");
    const r = await client.query("select phases from trading_days where trade_date = $1", [tradeDate]);
    await client.query("rollback");
    const phases = r.rows[0]?.phases ?? {};
    if (kind === "midday") return Boolean(phases.midday) && phases.middayFlat === "yes" ? `midday ${phases.midday} middayFlat yes` : null;
    if (kind === "midday2") return Boolean(phases.midday2) && phases.midday2Flat === "yes" ? `midday2 ${phases.midday2} midday2Flat yes` : phases.midday2Skipped ? `midday2Skipped ${phases.midday2Skipped}` : null;
    if (kind === "summary") return phases.summary ? `summary ${phases.summary}` : null;
    throw new Error("unknown kind");
  } finally {
    await client.end().catch(() => {});
  }
}

log(`started; first look ${firstIso}; gives up ${giveUpIso}; hard exit ${hardIso}`);
if (first > Date.now()) await sleep(first - Date.now());
let gap = Number(firstGapS) * 1000;
const maxGap = Number(maxGapS) * 1000;
let looks = 0;
while (Date.now() < giveUp) {
  looks++;
  try {
    const hit = await look();
    if (hit) { log(`FIRED after ${looks} looks: ${hit}`); writeFileSync(resultFile, `fired ${new Date().toISOString()} ${hit}\n`); process.exit(0); }
  } catch (e) {
    log(`look ${looks} failed: ${String(e?.message ?? e).replace(/postgres(ql)?:\/\/\S+/g, "[address hidden]").slice(0, 160)}`);
  }
  const wait = Math.min(gap, Math.max(0, giveUp - Date.now()));
  if (wait <= 0) break;
  await sleep(wait);
  gap = Math.min(Math.round(gap * 1.5), maxGap);
}
log(`gave up after ${looks} looks`);
writeFileSync(resultFile, `gave-up ${new Date().toISOString()} looks ${looks}\n`);
process.exit(3);
