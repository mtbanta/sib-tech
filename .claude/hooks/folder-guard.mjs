#!/usr/bin/env node
// folder-guard.mjs: the sib-tech folder guard, a Claude Code PreToolUse hook.
// Folder safety, stage 1, rules 2 and 3 (builds/c2-proposal-2026-12-02-folder-safety.md), approved by Michael
// on 2026-12-03 (about 7:15 AM). Registered in .claude/settings.json for Bash, Read, Grep, Glob, Write, Edit and
// NotebookEdit, in the main session and in every subagent.
//
// What it does: reads one tool call as JSON on stdin and exits 0 (allow, no output) or 2 (refuse, one line on
// stderr naming the rule and at most the offending path). Input that is not valid JSON, input that names no
// tool, and any error inside the guard are refused (fail closed).
//   rule a: Read, Grep and Glob stay inside the project and this project's scratch folders (a subagent never
//           reads tasks/; the main session reads only its own session's tasks/).
//   rule b: a shell command names no path in the home folder outside the project (~/.fly only for the fly program,
//           ~/.gitconfig only for git); a bare cd (which goes home) is refused; so is a relative path the guard
//           cannot place (after a cd to an unknown folder).
//   rule c: no search or listing started at /, /Users, the home folder, the data volume or /Volumes.
//   rule d: in shell commands, claude temporary folders: only this project's; task output folders never for a
//           subagent and only the session's own for the main session.
//   rule e: the settings files and this guard are changed by Michael by hand, never by a tool call.
//   rule f: Write, Edit and NotebookEdit stay inside the project and this project's scratch folders. Pending
//           Michael's ruling: the project's auto-memory folder (~/.claude/projects/-Users-mtbanta-Projects-sib-tech/
//           memory/) is left writable by Write and Edit as built; Read and shell commands there are refused.
//
// It never reads, lists or writes any file; it reads only stdin.
//
// How it reads a shell command: quote aware, split into simple commands at ; & | && || newlines ( ) $( ) and
// backticks; $HOME, ${HOME}, ~ and ~mtbanta mean the home folder, $USER and ${USER} mean mtbanta, $PWD and
// $OLDPWD the folder it tracks, $CLAUDE_PROJECT_DIR the project; any other variable, $( ) or backtick is a
// wildcard that may match anything; braces are expanded; cd is followed, and a cd that may not have happened
// (in a subshell, a pipeline, after || or once its && chain ends) leaves every folder it could be in.
//
// Honest limits:
// - It reads only the call's text. A command that builds a path at run time (a variable set in an earlier call, a
//   script that joins strings, a program that reads its own settings) can slip past it. Stage 2 (the sandbox) is
//   the stronger fence.
// - It does not resolve symbolic links (no file system calls). /tmp and /private/tmp, the data volume's
//   /System/Volumes/Data prefix and /Volumes/<name> are matched by their text.
// - Paths are compared without regard to letter case, because the Mac's disk ignores case.
// - git commands that change files without naming them (a branch checkout, a merge, a reset, a stash) are not seen
//   by rule e.
// - Text that merely mentions a home folder path (a commit message, a heredoc for a log entry) is refused too:
//   the guard cannot tell a mention from a use.

const HOME = "/Users/mtbanta";
const DEFAULT_PROJECT = "/Users/mtbanta/Projects/sib-tech";
const TMPROOT = "/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech";
const CLAUDE_TMP = "/private/tmp/claude-501";
const MEMORY = "/Users/mtbanta/.claude/projects/-Users-mtbanta-Projects-sib-tech/memory";

const MSG = {
  a: "folder-guard: refused by rule a (Read, Grep and Glob stay inside ~/Projects/sib-tech and the scratch folder)",
  b: "folder-guard: refused by rule b (no path in the home folder outside ~/Projects/sib-tech)",
  bcd: "folder-guard: refused by rule b (a bare cd goes to the home folder)",
  bunk: "folder-guard: refused by rule b (a relative path from a folder the guard cannot know; use a full path)",
  bvar: "folder-guard: refused by rule b (a ${HOME...} or ${USER...} form the guard cannot read)",
  c: "folder-guard: refused by rule c (no search or listing started at / or the home folder)",
  d: "folder-guard: refused by rule d (claude temporary folders: only this project's; task outputs only this session's own, never from a subagent)",
  e: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand)",
  f: "folder-guard: refused by rule f (Write, Edit and NotebookEdit stay inside ~/Projects/sib-tech and the scratch folder)",
  json: "folder-guard: refused (fail closed): the hook input was not valid JSON",
  tool: "folder-guard: refused (fail closed): the hook input names no tool",
};

// Markers inside word text: the tracked folder, the previous folder, and an unknown folder (safe or not).
const PWD_M = "";
const OLD_M = "";
const UNK_SAFE_M = "";
const UNK_UNSAFE_M = "";
// Folder entries that are not known paths.
const SAFE = "?safe";
const UNSAFE = "?unsafe";

class Refusal extends Error {}
function refuse(msg, p) {
  throw new Refusal(p === undefined ? msg : `${msg}: ${show(p)}`);
}
function show(p) {
  const s = String(p).replace(/[-]/g, "?");
  return s.length > 300 ? s.slice(0, 300) + "..." : s;
}

