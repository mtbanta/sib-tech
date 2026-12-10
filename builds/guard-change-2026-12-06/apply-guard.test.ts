// Piece g (2026-12-09): the test of apply-guard.mjs, the one-line script Michael runs to copy in the new guard.
// It never touches the real project or the real home folder. Each case builds its own small git repository and its
// own stand-in home folder under APPLY_GUARD_TEST_SCRATCH (a builder's or reviewer's scratch folder under
// /private/tmp/claude-501/), copies in only the files the script needs, and runs the repository's copy of the script
// in its test mode. Run it from the project folder with:
//   APPLY_GUARD_TEST_SCRATCH=<scratch folder> node --test builds/guard-change-2026-12-06/apply-guard.test.ts
// Without that variable, or with one outside /private/tmp/claude-501/, every case fails before running anything.
// The old guard placed in each repository is taken from commit 7182b5b (the instructions' git fallback), so the test
// still works after Michael has copied the new guard in. It sets no git setting and no hooks path: commits in the
// temporary repository name their author through the environment.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_REPO = join(HERE, "..", "..");
const OLD_SHA = "865517ad513b139dc82de31b91e2230ef897a9e6793fd271637d35561fc17a80";
const GUARD_REL = ".claude/hooks/folder-guard.mjs";
const BACKUP_NAME = "folder-guard-backup-2026-12-10.mjs";
const REAL_PROJECT = "/Users/mtbanta/Projects/sib-tech";

const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

// The scratch root: checked before anything is created or run.
function scratchRoot(): string {
  const s = process.env.APPLY_GUARD_TEST_SCRATCH;
  assert.ok(typeof s === "string" && s.startsWith("/"), "APPLY_GUARD_TEST_SCRATCH must name a scratch folder");
  const r = realpathSync(s);
  assert.ok(r.startsWith("/private/tmp/claude-501/"), `the scratch folder must be under /private/tmp/claude-501/: ${r}`);
  assert.ok(!r.startsWith(REAL_PROJECT + "/") && r !== REAL_PROJECT, "the scratch folder must not be inside the project");
  return r;
}

let base: string | null = null;
function baseDir(): string {
  if (base === null) base = mkdtempSync(join(scratchRoot(), "apply-guard-test-"));
  return base;
}
after(() => {
  if (base !== null && base.startsWith("/private/tmp/claude-501/")) rmSync(base, { recursive: true, force: true });
});

