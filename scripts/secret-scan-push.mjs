// Secret scan of a push. Run by the pre-push hook (Michael, 2026-12-01: "runs the same secret scan on every commit about to be pushed, merges
// included, and refuses the push if it finds a key"). It is a second check beside the pre-commit scan, which it does not touch: git does not run
// the pre-commit hook on a merge commit, so a merge reached GitHub unscanned.
// The same rules: (1) every value in any stacks/*/.env.local (and strategy/.env.local when there, item C of 2026-12-09), (2) the key-shaped patterns from secret-patterns.mjs. No exemption marker. It never
// prints a matched secret, only the commit, file, line number and rule name.
// What it scans: for every commit being sent that the remote does not have, every file version that commit holds and some parent does not (for a
// merge: against each parent), each such file's name, and the commit's own text (message and names). An annotated tag's text and the pushed names
// too. A key added in one commit and removed in a later one is still found. What the remote has is asked of the remote itself (one request, at most
// LIST_MS), never taken from the tracking refs kept here, which can be stale or point elsewhere. Any error refuses the push (it fails closed), and no
// git command, address or error text is printed (an address can hold a token).
// Since 2026-12-02 (Michael: "the commit and push scans both scan file names, never print a path or name holding a key, compare quoted .env.local
// values without their quotes, refuse (never skip) a file they cannot read, and refuse past a time limit; the two leftovers fixed"): the key files
// are read by the same code as the commit scan's (secret-scan-common.mjs); folder names are scanned too, an empty folder's included; a hand-made
// receive-pack (a remote's receivepack or vcs setting, or git's --receive-pack or --exec on the command line) refuses the push, because the push
// would then go somewhere the question to the remote did not ask; the scan runs under a time limit (PUSH_SCAN_LIMIT_MS) and, like an interrupted
// scan, refuses past it; only a scan that finished prints "clean".
// Usage (git calls it): secret-scan-push.mjs <remote name> <remote address>, with "<local ref> <local id> <remote ref> <remote id>" lines on stdin.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const MAX_PRINTED = 50;
const MAX_TAG_DEPTH = 20;
const MAX_LIST_BYTES = 64 * 1024 * 1024;
// The remote is asked once, never again, for at most this long (an environment value can only make it shorter; the tests use that).
const LIST_MS = Math.min(30_000, Number(process.env.SECRET_SCAN_LIST_MS) > 0 ? Number(process.env.SECRET_SCAN_LIST_MS) : 30_000);
const here = dirname(fileURLToPath(import.meta.url));
const say = (s) => console.error(`SECRET SCAN (push): ${s}`);
const common = await import(pathToFileURL(join(here, "secret-scan-common.mjs")).href).catch(() => null);
if (common === null) {
  say("could not finish (a part of the scan is missing). Refusing the push.");
  process.exit(1);
}
const { guarded, isBody, report, startChild, exitAfterFlush, parentExit, keyRoots, readLocalValues, nameTrips, PUSH_SCAN_LIMIT_MS } = common;

