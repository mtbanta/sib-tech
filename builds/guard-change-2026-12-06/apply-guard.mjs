#!/usr/bin/env node
// apply-guard.mjs: copies the reviewed folder guard (pieces D and g) into .claude/hooks/ for Michael, checks it,
// and puts the old guard back by itself if any step fails. Michael runs it by hand in Terminal with one line:
//   node ~/Projects/sib-tech/builds/guard-change-2026-12-06/apply-guard.mjs
// See builds/guard-change-2026-12-06/INSTRUCTIONS.md. Paper trading only; research input for a human decision.
//
// In order:
//   1. checks it is the copy inside ~/Projects/sib-tech, that folder is the top of its git repository, the branch is
//      main and `git status --porcelain` prints nothing;
//   2. checks the live guard's sha256 is the old reviewed one and the new copy's is the new reviewed one;
//   3. backs up the live guard to ~/folder-guard-backup-2026-12-10.mjs (never overwriting an existing file) and
//      checks the backup's sha256;
//   4. copies the new guard in and checks its sha256;
//   5. runs the three guard tests, each with a time limit, and checks each one's totals;
//   6. prints PASS; or, if anything in 4 or 5 failed, copies the backup back, checks the old sha256 again and prints
//      ROLLED BACK with the reason. A failure in 1 to 3 changes nothing in the project and prints NOT APPLIED.
//   7. after the tests pass, stages the guard file only (git add, Michael's decision of 2026-12-09, evening: "Script
//      stages it") and checks git status shows exactly that file staged; then prints "PASS (the new guard is staged;
//      CC commits and pushes it)". If staging fails or shows anything else, the guard is not rolled back (its tests
//      passed) and it prints "PASS, but the guard file could not be staged: <reason>".
// It never commits, never pushes, never changes git settings or hooks, and never reads or prints a key file.
//
// Test-only overrides: only when APPLY_GUARD_TEST is exactly "1", the variables APPLY_GUARD_TEST_REPO,
// APPLY_GUARD_TEST_HOME, APPLY_GUARD_TEST_LIVE_SHA256, APPLY_GUARD_TEST_NEW_SHA256 and APPLY_GUARD_TEST_COUNTS (three
// numbers, comma separated) replace the values below. In that mode the repository and the backup folder must both be
// under /private/tmp/claude-501/, and neither may be the real project or the real home folder; otherwise it stops.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, constants, existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXPECTED_LIVE_SHA256 = "865517ad513b139dc82de31b91e2230ef897a9e6793fd271637d35561fc17a80";
const EXPECTED_NEW_SHA256 = "6fd96041af816a07d87e95cb0578a7f7420a68e8015beb615aac9c7408b41ce8";
const BACKUP_NAME = "folder-guard-backup-2026-12-10.mjs";
// Expected test totals: the proposed test against the proposed copy, the same test against the live guard after the
// copy, and the project's own guard test.
const EXPECTED_COUNTS = [89, 89, 33];
const TEST_TIME_LIMIT_MS = 600_000;
const GUARD_REL = ".claude/hooks/folder-guard.mjs";
const NEW_REL = "builds/guard-change-2026-12-06/folder-guard.mjs";
const SELF_REL = "builds/guard-change-2026-12-06/apply-guard.mjs";
const PROPOSED_TEST_REL = "builds/guard-change-2026-12-06/folder-guard-proposed.test.ts";
const PROJECT_TEST_REL = "stacks/cyrus/test/folder-guard.test.ts";
const FALLBACK_COMMIT = "7182b5b";

const REAL_HOME = homedir();
const REAL_REPO = join(REAL_HOME, "Projects", "sib-tech");
const TEST_MODE = process.env.APPLY_GUARD_TEST === "1";

let REPO = REAL_REPO;
let HOME_DIR = REAL_HOME;
let LIVE_SHA = EXPECTED_LIVE_SHA256;
let NEW_SHA = EXPECTED_NEW_SHA256;
let COUNTS = EXPECTED_COUNTS;

class Stop extends Error {}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
}

function git(args) {
  const r = spawnSync("git", ["-C", REPO, ...args], { encoding: "utf8", timeout: 60_000, env: childEnv() });
  if (r.error || r.status !== 0) throw new Stop(`git ${args.join(" ")} failed${r.stderr ? ": " + r.stderr.trim() : ""}`);
  return r.stdout;
}

// An explicit, small environment for every child: never NODE_OPTIONS, NODE_TEST_CONTEXT, NODE_COMPILE_CACHE or any
// GIT_ setting from the caller.
function childEnv(extra = {}) {
  const env = {};
  for (const k of ["PATH", "HOME", "LANG", "LC_ALL", "TERM", "USER", "LOGNAME", "SHELL", "TMPDIR"]) {
    if (typeof process.env[k] === "string") env[k] = process.env[k];
  }
  return { ...env, ...extra };
}

