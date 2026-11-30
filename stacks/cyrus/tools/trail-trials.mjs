// The trailing stop's paper trials (Michael's answers of 2026-11-30: "I will send stop once the 10:30 close-out is flat. Run it for 15
// minutes. Include the stop-only (OTO) raise test, repeated at least 3 times, not once."; proposal builds/c2-proposal-2026-11-30-trailing-stop.md,
// sections 6, 9 and 10). One or 3 shares, PAPER only. The working parts are in trail-trials-core.mjs; this file checks, reads the key file, and runs.
//
// THE TRIALS, in priority order
//   K1 (key) bracket: raise the stop twice, the second to just under the price so it triggers; the raised stop sells; Alpaca cancels the take-profit.
//   K2 (key) bracket: raise once (1 percent under the price), then a close-out move: the take-profit to the bid less 1 cent; it fills; Alpaca cancels the raised stop.
//   K3 as K2, the move sent straight after the raise's answer.
//   K4 (key) 3 shares: raise, then the take-profit to the ask (then the bid); after a first PARTIAL fill, what Alpaca does with the raised stop.
//   K5 (inside K1 and K2) the client id asked for on a replaced stop is kept, and the order is found by it.
//   K6 bracket with its take-profit 20 percent above: accepted; raise; move; it fills; the raised stop is cancelled.
//   K7 a cancel of the same stop sent 25, 0 or 50 ms after a raise, which is not waited for: which wins.
//   K8 a stop-only (OTO) entry, 3 runs: is a raise by replace accepted; in at least one, a second raise to just under the price so it sells.
//   K9 exit pair (OCO): raise its stop leg, then move its limit to the bid less 1 cent.
//
// PASS, FAIL, NOT SETTLED (written before the run; judged by `judgeRow` and `overall` in trail-trials-core.mjs from the recorded rows).
// Each run is a list of checks; each check is true, false, or not seen. Any false: the run is FAIL. All true: PASS. Anything else (a price that
// never came, an entry that did not fill, a time limit, a 429, an unclear answer): NOT SETTLED, which is never read as a pass.
//   Refused means Alpaca answered 4xx other than 408 and 429. "By Alpaca" means before this tool had sent any cancel in that trial.
//   K1 run: the first raise is accepted; each raise's answer is a new order whose `replaces` is the old id, and the old order reads `replaced`
//      (a `replaced_by`, when shown, is the new id); the first raised stop is seen in force (held, new, accepted or filled) under its new id; a second
//      raise is accepted; the last raised stop FILLS in full; the take-profit reads `canceled`, by Alpaca; no open order on the symbol and 0 held,
//      with no sale by the clean-up. Fail: the first raise refused, a second raise
//      refused 0.2 percent or more under the price (one refused closer than that can be the price itself: the tool tries once more, 0.3 percent under a fresh
//      price, and records Alpaca's answer), the ids not linked, the raised stop ending
//      rejected, expired or cancelled with the shares still held and no cancel of ours, the take-profit not cancelled, or anything left. K1 step: PASS needs 2 passing runs on 2
//      different symbols and no failed run.
//   K2 run: the raise is accepted, linked and in force as above; the first move is accepted; a moved take-profit FILLS in full (within 5 s, or after one
//      second move at a fresh price); the raised stop reads `canceled`, by Alpaca; nothing open and 0 held. Price never there: not settled. K2 step: 2 passing runs on 2 symbols, none failed.
//      The fill time is recorded (the stack waits 2 s), and is not part of the verdict.
//   K4 run: the raise is accepted and in force; a PARTIAL fill of the take-profit is seen (a poll, or Alpaca's fill records); the raised stop is
//      cancelled by Alpaca before the take-profit's last fill, or while a read shows the take-profit still partly filled. Fail: a raised stop still live 5 s after the first part, or
//      filled, rejected or expired. No partial fill, or a whole fill: NOT SETTLED. K4 step: 1 passing run, none failed.
//   K3, K9: as K2 (K3 without the "in force" reads; K9 with the pair accepted first). K6: as K2, and the entry is accepted (a 400 or 422 refusal of it is a fail).
//   K5: kept and found, in at least 2 runs, none otherwise.
//   K7 run: the cancel accepted and no stop live 2 s later, or the cancel refused and exactly one stop live. Anything else is a fail. The winner is recorded.
//   K8 run: the entry accepted; the raise accepted, linked, and in force. K8 step: 3 passing runs, none failed. "K8 trigger" apart: a raised stop-only stop sold, nothing left (a second raise refused: as K1).
//   Clean-ups: every trial flat, no surprise.
//   KEY STEPS: PASS only when K1, K2, K4 and the clean-ups are all PASS. Michael: the trail is deployed only if the key steps pass.
// What the order reads show of the stop right after each raise (by id, the open list, the all list; with a reading taken just before the raise to compare)
// is recorded and summed up, and is never part of a verdict.
//
// THE 15 MINUTES. From the first buy; --max-minutes 1 to 15. Whole-trial limits, the guards and 15 s of clean-up included: K1 85 s, K2 60, K3 60, K4 75, the others 60.
// The plan is K1 K1 K2 K2 K3 K4 K6 K7 K8 K8 K8 K9, 785 s if every trial takes its whole limit. Reserved: one K1, one K2, one K4 and three K8 (400 s).
// The request cap is what paces the run (a trial needs about 18 to 42 requests): the wait for a trial's room comes before its guards and its buy, while flat.
// Any other trial starts only if its own limit plus every reserved trial not run yet fits the time left. What is left goes to repeats of what is
// not settled (K1, K2, K8, K4, then K7; at most 10). A trial's steps stop at its limit or at the 15 minutes; its clean-up always runs.
//
// GUARDS, all checked before the start and again before every trial: --date is today in New York; before 11:13 AM Central; today's record says the mid-day close-out finished
// flat; the stop flag is on with exactly "owner command (stop)" or "owner command (flatten)"; Alpaca's clock open; no position and no open order (a lagging
// list is given 4 looks); symbols the stack entered today at 10 to 500 dollars (--symbols: 1 to 6 of those). Alpaca's paper host only. At most 60 trading requests in any 60 s
// (a trial's own steps stop at 48, so the clean-up has 12); remaining under 100 or a 429 ends the run after the clean-up. An order, a replace and a sale are sent once, never again (one exception: a
// trigger raise refused near the price, K1 and K8, is followed by at most one replace of that order at a different price); a
// cancel of one order at most twice, at least 4 s apart. Every wait is bounded with growing gaps. A clean-up has at most 4 rounds and 3 sales; a later sale goes only when Alpaca shows the
// earlier one final, refused or unknown to it (3 reads). It cancels only this trial's orders, and sells the least of its own shares, the shares held and
// the shares free. Not flat, or shares that are not this trial's: the run stops and says so. Client ids: ptest-<date>-..., and cyrus-t-<date>-<symbol>-... on raised stops.
//
// Run from the clean checkout of the reviewed commit (a fresh clone with no node_modules link: a link shows as an untracked file and is refused):
//   node <clean clone>/stacks/cyrus/tools/trail-trials.mjs --dir <clean clone>/stacks/cyrus --reviewed <commit> --date 2026-12-01
//        --out <file outside the repo> [--symbols A,B,C] [--max-minutes 15] [--check-only]
//   node ... trail-trials.mjs --criteria --out <file>     judges a record file again; no key file, no network.
// Exit codes: 0 done, 2 refused, 3 not flat or a surprise. Ctrl-C ends the trial, cleans up and stops. Never prints a key.
// Paper only. Research input for a human decision, never an instruction to act.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, sep } from "node:path";
import { toolSelfCheck } from "./self-check.mjs";
import { criteriaLines, MAX_RUN_MS, requestUrl, TrailRunner } from "./trail-trials-core.mjs";
import { loadSettings } from "../src/config.ts";