// Replacement objects are switched off, so what is read is what is sent.
// git never asks for a password on the terminal here (a password program it is set up with can still be asked, within the limit above).
const env = { ...process.env, GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0" };
const gitWith = (opts, ...args) => execFileSync("git", args, { env, maxBuffer: 512 * 1024 * 1024, stdio: [opts.input === undefined ? "ignore" : "pipe", "pipe", "ignore"], ...opts }).toString("utf8");
const git = (...args) => gitWith({}, ...args);
// A reason of our own, safe to print (any other error's text is not printed).
const { Reason } = common;

// What the remote answers. In a process group of its own, so that at the limit (or if this check is stopped) the helpers git started (http, ssh, a
// password program) end with it and nothing is left running.
let askGroup = 0;
function askRemote(address) {
  return new Promise((done, fail) => {
    const p = spawn("git", ["ls-remote", "--upload-pack=git-upload-pack", "--", address], { env, stdio: ["ignore", "pipe", "ignore"], detached: true });
    // The time limit's parent ends this group too if it stops the scan, and this process ends it if the parent is gone.
    if (p.pid) {
      askGroup = p.pid;
      process.send({ group: p.pid });
    }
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

  // Values from every local key file: of the checkout being pushed from, of the one this script is in, and of a linked worktree's main checkout (a
  // worktree has no key file of its own). Read by the same code as the commit scan's (secret-scan-common.mjs).
  const secretValues = readLocalValues(keyRoots(git, here));

  let hits = 0;
  const hit = (where, what) => {
    hits++;
    if (hits <= MAX_PRINTED) say(`${where} ${what}`);
  };
  // What a name (of a file or a ref) trips. A name that trips a rule is never printed.
  const tripped = (name) => nameTrips(name, PATTERNS, secretValues);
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
    const address = process.argv[4] ?? ""; // after the script, the time limit's argument and the remote's name
    if (address === "") throw new Reason("no address from git");
    if (git("remote").split("\n").includes(address) || git("ls-remote", "--get-url", "--", address) !== `${address}\n`) throw new Reason("a git setting here would ask another repository than the one pushed to");
    if (handMadeReceivePack()) throw new Reason("a hand-made receive-pack (a receivepack or vcs setting, or --receive-pack or --exec) would send the push somewhere the scan did not ask");
    for (const line of (await askRemote(address)).split("\n")) if (isId(line.split("\t")[0])) has.add(line.split("\t")[0]);
  }
  // Only what is also here can be left out (a tip not here leaves more to scan, never less).
  const present = has.size === 0 ? [] : gitWith({ input: [...has].join("\n") + "\n" }, "cat-file", "--batch-check=%(objectname) %(objecttype)").split("\n").filter((l) => /^[0-9a-f]+ (commit|tag)$/.test(l)).map((l) => l.split(" ")[0]);
  const commits = tips.length === 0 ? [] : gitWith({ input: [...tips, ...present.map((x) => `^${x}`)].join("\n") + "\n" }, "rev-list", "--stdin").split("\n").filter(Boolean);

  const seen = new Set(); // file versions scanned (path and content id)
  const folders = new Set(); // folder names scanned (path and tree id)
  for (const c of commits) {
    const short = c.slice(0, 10);
    scan(git("cat-file", "commit", c), `commit ${short}, its own text`);
    // One record a changed file: ":<old mode> <new mode> <old id> <new id> <status>", then the path. A merge is compared with each parent.
    const fields = git("diff-tree", "-r", "-t", "--root", "--diff-merges=separate", "--no-commit-id", "--no-renames", "--no-abbrev", "--raw", "-z", c).split("\0");
    for (let i = 0; i + 1 < fields.length; i += 2) {
      const m = /^:\d+ (\d+) [0-9a-f]+ ([0-9a-f]+) ([A-Z])/.exec(fields[i]);
      if (!m) throw new Reason("git's list of changed files could not be read");
      if (m[3] === "D") continue;
      const path = fields[i + 1];
      const key = `${m[2]} ${path}`;
      if (m[1] === "040000") {
        // A folder (listed because of -t, an empty one included): only its name is scanned here; the files in it are listed on their own.
        if (folders.has(key)) continue;
        folders.add(key);
        for (const what of tripped(path)) hit(`commit ${short}, the name of a folder`, what);
        continue;
      }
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
    exitAfterFlush(1);
    return;
  }
  await report({ clean: `(${commits.length} commits, ${seen.size} file versions, ${secretValues.size} local secret values checked)` });
  exitAfterFlush(0);
}

// A receive-pack chosen by hand sends the push to whatever that command reaches, which need not be the repository the remote was asked about: a
// remote's receivepack setting (in any config file or a -c on the command line), a remote's vcs setting (another transport), or git push's own
// --receive-pack or --exec flag (git parses a shortened flag too, so any shortened form is refused). The flags are read from the command line of the
// git that runs this hook (the time limit's parent is between them); that line is never printed.
function handMadeReceivePack() {
  const r = spawnSync("git", ["config", "--get-regexp", "^remote\\..*\\.(receivepack|vcs)$"], { env, stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" });
  if (r.status === 0 && r.stdout.trim() !== "") return true;
  if (r.status !== 1) throw new Reason("git's settings could not be read");
  const ps = (...args) => execFileSync("ps", args, { stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" });
  const pusher = Number(ps("-o", "ppid=", "-p", String(process.ppid)).trim());
  if (!Number.isInteger(pusher) || pusher <= 0) throw new Reason("the push's command line could not be read");
  const words = ps("-ww", "-o", "args=", "-p", String(pusher)).trim().split(/\s+/);
  return words.some((w) => {
    const flag = /^--([a-z-]+)(=|$)/.exec(w);
    return flag !== null && ("receive-pack".startsWith(flag[1]) || "exec".startsWith(flag[1]));
  });
}

if (isBody()) {
  await startChild({ limitMs: PUSH_SCAN_LIMIT_MS, prefix: "SECRET SCAN (push): ", refusal: "Refusing the push. Nothing was sent.", cleanup: () => {
    if (askGroup > 0) {
      try {
        process.kill(-askGroup, "SIGKILL");
      } catch {
        /* already over */
      }
    }
  } });
  run().catch((err) => {
    say(`could not finish (${err instanceof Reason ? err.message : "a git command or a file read failed"}). Refusing the push.`);
    exitAfterFlush(1);
  });
} else {
  const code = await guarded({
    script: fileURLToPath(import.meta.url),
    args: process.argv.slice(2),
    limitMs: PUSH_SCAN_LIMIT_MS,
    say,
    sayClean: (summary) => say(`clean ${summary}`),
    refusal: "Refusing the push. Nothing was sent.",
  });
  parentExit(code);
}
