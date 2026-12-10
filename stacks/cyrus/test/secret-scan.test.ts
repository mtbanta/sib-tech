// Proves the repo's pre-commit secret scan refuses a commit that holds a realistic-looking token.
// It runs the real hook and the real scan script inside a throwaway git repository, with a dummy identity.
// Every token is assembled at run time (see fakes.ts), so this file never holds a token shape.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { shaped } from "./fakes.ts";

const repoRoot = resolve(import.meta.dirname, "../../..");
let dir = "";

const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
function git(...args: string[]) {
  const r = spawnSync("git", ["-c", "user.name=Scan Test", "-c", "user.email=scan-test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, env, encoding: "utf8" });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}
const head = () => git("rev-parse", "--verify", "-q", "HEAD").out.trim();

before(() => {
  dir = mkdtempSync(join(tmpdir(), "secret-scan-test-"));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, ".githooks"));
  cpSync(join(repoRoot, "scripts/secret-scan.mjs"), join(dir, "scripts/secret-scan.mjs"));
  cpSync(join(repoRoot, "scripts/secret-patterns.mjs"), join(dir, "scripts/secret-patterns.mjs"));
  cpSync(join(repoRoot, "scripts/secret-scan-common.mjs"), join(dir, "scripts/secret-scan-common.mjs"));
  cpSync(join(repoRoot, ".githooks/pre-commit"), join(dir, ".githooks/pre-commit"));
  chmodSync(join(dir, ".githooks/pre-commit"), 0o755);
  git("init", "-q");
  git("config", "core.hooksPath", ".githooks");
  writeFileSync(join(dir, "README.md"), "scratch\n");
  git("add", ".");
  assert.equal(git("commit", "-q", "-m", "start").code, 0, "the starting commit must pass the hook");
});
after(() => rmSync(dir, { recursive: true, force: true }));

function tryCommit(path: string, content: string) {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  writeFileSync(join(dir, path), content);
  git("add", path);
  const before = head();
  const r = git("commit", "-q", "-m", "try");
  return { ...r, moved: head() !== before };
}
function reset() {
  git("reset", "-q", "--hard");
  git("clean", "-fdq");
}

const cases: Array<[string, () => string, string]> = [
  ["a Discord bot token", shaped.discordBotToken, "discord bot token"],
  ["a Discord bot token that starts with another letter", shaped.discordBotTokenOtherStart, "discord bot token"],
  ["a Discord webhook address", shaped.discordWebhook, "discord webhook"],
  ["a paper Alpaca key id", shaped.alpacaKeyId, "alpaca key id"],
  ["a live Alpaca key id", shaped.liveAlpacaKeyId, "alpaca key id"],
  ["an Alpaca secret key", shaped.alpacaSecretLine, "alpaca secret key"],
  ["a Supabase secret key", shaped.supabaseSecretKey, "supabase secret key"],
  ["a Supabase personal access token", shaped.supabaseAccessToken, "supabase access token"],
  ["a Supabase OAuth access token", shaped.supabaseOauthToken, "supabase access token"],
  ["a Supabase service key (JWT)", shaped.jwt, "jwt"],
  ["a database address with a password", shaped.databaseUrl, "database url with password"],
  ["a Healthchecks ping address", shaped.healthchecksPing, "healthchecks ping url"],
  ["a Healthchecks API key", shaped.healthchecksKeyLine, "healthchecks api key"],
  ["a Fly.io token", shaped.flyToken, "fly.io token"],
  ["a private key header", shaped.privateKeyHeader, "private key header"],
];

for (const [label, make, rule] of cases) {
  test(`the hook refuses a commit holding ${label}`, () => {
    const token = make();
    const r = tryCommit("notes/example.txt", `some text\n${token}\nmore text\n`);
    assert.notEqual(r.code, 0, "the commit must be refused");
    assert.equal(r.moved, false, "HEAD must not move");
    assert.ok(r.out.includes(`rule "${rule}"`), `expected rule ${rule}, got: ${r.out.replace(token, "<token>")}`);
    assert.ok(!r.out.includes(token), "the scan must never print the token");
    reset();
  });
}

test("the old exemption marker no longer lets a token through, in a test folder or anywhere", () => {
  for (const path of ["stacks/cyrus/test/example.test.ts", "notes/example.txt"]) {
    const r = tryCommit(path, `const t = "${shaped.discordBotToken()}"; // scan-allow-fake\n`);
    assert.notEqual(r.code, 0, path);
    assert.equal(r.moved, false, path);
    reset();
  }
});

test("a value copied from a local .env.local file is refused, even if it has no token shape", () => {
  const value = "plain-looking-local-value-1234";
  mkdirSync(join(dir, "stacks/cyrus"), { recursive: true });
  writeFileSync(join(dir, "stacks/cyrus/.env.local"), `SOME_KEY=${value}\n`); // never staged
  const r = tryCommit("notes/leak.txt", `oops ${value}\n`);
  assert.notEqual(r.code, 0);
  assert.equal(r.moved, false);
  assert.ok(!r.out.includes(value));
  rmSync(join(dir, "stacks"), { recursive: true, force: true });
  reset();
});

test("ordinary files commit normally", () => {
  const r = tryCommit("notes/clean.txt", "bought 10 AAPL at 343.43\nhttps://discord.com/api/webhooks/FAKE-ID/FAKE-TOKEN\n");
  assert.equal(r.code, 0, r.out);
  assert.equal(r.moved, true);
});

// The follow-up of 2026-12-02 (Michael): names scanned and never printed, quoted values compared without their quotes, a file that cannot be read
// refuses, a time limit, an interrupt. Each runs in this file's own throwaway repository.
const scanDirect = (...args: string[]) => {
  const r = spawnSync("node", [join(dir, "scripts/secret-scan.mjs"), ...args], { cwd: dir, env, encoding: "utf8", timeout: 60_000 });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
};
function keyFile(content: string) {
  writeFileSync(join(dir, ".git/info/exclude"), "stacks/\n"); // so that reset() leaves it in place
  mkdirSync(join(dir, "stacks/cyrus"), { recursive: true });
  writeFileSync(join(dir, "stacks/cyrus/.env.local"), content); // never staged (reset cleans it)
}
function dropKeyFile() {
  rmSync(join(dir, "stacks"), { recursive: true, force: true });
}

test("a key in a file's name, or in a folder's name, is refused and the name is never printed", () => {
  for (const [label, make] of [["file", (t: string) => `notes/${t}.txt`], ["folder", (t: string) => `notes/${t}/readme.txt`]] as const) {
    const token = shaped.alpacaKeyId();
    const r = tryCommit(make(token), "nothing secret in here\n");
    assert.notEqual(r.code, 0, label);
    assert.equal(r.moved, false, label);
    assert.ok(r.out.includes('its name, matches rule "alpaca key id"'), `${label}: ${r.out.replaceAll(token, "<token>")}`);
    assert.ok(r.out.includes("its name is not shown"), label);
    assert.ok(!r.out.includes(token) && !r.out.includes("notes/"), `${label}: the path must not be printed`);
    reset();
  }
});

test("a key in a file's name hides the name in its content hits too", () => {
  const token = shaped.alpacaKeyId();
  const r = tryCommit(`notes/${token}.txt`, `${shaped.flyToken()}\n`);
  assert.notEqual(r.code, 0);
  assert.ok(r.out.includes('(its name is not shown):1 matches rule "fly.io token"'), r.out.replaceAll(token, "<token>"));
  assert.ok(!r.out.includes(token));
  reset();
});

test("a value from .env.local in a file's name is refused and not printed", () => {
  const value = "plain-looking-local-value-1234";
  keyFile(`SOME_KEY=${value}\n`);
  const r = tryCommit(`notes/named-${value}.txt`, "fine\n");
  assert.notEqual(r.code, 0);
  assert.ok(r.out.includes("its name, contains a value from a .env.local file"));
  assert.ok(!r.out.includes(value));
  dropKeyFile();
  reset();
});

test("a value written in quotes in .env.local is compared without its quotes (double, single, with a comment after), and with them", () => {
  const value = "plain-looking-local-value-1234";
  for (const line of [`SOME_KEY="${value}"`, `SOME_KEY='${value}'`, `SOME_KEY="${value}" # a note`, `export SOME_KEY = "${value}"`]) {
    keyFile(`${line}\n`);
    for (const content of [`oops ${value}\n`, `copied ${line.slice(line.indexOf("=") + 1).trim()}\n`]) {
      const r = tryCommit("notes/leak.txt", content);
      assert.notEqual(r.code, 0, `${line} / ${content}`);
      assert.equal(r.moved, false);
      assert.ok(r.out.includes("contains a value from a .env.local file"));
      assert.ok(!r.out.includes(value));
      reset();
    }
    dropKeyFile();
  }
});

test("an unquoted value with a comment after it is compared without the comment too", () => {
  const value = "plain-looking-local-value-1234";
  keyFile(`SOME_KEY=${value} # a note\n`);
  const r = tryCommit("notes/leak-after-comment.txt", `oops ${value} (comment case)\n`);
  assert.notEqual(r.code, 0);
  assert.equal(r.moved, false);
  assert.ok(r.out.includes("contains a value from a .env.local file"), r.out.replaceAll(value, "<value>"));
  assert.ok(!r.out.includes(value));
  dropKeyFile();
  reset();
});

test("a staged file that cannot be read refuses the commit (never skipped), and a key in its name is still not printed", () => {
  const token = shaped.alpacaKeyId();
  for (const name of ["notes/plain.txt", `notes/${token}.txt`]) {
    mkdirSync(join(dir, "notes"), { recursive: true });
    writeFileSync(join(dir, name), `unique content ${name.length} ${Date.now()}\n`);
    git("add", name);
    const id = git("rev-parse", `:${name}`).out.trim();
    rmSync(join(dir, ".git/objects", id.slice(0, 2), id.slice(2)));
    const r = scanDirect();
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /could not be read\)\. Refusing the commit\./);
    assert.ok(!r.out.includes("clean"));
    assert.ok(!r.out.includes(token), "a name that holds a key is not printed");
    assert.ok(!/fatal|error:|Command failed/i.test(r.out), "git's own error text is not printed");
    if (name === "notes/plain.txt") assert.ok(r.out.includes('("notes/plain.txt" could not be read)'), r.out);
    else assert.ok(r.out.includes("(file number 1 in the list (its name is not shown) could not be read)"), r.out.replaceAll(token, "<token>"));
    git("rm", "-q", "--cached", "-f", name);
    reset();
  }
});