// ---------- paths ----------

function lowerSegs(p) {
  return p.toLowerCase().split("/").filter(Boolean);
}

// Lexical normalisation of an absolute path: ".", "..", repeated slashes, /Volumes/<name>, the data volume
// prefix, /tmp.
function canon(abs) {
  const out = [];
  for (const s of abs.split("/")) {
    if (s === "" || s === ".") continue;
    if (s === "..") out.pop();
    else out.push(s);
  }
  for (let k = 0; k < 4; k++) {
    const l0 = (out[0] ?? "").toLowerCase();
    if (l0 === "volumes" && out.length >= 2) out.splice(0, 2);
    else if (l0 === "system" && (out[1] ?? "").toLowerCase() === "volumes" && (out[2] ?? "").toLowerCase() === "data") out.splice(0, 3);
    else break;
  }
  if ((out[0] ?? "").toLowerCase() === "tmp") out.unshift("private");
  return "/" + out.join("/");
}

const HOME_S = lowerSegs(HOME);
const TMP_S = lowerSegs(TMPROOT);
const CLAUDE_TMP_S = lowerSegs(CLAUDE_TMP);
const FLY_S = lowerSegs(HOME + "/.fly");
const GITCONFIG_S = lowerSegs(HOME + "/.gitconfig");
const MEMORY_S = lowerSegs(MEMORY);
const DATA_S = lowerSegs("/System/Volumes/Data");
const VOLUMES_S = lowerSegs("/Volumes");

// A segment holding a wildcard, a brace, a variable or a backtick may match anything (or a pattern).
function isGlob(seg) {
  return /[*?[\]{}$`]/.test(seg);
}

function segMatch(pat, lit) {
  if (!isGlob(pat)) return pat === lit;
  if (/[{}$`]/.test(pat)) return true;
  let re = "^";
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === "*") re += ".*";
    else if (c === "?") re += ".";
    else if (c === "[") {
      const j = pat.indexOf("]", i + 2);
      if (j < 0) re += "\\[";
      else {
        let cls = pat.slice(i + 1, j);
        if (cls.startsWith("!")) cls = "^" + cls.slice(1);
        re += "[" + cls.replace(/\\/g, "\\\\") + "]";
        i = j;
      }
    } else re += c.replace(/[.+^$()|\\/\]]/g, "\\$&");
  }
  re += "$";
  try {
    return new RegExp(re, "i").test(lit);
  } catch {
    return true;
  }
}

// Every path the pattern can name is inside root.
function certainlyInside(segs, root) {
  if (segs.length < root.length) return false;
  for (let i = 0; i < root.length; i++) if (isGlob(segs[i]) || segs[i] !== root[i]) return false;
  return true;
}

// Some path the pattern can name is root or inside it.
function couldBeInside(segs, root) {
  for (let i = 0; ; i++) {
    if (i === root.length) return true;
    if (i === segs.length) return false;
    if (segs[i].includes("**")) return true;
    if (!segMatch(segs[i], root[i])) return false;
  }
}

// Some path the pattern can name is root or one of its parents (a search started there would reach root).
function couldBeAncestorOrEqual(segs, root) {
  for (let i = 0; ; i++) {
    if (i === segs.length) return true;
    if (i === root.length) return false;
    if (segs[i].includes("**")) return true;
    if (!segMatch(segs[i], root[i])) return false;
  }
}

function sameSegs(segs, root) {
  return segs.length === root.length && segs.every((s, i) => !isGlob(s) && s === root[i]);
}

function projectRoots() {
  const roots = [DEFAULT_PROJECT];
  const env = process.env.CLAUDE_PROJECT_DIR;
  if (typeof env === "string" && env.startsWith("/")) {
    const n = canon(env);
    const s = lowerSegs(n);
    // Accepted only when it is the project, inside it, or inside one of this project's scratch folders; anything
    // else (the home folder, /) would open too much, so it is ignored.
    const scratch = certainlyInside(s, TMP_S) && s.length > TMP_S.length + 1 && s[TMP_S.length + 1] === "scratchpad";
    if (certainlyInside(s, lowerSegs(DEFAULT_PROJECT)) || scratch) roots.push(n);
  }
  return roots;
}

// What $CLAUDE_PROJECT_DIR expands to in the shell: the hook's own value of it, or a wildcard if unset.
function projectVar() {
  const env = process.env.CLAUDE_PROJECT_DIR;
  return typeof env === "string" && env.startsWith("/") ? env : "*";
}

function protectedTargets(roots) {
  const t = [];
  for (const r of roots) {
    t.push(lowerSegs(r + "/.claude/settings.json"));
    t.push(lowerSegs(r + "/.claude/settings.local.json"));
    t.push(lowerSegs(r + "/.claude/hooks"));
  }
  return t;
}
const PROTECTED_NAMES = new Set(["settings.json", "settings.local.json", "hooks", "folder-guard.mjs"]);

// Inside this project's claude temporary root: a scratchpad of any session, or (main session only) this
// session's tasks/.
function tmpAllowed(segs, isSub, sid) {
  if (!certainlyInside(segs, TMP_S)) return false;
  const rel = segs.slice(TMP_S.length);
  if (rel.length >= 2 && !isGlob(rel[0]) && rel[1] === "scratchpad") return true;
  if (!isSub && sid && rel.length >= 2 && rel[0] === sid.toLowerCase() && rel[1] === "tasks") return true;
  return false;
}

