// Secret scan of a push. Run by the pre-push hook (Michael, 2026-12-01: "runs the same secret scan on every commit about to be pushed, merges
// included, and refuses the push if it finds a key"). It is a second check beside the pre-commit scan, which it does not touch: git does not run
// the pre-commit hook on a merge commit, so a merge reached GitHub unscanned.
// The same rules: (1) every value in any stacks/*/.env.local, (2) the key-shaped patterns from secret-patterns.mjs. No exemption marker. It never
// prints a matched secret, only the commit, file, line number and rule name.
// What it scans: for every commit being sent that the remote does not have, every file version that commit holds and some parent does not (for a
// merge: against each parent), each such file's name, and the commit's own text (message and names). An annotated tag's text and the pushed names
// too. A key added in one commit and removed in a later one is still found. What the remote has is asked of the remote itself (one request, at most
// LIST_MS), never taken from the tracking refs kept here, which can be stale or point elsewhere. Any error refuses the push (it fails closed), and no
// git command, address or error text is printed (an address can hold a token).
// Usage (git calls it): secret-scan-push.mjs <remote name> <remote address>, with "<local ref> <local id> <remote ref> <remote id>" lines on stdin.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const MAX_PRINTED = 50;
const MAX_TAG_DEPTH = 20;
const MAX_LIST_BYTES = 64 * 1024 * 1024;
// The remote is asked once, never again, for at most this long (an environment value can only make it shorter; the tests use that).
const LIST_MS = Math.min(30_000, Number(process.env.SECRET_SCAN_LIST_MS) > 0 ? Number(process.env.SECRET_SCAN_LIST_MS) : 30_000);
const here = dirname(fileURLToPath(import.meta.url));
const say = (s) => console.error(`SECRET SCAN (push): ${s}`);

// Replacement objects are switched off, so what is read is what is sent.
// git never asks for a password on the terminal here (a password program it is set up with can still be asked, within the limit above).
const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0" };
const gitWith = (opts, ...args) => execFileSync("git", args, { env, maxBuffer: 512 * 1024 * 1024, stdio: [opts.input === undefined ? "ignore" : "pipe", "pipe", "ignore"], ...opts }).toString("utf8");
const git = (...args) => gitWith({}, ...args);
// A reason of our own, safe to print (any other error's text is not printed).
class Reason extends Error {}

// What the remote answers. In a process group of its own, so that at the limit (or if this check is stopped) the helpers git started (http, ssh, a
// password program) end with it and nothing is left running.
function askRemote(address) {
  return new Promise((done, fail) => {
    const p = spawn("git", ["ls-remote", "--upload-pack=git-upload-pack", "--", address], { env, stdio: ["ignore", "pipe", "ignore"], detached: true });
    const end = () => {
      try {
        process.kill(-p.pid, "SIGKILL");
      } catch {
        /* already over */
      }
    };
    const no = () => {
      clearTimeout(limit);
      end();
      fail(new Reason(`the remote could not be asked what it has (at most ${LIST_MS / 1_000} s)`));
    };
    const limit = setTimeout(no, LIST_MS);
    for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(s, () => (end(), process.exit(1)));
    const parts = [];
    let size = 0;
    p.stdout.on("data", (d) => ((size += d.length) > MAX_LIST_BYTES ? no() : parts.push(d)));
    p.on("error", no);
    p.on("close", (code) => {
      clearTimeout(limit);
      end();
      if (code === 0) done(Buffer.concat(parts).toString("utf8"));
      else no();
    });
  });
}
const isNone = (id) => /^0+$/.test(id);
const isId = (id) => /^[0-9a-f]{40,64}$/.test(id);

