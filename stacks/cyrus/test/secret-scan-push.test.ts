// Proves the pre-push secret scan refuses a push that would send a key in any commit, merges included (Michael, 2026-12-01).
// It runs the real hooks and scripts inside a throwaway git repository, at git's own default hook place, pushing to a throwaway bare repository.
// Every token is assembled at run time (see fakes.ts), so this file never holds a token shape.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { shaped } from "./fakes.ts";

const repoRoot = resolve(import.meta.dirname, "../../..");
let top = "";
let dir = "";
let bare = "";
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
delete (env as Record<string, string | undefined>).GIT_DIR;
function run(cwd: string, ...args: string[]) {
  const r = spawnSync("git", ["-c", "user.name=Scan Test", "-c", "user.email=scan-test@example.invalid", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd, env, encoding: "utf8", timeout: 30_000 });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}
const git = (...args: string[]) => run(dir, ...args);
const ok = (r: { code: number; out: string }) => assert.equal(r.code, 0, r.out);
const remoteTip = (ref: string) => run(bare, "rev-parse", "--verify", "-q", ref).out.trim();
function install(hook: string) {
  cpSync(join(repoRoot, ".githooks", hook), join(dir, ".git/hooks", hook));
  chmodSync(join(dir, ".git/hooks", hook), 0o755);
}
function write(path: string, content: string | Buffer) {
  mkdirSync(join(dir, path, ".."), { recursive: true });
  writeFileSync(join(dir, path), content);
}
function commit(path: string, content: string | Buffer, message = "a change") {
  write(path, content);
  ok(git("add", path));
  ok(git("commit", "-q", "-m", message));
  return git("rev-parse", "HEAD").out.trim();
}
beforeEach(() => {
  top = mkdtempSync(join(tmpdir(), "secret-scan-push-test-"));
  dir = join(top, "work");
  bare = join(top, "remote.git");
  mkdirSync(dir);
  ok(run(top, "init", "-q", "--bare", bare));
  ok(git("init", "-q"));
  ok(git("remote", "add", "origin", bare));
  mkdirSync(join(dir, ".git/scripts"), { recursive: true });
  mkdirSync(join(dir, ".git/hooks"), { recursive: true });
  for (const f of ["secret-scan-push.mjs", "secret-scan.mjs", "secret-patterns.mjs"]) cpSync(join(repoRoot, "scripts", f), join(dir, ".git/scripts", f));
  // Only the push check is installed here: it must hold by itself when a commit got past the commit check (as a merge does).
  install("pre-push");
  commit("README.md", "scratch\n", "start");
  ok(git("push", "-q", "origin", "main"));
});
afterEach(() => rmSync(top, { recursive: true, force: true }));

function refused(r: { code: number; out: string }, secret: string, rule: string) {
  assert.notEqual(r.code, 0, "the push must be refused");
  assert.ok(r.out.includes("refusing the push"), r.out.replaceAll(secret, "<secret>"));
  assert.ok(r.out.includes(rule), r.out.replaceAll(secret, "<secret>"));
  assert.ok(!r.out.includes(secret), "the scan must never print the secret");
  assert.ok(!r.out.includes("push): clean"), "it must not also say clean");
}