function setUpOverrides() {
  if (!TEST_MODE) return;
  const repo = process.env.APPLY_GUARD_TEST_REPO;
  const home = process.env.APPLY_GUARD_TEST_HOME;
  if (typeof repo !== "string" || typeof home !== "string") throw new Stop("test mode needs APPLY_GUARD_TEST_REPO and APPLY_GUARD_TEST_HOME");
  const r = real(repo);
  const h = real(home);
  if (r === null || h === null) throw new Stop("test mode: the test repository or home folder does not exist");
  for (const p of [r, h]) {
    if (!p.startsWith("/private/tmp/claude-501/")) throw new Stop(`test mode: ${p} is not under /private/tmp/claude-501/`);
    if (p === real(REAL_REPO) || p === real(REAL_HOME)) throw new Stop("test mode: refuses the real project or home folder");
  }
  REPO = r;
  HOME_DIR = h;
  const ls = process.env.APPLY_GUARD_TEST_LIVE_SHA256;
  const ns = process.env.APPLY_GUARD_TEST_NEW_SHA256;
  if (typeof ls === "string" && /^[0-9a-f]{64}$/.test(ls)) LIVE_SHA = ls;
  if (typeof ns === "string" && /^[0-9a-f]{64}$/.test(ns)) NEW_SHA = ns;
  const c = process.env.APPLY_GUARD_TEST_COUNTS;
  if (typeof c === "string" && /^\d+,\d+,\d+$/.test(c)) COUNTS = c.split(",").map(Number);
}

// Runs one test file with a time limit and checks its totals.
function runTest(label, rel, expected, extraEnv) {
  const r = spawnSync(process.execPath, ["--test", "--test-reporter=spec", rel], {
    cwd: REPO,
    encoding: "utf8",
    timeout: TEST_TIME_LIMIT_MS,
    killSignal: "SIGKILL",
    maxBuffer: 64 * 1024 * 1024,
    env: childEnv(extraEnv),
  });
  const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  const num = (name) => {
    const m = new RegExp(`^\\S*\\s*${name} (\\d+)\\s*$`, "m").exec(out.replace(/ℹ/g, ""));
    return m ? Number(m[1]) : null;
  };
  const tests = num("tests");
  const pass = num("pass");
  const fail = num("fail");
  const line = `${label}: tests ${tests ?? "?"}, pass ${pass ?? "?"}, fail ${fail ?? "?"} (expected ${expected}, ${expected}, 0)`;
  console.log(line);
  if (r.error && r.error.code === "ETIMEDOUT") throw new Stop(`${label} ran past its time limit of ${TEST_TIME_LIMIT_MS / 1000} s`);
  if (r.error) throw new Stop(`${label} could not run: ${r.error.message}`);
  if (tests !== expected || pass !== expected || fail !== 0 || r.status !== 0) {
    const i = out.indexOf("failing tests:");
    if (i >= 0) console.log(out.slice(i, i + 3000));
    throw new Stop(`${label} did not give the expected totals`);
  }
}

