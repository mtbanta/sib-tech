// Secret scan. Run by the pre-commit hook. Refuses the commit if staged content holds a secret.
// Two checks: (1) every value in any stacks/*/.env.local (and strategy/.env.local when there, item C of 2026-12-09) appears in staged content or in a staged file's name, (2) key-shaped patterns from
// secret-patterns.mjs, in content and in names. There is no exemption marker: a rule cannot be skipped for a line or a folder.
// It never prints a matched secret, and never a file's name or path that holds one (Michael, 2026-12-01 and 2026-12-02): a file whose whole path
// (folders included) trips a rule is shown only by its place in the list. Other names are printed as quoted text, so a name cannot forge a line.
// A file that cannot be read refuses the commit (it is never skipped), and so does a key file that is there but cannot be read. The scan runs
// under a time limit (COMMIT_SCAN_LIMIT_MS in secret-scan-common.mjs): past it, or if it is interrupted, it refuses and says so; only a scan
// that finished prints "clean". The key files are read exactly as the push scan reads them (secret-scan-common.mjs).
// Usage: node scripts/secret-scan.mjs          scans the staged files (the pre-commit hook)
//        node scripts/secret-scan.mjs --tree   scans every file git tracks, for a full check
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, readlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const say = (s) => console.error(`SECRET SCAN: ${s}`);
const common = await import(pathToFileURL(join(here, "secret-scan-common.mjs")).href).catch(() => null);
if (common === null) {
  say("could not finish (a part of the scan is missing). Refusing the commit.");
  process.exit(1);
}
const { Reason, guarded, isBody, report, startChild, exitAfterFlush, parentExit, keyRoots, readLocalValues, nameTrips, COMMIT_SCAN_LIMIT_MS } = common;
// At most this many hits are printed (as in the push scan); the count covers them all.
const MAX_PRINTED = 50;

// git's own error text is never shown (it can name a file).
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });

async function body() {
  await startChild({ limitMs: COMMIT_SCAN_LIMIT_MS, prefix: "SECRET SCAN: ", refusal: "Refusing the commit." });
  const scanTree = process.argv.includes("--tree");
  const { PATTERNS } = await import(pathToFileURL(join(here, "secret-patterns.mjs")).href);
  const root = git("rev-parse", "--show-toplevel").trim();
  const secretValues = readLocalValues(keyRoots(git, here));

  // Each entry: mode and path. Staged: everything but deletions (type changes too). Tree: every tracked file.
  const entries = (scanTree ? git("ls-files", "-s", "-z") : git("diff", "--cached", "--raw", "--no-abbrev", "--no-renames", "--diff-filter=d", "-z"))
    .split("\0")
    .filter(Boolean);
  const files = [];
  if (scanTree) {
    for (const e of entries) {
      const m = /^(\d+) [0-9a-f]+ \d+\t([\s\S]*)$/.exec(e);
      if (!m) throw new Reason("git's list of files could not be read");
      files.push({ mode: m[1], path: m[2] });
    }
  } else {
    for (let i = 0; i < entries.length; i += 2) {
      const m = /^:\d+ (\d+) [0-9a-f]+ [0-9a-f]+ [A-Z]/.exec(entries[i]);
      if (!m || i + 1 >= entries.length) throw new Reason("git's list of staged files could not be read");
      files.push({ mode: m[1], path: entries[i + 1] });
    }
  }

  let hits = 0;
  const hit = (where, what) => {
    hits++;
    if (hits <= MAX_PRINTED) console.error(`SECRET SCAN: ${where} ${what}`);
  };
  files.forEach(({ mode, path }, n) => {
    const name = nameTrips(path, PATTERNS, secretValues);
    const shown = name.length > 0 ? `file number ${n + 1} in the list (its name is not shown)` : JSON.stringify(path);
    for (const what of name) hit(`${shown}, its name,`, what);
    if (mode === "160000") return; // a pointer to another repository: its name is scanned above, it has no content here
    let text;
    try {
      if (!scanTree) text = git("show", `:${path}`);
      else if (lstatSync(join(root, path)).isSymbolicLink()) {
        // A link: what it points to (the text git stores), and, as before, the content of the file it leads to. A link that leads nowhere, or to
        // a folder, has only its text; one that leads to something that cannot be read refuses.
        text = readlinkSync(join(root, path), "utf8");
        try {
          text += `\n${readFileSync(join(root, path), "utf8")}`;
        } catch (err) {
          if (!err || (err.code !== "ENOENT" && err.code !== "EISDIR")) throw err;
        }
      } else text = readFileSync(join(root, path), "utf8");
    } catch {
      throw new Reason(`${shown} could not be read`);
    }
    if (text.includes("\0")) return; // binary (as before)
    text.split("\n").forEach((line, i) => {
      for (const v of secretValues) if (line.includes(v)) hit(`${shown}:${i + 1}`, "contains a value from a .env.local file");
      for (const [rule, re] of PATTERNS) if (re.test(line)) hit(`${shown}:${i + 1}`, `matches rule "${rule}"`);
    });
  });
  if (hits > 0) {
    if (hits > MAX_PRINTED) console.error(`SECRET SCAN: ... and ${hits - MAX_PRINTED} more`);
    console.error(`SECRET SCAN: refusing the commit (${hits} hit${hits === 1 ? "" : "s"}). Remove the secret, then commit again.`);
    exitAfterFlush(1);
    return;
  }
  await report({ clean: `(${files.length} files, ${secretValues.size} local secret values checked)` });
  exitAfterFlush(0);
}

if (isBody()) {
  body().catch((err) => {
    say(`could not finish (${err instanceof Reason ? err.message : "a git command or a file read failed"}). Refusing the commit.`);
    exitAfterFlush(1);
  });
} else {
  const code = await guarded({
    script: fileURLToPath(import.meta.url),
    args: process.argv.slice(2),
    limitMs: COMMIT_SCAN_LIMIT_MS,
    say,
    sayClean: (summary) => console.log(`SECRET SCAN: clean ${summary}`),
    refusal: "Refusing the commit.",
  });
  parentExit(code);
}
