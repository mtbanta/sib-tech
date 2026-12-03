#!/usr/bin/env node
// folder-guard.mjs: the sib-tech folder guard, a Claude Code PreToolUse hook.
// Folder safety, stage 1, rules 2 and 3 (builds/c2-proposal-2026-12-02-folder-safety.md), approved by Michael
// on 2026-12-03 (about 7:15 AM). Registered in .claude/settings.json for Bash, Monitor, Read, Grep, Glob, Write,
// Edit and NotebookEdit, in the main session and in every subagent.
//
// What it does: reads one tool call as JSON on stdin and exits 0 (allow, no output) or 2 (refuse, one line on
// stderr naming the rule and at most the offending path). Input that is not valid JSON, input that names no
// tool, and any error inside the guard are refused (fail closed). Where it cannot be sure what the shell will
// do, it refuses.
//   rule a: Read, Grep and Glob stay inside the project and this project's scratch folders (a subagent never
//           reads tasks/; the main session reads only its own session's tasks/).
//   rule b: a shell command names no path in the home folder outside the project (~/.fly only for the fly program,
//           ~/.gitconfig only for git); a bare cd (which goes home) is refused; so is a path the guard cannot
//           place: a relative path after a cd to an unknown folder, or a word that starts with an unknown variable
//           in a command that reads, searches or changes files.
//   rule c: no search or listing started at /, /Users, the home folder, the data volume or /Volumes.
//   rule d: in shell commands, claude temporary folders: only this project's; task output folders never for a
//           subagent and only the session's own for the main session.
//   rule e: the settings files and this guard are changed by Michael by hand, never by a tool call.
//   rule f: Write, Edit and NotebookEdit stay inside the project and this project's scratch folders. Pending
//           Michael's ruling: the project's auto-memory folder (~/.claude/projects/-Users-mtbanta-Projects-sib-tech/
//           memory/) is left writable by Write and Edit as built; Read and shell commands there are refused.
//   rule g: shell text the guard does not read is refused: control bytes, $'...' quoting, zsh glob groups,
//           ~ forms other than ~/..., and script text fed to a shell (a pipe or here-string into a shell,
//           bash -s, source of /dev/stdin, /dev/fd or <( )).
//
// It never reads, lists or writes any file; it reads only stdin.
//
// How it reads a shell command (Bash, and every string field of a Monitor call): quote aware, split into simple
// commands at ; & | && || newlines ( ) $( ) and backticks. $HOME, ${HOME}, ~ and ~/ mean the home folder; $USER
// and ${USER} mean mtbanta; $PWD and $OLDPWD are the folder it tracks; plain NAME=value assignments made earlier
// in the same command are substituted; $CLAUDE_PROJECT_DIR and $TMPDIR start from the hook's own environment
// (TMPDIR only inside this project's temporary root). Any other variable, $( ) or backtick is unknown: inside a
// word it may match anything, and at the start of a word it is an unknown path. Braces are expanded. cd is
// followed, and a cd or an assignment that may not have happened (in a subshell, a pipeline, an if or a loop,
// after || or once its && chain ends) leaves every value it could have.
//
// Time limit (Michael, 2026-12-03, about 9:15 AM): the guard refuses on its own after about 5 seconds and never lets
// a command through because it ran out of time. The deadline is checked inside every loop that can grow, again
// just before any "allow", and by a 5.5 second timer for gaps such as reading stdin. The set of folders the shell
// may be in is capped at 64; past that the folder is unknown and not safe.
//
// What this guard is, and is not (Michael, 2026-12-03, about 9:15 AM: "a slip-catcher"):
// - It catches mistakes, not deliberate tricks. It reads only the text of a tool call, and text alone cannot stop a
//   determined command. Stopping that is stage 2's job: an operating-system sandbox around the shell.
// - Known limits, for stage 2 (from group 2's round 3 and earlier rounds):
//   - zsh flags and modifiers on known variables: $=HOME, $~HOME, $^HOME, $PWD:h:h, ${PWD%/*/*};
//   - / or /Users given to programs outside the search list: diff -rq, zip -r, pax, bsdtar, mtree, rg --files /,
//     grep --directories recurse, echo /Users | xargs ls -R;
//   - git -C with a path resolved against the wrong folder;
//   - $( ) inside a word standing for one folder name;
//   - paths built at run time: python, node or perl looking up the home folder, printf -v, read, eval of escaped
//     text, a variable set in an earlier call, a script that joins strings, a program reading its own settings.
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
  bvar: "folder-guard: refused by rule b (a word that starts with a variable or command output the guard cannot know)",
  bhome: "folder-guard: refused by rule b (a ${HOME...} or ${USER...} form the guard cannot read)",
  c: "folder-guard: refused by rule c (no search or listing started at / or the home folder)",
  d: "folder-guard: refused by rule d (claude temporary folders: only this project's; task outputs only this session's own, never from a subagent)",
  e: "folder-guard: refused by rule e (the settings files and the guard are changed by Michael by hand)",
  f: "folder-guard: refused by rule f (Write, Edit and NotebookEdit stay inside ~/Projects/sib-tech and the scratch folder)",
  gctl: "folder-guard: refused by rule g (a control character in the command)",
  gansi: "folder-guard: refused by rule g ($'...' quoting is not read by the guard)",
  gzsh: "folder-guard: refused by rule g (a zsh glob group or qualifier is not read by the guard)",
  gtilde: "folder-guard: refused by rule g (only ~/... is read; other ~ forms are refused)",
  gfeed: "folder-guard: refused by rule g (script text fed to a shell is not read by the guard)",
  json: "folder-guard: refused (fail closed): the hook input was not valid JSON",
  tool: "folder-guard: refused (fail closed): the hook input names no tool",
  mon: "folder-guard: refused (fail closed): the Monitor call has no text to check",
};