test("a full check (--tree) refuses a tracked file it cannot read", () => {
  tryCommit("notes/locked.txt", "fine\n");
  chmodSync(join(dir, "notes/locked.txt"), 0o000);
  const r = scanDirect("--tree");
  chmodSync(join(dir, "notes/locked.txt"), 0o644);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /"notes\/locked\.txt" could not be read\)\. Refusing the commit\./);
  assert.equal(scanDirect("--tree").code, 0);
});

test("a full check (--tree) scans a tracked link's text and, as before, the content of the file it leads to", () => {
  const token = shaped.flyToken();
  mkdirSync(join(dir, "notes"), { recursive: true });
  writeFileSync(join(dir, ".git/info/exclude"), "stacks/\nuntracked-target.txt\n");
  writeFileSync(join(dir, "untracked-target.txt"), `${token}\n`);
  symlinkSync("../untracked-target.txt", join(dir, "notes/link"));
  git("add", "notes/link");
  assert.equal(git("commit", "-q", "-m", "a link").code, 0, "the link's own text is clean");
  const r = scanDirect("--tree");
  assert.equal(r.code, 1, r.out.replaceAll(token, "<token>"));
  assert.ok(r.out.includes('"notes/link":2 matches rule "fly.io token"') && !r.out.includes(token), r.out.replaceAll(token, "<token>"));
  rmSync(join(dir, "untracked-target.txt"));
  assert.equal(scanDirect("--tree").code, 0, "a link that leads nowhere has only its text");
  git("rm", "-q", "notes/link");
  assert.equal(git("commit", "-q", "-m", "no link").code, 0);
});