// ---------- shell lexer ----------

function nameVar(n) {
  if (n === "HOME") return HOME;
  if (n === "USER" || n === "LOGNAME") return "mtbanta";
  if (n === "PWD") return PWD_M;
  if (n === "OLDPWD") return OLD_M;
  if (n === "CLAUDE_PROJECT_DIR") return projectVar();
  return "*";
}

function braceVar(c) {
  if (c === "HOME" || c === "USER" || c === "LOGNAME" || c === "PWD" || c === "OLDPWD" || c === "CLAUDE_PROJECT_DIR") return nameVar(c);
  // Any other ${HOME...} or ${USER...} form (an operator, an index, a nested default, a ~) may give the home
  // folder or part of it: refused outright.
  if (/HOME|USER|LOGNAME|~/.test(c)) refuse(MSG.bvar);
  return "*";
}

// Splits a command into segments with their words (quotes removed), write redirects, redirect targets, heredoc
// bodies, the separators before and after, and how deep in ( ), $( ) or backticks they sit.
function lex(src) {
  const out = [];
  const ctx = [];
  const pending = [];
  let lastSep = "start";
  const newSeg = () => ({ words: [], writes: false, heredocs: [], sepBefore: lastSep, sepAfter: "", depth: 0 });
  let cur = newSeg();
  let word = null;
  let mode = "N";
  let nextTarget = false;
  let i = 0;
  const n = src.length;

  const ensure = () => {
    if (word === null) word = { text: "", marks: [], target: nextTarget };
  };
  const append = (s, quoted) => {
    ensure();
    if (!quoted && (s === "~" || s === ":")) word.marks.push(word.text.length);
    word.text += s;
  };
  const finishWord = () => {
    if (word !== null) {
      if (word.target) nextTarget = false;
      cur.words.push(word);
      word = null;
    }
  };
  const endSeg = (sep) => {
    finishWord();
    nextTarget = false;
    cur.sepAfter = sep;
    cur.depth = ctx.length;
    if (cur.words.length || cur.heredocs.length || cur.writes) out.push(cur);
    lastSep = sep;
    cur = newSeg();
  };
  const pushSub = (kind) => {
    ctx.push({ kind, seg: cur, word, mode, nextTarget });
    lastSep = kind === "bq" ? "`" : "$(";
    cur = newSeg();
    word = null;
    mode = "N";
    nextTarget = false;
  };
  const closeSub = () => {
    endSeg(")");
    const c = ctx.pop();
    cur = c.seg;
    word = c.word;
    mode = c.mode;
    nextTarget = c.nextTarget;
    if (c.kind !== "psub") append("*", true); // the output of $( ) or backticks is unknown text
  };
  const dollar = () => {
    if (src.startsWith("$(", i)) {
      pushSub("sub");
      i += 2;
      return;
    }
    const rest = src.slice(i, i + 1024);
    let m = /^\$\{([^}]*)\}/.exec(rest);
    if (m) {
      append(braceVar(m[1]), true);
      i += m[0].length;
      return;
    }
    if (rest.startsWith("${")) {
      if (/HOME|USER|LOGNAME|~/.test(rest)) refuse(MSG.bvar);
      append("*", true);
      i += 2;
      return;
    }
    m = /^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(rest);
    if (m) {
      append(nameVar(m[1]), true);
      i += m[0].length;
      return;
    }
    if (/^\$[0-9@*#?$!-]/.test(rest)) {
      append("*", true);
      i += 2;
      return;
    }
    append("$", true);
    i++;
  };
  const backtick = () => {
    const top = ctx[ctx.length - 1];
    if (top && top.kind === "bq") closeSub();
    else pushSub("bq");
    i++;
  };
  const readHeredocs = () => {
    for (const h of pending) {
      let body = "";
      while (i < n) {
        const nl = src.indexOf("\n", i);
        const line = src.slice(i, nl < 0 ? n : nl);
        i = nl < 0 ? n : nl + 1;
        const cmp = h.strip ? line.replace(/^\t+/, "") : line;
        if (cmp === h.delim) break;
        body += line + "\n";
      }
      h.seg.heredocs.push({ body, quoted: h.quoted });
    }
    pending.length = 0;
  };
  const readDelim = () => {
    let d = "";
    let quoted = false;
    while (i < n && (src[i] === " " || src[i] === "\t")) i++;
    while (i < n && !/[\s;|&<>()]/.test(src[i])) {
      const c = src[i];
      if (c === "'" || c === '"') {
        quoted = true;
        const j = src.indexOf(c, i + 1);
        const end = j < 0 ? n : j;
        d += src.slice(i + 1, end);
        i = end + 1;
      } else if (c === "\\") {
        quoted = true;
        d += src[i + 1] ?? "";
        i += 2;
      } else {
        d += c;
        i++;
      }
    }
    return { d, quoted };
  };

  while (i < n) {
    const c = src[i];
    if (mode === "S") {
      if (c === "'") mode = "N";
      else append(c, true);
      i++;
      continue;
    }
    if (mode === "D") {
      if (c === '"') {
        mode = "N";
        i++;
      } else if (c === "\\") {
        const nx = src[i + 1];
        if (nx === "\n") i += 2;
        else if (nx !== undefined && "$`\"\\".includes(nx)) {
          append(nx, true);
          i += 2;
        } else {
          append("\\", true);
          i++;
        }
      } else if (c === "$") dollar();
      else if (c === "`") backtick();
      else {
        append(c, true);
        i++;
      }
      continue;
    }
    // mode N
    if (c === " " || c === "\t") {
      finishWord();
      i++;
    } else if (c === "\n") {
      endSeg("\n");
      i++;
      if (pending.length) readHeredocs();
    } else if (c === "#" && word === null) {
      while (i < n && src[i] !== "\n") i++;
    } else if (c === "\\") {
      if (src[i + 1] === "\n") i += 2;
      else {
        if (i + 1 < n) append(src[i + 1], true);
        i += 2;
      }
    } else if (c === "'") {
      ensure();
      mode = "S";
      i++;
    } else if (c === '"') {
      ensure();
      mode = "D";
      i++;
    } else if (c === "$") dollar();
    else if (c === "`") backtick();
    else if (c === "(") {
      endSeg("(");
      ctx.push({ kind: "paren" });
      i++;
    } else if (c === ")") {
      const top = ctx[ctx.length - 1];
      if (top && (top.kind === "sub" || top.kind === "psub")) closeSub();
      else {
        endSeg(")");
        if (top && top.kind === "paren") ctx.pop();
      }
      i++;
    } else if (c === ";") {
      endSeg(";");
      i++;
    } else if (c === "|") {
      if (src[i + 1] === "|") {
        endSeg("||");
        i += 2;
      } else {
        endSeg("|");
        i += src[i + 1] === "&" ? 2 : 1;
      }
    } else if (c === "&") {
      if (src[i + 1] === ">") {
        finishWord();
        cur.writes = true;
        i += src[i + 2] === ">" ? 3 : 2;
        nextTarget = true;
      } else if (src[i + 1] === "&") {
        endSeg("&&");
        i += 2;
      } else {
        endSeg("&");
        i++;
      }
    } else if (c === "<" || c === ">") {
      if (word !== null && /^\d+$/.test(word.text)) word = null; // a file descriptor number, not a word
      finishWord();
      const nx = src[i + 1];
      if (nx === "(") {
        pushSub("psub");
        i += 2;
      } else if (c === "<" && src.startsWith("<<<", i)) {
        i += 3;
      } else if (c === "<" && nx === "<") {
        i += 2;
        let strip = false;
        if (src[i] === "-") {
          strip = true;
          i++;
        }
        const { d, quoted } = readDelim();
        pending.push({ delim: d, strip, quoted, seg: cur });
      } else if (c === "<" && nx === ">") {
        cur.writes = true;
        i += 2;
        nextTarget = true;
      } else if (nx === "&") {
        i += 2;
        if (/[0-9-]/.test(src[i] ?? "")) {
          while (i < n && /[0-9-]/.test(src[i])) i++;
        } else if (c === ">") {
          cur.writes = true;
          nextTarget = true;
        }
      } else if (c === ">") {
        cur.writes = true;
        i += nx === ">" || nx === "|" ? 2 : 1;
        nextTarget = true;
      } else {
        i++;
        nextTarget = true;
      }
    } else {
      append(c, false);
      i++;
    }
  }
  while (ctx.length) {
    const top = ctx[ctx.length - 1];
    if (top.kind === "paren") {
      endSeg(")");
      ctx.pop();
      continue;
    }
    closeSub();
  }
  endSeg("end");
  return out;
}