// Markers inside word text (private-use characters, built by code so the source holds no invisible bytes).
const ch = (n) => String.fromCharCode(n);
const PWD_M = ch(0xe000); // the tracked folder
const OLD_M = ch(0xe001); // the previous folder
const UNK_SAFE_M = ch(0xe002); // an unknown folder reached from inside the project
const UNK_UNSAFE_M = ch(0xe003); // an unknown folder otherwise
const VAR_OPEN = ch(0xe010); // a variable reference: VAR_OPEN name VAR_OP op VAR_CLOSE
const VAR_CLOSE = ch(0xe011);
const VAR_OP = ch(0xe015);
const SUB_M = ch(0xe012); // the output of $( ) or backticks
const UNKV_M = ch(0xe013); // an unknown variable
const UNK_RE = new RegExp("[" + UNK_SAFE_M + UNK_UNSAFE_M + "]");
const VAR_RE = new RegExp(VAR_OPEN + "([^" + VAR_CLOSE + VAR_OP + "]*)" + VAR_OP + "([^" + VAR_CLOSE + "]*)" + VAR_CLOSE, "g");
const WILD_RE = new RegExp("[" + SUB_M + UNKV_M + "]", "g");
const MARK_RE = new RegExp("[" + ch(0xe000) + "-" + ch(0xe015) + "]", "g");
// Folder entries that are not known paths.
const SAFE = "?safe";
const UNSAFE = "?unsafe";

class Refusal extends Error {}

// The deadline. FOLDER_GUARD_TEST_DEADLINE_MS, used only by the tests, can lower it (never raise it), so a lowered
// value can only cause refusals.
const START = process.hrtime.bigint();
const DEADLINE_MS = (() => {
  const t = Number(process.env.FOLDER_GUARD_TEST_DEADLINE_MS);
  return Number.isFinite(t) && t >= 0 && t < 5000 ? t : 5000;
})();
const MSG_SLOW = "folder guard: refused, the check took too long (over 5 s); this is a refusal, not a pass";
let ticks = 0;
// Called in every loop that can grow; reads the clock every 64 calls, or at once when forced.
function tick(force = false) {
  if (!force && (++ticks & 63) !== 0) return;
  if (Number(process.hrtime.bigint() - START) / 1e6 > DEADLINE_MS) throw new Refusal(MSG_SLOW);
}
// The backstop for gaps the loops cannot see (reading stdin). unref: it never holds the process open by itself.
setTimeout(() => {
  process.stderr.write(MSG_SLOW + "\n");
  process.exit(2);
}, 5500).unref();