const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local";

const args = process.argv.slice(2);
const value = (n) => {
  const i = args.indexOf(n);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : null;
};
const say = (m) => console.log(m);
const refuse = (m) => {
  say("refused: " + m);
  process.exit(2);
};
const out = value("--out") ? resolve(value("--out")) : null;
if (args.includes("--criteria")) {
  if (!out || !existsSync(out)) refuse("--criteria needs --out <an existing record file>");
  const rows = readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  for (const line of criteriaLines(rows)) say(line);
  process.exit(0);
}
const dir = value("--dir") ? resolve(value("--dir")) : null;
const reviewed = value("--reviewed");
const date = value("--date");
if (!dir || !reviewed || reviewed.length < 7 || !date || !/^\d{4}-\d\d-\d\d$/.test(date) || !out) refuse("--dir, --reviewed <commit>, --date YYYY-MM-DD and --out <file> are required");
const maxArg = args.includes("--max-minutes") ? Number(value("--max-minutes")) : MAX_RUN_MS / 60_000;
if (!(maxArg >= 1 && maxArg <= MAX_RUN_MS / 60_000)) refuse("--max-minutes must be 1 to 15");
const chosen = args.includes("--symbols") ? [...new Set((value("--symbols") ?? "").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean))] : null;
if (chosen !== null && (chosen.length < 1 || chosen.length > 6 || chosen.some((x) => !/^[A-Z]{1,5}$/.test(x)))) refuse("--symbols takes 1 to 6 symbols, comma separated");
if (existsSync(`${dir}/.env.local`)) refuse("the checkout holds a key file");
const root = (spawnSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout || "").trim();
if (!root) refuse("--dir is not in a git checkout");
if (out.startsWith(root + sep) || out.startsWith(realpathSync(dir) + sep) || out.startsWith(dir + sep) || out.includes("/Projects/sib-tech/")) refuse("--out must be outside the repo");
const self = toolSelfCheck(import.meta.url, dir, "trail-trials.mjs");
say(`tool: trail-trials.mjs blob ${self.blob.slice(0, 12)} (committed at HEAD: ${self.committed.slice(0, 12)})`);
if (self.problems.length) refuse(self.problems.join("; "));
// The core is imported from beside this file, so it is the checkout's too; its committed copy is checked and printed the same way.
const core = toolSelfCheck(new URL("./trail-trials-core.mjs", import.meta.url).href, dir, "trail-trials-core.mjs");
say(`core: trail-trials-core.mjs blob ${core.blob.slice(0, 12)} (committed at HEAD: ${core.committed.slice(0, 12)})`);
if (core.problems.length) refuse(core.problems.join("; "));
const head = (spawnSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout || "").trim();
const st = spawnSync("git", ["-C", dir, "status", "--porcelain"], { encoding: "utf8" });
if (!head.startsWith(reviewed)) refuse(`checkout is ${head.slice(0, 7)}, not ${reviewed}`);
if (st.status !== 0 || (st.stdout || "").trim() !== "") refuse("checkout not clean");

