// What the commit scan (secret-scan.mjs) and the push scan (secret-scan-push.mjs) share, so the two cannot drift apart (Michael, 2026-12-01: "kept
// identical in how they read .env.local"; 2026-12-02: "the commit and push scans both scan file names, never print a path or name holding a key,
// compare quoted .env.local values without their quotes, refuse (never skip) a file they cannot read, and refuse past a time limit").
//
// 1. readLocalValues: the values of every stacks/*/.env.local and of strategy/.env.local when it is there (Michael, 2026-12-09), read the same way by both scans.
// 2. nameTrips: what a name (a file's whole path, a folder's, a branch's) trips. A name that trips is never printed by either scan.
// 3. guarded: the time limit and the interrupt. Each scan runs its work in a child process; this parent stops it at the limit, or when the scan is
//    interrupted (Control-C, a hang-up, a stop), and refuses. Only this parent prints the "clean" line, and only after the child has finished and
//    reported, so an interrupted or timed-out scan can never say "clean". The limits are constants here, with no environment value or argument that
//    changes them; a test passes its own limit to guarded() in its own process.
import { spawn } from "node:child_process";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";

// Measured on 2026-12-02 by the builder of this change (a scratch clone of this repository, made-up key values, the Mac busy with other test runs
// at times): the largest commit scan took at most 9.1 s (the whole tree, 355 files, staged as new) and the largest push scan at most 160 s (all of
// main's history, 791 commits, to an empty remote; a merge of a 6,000-line branch took under 4 s). The commit limit is more than 10 times its largest
// measured time, except the push limit: 10 minutes, about 4 times the 160 s worst case (group 2's request in round 1, 2026-12-02), because that
// worst case is a whole-history push, which is refused today anyway (old test files of 2026-10-30); a branch push takes under 4 s.
export const COMMIT_SCAN_LIMIT_MS = 5 * 60_000;
export const PUSH_SCAN_LIMIT_MS = 10 * 60_000;

// Shorter values are not compared, to avoid false hits (as before).
const MIN_VALUE_LENGTH = 12;

// A reason of our own, safe to print. No other error's text is ever printed (it can hold a path, an address or a command).
export class Reason extends Error {}

const absent = (err) => err && (err.code === "ENOENT" || err.code === "ENOTDIR");