async function run() {
  const { PATTERNS } = await import(pathToFileURL(join(here, "secret-patterns.mjs")).href);

  // Values from every local key file: of the checkout being pushed from, and of the one this script is in (a linked worktree has no key file of its
  // own). Short values (under 12 characters) are skipped to avoid false hits, as in the pre-commit scan.
  const secretValues = new Set();
  for (const root of new Set([git("rev-parse", "--show-toplevel").trim(), join(here, "..")])) {
    const stacksDir = join(root, "stacks");
    if (!existsSync(stacksDir)) continue;
    for (const stack of readdirSync(stacksDir)) {
      const file = join(stacksDir, stack, ".env.local");
      if (!existsSync(file)) continue;
      for (const line of readFileSync(file, "utf8").split("\n")) {
        if (line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq < 1) continue;
        const value = line.slice(eq + 1).trim();
        if (value.length >= 12) secretValues.add(value);
      }
    }
  }

  let hits = 0;
  const hit = (where, what) => {
    hits++;
    if (hits <= MAX_PRINTED) say(`${where} ${what}`);
  };
  // What a name (of a file or a ref) trips. A name that trips a rule is never printed.
  const tripped = (name) => [...PATTERNS.filter(([, re]) => re.test(name)).map(([rule]) => `matches rule "${rule}"`), ...([...secretValues].some((v) => name.includes(v)) ? ["contains a value from a .env.local file"] : [])];
  const scan = (text, where) => {
    text.split("\n").forEach((line, i) => {
      for (const v of secretValues) if (line.includes(v)) hit(`${where}:${i + 1}`, "contains a value from a .env.local file");
      for (const [name, re] of PATTERNS) if (re.test(line)) hit(`${where}:${i + 1}`, `matches rule "${name}"`);
    });
  };

  const refs = readFileSync(0, "utf8").split("\n").filter(Boolean);
  const has = new Set(); // what the remote already has: each pushed ref's old tip (git had it from the remote a moment ago), and what it answers below
  const tips = [];
  for (const line of refs) {
    const parts = line.split(" ");
    const localId = parts.at(-3) ?? "";
    const remoteRef = parts.at(-2) ?? "";
    const remoteId = parts.at(-1) ?? "";
    if (parts.length < 4 || !isId(localId) || !isId(remoteId)) throw new Reason("git's list of refs could not be read");
    if (isNone(localId)) continue; // a delete sends nothing
    for (const what of tripped(remoteRef)) hit("the name of a pushed branch or tag", what);
    if (!isNone(remoteId)) has.add(remoteId);
    let id = localId;
    for (let depth = 0; git("cat-file", "-t", id).trim() === "tag"; depth++) {
      if (depth >= MAX_TAG_DEPTH) throw new Reason("a tag of tags too deep");
      const text = git("cat-file", "tag", id);
      scan(text, `tag ${id.slice(0, 10)}`);
      id = /^object ([0-9a-f]+)$/m.exec(text)[1];
    }
    if (git("cat-file", "-t", id).trim() !== "commit") throw new Reason("a ref that is not a commit");
    tips.push(id);
  }
  // Asked only when something is to be sent, and only at the very address git is pushing to: a setting here that would turn that address into another
  // (a rewrite rule, or a remote that has it for a name) refuses the push.
  if (tips.length > 0) {
    const address = process.argv[3] ?? "";
    if (address === "") throw new Reason("no address from git");
    if (git("remote").split("\n").includes(address) || git("ls-remote", "--get-url", "--", address) !== `${address}\n`) throw new Reason("a git setting here would ask another repository than the one pushed to");
    for (const line of (await askRemote(address)).split("\n")) if (isId(line.split("\t")[0])) has.add(line.split("\t")[0]);
  }
  // Only what is also here can be left out (a tip not here leaves more to scan, never less).
  const present = has.size === 0 ? [] : gitWith({ input: [...has].join("\n") + "\n" }, "cat-file", "--batch-check=%(objectname) %(objecttype)").split("\n").filter((l) => /^[0-9a-f]+ (commit|tag)$/.test(l)).map((l) => l.split(" ")[0]);
  const commits = tips.length === 0 ? [] : gitWith({ input: [...tips, ...present.map((x) => `^${x}`)].join("\n") + "\n" }, "rev-list", "--stdin").split("\n").filter(Boolean);

  const seen = new Set(); // file versions scanned (path and content id)
  for (const c of commits) {
    const short = c.slice(0, 10);
    scan(git("cat-file", "commit", c), `commit ${short}, its own text`);
    // One record a changed file: ":<old mode> <new mode> <old id> <new id> <status>", then the path. A merge is compared with each parent.
    const fields = git("diff-tree", "-r", "--root", "--diff-merges=separate", "--no-commit-id", "--no-renames", "--no-abbrev", "--raw", "-z", c).split("\0");
    for (let i = 0; i + 1 < fields.length; i += 2) {
      const m = /^:\d+ (\d+) [0-9a-f]+ ([0-9a-f]+) ([A-Z])/.exec(fields[i]);
      if (!m) throw new Reason("git's list of changed files could not be read");
      if (m[3] === "D") continue;
      const path = fields[i + 1];
      const key = `${m[2]} ${path}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const name = tripped(path);
      for (const what of name) hit(`commit ${short}, the name of the file with content ${m[2].slice(0, 10)}`, what);
      if (m[1] === "160000") continue; // a pointer to another repository: no content here
      const text = git("cat-file", "blob", m[2]);
      if (text.includes("\0")) continue; // binary
      scan(text, `commit ${short}, ${name.length > 0 ? `the file with content ${m[2].slice(0, 10)}` : JSON.stringify(path)}`);
    }
  }

  if (hits > 0) {
    if (hits > MAX_PRINTED) say(`... and ${hits - MAX_PRINTED} more`);
    say(`refusing the push (${hits} hit${hits === 1 ? "" : "s"}). Nothing was sent. Stop and tell Michael: removing it in a later commit is not enough, because the earlier commit would still be sent.`);
    process.exit(1);
  }
  say(`clean (${commits.length} commits, ${seen.size} file versions, ${secretValues.size} local secret values checked)`);
}

run().catch((err) => {
  say(`could not finish (${err instanceof Reason ? err.message : "a git command or a file read failed"}). Refusing the push.`);
  process.exit(1);
});
