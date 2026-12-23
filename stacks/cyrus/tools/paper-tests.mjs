// Michael's two paper tests at Alpaca (his request of 2026-12-23, word for word: "The two paper tests at Alpaca (linked exits after a change; a sale
// larger than the holding is refused): write the script and review it under group 1, but don't run it. ... and I'll give a yes for each run.").
// When and how to run them: builds/c2-proposal-2026-12-23-paper-tests.md. The working parts and the safety rules are in paper-tests-core.mjs.
//
//   node <clone>/stacks/cyrus/tools/paper-tests.mjs --plan --test linked-exits        prints what it would do; reads and calls nothing
//   node <clone>/stacks/cyrus/tools/paper-tests.mjs --test <linked-exits|oversize-sell> --michael-yes "<where and when he wrote it, and its words>"
//        --date YYYY-MM-DD --dir <clone>/stacks/cyrus --reviewed <commit> --out <new file outside the repo> [--symbol BAC]
//        [--with-market-sell]   oversize-sell only: also a MARKET sell for 2, which would leave a short if Alpaca took it
// The yes must hold one exact sentence (yesSentence in the core): "Yes, run oversize-sell once on 2026-12-29." or, with --with-market-sell,
// "Yes, run oversize-sell once on 2026-12-29 and include the market sell for 2." One run of each test a day.
//
// Run it only from a clean clone of the reviewed commit, with the worker stopped (it refuses otherwise). It never stops or starts the worker.
// Exit codes: 0 done and flat, 2 refused, 3 not shown flat, a short, an error or an incomplete record. Ctrl-C ends the test and cleans up.
// Never prints a key. Paper only. Research input for a human decision, never an instruction to act.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, lstatSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { loadSettings } from "../src/config.ts";
import { parseArgs, PaperTestRunner, planLines } from "./paper-tests-core.mjs";
import { toolSelfCheck } from "./self-check.mjs";
import { requestUrl } from "./trail-trials-core.mjs";

const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local"; // the main checkout's, as the deploy checkers read it
const say = (m) => console.log(m);
process.stdout.on("error", () => undefined); // a closed window must not end the clean-up
const refuse = (m) => {
  say("refused: " + m);
  process.exit(2);
};
const o = parseArgs(process.argv.slice(2));
if (o.problem) refuse(o.problem);
if (o.plan) {
  for (const l of planLines(o.test, o.symbol, o.market)) say(l);
  process.exit(0);
}

// The record's place, then the checkout: all before the key file is read.
const dir = resolve(o.dir);
const out = resolve(o.out);
const linkOrFile = () => {
  try {
    lstatSync(out);
    return true;
  } catch {
    return false;
  }
};
if (linkOrFile()) refuse("--out already exists; give a new file");
let folder;
try {
  folder = realpathSync(dirname(out));
} catch {
  refuse("--out's folder does not exist");
}
const root = (spawnSync("git", ["-C", dir, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout || "").trim();
if (!root) refuse("--dir is not in a git checkout");
const outReal = join(folder, basename(out));
if (outReal.startsWith(realpathSync(root) + sep) || outReal.includes("/Projects/sib-tech/")) refuse("--out must be outside the repo");
if (existsSync(join(dir, ".env.local"))) refuse("the checkout holds a key file");
for (const name of ["paper-tests.mjs", "paper-tests-core.mjs", "trail-trials-core.mjs", "trail-trials-judge.mjs", "self-check.mjs"]) {
  const c = toolSelfCheck(new URL(`./${name}`, import.meta.url).href, dir, name);
  say(`with: ${name} blob ${c.blob.slice(0, 12)} (committed at HEAD: ${c.committed.slice(0, 12)})`);
  if (c.problems.length) refuse(c.problems.join("; "));
}
const head = (spawnSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).stdout || "").trim();
if (!head.startsWith(o.reviewed)) refuse(`the checkout is ${head.slice(0, 7)}, not ${o.reviewed}`);
const st = spawnSync("git", ["-C", dir, "status", "--porcelain"], { encoding: "utf8" });
if (st.status !== 0 || (st.stdout || "").trim() !== "") refuse("the checkout is not clean");

try {
  process.loadEnvFile(KEY_FILE);
} catch {
  refuse("the key file could not be read");
}
const secrets = Object.entries(process.env).filter(([k, v]) => /TOKEN|KEY|SECRET|URL|ID/.test(k) && v && v.trim().length >= 8).map(([, v]) => v.trim());
const scrub = (s) => secrets.reduce((t, k) => t.split(k).join("<redacted>"), String(s ?? ""));
let settings;
try {
  settings = loadSettings(process.env, { requireDatabase: false }); // refuses a key that is not a paper key
} catch (err) {
  refuse(scrub(err.message).slice(0, 200));
}
const flyToken = (process.env.FLY_API_TOKEN || "").trim();
if (!flyToken) refuse("no Fly token, so the worker cannot be shown stopped");

const H = { "APCA-API-KEY-ID": settings.alpaca.keyId, "APCA-API-SECRET-KEY": settings.alpaca.secretKey };
// One call, no retry, to Alpaca's paper host or its data host only (requestUrl checks the address against the fixed constant and throws otherwise).
const http = async ({ host, method, path, body, timeoutMs }) => {
  const r = await fetch(requestUrl(host, path), { method, headers: { ...H, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { message: text.slice(0, 200) };
  }
  return { status: r.status, json };
};
// The worker's machines and their states: the same one read-only question to Fly as tools/fly-releases.mjs. Null when not known.
const fly = async () => {
  const r = await fetch("https://api.fly.io/graphql", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${flyToken}` }, body: JSON.stringify({ query: 'query { app(name: "sib-tech-cyrus") { machines { nodes { state } } } }' }), redirect: "error", signal: AbortSignal.timeout(10_000) });
  const j = await r.json();
  return r.ok && !j.errors ? (j.data?.app?.machines?.nodes ?? null) : null;
};
try {
  writeFileSync(outReal, "", { flag: "wx" });
} catch {
  refuse("--out could not be made");
}
const runner = new PaperTestRunner({
  http,
  fly,
  clock: { now: () => Date.now(), sleep: (ms) => new Promise((res) => setTimeout(res, ms)) },
  nyDate: (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)),
  record: (row) => appendFileSync(outReal, scrub(JSON.stringify(row)) + "\n"),
  say: (m) => say(scrub(m)),
  scrub,
  date: o.date,
  test: o.test,
  symbol: o.symbol,
  yes: o.yes,
  market: o.market,
});
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => runner.stop(`the run was interrupted (${s})`));
const res = await runner.run();
say(`record: ${outReal}`);
process.exitCode = res.code;