// Tilde expansion where the shell does it: an unquoted ~ at the start of a word, or (in NAME=value words)
// right after the = and after each unquoted :. Only ~ and ~mtbanta mean the home folder.
function expandWord(w) {
  let t = w.text;
  const tildes = new Set(w.marks.filter((k) => t[k] === "~"));
  const allowed = [0];
  const assign = /^[A-Za-z_][A-Za-z0-9_]*=/.exec(t);
  if (assign) {
    allowed.push(assign[0].length);
    for (const k of w.marks) if (t[k] === ":" && k > assign[0].length) allowed.push(k + 1);
  }
  allowed.sort((a, b) => b - a);
  for (const k of allowed) {
    if (!tildes.has(k)) continue;
    let end = k + 1;
    while (end < t.length && t[end] !== "/" && !(assign && t[end] === ":")) end++;
    const name = t.slice(k + 1, end);
    if (name === "" || name.toLowerCase() === "mtbanta") t = t.slice(0, k) + HOME + t.slice(end);
  }
  return { text: t, target: w.target };
}

// Brace expansion: {a,b} gives each choice, {1..9} a wildcard; past 64 results every group becomes a wildcard.
function firstGroup(t) {
  for (let i = t.indexOf("{"); i >= 0; i = t.indexOf("{", i + 1)) {
    let depth = 0;
    const commas = [];
    let j = i;
    for (; j < t.length; j++) {
      const c = t[j];
      if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) break;
      } else if (c === "," && depth === 1) commas.push(j);
    }
    if (j >= t.length) return null;
    if (commas.length) {
      const alts = [];
      let s = i + 1;
      for (const k of commas) {
        alts.push(t.slice(s, k));
        s = k + 1;
      }
      alts.push(t.slice(s, j));
      return { start: i, end: j, alts };
    }
    if (/^[^{}]*\.\.[^{}]*$/.test(t.slice(i + 1, j))) return { start: i, end: j, alts: ["*"] };
  }
  return null;
}