test("a key file that is there but cannot be read refuses; one that is not there does not", () => {
  keyFile("SOME_KEY=plain-looking-local-value-1234\n");
  chmodSync(join(dir, "stacks/cyrus/.env.local"), 0o000);
  const locked = tryCommit("notes/fine.txt", "fine\n");
  chmodSync(join(dir, "stacks/cyrus/.env.local"), 0o600);
  assert.notEqual(locked.code, 0, locked.out);
  assert.equal(locked.moved, false);
  assert.match(locked.out, /a \.env\.local file is there but could not be read\)\. Refusing the commit\./);
  reset();
  rmSync(join(dir, "stacks/cyrus/.env.local"));
  mkdirSync(join(dir, "stacks/cyrus/.env.local")); // a folder in its place
  assert.notEqual(scanDirect().code, 0);
  dropKeyFile();
  mkdirSync(join(dir, "stacks/cyrus"), { recursive: true }); // a stack folder with no key file, as in a worktree
  const absent = tryCommit("notes/fine.txt", "fine\n");
  assert.equal(absent.code, 0, absent.out);
  assert.match(absent.out, /clean \(1 files, 0 local secret values checked\)/);
  dropKeyFile();
});

// A line of this kind takes one of the patterns several seconds (40,000 characters: about 12 s measured on 2026-12-02), as group 2 found.
const slowLine = () => `${"a-".repeat(20_000)}\n`;