const MAX_FOLDERS = 64;

function refuse(msg, p) {
  throw new Refusal(p === undefined ? msg : `${msg}: ${show(p)}`);
}
function show(p) {
  const s = String(p).replace(MARK_RE, "?");
  return s.length > 300 ? s.slice(0, 300) + "..." : s;
}

// Any control byte other than tab and newline.
function hasControl(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if ((c < 32 && c !== 9 && c !== 10) || c === 127) return true;
    if (c >= 0xe000 && c <= 0xe015) return true; // the guard's own markers never come from outside
  }
  return false;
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

// A segment holding a wildcard, a brace, a parenthesis, a variable or a backtick may match anything (or a pattern).
function isGlob(seg) {
  return /[*?[\]{}()|$`]/.test(seg);
}

function segMatch(pat, lit) {
  if (!isGlob(pat)) return pat === lit;
  if (/[{}()|$`]/.test(pat)) return true;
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

// The variables known when a command starts: $CLAUDE_PROJECT_DIR from the hook's own environment, and $TMPDIR
// only when the hook's value is inside this project's temporary root. Every other variable is unknown.
function initialVars() {
  const v = new Map();
  const p = process.env.CLAUDE_PROJECT_DIR;
  if (typeof p === "string" && p.startsWith("/") && !hasControl(p)) v.set("CLAUDE_PROJECT_DIR", p);
  const t = process.env.TMPDIR;
  if (typeof t === "string" && t.startsWith("/") && !hasControl(t) && certainlyInside(lowerSegs(canon(t)), TMP_S)) v.set("TMPDIR", t);
  return v;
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

const varRef = (name, op = "") => VAR_OPEN + name + VAR_OP + op + VAR_CLOSE;

function nameVar(n) {
  if (n === "HOME") return HOME;
  if (n === "USER" || n === "LOGNAME") return "mtbanta";
  if (n === "PWD") return PWD_M;
  if (n === "OLDPWD") return OLD_M;
  return varRef(n);
}

function braceVar(c) {
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(c)) return nameVar(c);
  // Any other ${HOME...} or ${USER...} form (an operator, an index, a nested default, a ~) may give the home
  // folder or part of it: refused outright.
  if (/HOME|USER|LOGNAME|~/.test(c)) refuse(MSG.bhome);
  const m = /^([A-Za-z_][A-Za-z0-9_]*)(:?[-?=+])/.exec(c);
  if (m && m[1] !== "PWD" && m[1] !== "OLDPWD") return varRef(m[1], m[2]);
  return UNKV_M; // ${#X}, ${!X}, ${(P)X}, ${X%...}, ${X/...}, ${X:1}, ${X[...]} and the rest
}