function expandBraces(text) {
  if (!text.includes("{")) return [text];
  const out = [];
  const work = [text];
  let steps = 0;
  while (work.length) {
    if (++steps > 256 || out.length + work.length > 64) {
      let t = text;
      let g;
      let k = 0;
      while ((g = firstGroup(t)) !== null && k++ < 1000) t = t.slice(0, g.start) + "*" + t.slice(g.end + 1);
      return [t];
    }
    const t = work.pop();
    const g = firstGroup(t);
    if (g === null) {
      out.push(t);
      continue;
    }
    for (const a of g.alts) work.push(t.slice(0, g.start) + a + t.slice(g.end + 1));
  }
  return out;
}

function base(w) {
  const s = w.split("/").pop() ?? w;
  return s.toLowerCase();
}

const WRAPPERS = new Set(["env", "nohup", "time", "command", "builtin", "exec", "nice", "timeout", "xargs", "sudo", "caffeinate"]);
const RESERVED = new Set(["if", "then", "else", "elif", "do", "while", "until", "!", "{", "}", "fi", "done"]);
const VALUE_OPTS = new Set(["-u", "-n", "-I", "-P", "-L", "-s", "-d", "-E", "-J", "-R", "-S", "-k", "--signal", "--kill-after"]);

function isAlarmScript(s) {
  return typeof s === "string" && /alarm\s*\(?\s*\d+/.test(s) && /exec\s*\(?\s*@ARGV/.test(s);
}

// The program of a segment: the first word after NAME=value words, shell keywords, the perl alarm prefix and
// common wrappers.
function findProgram(words) {
  let k = 0;
  while (k < words.length) {
    const w = words[k];
    if (w.target || RESERVED.has(w.text) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w.text)) {
      k++;
      continue;
    }
    if (w.text === "perl" && words[k + 1]?.text === "-e" && isAlarmScript(words[k + 2]?.text)) {
      k += 3;
      continue;
    }
    const b = base(w.text);
    if (WRAPPERS.has(b)) {
      k++;
      while (k < words.length && words[k].text.startsWith("-")) {
        k += VALUE_OPTS.has(words[k].text) ? 2 : 1;
      }
      if (b === "timeout" && k < words.length) k++;
      continue;
    }
    return { idx: k, name: b, word: w.text };
  }
  return { idx: -1, name: "", word: "" };
}

const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const SEARCH = new Set(["find", "gfind", "grep", "egrep", "fgrep", "rg", "ag", "ls", "gls", "du", "tree", "mdfind", "locate", "fd", "fdfind"]);
const GREPS = new Set(["grep", "egrep", "fgrep", "rg", "ag"]);
const READ_ONLY = new Set(["cat", "head", "tail", "wc", "grep", "egrep", "fgrep", "diff", "shasum", "cd"]);
const DESTRUCTIVE = new Set(["rm", "rmdir", "mv", "cp", "rsync", "ln", "chmod", "chown", "chflags", "xattr", "unlink", "truncate", "shred", "tar", "unzip", "ditto"]);
const GIT_READ = new Set(["diff", "log", "show", "status", "ls-files"]);
const GIT_DESTRUCTIVE = new Set(["clean", "checkout", "restore", "reset", "stash", "rm", "mv", "apply"]);

function gitSub(args) {
  for (let k = 0; k < args.length; k++) {
    const a = args[k];
    if (a === "-C" || a === "-c" || a === "--git-dir" || a === "--work-tree" || a === "--namespace") {
      k++;
      continue;
    }
    if (a.startsWith("-")) continue;
    return a;
  }
  return "";
}

function isReadOnlySeg(prog, args) {
  if (prog.idx < 0) return true;
  if (READ_ONLY.has(prog.name)) return true;
  if (prog.name === "git") {
    // --output writes a file, and -c overrides (a pager, an external diff) can run programs: not read-only.
    const writes = args.some((a) => a.startsWith("--output") || a === "-c" || a.startsWith("--config-env"));
    return GIT_READ.has(gitSub(args)) && !writes;
  }
  if (prog.name === "node") {
    const check = args.includes("--check") || args.includes("-c");
    const run = args.some((a) => a === "-e" || a === "-p" || a === "--eval" || a === "--print");
    return check && !run;
  }
  return false;
}

function isDestructiveSeg(prog, args) {
  if (DESTRUCTIVE.has(prog.name)) return true;
  if (prog.name === "find") return args.some((a) => ["-delete", "-exec", "-execdir", "-ok", "-okdir"].includes(a));
  if (prog.name === "git") return GIT_DESTRUCTIVE.has(gitSub(args));
  return false;
}

// ---------- folders ----------
// The guard keeps the set of folders the shell may be in. An entry is an absolute path, SAFE (unknown, reached
// from inside the project or a scratch folder) or UNSAFE (unknown otherwise).

function isKnown(c) {
  return c !== SAFE && c !== UNSAFE;
}

function isSafeEntry(c, env) {
  if (c === SAFE) return true;
  if (c === UNSAFE) return false;
  const s = lowerSegs(c);
  return env.rootSegs.some((r) => certainlyInside(s, r)) || certainlyInside(s, TMP_S);
}

function uniq(a) {
  return [...new Set(a)];
}

function singleKnown(list) {
  return list.length === 1 && isKnown(list[0]) ? list[0] : null;
}

// Puts the tracked folder (for one possible folder) and the previous folder into the text.
function subst(text, cwd, loc) {
  let t = text;
  if (t.includes(PWD_M)) t = t.split(PWD_M).join(isKnown(cwd) ? cwd : cwd === SAFE ? UNK_SAFE_M : UNK_UNSAFE_M);
  if (t.includes(OLD_M)) t = t.split(OLD_M).join(loc.oldKnown ?? UNK_UNSAFE_M);
  return t;
}

const PIECE_SPLIT = /[\s'"`();,:=<>|&]+/;
const EMBEDDED_ABS = /\/(?:private\/)?(?:users|tmp)(?=\/|$)|\/system\/volumes(?=\/|$)|\/volumes(?=\/|$)/gi;
const UNK_RE = /[]/;

// A relative path from an unknown folder: refused if it climbs (..) or the folder was not reached from inside the
// project; a name that could be a guard file counts for rule e.
function unknownRel(piece, entry, env, destructive) {
  if (entry === UNSAFE) refuse(MSG.bunk, piece);
  const segs = lowerSegs(piece);
  if (segs.includes("..")) refuse(MSG.bunk, piece);
  const last = segs[segs.length - 1] ?? ".";
  const prot = segs.includes(".claude") || PROTECTED_NAMES.has(last) || segs.some((s) => isGlob(s));
  if (destructive && (prot || segs.length === 0)) refuse(MSG.e, piece);
  if ((segs.includes(".claude") || PROTECTED_NAMES.has(last)) && env.state.protectedPath === null) env.state.protectedPath = piece;
}

// The absolute paths one word may name, for every folder the shell may be in.
function candidates(text, loc, isProgWord, relative, env, destructive) {
  const res = [];
  for (const variant of expandBraces(text)) {
    for (const cwd of loc.cwds) {
      const t = subst(variant, cwd, loc);
      for (const piece of t.split(PIECE_SPLIT)) {
        if (!piece) continue;
        const u = piece.search(UNK_RE);
        if (u >= 0) {
          unknownRel(piece.slice(u + 1).replace(/^\/+/, ""), piece[u] === UNK_SAFE_M ? SAFE : UNSAFE, env, destructive);
        } else if (piece.startsWith("/")) res.push(canon(piece));
        else if (relative && !(isProgWord && !piece.includes("/")) && !piece.startsWith("-")) {
          if (isKnown(cwd)) res.push(canon(cwd + "/" + piece));
          else unknownRel(piece, cwd, env, destructive);
        }
        EMBEDDED_ABS.lastIndex = 0;
        let m;
        while ((m = EMBEDDED_ABS.exec(piece)) !== null) {
          if (m.index > 0) res.push(canon(piece.slice(m.index)));
        }
      }
    }
  }
  return res;
}

// ---------- the shell check ----------

function checkShellPath(p, prog, env, destructive) {
  const segs = lowerSegs(p);
  for (const t of env.targets) {
    if (destructive && (couldBeInside(segs, t) || couldBeAncestorOrEqual(segs, t))) refuse(MSG.e, p);
    if (couldBeInside(segs, t) && env.state.protectedPath === null) env.state.protectedPath = p;
  }
  if (couldBeInside(segs, CLAUDE_TMP_S) && !tmpAllowed(segs, env.isSub, env.sid)) refuse(MSG.d, p);
  if (env.rootSegs.some((r) => certainlyInside(segs, r))) return;
  if (couldBeInside(segs, HOME_S)) {
    const progBase = base(prog.word);
    if ((progBase === "fly" || progBase === "flyctl") && certainlyInside(segs, FLY_S)) return;
    if (progBase === "git" && sameSegs(segs, GITCONFIG_S)) return;
    refuse(MSG.b, p);
  }
}

function checkSearch(prog, args, loc) {
  if (!SEARCH.has(prog.name)) return;
  if (prog.name === "locate") refuse(MSG.c, "locate (searches the whole disk)");
  let starts = [];
  if (prog.name === "mdfind") {
    for (let k = 0; k < args.length; k++) {
      if (args[k] !== "-onlyin") continue;
      if (args[k + 1] === undefined) refuse(MSG.c, "mdfind -onlyin with no folder");
      starts.push(args[k + 1]);
      k++;
    }
    if (starts.length === 0) refuse(MSG.c, "mdfind without -onlyin (searches the whole disk)");
  } else {
    if (GREPS.has(prog.name) && prog.name !== "rg" && prog.name !== "ag") {
      const rec = args.some(
        (a, k) =>
          (/^-[A-Za-z]*[rR][A-Za-z]*$/.test(a) && !a.startsWith("--")) ||
          a === "--recursive" ||
          a === "--dereference-recursive" ||
          a === "--directories=recurse" ||
          (a === "-d" && args[k + 1] === "recurse"),
      );
      if (!rec) return;
    }
    if (prog.name === "ls" || prog.name === "gls") {
      const rec = args.some((a) => (/^-[A-Za-z@1]*R/.test(a) && !a.startsWith("--")) || a === "--recursive");
      if (!rec) return;
    }
    let nonOpt = args.filter((a) => !a.startsWith("-") && a !== "(" && a !== ")" && a !== "!");
    if (GREPS.has(prog.name) || prog.name === "fd" || prog.name === "fdfind") {
      const patOpt = args.some(
        (a) => a === "--regexp" || a.startsWith("--regexp=") || a === "--file" || a.startsWith("--file=") || /^-[A-Za-z]*[ef]$/.test(a),
      );
      if (!patOpt) nonOpt = nonOpt.slice(1);
    }
    starts = nonOpt.length ? nonOpt : ["."];
  }
  for (const s of starts) {
    for (const variant of expandBraces(s)) {
      for (const cwd of loc.cwds) {
        const t = subst(variant, cwd, loc);
        for (const piece of t.split(PIECE_SPLIT).filter(Boolean)) {
          if (UNK_RE.test(piece) || (!piece.startsWith("/") && !isKnown(cwd))) {
            refuse(MSG.c, `${piece} (the folder it starts in is not known; use a full path)`);
          }
          const p = piece.startsWith("/") ? canon(piece) : canon(cwd + "/" + piece);
          const segs = lowerSegs(p);
          if (couldBeAncestorOrEqual(segs, HOME_S) || couldBeAncestorOrEqual(segs, DATA_S) || couldBeInside(segs, VOLUMES_S)) refuse(MSG.c, p);
          if (couldBeAncestorOrEqual(segs, TMP_S)) refuse(MSG.d, p);
        }
      }
    }
  }
}

function analyze(src, env, cwdsIn, oldIn, depth) {
  if (depth > 4) refuse("folder-guard: refused (fail closed): commands nested too deep to check");
  let cwds = cwdsIn.slice();
  let old = oldIn.slice();
  let chainBase = null;
  for (const seg of lex(src)) {
    // A cd's && chain has ended: the shell may be in the folder before the cd or after it.
    if (seg.sepBefore !== "&&" && chainBase !== null) {
      cwds = uniq([...chainBase, ...cwds]);
      chainBase = null;
    }
    const loc = { cwds, oldKnown: singleKnown(old) };
    const words = seg.words.map(expandWord);
    const prog = findProgram(words);
    const args = prog.idx < 0 ? [] : words.slice(prog.idx + 1).map((w) => w.text);
    const destructive = prog.idx >= 0 && isDestructiveSeg(prog, args);
    if (!isReadOnlySeg(prog, args)) env.state.readOnlyAll = false;
    if (seg.writes) env.state.writes = true;

    checkSearch(prog, args, loc);

    for (let j = 0; j < words.length; j++) {
      for (const p of candidates(words[j].text, loc, j === prog.idx, true, env, destructive)) checkShellPath(p, prog, env, destructive);
    }

    const shell = SHELLS.has(prog.name);
    for (const h of seg.heredocs) {
      if (shell || prog.name === "eval") analyze(h.body, env, cwds, old, depth + 1);
      const body = h.quoted
        ? h.body
        : h.body.replace(/\$(?:\{HOME[^}]*\}|HOME(?![A-Za-z0-9_]))/g, HOME).replace(/\$(?:\{USER\}|USER(?![A-Za-z0-9_]))/g, "mtbanta");
      for (const p of candidates(body, loc, false, false, env, destructive)) checkShellPath(p, prog, env, destructive);
    }
    if (shell) {
      const k = args.findIndex((a) => /^-[A-Za-z]*c[A-Za-z]*$/.test(a));
      if (k >= 0) {
        const script = args.slice(k + 1).find((a) => !a.startsWith("-") && !a.startsWith("+"));
        if (script !== undefined) analyze(script, env, cwds, old, depth + 1);
      }
    }
    if (prog.name === "eval") analyze(args.join(" "), env, cwds, old, depth + 1);

    if (prog.name === "cd" || prog.name === "pushd" || prog.name === "popd") {
      const cdArgs = args.filter((a) => !/^-[LPe@]+$/.test(a) && a !== "--");
      if (prog.name === "cd" && cdArgs.length === 0) refuse(MSG.bcd);
      const unknownFrom = (c) => (isSafeEntry(c, env) ? SAFE : UNSAFE);
      let targets;
      if (prog.name === "popd" || cdArgs.length === 0) targets = cwds.map(unknownFrom);
      else if (cdArgs[0] === "-") targets = old.length ? old.slice() : cwds.map(unknownFrom);
      else {
        targets = cwds.map((c) => {
          const t = subst(cdArgs[0], c, loc);
          if (UNK_RE.test(t) || /[*?[\]{}$`]/.test(t)) return unknownFrom(c);
          if (t.startsWith("/")) return canon(t);
          return isKnown(c) ? canon(c + "/" + t) : c;
        });
      }
      // Sure to have happened for what follows in its && chain only when it is not in a subshell, a pipeline,
      // the background, or next to ||.
      const precise =
        seg.depth === 0 && seg.sepBefore !== "|" && seg.sepBefore !== "||" && !["|", "&", "||"].includes(seg.sepAfter);
      const prev = cwds;
      if (precise) {
        chainBase = uniq([...(chainBase ?? []), ...cwds]);
        cwds = uniq(targets);
      } else {
        cwds = uniq([...cwds, ...targets]);
      }
      old = prev;
    }
  }
}

function cwdOf(input) {
  return typeof input.cwd === "string" && input.cwd.startsWith("/") ? canon(input.cwd) : null;
}

function checkBash(input, env) {
  const cmd = input.tool_input?.command;
  if (typeof cmd !== "string") refuse("folder-guard: refused (fail closed): the shell call has no command text");
  const c = cwdOf(input);
  analyze(cmd, env, [c ?? UNSAFE], [], 0);
  const st = env.state;
  if (st.protectedPath !== null && (!st.readOnlyAll || st.writes)) refuse(MSG.e, st.protectedPath);
}

// ---------- the file tools ----------

// The file tools do not expand ~ or $HOME themselves, but a path written that way is read as the home folder
// (fail closed): ~, ~/..., ~mtbanta, $HOME and ${HOME} at the start.
function expandHome(p) {
  const m = /^(?:~(?:mtbanta)?|\$HOME(?![A-Za-z0-9_])|\$\{HOME\})(?=\/|$)/i.exec(p);
  return m ? HOME + p.slice(m[0].length) : p;
}

function resolveFile(f, cwd) {
  const e = expandHome(f);
  if (e.startsWith("/")) return canon(e);
  return cwd === null ? null : canon(cwd + "/" + e);
}

function checkReadPath(p, env) {
  const segs = lowerSegs(p);
  if (env.rootSegs.some((r) => certainlyInside(segs, r))) return;
  if (tmpAllowed(segs, env.isSub, env.sid)) return;
  refuse(MSG.a, p);
}

function checkReadTool(input, env) {
  const ti = input.tool_input ?? {};
  const cwd = cwdOf(input);
  const tool = input.tool_name;
  if (tool === "Read") {
    const f = ti.file_path;
    if (typeof f !== "string" || f === "") refuse(MSG.a, "(no file path)");
    const p = resolveFile(f, cwd);
    if (p === null) refuse(MSG.a, f);
    checkReadPath(p, env);
    return;
  }
  const given = typeof ti.path === "string" && ti.path !== "" ? ti.path : null;
  const b = given === null ? cwd : resolveFile(given, cwd);
  if (b === null) refuse(MSG.a, given ?? "(no path and no working folder)");
  checkReadPath(b, env);
  if (tool === "Glob") {
    const pat = ti.pattern;
    if (typeof pat !== "string") return;
    if (/\{[^}]*(\/|\.\.)[^}]*\}/.test(pat)) refuse(MSG.a, pat);
    const pp = expandHome(pat);
    checkReadPath(pp.startsWith("/") ? canon(pp) : canon(b + "/" + pp), env);
  }
}

function checkWriteTool(input, env) {
  const ti = input.tool_input ?? {};
  const f = typeof ti.file_path === "string" ? ti.file_path : ti.notebook_path;
  if (typeof f !== "string" || f === "") refuse("folder-guard: refused (fail closed): the call names no file path");
  const p = resolveFile(f, cwdOf(input));
  if (p === null) refuse("folder-guard: refused (fail closed): a relative file path with no working folder", f);
  const segs = lowerSegs(p);
  for (const t of env.targets) if (couldBeInside(segs, t)) refuse(MSG.e, p);
  if (env.rootSegs.some((r) => certainlyInside(segs, r))) return;
  if (tmpAllowed(segs, env.isSub, env.sid)) return;
  if (certainlyInside(segs, MEMORY_S)) return; // pending Michael's ruling (see the header)
  refuse(MSG.f, p);
}

// ---------- main ----------

async function readStdin() {
  const chunks = [];
  let size = 0;
  for await (const c of process.stdin) {
    size += c.length;
    if (size > 8 * 1024 * 1024) throw new Refusal("folder-guard: refused (fail closed): the hook input is too large to check");
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  try {
    const raw = await readStdin();
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new Refusal(MSG.json);
    }
    if (input === null || typeof input !== "object" || Array.isArray(input)) throw new Refusal(MSG.json);
    const tool = input.tool_name;
    if (typeof tool !== "string" || tool === "") throw new Refusal(MSG.tool);
    const roots = projectRoots();
    const env = {
      isSub: typeof input.agent_id === "string" && input.agent_id !== "",
      sid: typeof input.session_id === "string" ? input.session_id : "",
      rootSegs: roots.map(lowerSegs),
      targets: protectedTargets(roots),
      state: { protectedPath: null, readOnlyAll: true, writes: false },
    };
    if (tool === "Bash") checkBash(input, env);
    else if (tool === "Read" || tool === "Grep" || tool === "Glob") checkReadTool(input, env);
    else if (tool === "Write" || tool === "Edit" || tool === "NotebookEdit") checkWriteTool(input, env);
    process.exit(0);
  } catch (e) {
    const msg = e instanceof Refusal ? e.message : "folder-guard: refused (fail closed): the guard hit an error";
    process.stderr.write(msg + "\n");
    process.exit(2);
  }
}

main();