test("past its time limit the scan refuses and says so (the limit passed in this process; the real one is a constant)", async () => {
  const common = await import(pathToFileURL(join(repoRoot, "scripts/secret-scan-common.mjs")).href);
  mkdirSync(join(dir, "notes"), { recursive: true });
  writeFileSync(join(dir, "notes/slow.txt"), slowLine());
  git("add", "notes/slow.txt");
  const lines: string[] = [];
  const at = Date.now();
  const code = await common.guarded({ script: join(dir, "scripts/secret-scan.mjs"), args: [], limitMs: 1_000, cwd: dir, say: (s: string) => lines.push(`SECRET SCAN: ${s}`), sayClean: (s: string) => lines.push(`SECRET SCAN: clean ${s}`), refusal: "Refusing the commit.", handleSignals: false });
  assert.equal(code, 1);
  assert.ok(Date.now() - at < 5_000);
  assert.deepEqual(lines, ["SECRET SCAN: stopped at its time limit (1 s) before the scan was finished, so nothing is known to be clean. Refusing the commit."]);
  reset();
  const src = readFileSync(join(repoRoot, "scripts/secret-scan-common.mjs"), "utf8");
  assert.match(src, /^export const COMMIT_SCAN_LIMIT_MS = 5 \* 60_000;$/m);
  assert.ok(!src.includes("process.env") && !src.includes("argv.slice"), "no environment value or argument sets the limit");
  assert.ok(readFileSync(join(repoRoot, "scripts/secret-scan.mjs"), "utf8").includes("limitMs: COMMIT_SCAN_LIMIT_MS,"));
});

test("interrupted (Control-C) during the scan, it refuses at once and never says clean", async () => {
  mkdirSync(join(dir, "notes"), { recursive: true });
  writeFileSync(join(dir, "notes/slow.txt"), slowLine());
  git("add", "notes/slow.txt");
  const p = spawn("node", [join(dir, "scripts/secret-scan.mjs")], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.stderr.on("data", (d) => (out += d));
  const over = new Promise<number | null>((s) => p.on("close", (code) => s(code)));
  await new Promise((s) => setTimeout(s, 1_500));
  const at = Date.now();
  p.kill("SIGINT");
  assert.equal(await over, 1);
  assert.ok(Date.now() - at < 3_000);
  await new Promise((s) => setTimeout(s, 500));
  assert.match(out, /interrupted \(SIGINT\) before the scan was finished, so nothing is known to be clean\. Refusing the commit\./);
  assert.ok(!out.includes("clean ("), out);
  reset();
});

test("the scan refuses when its shared part is missing", () => {
  rmSync(join(dir, "scripts/secret-scan-common.mjs"));
  const r = tryCommit("notes/fine.txt", "fine\n");
  cpSync(join(repoRoot, "scripts/secret-scan-common.mjs"), join(dir, "scripts/secret-scan-common.mjs"));
  assert.notEqual(r.code, 0);
  assert.equal(r.moved, false);
  assert.match(r.out, /a part of the scan is missing\)\. Refusing the commit\./);
  reset();
});