// Splits a command into segments with their words (quotes removed), write redirects, redirect targets, heredoc
// bodies, here-strings, process substitutions, the separators before and after, and how deep in ( ), $( ) or
// backticks they sit.
function lex(src) {
  const out = [];
  const ctx = [];
  const pending = [];
  let lastSep = "start";
  const newSeg = () => ({ words: [], writes: false, heredocs: [], hereString: false, psub: false, sepBefore: lastSep, sepAfter: "", depth: 0 });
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
    if (kind === "psub") cur.psub = true;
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
    if (c.kind !== "psub") append(SUB_M, true); // the output of $( ) or backticks is unknown text
  };
  const dollar = () => {
    if (src.startsWith("$(", i)) {
      pushSub("sub");
      i += 2;
      return;
    }
    if (mode === "N" && src[i + 1] === "'") refuse(MSG.gansi);
    const rest = src.slice(i, i + 1024);
    let m = /^\$\{([^}]*)\}/.exec(rest);
    if (m) {
      append(braceVar(m[1]), true);
      i += m[0].length;
      return;
    }
    if (rest.startsWith("${")) {
      if (/HOME|USER|LOGNAME|~/.test(rest)) refuse(MSG.bhome);
      append(UNKV_M, true);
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
      append(UNKV_M, true);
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
        tick();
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
    tick();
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
      // "(" inside a word is a zsh glob group or qualifier (or a function definition): not read. NAME=( is an array.
      if (word !== null && !/^[A-Za-z_][A-Za-z0-9_]*\+?=$/.test(word.text)) refuse(MSG.gzsh);
      endSeg("(");
      ctx.push({ kind: "paren" });
      i++;
    } else if (c === ")") {
      const top = ctx[ctx.length - 1];
      if (top && (top.kind === "sub" || top.kind === "psub")) closeSub();
      else {
        // ")" with text right after it (")/x") is a zsh glob group.
        if (top && top.kind === "paren" && i + 1 < n && !/[\s;&|)<>]/.test(src[i + 1])) refuse(MSG.gzsh);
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
        cur.hereString = true;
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

// One word, ready to check: tilde expansion where the shell does it (an unquoted ~ at the start of a word, or in
// NAME=value words right after the = and after each unquoted :; only ~ and ~/ are read, any other ~ form is
// refused), then variables substituted from the known ones. "raw" keeps the unknown markers; "text" turns them
// into wildcards; "unknownStart" says the word starts with an unknown variable or command output.
function expandWord(w, vars) {
  let t = w.text;
  const tildes = new Set(w.marks.filter((k) => t[k] === "~"));
  const allowed = [0];
  const assign = /^[A-Za-z_][A-Za-z0-9_]*\+?=/.exec(t);
  if (assign) {
    allowed.push(assign[0].length);
    for (const k of w.marks) if (t[k] === ":" && k > assign[0].length) allowed.push(k + 1);
  }
  allowed.sort((a, b) => b - a);
  for (const k of allowed) {
    if (!tildes.has(k)) continue;
    const nx = t[k + 1];
    if (nx === undefined || nx === "/" || (assign && nx === ":")) t = t.slice(0, k) + HOME + t.slice(k + 1);
    else refuse(MSG.gtilde, t.slice(k, k + 40));
  }
  const raw = t.replace(VAR_RE, (_, name, op) => {
    const v = vars.get(name);
    if (v === undefined || v === null) return UNKV_M;
    if (op.includes("+")) return UNKV_M;
    if ((op.includes("-") || op.includes("=")) && v === "") return UNKV_M;
    return v;
  });
  const unknownStart = raw.startsWith(UNKV_M) || raw.startsWith(SUB_M);
  return { text: raw.replace(WILD_RE, "*"), raw, target: w.target, unknownStart };
}

// Brace expansion: {a,b} gives each choice, {1..9} a wildcard; past 64 results every group becomes a wildcard.
function firstGroup(t) {
  for (let i = t.indexOf("{"); i >= 0; i = t.indexOf("{", i + 1)) {
    let depth = 0;
    const commas = [];
    let j = i;
    for (; j < t.length; j++) {
      tick();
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
    tick();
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
const RESERVED = new Set(["if", "then", "else", "elif", "do", "while", "until", "!", "{", "}", "fi", "done", "esac"]);
const VALUE_OPTS = new Set(["-u", "-n", "-I", "-P", "-L", "-s", "-d", "-E", "-J", "-R", "-S", "-k", "--signal", "--kill-after"]);
const BLOCK_OPEN = new Set(["if", "while", "until", "for", "case", "select"]);
const BLOCK_CLOSE = new Set(["fi", "done", "esac"]);

function isAlarmScript(s) {
  return typeof s === "string" && /alarm\s*\(?\s*\d+/.test(s) && /exec\s*\(?\s*@ARGV/.test(s);
}

// The program of a segment: the first word after NAME=value words, shell keywords, the perl alarm prefix and
// common wrappers.
function findProgram(words) {
  let k = 0;
  while (k < words.length) {
    const w = words[k];
    if (w.target || RESERVED.has(w.text) || /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w.text)) {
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

const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish"]);
const SEARCH = new Set(["find", "gfind", "grep", "egrep", "fgrep", "rg", "ag", "ls", "gls", "du", "tree", "mdfind", "locate", "fd", "fdfind"]);
const GREPS = new Set(["grep", "egrep", "fgrep", "rg", "ag"]);
const READ_ONLY = new Set(["cat", "head", "tail", "wc", "grep", "egrep", "fgrep", "diff", "shasum", "cd"]);
const DESTRUCTIVE = new Set(["rm", "rmdir", "mv", "cp", "rsync", "ln", "chmod", "chown", "chflags", "xattr", "unlink", "truncate", "shred", "tar", "unzip", "ditto"]);
const GIT_READ = new Set(["diff", "log", "show", "status", "ls-files"]);
const GIT_DESTRUCTIVE = new Set(["clean", "checkout", "restore", "reset", "stash", "rm", "mv", "apply"]);
const GIT_MESSAGE = new Set(["commit", "tag", "merge", "notes"]);
// Commands that neither read, search nor change files: a word starting with an unknown variable is allowed there.
const NO_FILE = new Set([
  "echo", "printf", "true", "false", "test", "[", "[[", "export", "declare", "local", "typeset", "readonly", "unset",
  "sleep", "date", "kill", "wait", "exit", "return", "shift", "set", ":", "let", "expr", "seq", "basename", "dirname",
  "ps", "for", "select", "case", "in", "read",
]);
// Programs whose heredoc body is data (a log entry, a commit message), not paths they act on.
const BODY_DATA = new Set(["cat", "git"]);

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

// The set of folders the shell may be in, without repeats, capped at MAX_FOLDERS: past the cap the folder is
// unknown and not safe (relative paths are then refused).
function uniq(a) {
  tick();
  const u = [...new Set(a)];
  return u.length > MAX_FOLDERS ? [UNSAFE] : u;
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

const PIECE_SPLIT = /[\s'"`;,:=<>&]+/;
const EMBEDDED_ABS = /\/(?:private\/)?(?:users|tmp)(?=\/|$)|\/system\/volumes(?=\/|$)|\/volumes(?=\/|$)/gi;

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
        tick();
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

function checkShellPath(p, prog, env, destructive, data = false) {
  const segs = lowerSegs(p);
  for (const t of env.targets) {
    if (destructive && (couldBeInside(segs, t) || couldBeAncestorOrEqual(segs, t))) refuse(MSG.e, p);
    if (!data && couldBeInside(segs, t) && env.state.protectedPath === null) env.state.protectedPath = p;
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
          tick();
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

// Script text fed to a shell, which the guard cannot read: a pipe or here-string into a shell, bash -s, a pipe
// into eval, source of /dev/stdin, /dev/fd or <( ).
function checkFeed(seg, prog, args) {
  if (SHELLS.has(prog.name)) {
    const hasC = args.some((a) => /^-[A-Za-z]*c[A-Za-z]*$/.test(a));
    const hasS = args.some((a) => /^-[A-Za-z]*s[A-Za-z]*$/.test(a));
    if (!hasC && (hasS || seg.sepBefore === "|" || seg.hereString)) refuse(MSG.gfeed, prog.name);
  }
  if (prog.name === "eval" && (seg.sepBefore === "|" || seg.hereString)) refuse(MSG.gfeed, "eval");
  if (prog.name === "source" || prog.name === ".") {
    if (seg.psub || seg.sepBefore === "|" || args.some((a) => /^\/dev\/(stdin|fd(\/|$))|^\/proc\/self\/fd/.test(a))) refuse(MSG.gfeed, prog.name);
  }
}

function analyze(src, env, cwdsIn, oldIn, varsIn, depth) {
  if (depth > 4) refuse("folder-guard: refused (fail closed): commands nested too deep to check");
  if (hasControl(src)) refuse(MSG.gctl);
  let cwds = cwdsIn.slice();
  let old = oldIn.slice();
  const vars = new Map(varsIn);
  let chainBase = null;
  let chainVars = []; // assignments made after && : known only until their chain ends
  const blockVars = []; // assignments made inside if, loops and case: known only until the block ends
  let block = 0;
  let cdpath = typeof process.env.CDPATH === "string" && process.env.CDPATH !== "";

  const forget = (list) => {
    for (const { name, prev } of list) if (vars.get(name) !== prev) vars.set(name, null);
  };

  for (const seg of lex(src)) {
    tick();
    // A cd's or an assignment's && chain has ended: either outcome is possible from here.
    if (seg.sepBefore !== "&&") {
      if (chainBase !== null) {
        cwds = uniq([...chainBase, ...cwds]);
        chainBase = null;
      }
      forget(chainVars);
      chainVars = [];
    }
    const loc = { cwds, oldKnown: singleKnown(old) };
    const words = seg.words.map((w) => expandWord(w, vars));
    const first = words[0]?.text ?? "";
    if (BLOCK_CLOSE.has(first) && block > 0) {
      block--;
      forget(blockVars.splice(0));
    }
    const prog = findProgram(words);
    const args = prog.idx < 0 ? [] : words.slice(prog.idx + 1).map((w) => w.text);
    const destructive = prog.idx >= 0 && isDestructiveSeg(prog, args);
    if (!isReadOnlySeg(prog, args)) env.state.readOnlyAll = false;
    if (seg.writes) env.state.writes = true;

    checkFeed(seg, prog, args);

    // A word starting with an unknown variable or command output is an unknown path.
    for (let j = 0; j < words.length; j++) {
      tick();
      if (!words[j].unknownStart) continue;
      if (words[j].target || j === prog.idx || (prog.idx >= 0 && j > prog.idx && !NO_FILE.has(prog.name))) refuse(MSG.bvar, words[j].text);
    }

    checkSearch(prog, args, loc);

    // Words after git commit -m (and tag, merge, notes) are a message: absolute paths are still checked.
    const message = new Set();
    if (prog.name === "git" && GIT_MESSAGE.has(gitSub(args))) {
      for (let k = 0; k < args.length; k++) {
        const a = args[k];
        if (a === "-m" || a === "--message") message.add(prog.idx + 2 + k);
        else if ((a.startsWith("-m") && a.length > 2) || a.startsWith("--message=")) message.add(prog.idx + 1 + k);
      }
    }
    for (let j = 0; j < words.length; j++) {
      tick();
      for (const p of candidates(words[j].text, loc, j === prog.idx, !message.has(j), env, destructive)) checkShellPath(p, prog, env, destructive);
    }

    const shell = SHELLS.has(prog.name);
    for (const h of seg.heredocs) {
      if (hasControl(h.body)) refuse(MSG.gctl);
      if (shell || prog.name === "eval" || prog.name === "source" || prog.name === ".") analyze(h.body, env, cwds, old, vars, depth + 1);
      const body = h.quoted
        ? h.body
        : h.body.replace(/\$(?:\{HOME[^}]*\}|HOME(?![A-Za-z0-9_]))/g, HOME).replace(/\$(?:\{USER\}|USER(?![A-Za-z0-9_]))/g, "mtbanta");
      const data = BODY_DATA.has(prog.name) && !destructive;
      for (const p of candidates(body, loc, false, false, env, destructive)) checkShellPath(p, prog, env, destructive, data);
    }
    if (shell) {
      const k = args.findIndex((a) => /^-[A-Za-z]*c[A-Za-z]*$/.test(a));
      if (k >= 0) {
        const script = args.slice(k + 1).find((a) => !a.startsWith("-") && !a.startsWith("+"));
        if (script !== undefined) analyze(script, env, cwds, old, vars, depth + 1);
      }
    }
    if (prog.name === "eval") analyze(args.join(" "), env, cwds, old, vars, depth + 1);

    // Variables: plain assignments are tracked; printf -v, read, mapfile and unset make a variable unknown; a for
    // or select variable is a wildcard.
    const certain = seg.depth === 0 && !["|", "||"].includes(seg.sepBefore) && !["|", "||", "&"].includes(seg.sepAfter);
    const setVar = (name, value) => {
      if (name === "CDPATH") cdpath = true;
      const prev = vars.get(name);
      if (!certain) {
        vars.set(name, null);
        return;
      }
      vars.set(name, value);
      if (block > 0) blockVars.push({ name, prev });
      else if (seg.sepBefore === "&&") chainVars.push({ name, prev });
    };
    const assignFrom = (w) => {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=/.exec(w.raw);
      if (!m) return;
      let value = w.raw.slice(m[0].length);
      if (m[2] === "+") value = (vars.get(m[1]) ?? UNKV_M) + value;
      if (value.includes(PWD_M) || value.includes(OLD_M)) {
        const c = singleKnown(cwds);
        value = c === null || value.includes(OLD_M) ? UNKV_M : value.split(PWD_M).join(c);
      }
      const unknown = value.startsWith(UNKV_M) || value.startsWith(SUB_M);
      setVar(m[1], unknown ? null : value.replace(WILD_RE, "*"));
    };
    if (prog.idx < 0) {
      for (const w of words) if (!w.target) assignFrom(w);
    } else {
      // Prefix assignments (X=1 cmd) do not last, but a CDPATH one changes that cd.
      for (let j = 0; j < prog.idx; j++) if (/^CDPATH=/.test(words[j].text)) cdpath = true;
      if (["export", "declare", "local", "typeset", "readonly"].includes(prog.name)) {
        for (const w of words.slice(prog.idx + 1)) if (!w.text.startsWith("-")) assignFrom(w);
      } else if (prog.name === "unset" || prog.name === "read" || prog.name === "mapfile" || prog.name === "readarray") {
        for (const a of args) if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(a)) vars.set(a, null);
      } else if (prog.name === "printf") {
        const k = args.indexOf("-v");
        if (k >= 0 && args[k + 1] !== undefined) vars.set(args[k + 1], null);
      } else if ((prog.name === "for" || prog.name === "select") && /^[A-Za-z_][A-Za-z0-9_]*$/.test(args[0] ?? "")) {
        vars.set(args[0], "*");
      }
    }

    if (prog.name === "cd" || prog.name === "pushd" || prog.name === "popd") {
      const cdArgs = args.filter((a) => !/^-[LPe@]+$/.test(a) && a !== "--");
      if (prog.name === "cd" && cdArgs.length === 0) refuse(MSG.bcd);
      const unknownFrom = (c) => (isSafeEntry(c, env) ? SAFE : UNSAFE);
      let targets;
      // pushd, popd and zsh cd old new can land anywhere (the folder stack, a text swap in the path): not safe.
      if (prog.name !== "cd" || cdArgs.length > 1) targets = cwds.map(() => UNSAFE);
      else if (cdArgs[0] === "-") targets = old.length ? old.slice() : cwds.map(unknownFrom);
      else {
        targets = cwds.map((c) => {
          const t = subst(cdArgs[0], c, loc);
          if (UNK_RE.test(t) || /[*?[\]{}()|$`]/.test(t)) return unknownFrom(c);
          if (t.startsWith("/")) return canon(t);
          if (cdpath && !/^\.\.?(\/|$)/.test(t)) return UNSAFE; // CDPATH may send it anywhere
          return isKnown(c) ? canon(c + "/" + t) : c;
        });
      }
      // Sure to have happened for what follows in its && chain only when it is not in a subshell, a pipeline,
      // the background, next to ||, or inside an if, a loop or a case.
      const precise =
        seg.depth === 0 && block === 0 && seg.sepBefore !== "|" && seg.sepBefore !== "||" && !["|", "&", "||"].includes(seg.sepAfter);
      const prev = cwds;
      if (precise) {
        chainBase = uniq([...(chainBase ?? []), ...cwds]);
        cwds = uniq(targets);
      } else {
        cwds = uniq([...cwds, ...targets]);
      }
      old = prev;
    }

    if (BLOCK_OPEN.has(first)) block++;
  }
}

function cwdOf(input) {
  return typeof input.cwd === "string" && input.cwd.startsWith("/") && !hasControl(input.cwd) ? canon(input.cwd) : null;
}

function finishShell(env) {
  const st = env.state;
  if (st.protectedPath !== null && (!st.readOnlyAll || st.writes)) refuse(MSG.e, st.protectedPath);
}

function checkBash(input, env) {
  const cmd = input.tool_input?.command;
  if (typeof cmd !== "string") refuse("folder-guard: refused (fail closed): the shell call has no command text");
  const c = cwdOf(input);
  analyze(cmd, env, [c ?? UNSAFE], [], initialVars(), 0);
  finishShell(env);
}

// Monitor: its command field name is not confirmed, so every string value in its input is checked as shell text.
function checkMonitor(input, env) {
  const strings = [];
  const walk = (v, d) => {
    tick();
    if (d > 6) refuse("folder-guard: refused (fail closed): the Monitor input is nested too deep");
    if (typeof v === "string") strings.push(v);
    else if (Array.isArray(v)) for (const x of v) walk(x, d + 1);
    else if (v !== null && typeof v === "object") for (const x of Object.values(v)) walk(x, d + 1);
  };
  walk(input.tool_input, 0);
  if (strings.length === 0) refuse(MSG.mon);
  const c = cwdOf(input);
  for (const s of strings) analyze(s, env, [c ?? UNSAFE], [], initialVars(), 0);
  finishShell(env);
}

// ---------- the file tools ----------

// The file tools do not expand ~ or $HOME themselves, but a path written that way is read as the home folder
// (fail closed): ~, ~/..., ~mtbanta, $HOME and ${HOME} at the start.
function expandHome(p) {
  const m = /^(?:~(?:mtbanta)?|\$HOME(?![A-Za-z0-9_])|\$\{HOME\})(?=\/|$)/i.exec(p);
  return m ? HOME + p.slice(m[0].length) : p;
}

function resolveFile(f, cwd) {
  if (hasControl(f)) refuse(MSG.gctl);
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
    if (hasControl(pat)) refuse(MSG.gctl);
    if (/\{[^}]*(\/|\.\.)[^}]*\}/.test(pat)) refuse(MSG.a, pat);
    const pp = expandHome(pat);
    checkReadPath(pp.startsWith("/") ? canon(pp) : canon(b + "/" + pp), env);
  }
}

function checkWriteTool(input, env) {
  const ti = input.tool_input ?? {};
  const f = typeof ti.file_path === "string" && ti.file_path !== "" ? ti.file_path : ti.notebook_path;
  if (typeof f !== "string" || f === "") refuse("folder-guard: refused (fail closed): the call names no file path");
  const paths = [f];
  if (typeof ti.notebook_path === "string" && ti.notebook_path !== "" && ti.notebook_path !== f) paths.push(ti.notebook_path);
  for (const one of paths) {
    const p = resolveFile(one, cwdOf(input));
    if (p === null) refuse("folder-guard: refused (fail closed): a relative file path with no working folder", one);
    const segs = lowerSegs(p);
    for (const t of env.targets) if (couldBeInside(segs, t)) refuse(MSG.e, p);
    if (env.rootSegs.some((r) => certainlyInside(segs, r))) continue;
    if (tmpAllowed(segs, env.isSub, env.sid)) continue;
    if (certainlyInside(segs, MEMORY_S)) continue; // pending Michael's ruling (see the header)
    refuse(MSG.f, p);
  }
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
    else if (tool === "Monitor") checkMonitor(input, env);
    else if (tool === "Read" || tool === "Grep" || tool === "Glob") checkReadTool(input, env);
    else if (tool === "Write" || tool === "Edit" || tool === "NotebookEdit") checkWriteTool(input, env);
    else if (typeof input.tool_input?.command === "string") checkBash(input, env); // any other tool with shell text
    tick(true); // a check that ran past the deadline is refused even if it decided "allow"
    process.exit(0);
  } catch (e) {
    const msg = e instanceof Refusal ? e.message : "folder-guard: refused (fail closed): the guard hit an error";
    process.stderr.write(msg + "\n");
    process.exit(2);
  }
}

main();