// Every form of one value that is compared: the value as written (after the "=", trimmed, as before), and, when it is written in quotes (single or
// double, with or without a comment after them), the value without its quotes; when it is not quoted and has a " #" comment, the part before it.
export function valueForms(line) {
  if (line.startsWith("#")) return [];
  const eq = line.indexOf("=");
  if (eq < 1) return [];
  const raw = line.slice(eq + 1).trim();
  const forms = new Set([raw]);
  const quoted = /^(["'])(.*)\1(\s+#.*)?$/.exec(raw);
  if (quoted) forms.add(quoted[2]);
  else if (/\s#/.test(raw)) forms.add(raw.slice(0, raw.search(/\s#/)).trim());
  return [...forms].filter((v) => v.length >= MIN_VALUE_LENGTH);
}

// The checkouts whose key files are read: the one being committed or pushed from, the one the script is in, and the main checkout of a linked
// worktree (a worktree has no key file of its own). Folders that do not exist are left out by readLocalValues.
export function keyRoots(git, scriptDir) {
  const roots = [git("rev-parse", "--show-toplevel").trim(), resolve(scriptDir, "..")];
  const common = resolve(git("rev-parse", "--path-format=absolute", "--git-common-dir").trim());
  if (common.endsWith("/.git")) roots.push(dirname(common));
  return [...new Set(roots)];
}

// Values from every stacks/*/.env.local under the given roots, and from strategy/.env.local there when it is there (item C of 2026-12-09). A key file (or the stacks folder) that is not there is fine: a worktree or a fresh
// clone has none. One that is there but cannot be read (no permission, a folder in its place, a link to nothing) refuses the scan, and so does a
// stack folder or stacks folder that cannot be looked into.
export function readLocalValues(roots) {
  const values = new Set();
  for (const root of roots) {
    const stacksDir = join(root, "stacks");
    let stacks = [];
    try {
      stacks = readdirSync(stacksDir, { withFileTypes: true });
    } catch (err) {
      // No stacks folder: nothing to read there, but the strategy key file below is still looked for (item C of 2026-12-09).
      if (!absent(err)) throw new Reason("a stacks folder could not be read");
    }
    for (const entry of stacks) {
      const file = join(stacksDir, entry.name, ".env.local");
      try {
        lstatSync(file);
      } catch (err) {
        if (absent(err)) continue; // not there (or "stacks/<name>" is a file, not a folder)
        throw new Reason("a stack's folder could not be read");
      }
      let text;
      try {
        text = readFileSync(file, "utf8");
      } catch {
        throw new Reason("a .env.local file is there but could not be read");
      }
      for (const line of text.split("\n")) for (const v of valueForms(line)) values.add(v);
    }
    // Michael's item C of 2026-12-09 (evening), the strategy clone's stack side: the strategy folder's key file too, when it is there (stricter
    // only: more values to refuse, none less). Read exactly like a stack's: not there is fine; there but unreadable refuses the scan.
    const strategyFile = join(root, "strategy", ".env.local");
    let strategyThere = true;
    try {
      lstatSync(strategyFile);
    } catch (err) {
      if (!absent(err)) throw new Reason("the strategy folder could not be read");
      strategyThere = false;
    }
    if (strategyThere) {
      let text;
      try {
        text = readFileSync(strategyFile, "utf8");
      } catch {
        throw new Reason("a .env.local file is there but could not be read");
      }
      for (const line of text.split("\n")) for (const v of valueForms(line)) values.add(v);
    }
  }
  return values;
}

// What a name trips: the rules it matches and whether it holds a local value. Only the rule names are returned, never the matched text.
export function nameTrips(name, PATTERNS, values) {
  const out = PATTERNS.filter(([, re]) => re.test(name)).map(([rule]) => `matches rule "${rule}"`);
  for (const v of values) {
    if (name.includes(v)) {
      out.push("contains a value from a .env.local file");
      break;
    }
  }
  return out;
}

// Is this process the child doing a scan's work? Only when guarded() started it: with its message channel AND the argument guarded() adds. Either
// alone is not enough (a stray channel, or a remote named like the argument, leaves the scan under its parent's limit).
export const BODY_ARG = "--scan-body-under-time-limit";
export const isBody = () => typeof process.send === "function" && process.argv[2] === BODY_ARG;

// In the child: report the result to the parent and end. "clean" carries the summary the parent prints.
export function report(message) {
  return new Promise((done) => {
    process.send(message, () => done());
  });
}

// In the child: end with this exit code once everything written to standard error has gone out (into a pipe, writes can still be queued; a plain
// process.exit would drop them, and the end of a long list of hits was lost that way in group 2's runs).
export function exitAfterFlush(code) {
  process.exitCode = code;
  process.stderr.write("", () => process.exit(code));
}

// The child's own limit, a little above its parent's: if the parent is killed outright, nothing else would stop the child. A timer in the child
// itself cannot fire while the scan is busy (one long line can hold it for minutes), so the limit runs in a thread of its own, which ends the whole
// process at once (SIGKILL: a non-zero end, and never a "clean" line, which only the parent prints).
export const CHILD_EXTRA_MS = 60_000;
export function childBackstop(ms, line) {
  const code = `const { writeSync } = require("node:fs");
const { workerData } = require("node:worker_threads");
setTimeout(() => {
  try { writeSync(2, workerData.line + "\\n"); } catch {}
  process.kill(workerData.pid, "SIGKILL");
}, workerData.ms);`;
  return import("node:worker_threads").then(({ Worker }) => {
    const w = new Worker(code, { eval: true, workerData: { ms, line, pid: process.pid }, stdout: false, stderr: false });
    w.unref();
    return w;
  });
}

// In the child: the backstop above, and an end as soon as the parent is gone (the parent never prints "clean" for a child it no longer watches,
// so nothing is lost).
export async function startChild({ limitMs, prefix, refusal, cleanup = () => {} }) {
  await childBackstop(limitMs + CHILD_EXTRA_MS, `${prefix}stopped by its own time limit (its parent was gone or did not stop it), so nothing is known to be clean. ${refusal}`);
  process.on("disconnect", () => {
    try {
      cleanup();
    } finally {
      exitAfterFlush(1);
    }
  });
}

// In the parent: end with this code once its own lines and the child's relayed lines have gone out (at most 10 s more).
export function parentExit(code) {
  process.exitCode = code;
  setTimeout(() => process.exit(code), 10_000).unref();
  process.stderr.write("", () => process.stdout.write("", () => process.exit(code)));
}

// The parent. Runs `script` with BODY_ARG and `args` as a child in a process group of its own, standard input passed through, and returns the exit
// code for the scan: 0 only when the child finished, exited 0 and reported "clean" within the limit, with no interrupt. On the limit or an
// interrupt it ends the child's group (and any group the child reported it started, such as the push scan's question to the remote), says why in
// plain words, and returns 1. `say` prints one line; `sayClean` prints the clean line. `input` (tests only) is given to the child instead of this
// process's own standard input.
export function guarded({ script, args, limitMs, cwd = process.cwd(), say, sayClean, refusal, handleSignals = true, input }) {
  return new Promise((finish) => {
    let over = false;
    let summary = null;
    const groups = new Set();
    let child;
    const killGroup = (pid, signal) => {
      try {
        process.kill(-pid, signal);
      } catch {
        /* already over */
      }
    };
    const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
    const handlers = new Map();
    const done = (code) => {
      clearTimeout(timer);
      for (const [s, h] of handlers) process.off(s, h);
      finish(code);
    };
    const stop = (why) => {
      if (over) return;
      over = true;
      for (const g of groups) killGroup(g, "SIGKILL");
      if (child && child.pid) killGroup(child.pid, "SIGTERM");
      say(`${why} ${refusal}`);
      // The child gets half a second to end its own helpers, then its whole group is ended, and so is any group it reported meanwhile.
      setTimeout(() => {
        if (child && child.pid) killGroup(child.pid, "SIGKILL");
        for (const g of groups) killGroup(g, "SIGKILL");
        done(1);
      }, 500);
    };
    const timer = setTimeout(() => stop(`stopped at its time limit (${Math.round(limitMs / 1_000)} s) before the scan was finished, so nothing is known to be clean.`), limitMs);
    if (handleSignals) {
      for (const s of signals) {
        const h = () => stop(`interrupted (${s}) before the scan was finished, so nothing is known to be clean.`);
        handlers.set(s, h);
        process.on(s, h);
      }
    }
    try {
      // The child's lines come through this process (a process group of its own must not write to a terminal itself: with "stty tostop" it
      // would be stopped).
      child = spawn(process.execPath, [script, BODY_ARG, ...args], { cwd, stdio: [input === undefined ? "inherit" : "pipe", "ignore", "pipe", "ipc"], detached: true });
      child.stderr.on("data", (d) => process.stderr.write(d));
      if (input !== undefined) {
        child.stdin.on("error", () => {});
        child.stdin.end(input);
      }
    } catch {
      stop("could not start.");
      return;
    }
    child.on("message", (m) => {
      if (m && typeof m === "object" && Number.isInteger(m.group) && m.group > 0) groups.add(m.group);
      if (m && typeof m === "object" && typeof m.clean === "string") summary = m.clean;
    });
    child.on("error", () => stop("could not start."));
    child.on("close", (code, signal) => {
      if (over) return;
      over = true; // a child that finished has already ended its own helpers (the push scan's question ends its group when it closes)
      if (code === 0 && summary !== null) {
        sayClean(summary);
        done(0);
      } else {
        if (code === 0) say(`did not report a result. ${refusal}`);
        else if (signal) {
          // Ended from outside: it could not end its own helpers.
          for (const g of groups) killGroup(g, "SIGKILL");
          say(`ended before it was finished (${signal}), so nothing is known to be clean. ${refusal}`);
        } else say(`ended with a refusal (see above). ${refusal}`); // always said here, even if the scan's own lines were lost
        done(1);
      }
    });
  });
}