function main() {
  let interrupted = false;
  // Control-C while a test runs stops that test (it gets the signal too); the rollback below still runs.
  process.on("SIGINT", () => {
    interrupted = true;
  });

  // Steps 1 to 3: nothing in the project changes here.
  let live;
  let fresh;
  let backup;
  try {
    setUpOverrides();
    const self = real(fileURLToPath(import.meta.url));
    if (self !== real(join(REPO, SELF_REL))) throw new Stop(`run the copy inside ${REPO} (this is ${self})`);
    const top = git(["rev-parse", "--show-toplevel"]).trim();
    if (real(top) !== real(REPO)) throw new Stop(`${REPO} is not the top of its git repository`);
    const branch = git(["symbolic-ref", "--short", "HEAD"]).trim();
    if (branch !== "main") throw new Stop(`the branch is ${branch}, not main`);
    const status = git(["status", "--porcelain"]);
    if (status.trim() !== "") throw new Stop(`git status is not clean:\n${status.trimEnd()}`);
    console.log("git: branch main, nothing to commit");

    live = join(REPO, GUARD_REL);
    fresh = join(REPO, NEW_REL);
    const liveSha = sha256(live);
    if (liveSha !== LIVE_SHA) throw new Stop(`the live guard's sha256 is ${liveSha}, not ${LIVE_SHA}`);
    const newSha = sha256(fresh);
    if (newSha !== NEW_SHA) throw new Stop(`the new guard's sha256 is ${newSha}, not ${NEW_SHA}`);
    console.log(`live guard ${liveSha} (as expected)`);
    console.log(`new guard  ${newSha} (as expected)`);

    backup = join(HOME_DIR, BACKUP_NAME);
    if (existsSync(backup)) throw new Stop(`the backup file ${backup} already exists; it is never overwritten`);
    copyFileSync(live, backup, constants.COPYFILE_EXCL);
    const backupSha = sha256(backup);
    if (backupSha !== LIVE_SHA) throw new Stop(`the backup's sha256 is ${backupSha}, not ${LIVE_SHA} (the live guard was not changed)`);
    console.log(`backup ${backup} ${backupSha} (as expected)`);
    if (interrupted) throw new Stop("stopped by Control-C before the copy");
  } catch (e) {
    const why = e instanceof Stop ? e.message : `unexpected error: ${e && e.message ? e.message : e}`;
    console.log("");
    console.log(`NOT APPLIED (nothing in the project was changed): ${why}`);
    process.exitCode = 1;
    return;
  }

  // Steps 4 and 5: from here on, any failure puts the old guard back.
  try {
    copyFileSync(fresh, live);
    const nowSha = sha256(live);
    if (nowSha !== NEW_SHA) throw new Stop(`after the copy the live guard's sha256 is ${nowSha}, not ${NEW_SHA}`);
    console.log(`copied the new guard in: ${nowSha} (as expected)`);
    runTest("test 1 of 3, the proposed test on the proposed copy", PROPOSED_TEST_REL, COUNTS[0], {});
    if (interrupted) throw new Stop("stopped by Control-C");
    runTest("test 2 of 3, the proposed test on the live guard", PROPOSED_TEST_REL, COUNTS[1], { FOLDER_GUARD: "live" });
    if (interrupted) throw new Stop("stopped by Control-C");
    runTest("test 3 of 3, the project's own guard test", PROJECT_TEST_REL, COUNTS[2], {});
    if (interrupted) throw new Stop("stopped by Control-C");
    if (sha256(live) !== NEW_SHA) throw new Stop("the live guard changed while the tests ran");
  } catch (e) {
    const why = e instanceof Stop ? e.message : `unexpected error: ${e && e.message ? e.message : e}`;
    rollBack(live, backup, why);
    return;
  }

  // Step 7 (Michael's decision of 2026-12-09, evening: "Script stages it"): stage the guard file only. The guard's
  // tests passed, so a staging problem never rolls the guard back; it is reported for CC instead.
  let stageProblem = "";
  try {
    git(["add", "--", GUARD_REL]);
    const lines = git(["status", "--porcelain"])
      .split("\n")
      .filter((l) => l !== "");
    if (lines.length !== 1 || lines[0] !== `M  ${GUARD_REL}`) {
      stageProblem = `git status does not show exactly the guard file staged:\n${lines.join("\n") || "(nothing)"}`;
    }
  } catch (e) {
    stageProblem = e && e.message ? e.message : String(e);
  }
  console.log("");
  console.log("The new guard (pieces D and g) is in place and all three tests passed.");
  console.log(`The old guard is saved at ${backup}. Nothing was committed or pushed.`);
  if (stageProblem === "") {
    console.log("PASS (the new guard is staged; CC commits and pushes it)");
  } else {
    console.log(`PASS, but the guard file could not be staged: ${stageProblem}`);
    console.log("Tell CC what this printed. The new guard stays in place.");
  }
}

function rollBack(live, backup, why) {
  try {
    copyFileSync(backup, live);
    const back = sha256(live);
    if (back !== LIVE_SHA) throw new Error(`after the restore the live guard's sha256 is ${back}, not ${LIVE_SHA}`);
    console.log("");
    console.log(`ROLLED BACK: ${why}`);
    console.log(`The old guard is back (sha256 ${back}). Nothing was committed. Tell CC what this printed.`);
    process.exitCode = 1;
  } catch (e) {
    console.log("");
    console.log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
    console.log(`THE RESTORE FAILED. The step that failed first: ${why}`);
    console.log(`The restore's own error: ${e && e.message ? e.message : e}`);
    console.log("The live guard may be the new one or broken. Type these two lines in Terminal to put the old one back:");
    console.log(`  cp ${backup} ${live}`);
    console.log(`  shasum -a 256 ${live}`);
    console.log(`The second line must show ${LIVE_SHA}. If the backup is missing, type instead:`);
    console.log(`  git -C ${REPO} checkout ${FALLBACK_COMMIT} -- ${GUARD_REL}`);
    console.log("Then tell CC.");
    console.log("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
    process.exitCode = 2;
  }
}

main();