// Group 2, round 1 (2026-12-02): tests for the stricter behaviours that had none, the printed-hit cap, the parent's closing line and the
// child's own limit.
test("a file changed to a link holding a key, and a link changed back to a file holding one, are refused (type changes are scanned)", () => {
  const token = shaped.flyToken();
  const path = join(dir, "notes/kind");
  const first = tryCommit("notes/kind", "fine\n");
  assert.equal(first.code, 0, first.out);
  rmSync(path);
  symlinkSync(token, path);
  git("add", "notes/kind");
  const toLink = git("commit", "-q", "-m", "to a link");
  assert.notEqual(toLink.code, 0, "a file changed to a link holding a key is refused");
  assert.ok(toLink.out.includes('matches rule "fly.io token"') && !toLink.out.includes(token), toLink.out.replaceAll(token, "<token>"));
  reset();
  rmSync(path);
  symlinkSync("a-clean-target", path);
  git("add", "notes/kind");
  assert.equal(git("commit", "-q", "-m", "a clean link").code, 0);
  rmSync(path);
  writeFileSync(path, `${token}\n`);
  git("add", "notes/kind");
  const toFile = git("commit", "-q", "-m", "back to a file");
  assert.notEqual(toFile.code, 0, "a link changed back to a file holding a key is refused");
  assert.ok(!toFile.out.includes(token));
  reset();
  git("rm", "-q", "notes/kind");
  assert.equal(git("commit", "-q", "-m", "gone").code, 0);
});