function sh(cwd: string, cmd: string, args: string[]): string {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    timeout: 60_000,
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: process.env.HOME ?? "",
      GIT_AUTHOR_NAME: "apply-guard test",
      GIT_AUTHOR_EMAIL: "test@invalid",
      GIT_COMMITTER_NAME: "apply-guard test",
      GIT_COMMITTER_EMAIL: "test@invalid",
    },
  });
  assert.equal(r.status, 0, `${cmd} ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

const OLD_GUARD = (() => {
  const r = spawnSync("git", ["-C", SRC_REPO, "show", `7182b5b:${GUARD_REL}`], { encoding: "buffer", timeout: 60_000 });
  assert.equal(r.status, 0, "git show 7182b5b: the old guard");
  return r.stdout as Buffer;
})();

type Fixture = { repo: string; home: string; live: string };
let count = 0;

// A fresh repository holding the old guard, settings.json, the three test files, the new guard and the script, all
// committed on main, plus an empty stand-in home folder.
function fixture(): Fixture {
  const dir = join(baseDir(), `case-${++count}`);
  const repo = join(dir, "repo");
  const home = join(dir, "home");
  assert.ok(repo.startsWith(scratchRoot() + "/") && home.startsWith(scratchRoot() + "/"));
  mkdirSync(home, { recursive: true });
  for (const d of [".claude/hooks", "builds/guard-change-2026-12-06", "stacks/cyrus/test"]) mkdirSync(join(repo, d), { recursive: true });
  writeFileSync(join(repo, GUARD_REL), OLD_GUARD);
  copyFileSync(join(SRC_REPO, ".claude/settings.json"), join(repo, ".claude/settings.json"));
  copyFileSync(join(SRC_REPO, "stacks/cyrus/test/folder-guard.test.ts"), join(repo, "stacks/cyrus/test/folder-guard.test.ts"));
  for (const f of ["folder-guard.mjs", "folder-guard-proposed.test.ts", "apply-guard.mjs"]) {
    copyFileSync(join(HERE, f), join(repo, "builds/guard-change-2026-12-06", f));
  }
  sh(repo, "git", ["init", "-q", "-b", "main"]);
  sh(repo, "git", ["add", "-A"]);
  sh(repo, "git", ["commit", "-q", "-m", "fixture"]);
  assert.equal(sh(repo, "git", ["status", "--porcelain"]), "");
  assert.equal(sha(readFileSync(join(repo, GUARD_REL))), OLD_SHA);
  return { repo: realpathSync(repo), home: realpathSync(home), live: join(realpathSync(repo), GUARD_REL) };
}

function apply(fx: Fixture, extra: Record<string, string> = {}): { code: number | null; out: string } {
  assert.ok(fx.repo.startsWith(scratchRoot() + "/") && fx.home.startsWith(scratchRoot() + "/"), "target under the scratch folder");
  const r = spawnSync(process.execPath, [join(fx.repo, "builds/guard-change-2026-12-06/apply-guard.mjs")], {
    encoding: "utf8",
    timeout: 900_000,
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: process.env.HOME ?? "",
      APPLY_GUARD_TEST: "1",
      APPLY_GUARD_TEST_REPO: fx.repo,
      APPLY_GUARD_TEST_HOME: fx.home,
      ...extra,
    },
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

// Nothing changed: the old guard in place, no backup made, git clean.
function assertUntouched(fx: Fixture, r: { code: number | null; out: string }, why: RegExp): void {
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /NOT APPLIED \(nothing in the project was changed\)/, r.out);
  assert.match(r.out, why, r.out);
  assert.doesNotMatch(r.out, /PASS|ROLLED BACK/);
  assert.ok(readFileSync(fx.live).equals(OLD_GUARD), "the live guard is unchanged");
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]).replace(/^\?\? untracked\.txt\n$/, ""), "");
}

test("apply-guard: the PASS path copies the new guard in, stages only it, keeps a backup, and commits nothing", () => {
  const fx = fixture();
  const head = sh(fx.repo, "git", ["rev-parse", "HEAD"]);
  const r = apply(fx);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\nPASS \(the new guard is staged; CC commits and pushes it\)\n/);
  assert.doesNotMatch(r.out, /could not be staged|ROLLED BACK|NOT APPLIED/, r.out);
  assert.match(r.out, /test 1 of 3, the proposed test on the proposed copy: tests (\d+), pass \1, fail 0/);
  assert.match(r.out, /test 2 of 3, the proposed test on the live guard: tests (\d+), pass \1, fail 0/);
  assert.match(r.out, /test 3 of 3, the project's own guard test: tests 33, pass 33, fail 0/);
  assert.ok(readFileSync(fx.live).equals(readFileSync(join(HERE, "folder-guard.mjs"))), "the live guard is the new copy");
  assert.ok(readFileSync(join(fx.home, BACKUP_NAME)).equals(OLD_GUARD), "the backup is the old guard");
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]), `M  ${GUARD_REL}\n`, "exactly the guard file, staged");
  assert.equal(sh(fx.repo, "git", ["rev-parse", "HEAD"]), head, "HEAD unchanged: no commit made");
  assert.equal(sh(fx.repo, "git", ["rev-list", "--count", "HEAD"]).trim(), "1", "no commit made");
});

test("apply-guard: when staging fails after the tests pass, the new guard stays and it says so", () => {
  const fx = fixture();
  const head = sh(fx.repo, "git", ["rev-parse", "HEAD"]);
  // A lock file left in the temporary repository makes git add fail (git status still works).
  writeFileSync(join(fx.repo, ".git", "index.lock"), "");
  const r = apply(fx);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\nPASS, but the guard file could not be staged: git add -- \.claude\/hooks\/folder-guard\.mjs failed/);
  assert.match(r.out, /Tell CC what this printed\. The new guard stays in place\./);
  assert.doesNotMatch(r.out, /\nPASS \(the new guard is staged|ROLLED BACK|NOT APPLIED/, r.out);
  assert.ok(readFileSync(fx.live).equals(readFileSync(join(HERE, "folder-guard.mjs"))), "the new guard is not rolled back");
  rmSync(join(fx.repo, ".git", "index.lock"));
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]), ` M ${GUARD_REL}\n`, "changed but not staged");
  assert.equal(sh(fx.repo, "git", ["rev-parse", "HEAD"]), head, "HEAD unchanged: no commit made");
});

test("apply-guard: refuses before any change when git status is not clean", () => {
  const fx = fixture();
  writeFileSync(join(fx.repo, "untracked.txt"), "x");
  const r = apply(fx);
  assertUntouched(fx, r, /git status is not clean/);
  assert.ok(!existsSync(join(fx.home, BACKUP_NAME)), "no backup made");
});

test("apply-guard: refuses before any change when the branch is not main", () => {
  const fx = fixture();
  sh(fx.repo, "git", ["checkout", "-q", "-b", "other"]);
  const r = apply(fx);
  assertUntouched(fx, r, /the branch is other, not main/);
  assert.ok(!existsSync(join(fx.home, BACKUP_NAME)));
});

test("apply-guard: refuses before any change when the live guard's hash is not the expected one", () => {
  const fx = fixture();
  writeFileSync(fx.live, Buffer.concat([OLD_GUARD, Buffer.from("// changed\n")]));
  sh(fx.repo, "git", ["commit", "-q", "-a", "-m", "live changed"]);
  const r = apply(fx);
  assert.match(r.out, /the live guard's sha256 is [0-9a-f]{64}, not 865517/);
  assert.match(r.out, /NOT APPLIED \(nothing in the project was changed\)/);
  assert.ok(readFileSync(fx.live).equals(Buffer.concat([OLD_GUARD, Buffer.from("// changed\n")])));
  assert.ok(!existsSync(join(fx.home, BACKUP_NAME)));
  assert.equal(r.code, 1);
});

test("apply-guard: refuses before any change when the new copy's hash is not the expected one", () => {
  const fx = fixture();
  const n = join(fx.repo, "builds/guard-change-2026-12-06/folder-guard.mjs");
  writeFileSync(n, readFileSync(n, "utf8") + "// changed\n");
  sh(fx.repo, "git", ["commit", "-q", "-a", "-m", "new changed"]);
  const r = apply(fx);
  assertUntouched(fx, r, /the new guard's sha256 is [0-9a-f]{64}, not [0-9a-f]{64}/);
  assert.ok(!existsSync(join(fx.home, BACKUP_NAME)));
});

test("apply-guard: refuses before any change when the backup file already exists, and leaves it alone", () => {
  const fx = fixture();
  writeFileSync(join(fx.home, BACKUP_NAME), "an earlier backup\n");
  const r = apply(fx);
  assertUntouched(fx, r, /already exists; it is never overwritten/);
  assert.equal(readFileSync(join(fx.home, BACKUP_NAME), "utf8"), "an earlier backup\n");
});

test("apply-guard: a failing test after the copy rolls the old guard back byte for byte", () => {
  const fx = fixture();
  // A deliberately broken guard that allows everything: most refusal cases in the proposed test then fail.
  const broken = "#!/usr/bin/env node\nprocess.exit(0);\n";
  writeFileSync(join(fx.repo, "builds/guard-change-2026-12-06/folder-guard.mjs"), broken);
  sh(fx.repo, "git", ["commit", "-q", "-a", "-m", "broken copy"]);
  const r = apply(fx, { APPLY_GUARD_TEST_NEW_SHA256: sha(broken) });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /copied the new guard in/);
  assert.match(r.out, /\nROLLED BACK: test 1 of 3, the proposed test on the proposed copy did not give the expected totals/);
  assert.match(r.out, /The old guard is back \(sha256 865517/);
  assert.doesNotMatch(r.out, /PASS:/);
  assert.ok(readFileSync(fx.live).equals(OLD_GUARD), "the live guard is the old one, byte for byte");
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]), "");
  assert.ok(readFileSync(join(fx.home, BACKUP_NAME)).equals(OLD_GUARD), "the backup is kept");
});

test("apply-guard: Control-C (SIGINT to the script's process group) during test 1 rolls the old guard back byte for byte", async () => {
  const fx = fixture();
  assert.ok(fx.repo.startsWith(scratchRoot() + "/") && fx.home.startsWith(scratchRoot() + "/"), "target under the scratch folder");
  const newGuard = readFileSync(join(HERE, "folder-guard.mjs"));
  // Detached: the script leads its own process group, as a Terminal command does, so the signal reaches it and its
  // children together (Control-C in Terminal signals the whole foreground group).
  const child = spawn(process.execPath, [join(fx.repo, "builds/guard-change-2026-12-06/apply-guard.mjs")], {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: process.env.HOME ?? "",
      APPLY_GUARD_TEST: "1",
      APPLY_GUARD_TEST_REPO: fx.repo,
      APPLY_GUARD_TEST_HOME: fx.home,
    },
  });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  const closed = new Promise<number | null>((res) => child.on("close", (code) => res(code)));
  const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
  try {
    // The copy happens just before test 1 starts (each test run takes about 25 s): wait for it, at most 60 s.
    const until = Date.now() + 60_000;
    while (!(existsSync(fx.live) && readFileSync(fx.live).equals(newGuard))) {
      assert.ok(Date.now() < until, `the new guard was never copied in: ${out}`);
      await pause(100);
    }
    await pause(3_000);
    process.kill(-(child.pid as number), "SIGINT");
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<"timed out">((res) => (timer = setTimeout(() => res("timed out"), 300_000)));
    const code = await Promise.race([closed, limit]);
    clearTimeout(timer);
    assert.notEqual(code, "timed out", "the script did not end within 300 s of the signal");
    assert.equal(code, 1, out);
  } finally {
    // Never leave the group running, whatever happened above.
    try {
      process.kill(-(child.pid as number), "SIGKILL");
    } catch {
      // already gone
    }
  }
  assert.match(out, /\nROLLED BACK: stopped by Control-C\n/, out);
  assert.match(out, /The old guard is back \(sha256 865517/);
  assert.doesNotMatch(out, /PASS/);
  assert.ok(readFileSync(fx.live).equals(OLD_GUARD), "the live guard is the old one, byte for byte");
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]), "");
});

test("apply-guard: a wrong total in the last test also rolls back", () => {
  const fx = fixture();
  const m = /const EXPECTED_COUNTS = \[(\d+), (\d+), (\d+)\];/.exec(readFileSync(join(HERE, "apply-guard.mjs"), "utf8"));
  assert.ok(m, "EXPECTED_COUNTS found in the script");
  const r = apply(fx, { APPLY_GUARD_TEST_COUNTS: `${m[1]},${m[2]},${Number(m[3]) + 1}` });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /\nROLLED BACK: test 3 of 3, the project's own guard test did not give the expected totals/);
  assert.ok(readFileSync(fx.live).equals(OLD_GUARD));
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]), "");
});

test("apply-guard: test mode without its folders stops before anything", () => {
  const fx = fixture();
  const r = apply(fx, { APPLY_GUARD_TEST_HOME: "" });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /NOT APPLIED/);
  assert.ok(readFileSync(fx.live).equals(OLD_GUARD));
});