process.loadEnvFile(KEY_FILE);
const secrets = Object.entries(process.env).filter(([k, v]) => /TOKEN|KEY|SECRET|URL|ID/.test(k) && v && v.length >= 8).map(([, v]) => v.trim());
const scrub = (s) => secrets.reduce((t, k) => t.split(k).join("<redacted>"), String(s ?? ""));
let settings;
try {
  settings = loadSettings(process.env, { requireDatabase: false }); // refuses a key that is not a paper key
} catch (err) {
  refuse(scrub(err.message).slice(0, 200));
}
const H = { "APCA-API-KEY-ID": settings.alpaca.keyId, "APCA-API-SECRET-KEY": settings.alpaca.secretKey };
// One HTTP call, no retry, to Alpaca's paper host or its data host only (requestUrl refuses anything else).
const http = async ({ host, method, path, body, timeoutMs }) => {
  const r = await fetch(requestUrl(host, path), { method, headers: { ...H, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { text: text.slice(0, 200) };
  }
  const rem = r.headers.get("x-ratelimit-remaining");
  return { status: r.status, json, remaining: rem === null ? null : Number(rem) };
};
const pg = createRequire("/Users/mtbanta/Projects/sib-tech/stacks/cyrus/package.json")("pg");
async function readDb() {
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 5_000, query_timeout: 5_000 });
  await db.connect();
  try {
    await db.query("begin transaction read only");
    const day = (await db.query("select is_trading_day, phases from trading_days where trade_date = $1", [date])).rows[0] ?? null;
    const stop = (await db.query("select value from control where key = 'stop_flag'")).rows[0]?.value ?? null;
    // Entered: the entry filled.
    const traded = (await db.query("select symbol, count(*)::int as n, max(reference_price)::float as px from orders where trade_date = $1 and (status = 'filled' or filled_qty > 0) group by symbol order by n desc limit 40", [date])).rows;
    await db.query("rollback");
    return { day, stop, traded };
  } finally {
    await db.end().catch(() => undefined);
  }
}
const facts = {
  nyDate: (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)),
  central: (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return { hour: Number(p.hour), minute: Number(p.minute) };
  },
};
const runner = new TrailRunner({
  http,
  clock: { now: () => Date.now(), sleep: (n) => new Promise((r) => setTimeout(r, n)) },
  readDb,
  facts,
  record: (row) => appendFileSync(out, scrub(JSON.stringify({ at: new Date().toISOString(), checkout: head.slice(0, 7), ...row })) + "\n"),
  say: (m) => say(scrub(m)),
  scrub,
  date,
  maxMs: maxArg * 60_000,
  chosen,
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => runner.stop(`interrupted (${sig})`));
try {
  const r = await runner.run({ checkOnly: args.includes("--check-only") });
  if (r.refused) refuse(r.refused.join("; "));
  say(`done; records in ${out}`);
  process.exit(r.notFlat || r.surprise ? 3 : 0);
} catch (err) {
  say(`stopped by an error: ${scrub(err?.message ?? "").slice(0, 200)}`);
  process.exit(3);
}