test("a commit in a linked worktree is checked against the main checkout's key file", () => {
  const value = "plain-looking-local-value-9012";
  keyFile(`SOME_KEY=${value}\n`);
  const wt = `${dir}-worktree`;
  assert.equal(git("worktree", "add", "-q", "-b", "wt-test", wt).code, 0);
  try {
    writeFileSync(join(wt, "leak.txt"), `oops ${value}\n`);
    const inWt = (...args: string[]) => {
      const r = spawnSync("git", ["-c", "user.name=Scan Test", "-c", "user.email=scan-test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: wt, env, encoding: "utf8", timeout: 60_000 });
      return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
    };
    assert.equal(inWt("add", "leak.txt").code, 0);
    const r = inWt("commit", "-q", "-m", "leak");
    assert.notEqual(r.code, 0, "refused in the worktree");
    assert.ok(r.out.includes("contains a value from a .env.local file"), r.out.replaceAll(value, "<value>"));
    assert.ok(!r.out.includes(value));
  } finally {
    git("worktree", "remove", "--force", wt);
    git("branch", "-D", "wt-test");
    rmSync(wt, { recursive: true, force: true });
    dropKeyFile();
  }
});

test("a scan child that ends with 0 but reports nothing is refused, never clean", async () => {
  const common = await import(pathToFileURL(join(repoRoot, "scripts/secret-scan-common.mjs")).href);
  const script = `${dir}-silent-child.mjs`;
  writeFileSync(script, "process.exit(0);\n");
  const lines: string[] = [];
  const code = await common.guarded({ script, args: [], limitMs: 20_000, cwd: dir, say: (s: string) => lines.push(`SECRET SCAN: ${s}`), sayClean: (s: string) => lines.push(`SECRET SCAN: clean ${s}`), refusal: "Refusing the commit.", handleSignals: false });
  rmSync(script);
  assert.equal(code, 1);
  assert.deepEqual(lines, ["SECRET SCAN: did not report a result. Refusing the commit."]);
});

test("many hits: at most 50 are printed, the count covers all, and the refusal is always said, by the scan and by its parent (3 runs of 40,000)", () => {
  const token = shaped.flyToken();
  for (let run = 0; run < 3; run++) {
    const r = tryCommit("notes/many.txt", `${token} ${run}\n`.repeat(40_000));
    assert.notEqual(r.code, 0);
    assert.equal(r.moved, false);
    assert.equal((r.out.match(/matches rule/g) ?? []).length, 50, `run ${run}`);
    assert.ok(r.out.includes("SECRET SCAN: ... and 39950 more"), `run ${run}`);
    assert.ok(r.out.includes("SECRET SCAN: refusing the commit (40000 hits)."), `run ${run}`);
    assert.ok(r.out.trimEnd().endsWith("SECRET SCAN: ended with a refusal (see above). Refusing the commit."), `run ${run}`);
    assert.ok(!r.out.includes(token) && !r.out.includes("clean"));
    reset();
  }
});

test("the child's own limit ends a busy child by itself, a little after its parent's, and it never says clean", () => {
  const script = `${dir}-busy-child.mjs`;
  writeFileSync(script, `const { childBackstop } = await import(${JSON.stringify(pathToFileURL(join(repoRoot, "scripts/secret-scan-common.mjs")).href)});\nawait childBackstop(300, "SECRET SCAN: stopped by its own time limit");\nconst t = Date.now();\nwhile (Date.now() - t < 20_000) {}\nconsole.error("SECRET SCAN: clean (should never be reached)");\n`);
  const at = Date.now();
  const r = spawnSync("node", [script], { env, encoding: "utf8", timeout: 30_000 });
  rmSync(script);
  assert.equal(r.signal, "SIGKILL");
  assert.ok(Date.now() - at < 10_000);
  assert.match(r.stderr, /stopped by its own time limit/);
  assert.ok(!r.stderr.includes("clean"));
  const src = readFileSync(join(repoRoot, "scripts/secret-scan-common.mjs"), "utf8");
  assert.match(src, /^export const CHILD_EXTRA_MS = 60_000;$/m);
  assert.ok(src.includes("await childBackstop(limitMs + CHILD_EXTRA_MS,"));
  for (const [f, limit] of [["secret-scan.mjs", "COMMIT_SCAN_LIMIT_MS"], ["secret-scan-push.mjs", "PUSH_SCAN_LIMIT_MS"]] as const) {
    assert.ok(readFileSync(join(repoRoot, "scripts", f), "utf8").includes(`await startChild({ limitMs: ${limit},`), f);
  }
});

// Michael's item C of 2026-12-09 (evening): the commit scan also loads strategy/.env.local when it is there (stricter only). Made-up values only.
test("a value from strategy/.env.local is refused (content and name); one that is there but unreadable refuses; none there is fine", () => {
  const value = "plain-looking-strategy-value-4321";
  writeFileSync(join(dir, ".git/info/exclude"), "strategy/\nstacks/\n");
  mkdirSync(join(dir, "strategy"), { recursive: true });
  writeFileSync(join(dir, "strategy/.env.local"), `# made up\nSTRATEGY_KEY="${value}"\n`); // never staged
  const leak = tryCommit("notes/leak.txt", `oops ${value}\n`);
  assert.notEqual(leak.code, 0, leak.out.replaceAll(value, "<v>"));
  assert.equal(leak.moved, false);
  assert.ok(!leak.out.includes(value), "never printed");
  assert.match(leak.out, /contains a value from a \.env\.local file/);
  reset();
  const named = tryCommit(`notes/named-${value}.txt`, "fine\n");
  assert.notEqual(named.code, 0);
  assert.ok(!named.out.includes(value), "never printed");
  reset();
  const clean = tryCommit("notes/strategy-clean.txt", "fine\n");
  assert.equal(clean.code, 0, clean.out);
  assert.match(clean.out, /clean \(1 files, 2 local secret values checked\)/, "the quoted value is compared with and without its quotes");
  reset();
  chmodSync(join(dir, "strategy/.env.local"), 0o000);
  const locked = tryCommit("notes/strategy-locked.txt", "fine\n");
  chmodSync(join(dir, "strategy/.env.local"), 0o600);
  assert.notEqual(locked.code, 0, locked.out);
  assert.equal(locked.moved, false);
  assert.match(locked.out, /a \.env\.local file is there but could not be read\)\. Refusing the commit\./);
  reset();
  rmSync(join(dir, "strategy/.env.local"));
  mkdirSync(join(dir, "strategy/.env.local")); // a folder in its place
  assert.notEqual(scanDirect().code, 0);
  rmSync(join(dir, "strategy"), { recursive: true, force: true });
  const absent = tryCommit("notes/strategy-absent.txt", "fine\n");
  assert.equal(absent.code, 0, absent.out);
  assert.match(absent.out, /clean \(1 files, 0 local secret values checked\)/);
  reset();
});