const kinds: Array<[string, () => string, string]> = [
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
for (const [label, make, rule] of kinds) {
  test(`the push is refused: ${label}`, () => {
    const start = remoteTip("main");
    const token = make();
    commit("notes/example.txt", `some text\n${token}\nmore text\n`);
    refused(git("push", "-q", "origin", "main"), token, `rule "${rule}"`);
    assert.equal(remoteTip("main"), start, "nothing was sent");
  });
}

test("a key added in one commit and removed in a later one is still refused", () => {
  const start = remoteTip("main");
  const token = shaped.discordBotToken();
  commit("notes/a.txt", `${token}\n`);
  commit("notes/a.txt", "clean now\n");
  commit("notes/b.txt", "more\n");
  refused(git("push", "-q", "origin", "main"), token, "discord bot token");
  assert.equal(remoteTip("main"), start);
});

test("a merge commit's own change is refused, although git runs no commit check on a merge (both hooks installed)", () => {
  install("pre-commit");
  ok(git("checkout", "-q", "-b", "side"));
  commit("side.txt", "side\n");
  ok(git("checkout", "-q", "main"));
  commit("main.txt", "main\n");
  const token = shaped.alpacaKeyId();
  // A conflict-free merge whose result is changed by a merge driver: the secret is in neither parent.
  write(".git/info/attributes", "shared.txt merge=evil\n");
  ok(git("config", "merge.evil.driver", `printf '%s\\n' ${token} > %A`));
  ok(git("checkout", "-q", "side"));
  commit("shared.txt", "one\n");
  ok(git("checkout", "-q", "main"));
  commit("shared.txt", "two\n");
  const m = git("merge", "-q", "--no-edit", "side");
  ok(m);
  assert.equal(git("rev-list", "--count", "--merges", "HEAD").out.trim(), "1", "the merge went in unscanned");
  assert.ok(readFileSync(join(dir, "shared.txt"), "utf8").includes(token));
  const start = remoteTip("main");
  refused(git("push", "-q", "origin", "main"), token, "alpaca key id");
  assert.equal(remoteTip("main"), start);
});

test("a key in a merged side branch's history is refused", () => {
  const token = shaped.supabaseSecretKey();
  ok(git("checkout", "-q", "-b", "side"));
  commit("side.txt", `${token}\n`);
  commit("side.txt", "removed\n");
  ok(git("checkout", "-q", "main"));
  commit("main.txt", "main\n");
  ok(git("merge", "-q", "--no-ff", "--no-edit", "side"));
  refused(git("push", "-q", "origin", "main"), token, "supabase secret key");
});

test("a new branch, several branches at once, a force push and an annotated or light tag are all scanned", () => {
  const token = shaped.flyToken();
  ok(git("checkout", "-q", "-b", "fresh"));
  commit("x.txt", `${token}\n`);
  refused(git("push", "-q", "origin", "fresh"), token, "fly.io token");
  assert.equal(remoteTip("refs/heads/fresh"), "");
  refused(git("push", "-q", "origin", "main", "fresh"), token, "fly.io token");
  refused(git("push", "-q", "--force", "origin", "fresh:main"), token, "fly.io token");
  ok(git("tag", "light"));
  refused(git("push", "-q", "origin", "light"), token, "fly.io token");
  ok(git("tag", "-a", "noted", "-m", "a note"));
  refused(git("push", "-q", "origin", "noted"), token, "fly.io token");
  assert.equal(remoteTip("refs/tags/light") + remoteTip("refs/tags/noted"), "");
});

test("a branch with a history of its own: its first commit is scanned too", () => {
  const token = shaped.privateKeyHeader();
  ok(git("checkout", "-q", "--orphan", "alone"));
  commit("w.txt", `${token}\n`);
  refused(git("push", "-q", "origin", "alone"), token, "private key header");
});

test("a key in a commit message or an annotated tag's message is refused", () => {
  const token = shaped.discordBotToken();
  ok(git("tag", "-a", "t", "-m", `note ${token}`));
  refused(git("push", "-q", "origin", "t"), token, "discord bot token");
  commit("y.txt", "fine\n", `message ${token}`);
  refused(git("push", "-q", "origin", "main"), token, "discord bot token");
});

test("a value copied from a local .env.local file is refused, even if it has no token shape", () => {
  const value = "plain-looking-local-value-1234";
  write(".git/info/exclude", "stacks/\n");
  write("stacks/cyrus/.env.local", `# c\nSHORT=abc\nSOME_KEY=${value}\n`);
  commit("leak.txt", `oops ${value}\n`);
  refused(git("push", "-q", "origin", "main"), value, "contains a value from a .env.local file");
  ok(git("reset", "-q", "--hard", "HEAD~1"));
  commit(`named-${value}.txt`, "fine\n");
  refused(git("push", "-q", "origin", "main"), value, "contains a value from a .env.local file");
});

test("a binary file (one with a zero byte) is left out, as in the commit check", () => {
  install("pre-commit");
  commit("picture.bin", Buffer.from(`a\0b\n${shaped.flyToken()}\n`));
  ok(git("push", "-q", "origin", "main"));
});

test("a linked worktree is checked against the key file beside the script", () => {
  const value = "plain-looking-local-value-5678";
  write(".git/stacks/cyrus/.env.local", `SOME_KEY=${value}\n`);
  const wt = join(top, "linked");
  ok(git("worktree", "add", "-q", "-b", "linked", wt));
  writeFileSync(join(wt, "leak.txt"), `oops ${value}\n`);
  ok(run(wt, "add", "leak.txt"));
  ok(run(wt, "commit", "-q", "-m", "x"));
  refused(run(wt, "push", "-q", "origin", "linked"), value, "contains a value");
});

test("a replaced object cannot hide what is really sent", () => {
  const token = shaped.discordBotToken();
  const bad = commit("z.txt", `${token}\n`);
  ok(git("checkout", "-q", "-b", "cover", "HEAD~1"));
  const good = commit("z.txt", "clean\n");
  ok(git("checkout", "-q", "main"));
  ok(git("replace", bad, good));
  refused(git("push", "-q", "origin", "main"), token, "discord bot token");
});

test("a setting that shows merges against the first parent only does not narrow the scan", () => {
  ok(git("config", "log.diffMerges", "first-parent"));
  const token = shaped.jwt();
  ok(git("checkout", "-q", "-b", "side"));
  commit("only-in-main-parent.txt", "side\n");
  ok(git("checkout", "-q", "main"));
  commit("k.txt", `${token}\n`);
  ok(git("merge", "-q", "--no-ff", "--no-edit", "side"));
  refused(git("push", "-q", "origin", "main"), token, "jwt");
});

test("a file name with a space and a line break is scanned, and printed as text only", () => {
  const token = shaped.databaseUrl();
  commit("odd name\nSECRET SCAN (push): clean (0 commits).txt", `${token}\n`);
  const r = git("push", "-q", "origin", "main");
  assert.notEqual(r.code, 0);
  assert.ok(r.out.includes("database url with password") && !r.out.includes(token));
  assert.ok(!/^SECRET SCAN \(push\): clean/m.test(r.out), "a name cannot forge a line");
});

test("a key in a file's name, or in a branch's name, is refused and not printed", () => {
  const token = shaped.alpacaKeyId();
  commit(`notes/${token}.txt`, `${shaped.flyToken()}\n`);
  const r = git("push", "-q", "origin", "main");
  refused(r, token, "alpaca key id");
  assert.ok(r.out.includes("the name of the file") && r.out.includes("fly.io token"));
  ok(git("reset", "-q", "--hard", "HEAD~1"));
  commit("clean.txt", "fine\n");
  const b = git("push", "-q", "origin", `main:refs/heads/b-${token}`);
  assert.notEqual(b.code, 0);
  assert.ok(/SECRET SCAN \(push\): the name of a pushed branch or tag matches rule "alpaca key id"/.test(b.out));
});

test("a symbolic link and a changed kind of file are scanned; a moved file is too", () => {
  const token = shaped.supabaseSecretKey();
  symlinkSync(token, join(dir, "link"));
  ok(git("add", "link"));
  ok(git("commit", "-q", "-m", "x"));
  refused(git("push", "-q", "origin", "main"), token, "supabase secret key");
  ok(git("reset", "-q", "--hard", "HEAD~1"));
  commit("kind", "fine\n");
  ok(git("push", "-q", "origin", "main"));
  rmSync(join(dir, "kind"));
  symlinkSync(token, join(dir, "kind"));
  ok(git("add", "kind"));
  ok(git("commit", "-q", "-m", "x"));
  refused(git("push", "-q", "origin", "main"), token, "supabase secret key");
});

test("a secret in the second ref's line, and many hits, are refused", () => {
  const token = shaped.discordBotToken();
  commit("clean.txt", "fine\n");
  ok(git("checkout", "-q", "-b", "second"));
  commit("many.txt", `${token}\n`.repeat(70));
  ok(git("checkout", "-q", "main"));
  const r = git("push", "-q", "origin", "main", "second");
  refused(r, token, "discord bot token");
  ok(git("branch", "zz-clean", "main"));
  refused(git("push", "-q", "origin", "second", "zz-clean"), token, "discord bot token"); // the dirty one first
  assert.ok(r.out.includes("and 20 more") && r.out.includes("(70 hits)"));
  assert.equal((r.out.match(/matches rule/g) ?? []).length, 50);
  assert.equal(remoteTip("refs/heads/second"), "");
});

test("a key in the message of a tag of a tag is refused", () => {
  const token = shaped.discordBotToken();
  ok(git("tag", "-a", "inner", "-m", token));
  ok(git("tag", "-a", "outer", "-m", "fine", "inner"));
  refused(git("push", "-q", "origin", "outer"), token, "discord bot token");
});

test("a zero byte in a commit's message does not hide it", () => {
  const token = shaped.discordBotToken();
  const raw = Buffer.from(`tree ${git("rev-parse", "HEAD^{tree}").out.trim()}\nparent ${git("rev-parse", "HEAD").out.trim()}\nauthor A <a@example.invalid> 1 +0000\ncommitter A <a@example.invalid> 1 +0000\n\nx\0\n${token}\n`);
  const w = spawnSync("git", ["hash-object", "-t", "commit", "-w", "--literally", "--stdin"], { cwd: dir, env, input: raw, encoding: "utf8", timeout: 30_000 });
  const id = w.stdout.trim();
  assert.match(id, /^[0-9a-f]{40}$/, w.stderr);
  refused(git("push", "-q", "origin", `${id}:refs/heads/zero`), token, "discord bot token");
});

// What the remote has is asked of the remote, not taken from the tracking refs here.
test("a branch purged from the remote and pushed again is scanned again", () => {
  const token = shaped.flyToken();
  ok(git("checkout", "-q", "-b", "leak"));
  const bad = commit("leak.txt", `${token}\n`);
  ok(run(bare, "fetch", "-q", dir, `${bad}:refs/heads/leak`));
  ok(git("fetch", "-q", "origin"));
  ok(run(bare, "update-ref", "-d", "refs/heads/leak"));
  assert.equal(git("rev-parse", "origin/leak").out.trim(), bad, "the tracking ref here is stale");
  refused(git("push", "-q", "origin", "leak"), token, "fly.io token");
});

test("a made-up tracking ref hides nothing", () => {
  const token = shaped.flyToken();
  const bad = commit("leak.txt", `${token}\n`);
  ok(git("update-ref", "refs/remotes/origin/hide", bad));
  refused(git("push", "-q", "origin", "main"), token, "fly.io token");
});

test("another push address is asked about itself", () => {
  const token = shaped.flyToken();
  const bad = commit("leak.txt", `${token}\n`);
  ok(run(bare, "fetch", "-q", dir, `${bad}:refs/heads/leak`));
  ok(git("fetch", "-q", "origin"));
  const other = join(top, "other.git");
  ok(run(top, "init", "-q", "--bare", other));
  ok(git("remote", "set-url", "--push", "origin", other));
  refused(git("push", "-q", "origin", "main"), token, "fly.io token");
});

// Three local settings under which the question would go to another repository (group 2, round 2): refused, not answered by the wrong one.
for (const kind of ["insteadOf", "pushInsteadOf", "a remote's name"]) {
  test(`a setting that would ask another repository than the one pushed to refuses the push: ${kind}`, () => {
    const token = shaped.flyToken();
    const bad = commit("leak.txt", `${token}\n`);
    const other = join(top, "other.git");
    ok(run(top, "init", "-q", "--bare", other));
    ok(run(other, "fetch", "-q", dir, `${bad}:refs/heads/leak`)); // the wrong one has it already
    if (kind === "a remote's name") {
      ok(run(top, "clone", "-q", "--bare", bare, join(dir, "backup")));
      write(".git/info/exclude", "backup/\n");
      ok(git("remote", "add", "backup", other));
      ok(git("remote", "add", "up", "backup"));
    } else {
      ok(git("remote", "add", "up", "zzz:foo"));
      ok(git("config", `url.${bare}.${kind}`, "zzz:foo"));
      ok(git("config", `url.${other}.insteadOf`, bare));
    }
    const r = git("push", "up", "main:refs/heads/leak");
    assert.notEqual(r.code, 0, r.out.replaceAll(token, "<token>"));
    assert.match(r.out, /would ask another repository.*Refusing the push/);
    assert.ok(!r.out.includes("push): clean"));
    assert.equal(remoteTip("refs/heads/leak"), "");
  });
}

test("a remote that never answers is refused at the limit, and the helper is not left running", async () => {
  const pidFile = join(top, "helper.pid");
  write("../ssh.sh", `#!/bin/sh\necho $$ > '${pidFile}'\nsleep 25 &\nwait\n`);
  chmodSync(join(top, "ssh.sh"), 0o755);
  const tip = git("rev-parse", "HEAD").out.trim();
  const at = Date.now();
  const r = spawnSync("node", [join(dir, ".git/scripts/secret-scan-push.mjs"), "origin", "ssh://nowhere.invalid/x.git"], { cwd: dir, env: { ...env, GIT_SSH_COMMAND: join(top, "ssh.sh"), SECRET_SCAN_LIST_MS: "1500" }, input: `refs/heads/main ${tip} refs/heads/main ${"0".repeat(40)}\n`, encoding: "utf8", timeout: 20_000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /could not be asked what it has \(at most 1\.5 s\).*Refusing the push/);
  assert.ok(Date.now() - at < 15_000);
  const pid = Number(readFileSync(pidFile, "utf8"));
  await new Promise((s) => setTimeout(s, 300));
  assert.throws(() => process.kill(pid, 0), "the helper is gone");
  // The setting can only shorten the limit.
  assert.ok(readFileSync(join(dir, ".git/scripts/secret-scan-push.mjs"), "utf8").includes("Math.min(30_000"));
});

test("stopped during the wait (Control-C), it ends at once, refuses, and leaves nothing running", async () => {
  const pidFile = join(top, "helper.pid");
  write("../ssh.sh", `#!/bin/sh\necho $$ > '${pidFile}'\nsleep 25 &\nwait\n`);
  chmodSync(join(top, "ssh.sh"), 0o755);
  const tip = git("rev-parse", "HEAD").out.trim();
  const p = spawn("node", [join(dir, ".git/scripts/secret-scan-push.mjs"), "origin", "ssh://nowhere.invalid/x.git"], { cwd: dir, env: { ...env, GIT_SSH_COMMAND: join(top, "ssh.sh") }, stdio: ["pipe", "ignore", "ignore"] });
  const over = new Promise<number | null>((s) => p.on("exit", (code) => s(code)));
  p.stdin.end(`refs/heads/main ${tip} refs/heads/main ${"0".repeat(40)}\n`);
  for (let i = 0; i < 100 && !existsSync(pidFile); i++) await new Promise((s) => setTimeout(s, 100));
  await new Promise((s) => setTimeout(s, 200));
  const pid = Number(readFileSync(pidFile, "utf8"));
  p.kill("SIGINT");
  assert.equal(await over, 1);
  await new Promise((s) => setTimeout(s, 300));
  assert.throws(() => process.kill(pid, 0), "the helper is gone");
});

test("a pointer to another repository: its name is scanned, and a push that sends nothing asks nobody", () => {
  const token = shaped.alpacaKeyId();
  ok(git("update-index", "--add", "--cacheinfo", `160000,${git("rev-parse", "HEAD").out.trim()},sub-${token}`));
  ok(git("commit", "-q", "-m", "x"));
  refused(git("push", "-q", "origin", "main"), token, "alpaca key id");
  const zero = "0".repeat(40);
  const none = spawnSync("node", [join(dir, ".git/scripts/secret-scan-push.mjs"), "origin", join(top, "nowhere.git")], { cwd: dir, env, input: `(delete) ${zero} refs/heads/x ${git("rev-parse", "HEAD").out.trim()}\n`, encoding: "utf8", timeout: 20_000 });
  assert.equal(none.status, 0, none.stderr);
});

test("a remote that cannot be asked refuses the push and prints no address", () => {
  const tip = git("rev-parse", "HEAD").out.trim();
  const r = spawnSync("node", [join(dir, ".git/scripts/secret-scan-push.mjs"), "origin", join(top, "nowhere-user-pass.git")], { cwd: dir, env, input: `refs/heads/main ${tip} refs/heads/main ${"0".repeat(40)}\n`, encoding: "utf8", timeout: 60_000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /could not be asked.*Refusing the push/);
  assert.ok(!r.stderr.includes("nowhere"));
});

test("a clean merge, and a new branch of it, go through", () => {
  ok(git("checkout", "-q", "-b", "side"));
  commit("side.txt", "side\n");
  ok(git("checkout", "-q", "main"));
  commit("main.txt", "main\n");
  ok(git("merge", "-q", "--no-ff", "--no-edit", "side"));
  ok(git("push", "-q", "origin", "main"));
  ok(git("push", "-q", "origin", "main:refs/heads/copy"));
  assert.equal(remoteTip("refs/heads/copy"), git("rev-parse", "main").out.trim());
});

test("what the remote already has is not scanned again; ordinary pushes, a delete and an up to date push go through", () => {
  install("pre-commit");
  commit("a.txt", "bought 10 AAPL at 343.43\n");
  const r = git("push", "origin", "main");
  ok(r);
  assert.match(r.out, /SECRET SCAN \(push\): clean \(1 commits, 1 file versions, 0 local secret values checked\)/);
  assert.equal(remoteTip("main"), git("rev-parse", "main").out.trim());
  ok(git("push", "-q", "origin", "main"));
  ok(git("push", "-q", "origin", "main:refs/heads/gone"));
  ok(git("push", "-q", "origin", ":gone"));
  assert.equal(remoteTip("refs/heads/gone"), "");
});

test("a push to an address with no remote name leaves out what that address has", () => {
  commit("a.txt", "fine\n");
  const r = git("push", bare, "main:refs/heads/other");
  ok(r);
  assert.match(r.out, /clean \(1 commits, 1 file versions/);
  const other = join(top, "other.git");
  ok(run(top, "init", "-q", "--bare", other));
  const whole = git("push", other, "main");
  ok(whole);
  assert.match(whole.out, /clean \(2 commits, 2 file versions/);
});

test("it fails closed: the script missing, the patterns missing, or a list of refs that cannot be read", () => {
  const start = remoteTip("main");
  commit("a.txt", "fine\n");
  const script = join(dir, ".git/scripts/secret-scan-push.mjs");
  const direct = (input: string) => {
    const d = spawnSync("node", [script, "origin", bare], { cwd: dir, env, input, encoding: "utf8", timeout: 60_000 });
    assert.ok(!/Command failed|cat-file/.test(d.stderr), "no git command is printed");
    return d.status;
  };
  const tip = git("rev-parse", "HEAD").out.trim();
  const zero = "0".repeat(40);
  assert.equal(direct(`refs/heads/main ${tip} refs/heads/main ${zero}\n`), 0);
  assert.equal(direct("garbage\n"), 1);
  assert.equal(direct(`refs/heads/main ${"a".repeat(40)} refs/heads/main ${zero}\n`), 1, "an object that is not there");
  const blob = git("rev-parse", "HEAD:a.txt").out.trim();
  assert.equal(direct(`refs/tags/b ${blob} refs/tags/b ${zero}\n`), 1, "a tag on something that is not a commit");
  rmSync(join(dir, ".git/scripts/secret-patterns.mjs"));
  const r = git("push", "-q", "origin", "main");
  assert.notEqual(r.code, 0);
  assert.match(r.out, /Refusing the push/);
  rmSync(join(dir, ".git/scripts/secret-scan-push.mjs"));
  assert.notEqual(git("push", "-q", "origin", "main").code, 0);
  assert.equal(remoteTip("main"), start);
});

test("the commit check is untouched: both hooks exist, and neither calls the other", () => {
  const pre = readFileSync(join(repoRoot, ".githooks/pre-commit"), "utf8");
  const push = readFileSync(join(repoRoot, ".githooks/pre-push"), "utf8");
  assert.ok(pre.includes("scripts/secret-scan.mjs"));
  assert.ok(push.includes("scripts/secret-scan-push.mjs") && !push.includes("no-verify") && !push.includes("git config"));
  assert.ok(existsSync(join(repoRoot, "scripts/secret-scan.mjs")));
  // A hook that is not executable is skipped by git.
  for (const h of ["pre-commit", "pre-push"]) assert.ok((statSync(join(repoRoot, ".githooks", h)).mode & 0o111) !== 0, h);
});
