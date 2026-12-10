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
//           git's own settings files only for git reading them); a bare cd (which goes home) is refused; so is a
//           path the guard cannot place: a relative path after a cd to an unknown folder, or a word that starts
//           with an unknown variable in a command that reads, searches or changes files.
//   rule c: no search or listing started at /, /Users, the home folder, the data volume or /Volumes.
//   rule d: in shell commands, claude temporary folders: only this project's (and, since piece g, this session's own
//           harness scratch folder); task output folders never for a subagent and only the session's own for the
//           main session.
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
// Change of 2026-12-06 (piece D, Michael's request of about 12:30 PM CT: "allow ~/.fly/bin/fly (my allowed
// exception), git's settings, reads of the guard itself, and text that only looks like a path (inside quotes or
// regular expressions)"). Each point is the builder's reading, for Michael to confirm:
// 1. The fly program. ~/.fly/bin/fly and ~/.fly/bin/flyctl (or a bare fly or flyctl) may name paths in ~/.fly when
//    they are the program, also when run through the wrappers below or the project's time-limit script
//    (perl ~/Projects/sib-tech/builds/session-tools/timelimit.pl SECONDS DIR OUT COMMAND...). The exception covers
//    the program word, its own arguments and NAME=value words before it only: never the time-limit script's
//    words, a redirect target or a heredoc body. The time-limit script is read as a wrapper, for every program
//    it runs (so the rules for the program it runs now apply to it): its DIR and OUT words are still checked,
//    both count as places it writes (rule e: OUT is its output file, DIR becomes the program's TMPDIR), and
//    neither may start with an unknown variable. A cd, pushd or popd run by a program outside the shell (the
//    time-limit script, the perl alarm prefix, env, nohup, nice, timeout, xargs, sudo, caffeinate, exec) leaves
//    the shell's folder unchanged; through command or time alone the guard keeps both folders, since bash's
//    command cd moves and zsh's does not (measured on 2026-12-06 in /bin/bash and /bin/zsh); builtin cd moves.
// 2. git's settings. ~/.gitconfig, ~/.config/git/config and ~/.config/git/ignore may be named only when git is
//    the program and it only reads them (git config with a read option such as --get or --list, and no write
//    option; no -c or --config-env, no NAME=value word before git, and no GIT_ setting named in the command, since
//    each can set a program for git to run). Same limits on which words count as in point 1.
// 3. Reads of the guard and the settings files. ls without -R joins the read-only commands (cat, head, tail, wc,
//    grep, diff, shasum, git diff, log, show, status, ls-files). A command that writes, moves, deletes or
//    redirects stays refused by rule e exactly as before, and so does a compound command in which any part is
//    not read-only.
// 4. Text that only looks like a path, chosen by its position in the command, never by its quotes (a quoted
//    path given to cat is still a path). These words are not checked as paths; every other word is:
//    a. the pattern of grep, egrep, fgrep or rg (the first argument that is not an option, or each -e or
//       --regexp value), only when every option before it is one the guard knows and no option comes after it
//       (the option lists come from the tools' documentation; in Claude Code's shell on this Mac grep runs ugrep
//       7.8.4 and rg the bundled ripgrep, and through the time-limit script grep is /usr/bin/grep; measured on
//       2026-12-06 in ugrep: -C, -m, -d, -J, -M and -O take a value and -a, -b, -G, -I, -P, -s take none; in rg:
//       -g and -r take a value and -N, -S, -I take none; the no-value lists keep only letters that take no value in
//       every grep, since a wrong one could swallow a following -e; an option missing from the lists only causes
//       the check as before; a --name=value word counts only for an exact list of names that take a value and give
//       no pattern, since macOS grep accepts shortened names (--reg=x is --regexp=x) and ugrep has --and= and
//       --not=; no text position when a NAME=value word comes before grep or rg, or the command names
//       GREP_OPTIONS or RIPGREP_CONFIG_PATH);
//    b. a sed script made only of s commands with plain flags and p or d commands with simple addresses (no w,
//       r, e or other command, no variable), only when every option is known; a sed -i whose suffix is a
//       separate word also has its script checked as one whole path (as another sed would read it);
//    c. the message of git commit, tag, merge and notes (-m, --message); the body of a quoted heredoc given to
//       git commit, tag, merge or notes with -F - (or --file -); neither when the command names a GIT_ setting,
//       has a NAME=value word before git, has any word between git and its subcommand (-c, --config-env,
//       --git-dir, -C), or opens the editor (-e, --edit), since a setting can name a program for git to run on the
//       message (round 4);
//    d. the body of a quoted heredoc given to cat with no file argument, written by a redirect to files that
//       are all certainly inside the project or a scratch folder (the way to write a log entry or a script that
//       quotes a path or a regular expression).
//    A heredoc body (c and d) is text only when its delimiter is a plain word of letters, digits and _ in single
//    quotes (<<'EOF' or <<-'EOF'), which every shell reads the way the guard does, and the command is not inside
//    (( )), where << is a shift. A word (a to c) is text only when it, and every word from the start of the command
//    up to it (every word of the command, for a heredoc body; redirect targets apart), is sure to stay exactly one
//    word: no unquoted wildcard or brace (* ? [ { }) and no variable, command output or other $ form at all, quoted
//    or not, even one whose value the guard tracks (an empty value is dropped, and a zsh array, an IFS change, "$@",
//    zsh's $=X or "$=X", or eval can give several words), because the shell could then move a real file name into
//    a text position. Quoting the pattern, and writing it with no variable, keeps it text. A grep or rg pattern
//    given by position (not by -e) also needs every later word unable to become an option: no $ form, and a word
//    with an unquoted wildcard or brace must start with a plain character other than - ({-e,x} after the pattern
//    would make it a file name; builds/*.md is fine).
//    None of these apply when the command may run another program than the one named: when its words (never a
//    heredoc body) hold hash, alias, unalias, enable, disable, functions, function, source, autoload, trap,
//    emulate, zmodload, eval, unfunction or unhash anywhere, a program named ".", typeset, unset or their kin with
//    an f option, a name followed by ( ), or PATH, path, FPATH, fpath, BASH_ENV, ENV, ZDOTDIR or zsh's functions,
//    aliases, commands and kin (assigned, subscripted or named alone), when any word (in any quoting, redirect
//    targets too) or unquoted heredoc body holds ${ at all (rounds 4 and 5: zsh's : ${PATH::=dir} sets PATH from
//    inside an expansion, and X='${PATH::=dir}'; : ${(e)X} or print -P does it from stored text), when the command
//    names zsh's promptsubst option (any case, underscores ignored) or runs print with a P option, or when the
//    program is named by a path outside /bin, /usr/bin,
//    /usr/local/bin and /opt/homebrew/bin (a scratch script named grep or cat).
//    None of these apply when the command's output goes into a pipe (grep's pattern apart: the pipe carries
//    grep's output, which the next program may still use, for example xargs reading file names, and that output
//    is not checked; see the known limits), when the command sits inside $( ), backticks, <( ) or >( ), or holds a
//    <( ) or >( ), or when xargs runs it: then the text could become another program's argument. A text word that
//    starts with an unknown variable or command output is still refused, as before. Not covered, so checked as
//    before: awk (its program text can open files and run programs), perl -e, and the words of echo and printf
//    (echo $HOME stays refused, as tested since 2026-12-03).
// 5. Replaced by piece g below.
//
// Change of 2026-12-09 (piece g, Michael's item E of 2026-12-09, evening: "Update builds/guard-change-2026-12-06/ so
// rule d also accepts this session's own scratch folder in the new layout (/private/tmp/claude-501/s/<id>/scratchpad).
// Nothing broader under /private/tmp/claude-501/s, and nothing else loosened."). One function changes, tmpAllowed,
// which every check of claude temporary folders goes through (rule d in shell commands and redirect targets, rule a
// for Read, Grep and Glob, rule f for Write, Edit and NotebookEdit), so the new folder gets exactly the treatment the
// project's own scratch folders get. Accepted: /private/tmp/claude-501/s/<id>/scratchpad and anything under it, where
// <id> is computed from the hook input's session_id (sha256 of it as UTF-8 text, the first 16 hex characters read as
// a number, mod 10^12, in decimal; the bare number or the same number zero-padded to 12 digits). Still refused:
// /private/tmp/claude-501/s itself, /private/tmp/claude-501/s/<id> outside its scratchpad (tasks/ included), any
// other id, a wildcard in the id, and any path that leaves the scratchpad by "..". The /tmp spelling is normalised to
// /private/tmp as before. No session_id (missing, empty or not a string): nothing new is accepted (fail closed).
// The formula was measured on one session only; if the harness names folders another way, the folder is refused, as
// before. Not known: whether a subagent's hook input carries the main session's session_id; a subagent is accepted
// there only when its own session_id gives that id. Not changed: $TMPDIR and $CLAUDE_PROJECT_DIR are still known only
// inside this project's temporary root, and task output files are unchanged. This is the guard's only import
// (node:crypto, for the sha256); it still reads only stdin.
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
// - Piece g's harness scratch folder name comes from a formula measured on one session only (see the change of
//   2026-12-09); whether a subagent's hook input carries the main session's session_id is not known.
// - It does not resolve symbolic links (no file system calls). /tmp and /private/tmp, the data volume's
//   /System/Volumes/Data prefix and /Volumes/<name> are matched by their text.
// - Paths are compared without regard to letter case, because the Mac's disk ignores case.
// - git commands that change files without naming them (a branch checkout, a merge, a reset, a stash) are not seen
//   by rule e.
// - Text that merely mentions a home folder path is refused too, except in the positions listed in point 4 of the
//   change of 2026-12-06: elsewhere the guard cannot tell a mention from a use.
// - Text let through by point 4 can still reach a program by a route the guard does not read: a script written by
//   a quoted heredoc and run in the same command or later (cat > x <<'EOF' ... EOF && bash x passes with a home
//   path in the body), a file of names read by xargs, or grep's output piped on (grep -o prints the matched text,
//   and xargs can take it as file names). Those are paths built at run time, as above.
// - env -C DIR (and sudo -D DIR) runs the program in another folder; the guard reads DIR as the program and checks
//   the program's relative paths from the shell's folder (found in round 2 of group 2's review, as in the live
//   guard; not changed).
// - A body of an unquoted heredoc is checked only for the paths written in it; a $( ) inside it is not read as a
//   command (unchanged by the change of 2026-12-06).
// - A redefined program name or a prepared file: point 4 gives no text position when the command's own words
//   define a function or alias, use hash, enable, disable, source, ".", autoload, trap, emulate, zmodload, eval,
//   unfunction or unhash, change PATH, fpath or zsh's command tables (also from inside a ${ }, or from stored text
//   holding ${ evaluated later), name promptsubst or run print -P, name
//   GREP_OPTIONS or RIPGREP_CONFIG_PATH, or name the program by a path outside the system folders (rounds 3 and 4).
//   Not seen: such a name or setting built at run time (for example GREP_OPTIONS spelled from pieces, or exported
//   by eval of escaped text), a setting in the shell's inherited environment, a file written earlier and read later
//   by a program's own settings, a file written earlier into /opt/homebrew/bin or /usr/local/bin (trusted as system
//   folders, though writable without sudo on many Macs), and in bash PS4 with set -x (its text is expanded before
//   each command; theory only, not measured).
// - eval 'cd /' && cat Users/mtbanta/.zshrc passes: the shell follows a cd inside eval text, the guard does not
//   (as in the live guard; not changed).
// - Neither guard refuses writes into .git/hooks/ or .githooks/ by a quoted heredoc, git config core.hooksPath,
//   git -c core.hooksPath=... or git commit --no-verify: Michael's hooks rule is kept by instruction, not by the guard.
// - A known false refusal: git commit -am "<home path>" (the -m inside -am is not read, so the message is checked as
//   a path); write git commit -a -m "..." instead.
// - zsh's precommand words noglob, nocorrect and - run cd inside the shell, so the shell moves, but the guard reads
//   them as the program and does not follow that cd (noglob cd / && cat Users/mtbanta/.zshrc passes; measured on
//   2026-12-07 in /bin/zsh; as in the live guard; not changed).

import { createHash } from "node:crypto";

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
// Piece g: the harness's scratch layout, /private/tmp/claude-501/s/<id>/scratchpad.
const HARNESS_S_S = lowerSegs(CLAUDE_TMP + "/s");
const FLY_S = lowerSegs(HOME + "/.fly");
const FLY_BIN_S = lowerSegs(HOME + "/.fly/bin");
// git's own settings files (change of 2026-12-06, point 2).
const GIT_SETTINGS_S = [HOME + "/.gitconfig", HOME + "/.config/git/config", HOME + "/.config/git/ignore"].map(lowerSegs);
// The project's time-limit script (change of 2026-12-06, point 1): only the project's own copy.
const TIMELIMIT_S = lowerSegs(DEFAULT_PROJECT + "/builds/session-tools/timelimit.pl");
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

// Piece g (2026-12-09): the harness's scratch folder name for this session, computed from the hook input's
// session_id (never from an environment variable): the first 16 hex characters of sha256(session_id as UTF-8 text)
// read as a number, mod 10^12, in decimal. Measured on one session only (a848476e-... gives 474501042510). Both the
// bare number and the same number zero-padded to 12 digits are accepted; nothing looser. An empty session_id gives
// no name (fail closed). Remembered per session_id, since one call may check many paths.
let harnessIdsFor = null;
let harnessIds = [];
function harnessScratchIds(sid) {
  if (typeof sid !== "string" || sid === "") return [];
  if (harnessIdsFor !== sid) {
    const h = createHash("sha256").update(sid, "utf8").digest("hex");
    const n = (BigInt("0x" + h.slice(0, 16)) % 10n ** 12n).toString();
    harnessIds = [...new Set([n, n.padStart(12, "0")])];
    harnessIdsFor = sid;
  }
  return harnessIds;
}

// Inside this project's claude temporary root: a scratchpad of any session, or (main session only) this
// session's tasks/. Piece g: also this session's own harness scratch folder, /private/tmp/claude-501/s/<id>/scratchpad
// and anything under it, for the main session and a subagent alike (a subagent whose hook input carries another
// session_id is refused there). Nothing else under /private/tmp/claude-501/s.
function tmpAllowed(segs, isSub, sid) {
  if (certainlyInside(segs, HARNESS_S_S)) {
    const rel = segs.slice(HARNESS_S_S.length);
    return rel.length >= 2 && rel[1] === "scratchpad" && harnessScratchIds(sid).includes(rel[0]);
  }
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
  const newSeg = () => ({ words: [], writes: false, heredocs: [], hereString: false, psub: false, sepBefore: lastSep, sepAfter: "", depth: 0, inSub: false, inArith: false });
  let cur = newSeg();
  let word = null;
  let mode = "N";
  let nextTarget = false;
  let i = 0;
  const n = src.length;

  // Counts kept with the stack, so a deep stack costs no time per segment: entries that are not ( ), and ( )
  // entries that are arithmetic.
  let nSub = 0;
  let nArith = 0;
  const ctxPush = (e) => {
    ctx.push(e);
    if (e.kind !== "paren") nSub++;
    else if (e.arith) nArith++;
  };
  const ctxPop = () => {
    const e = ctx.pop();
    if (e !== undefined) {
      if (e.kind !== "paren") nSub--;
      else if (e.arith) nArith--;
    }
    return e;
  };

  // A word also records an unquoted wildcard or brace (glob) and any variable, $( ), backtick or other $ form,
  // quoted or not (unq): the shell may turn either into other, more or no words (round 2, items 1 and 7: an
  // empty value is dropped, a zsh array, an IFS change, "$@" and zsh's $=X and "$=X" give several words, and eval
  // can change a value where the guard does not follow, so a variable's tracked value is never trusted here).
  const ensure = () => {
    if (word === null) word = { text: "", marks: [], target: nextTarget, glob: false, unq: false };
  };
  const append = (s, quoted) => {
    ensure();
    if (!quoted && (s === "~" || s === ":")) word.marks.push(word.text.length);
    if (!quoted && "*?[{}".includes(s)) word.glob = true;
    word.text += s;
  };
  const markUnq = () => {
    ensure();
    word.unq = true;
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
    // Inside $( ), backticks, <( ) or >( ): its output becomes part of another command (change of 2026-12-06).
    cur.inSub = nSub > 0;
    // Inside (( )) or $(( )): arithmetic, where << is a shift, not a heredoc (round 2, item 3).
    cur.inArith = nArith > 0;
    if (cur.words.length || cur.heredocs.length || cur.writes) out.push(cur);
    lastSep = sep;
    cur = newSeg();
  };
  const pushSub = (kind) => {
    if (kind === "psub") cur.psub = true;
    ctxPush({ kind, seg: cur, word, mode, nextTarget });
    lastSep = kind === "bq" ? "`" : "$(";
    cur = newSeg();
    word = null;
    mode = "N";
    nextTarget = false;
  };
  const closeSub = () => {
    endSeg(")");
    const c = ctxPop();
    cur = c.seg;
    word = c.word;
    mode = c.mode;
    nextTarget = c.nextTarget;
    if (c.kind !== "psub") {
      append(SUB_M, true); // the output of $( ) or backticks is unknown text
      markUnq();
    }
  };
  const dollar = () => {
    if (src.startsWith("$(", i)) {
      pushSub("sub");
      i += 2;
      return;
    }
    if (mode === "N" && src[i + 1] === "'") refuse(MSG.gansi);
    // Any $ that may expand, in any mode (round 2, item 7): only a $ at the end of the text, before a blank, before the
    // closing " inside double quotes, or before a character that ends an unquoted word stays plain text.
    const after = src[i + 1];
    if (!(after === undefined || /\s/.test(after) || (mode === "D" && after === '"') || (mode === "N" && /[;|&<>)]/.test(after)))) markUnq();
    const rest = src.slice(i, i + 1024);
    let m = /^\$\{([^}]*)\}/.exec(rest);
    if (m) {
      // Any ${ } marks the whole call (rounds 4 and 5): one that assigns (zsh and bash ${X=v}, ${X:=v}, zsh
      // ${X::=v}, also on a subscript such as ${commands[sed]::=x}), one with a flag group (zsh's ${(P)X::=v}
      // assigns to the variable named by X, and ${(e)X} evaluates a stored ${PATH::=dir}), or a plain one, whose
      // value may be text that a later (e), print -P or PS4 evaluates.
      ensure();
      word.assigns = true;
      append(braceVar(m[1]), true);
      i += m[0].length;
      return;
    }
    if (rest.startsWith("${")) {
      if (/HOME|USER|LOGNAME|~/.test(rest)) refuse(MSG.bhome);
      ensure();
      word.assigns = true; // a ${ } the reader cannot close: may assign (round 4)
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
      h.seg.heredocs.push({ body, quoted: h.quoted, plain: h.plain });
    }
    pending.length = 0;
  };
  // "plain": the delimiter is a word of letters, digits and _ in single quotes, which every shell reads the way
  // this reader does (round 2, item 3); only such a heredoc's body can be data.
  const readDelim = () => {
    let d = "";
    let quoted = false;
    while (i < n && (src[i] === " " || src[i] === "\t")) i++;
    const start = i;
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
    return { d, quoted, plain: /^'[A-Za-z0-9_]+'$/.test(src.slice(start, i)) };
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
      ctxPush({ kind: "paren", arith: src[i + 1] === "(" || src[i - 1] === "(" });
      i++;
    } else if (c === ")") {
      const top = ctx[ctx.length - 1];
      if (top && (top.kind === "sub" || top.kind === "psub")) closeSub();
      else {
        // ")" with text right after it (")/x") is a zsh glob group.
        if (top && top.kind === "paren" && i + 1 < n && !/[\s;&|)<>]/.test(src[i + 1])) refuse(MSG.gzsh);
        endSeg(")");
        if (top && top.kind === "paren") ctxPop();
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
        const { d, quoted, plain } = readDelim();
        pending.push({ delim: d, strip, quoted, plain, seg: cur });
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
      ctxPop();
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
  return { text: raw.replace(WILD_RE, "*"), raw, target: w.target, unknownStart, glob: w.glob, unq: w.unq };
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

// The project's time-limit script, named by its full path (change of 2026-12-06, point 1).
function isTimelimit(w) {
  return w !== undefined && !w.target && w.text.startsWith("/") && sameSegs(lowerSegs(canon(w.text)), TIMELIMIT_S);
}

// The program of a segment: the first word after NAME=value words, shell keywords, the perl alarm prefix, the
// project's time-limit script and common wrappers. "outs" and "dirs" hold the time-limit script's OUT and DIR
// words (OUT is a file it writes); "viaXargs" says xargs runs the program. "cdMode" says what a cd, pushd or popd
// run this way does to the shell's folder (round 2, item 2; measured on 2026-12-06 in /bin/bash and /bin/zsh):
// "none" when a program outside the shell runs it (the time-limit script, the perl alarm prefix, env, nohup, nice,
// timeout, xargs, sudo, caffeinate, exec), "maybe" through command or time alone (bash's command cd moves, zsh's
// runs /usr/bin/cd and does not), "moves" with no wrapper or through builtin alone.
const OUTSIDE_SHELL = new Set(["env", "nohup", "nice", "timeout", "xargs", "sudo", "caffeinate", "exec"]);
function findProgram(words) {
  let k = 0;
  const outs = [];
  const dirs = [];
  let viaXargs = false;
  let outside = false;
  let maybe = false;
  const done = (idx, name, word) => ({ idx, name, word, outs, dirs, viaXargs, cdMode: outside ? "none" : maybe ? "maybe" : "moves" });
  while (k < words.length) {
    tick();
    const w = words[k];
    if (w.target || RESERVED.has(w.text) || /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w.text)) {
      k++;
      continue;
    }
    if (w.text === "perl" && words[k + 1]?.text === "-e" && isAlarmScript(words[k + 2]?.text)) {
      outside = true;
      k += 3;
      continue;
    }
    // perl TIMELIMIT SECONDS DIR OUT COMMAND...: only with all four words plain (no redirect between them) and a
    // command after them.
    if (base(w.text) === "perl" && isTimelimit(words[k + 1]) && k + 5 < words.length && [2, 3, 4].every((d) => !words[k + d].target)) {
      outside = true;
      dirs.push(k + 3);
      outs.push(k + 4);
      k += 5;
      continue;
    }
    const b = base(w.text);
    if (WRAPPERS.has(b)) {
      if (b === "xargs") viaXargs = true; // it turns its input into the program's arguments
      if (OUTSIDE_SHELL.has(b)) outside = true;
      else if (b !== "builtin") maybe = true;
      k++;
      while (k < words.length && words[k].text.startsWith("-")) {
        k += VALUE_OPTS.has(words[k].text) ? 2 : 1;
      }
      if (b === "timeout" && k < words.length) k++;
      continue;
    }
    return done(k, b, w.text);
  }
  return done(-1, "", "");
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
  // ls without -R (change of 2026-12-06, point 3): it lists one folder and writes nothing.
  if (prog.name === "ls" || prog.name === "gls") return !args.some((a) => (/^-[A-Za-z@1]*R/.test(a) && !a.startsWith("--")) || a === "--recursive");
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

// The fly program (change of 2026-12-06, point 1): a bare fly or flyctl, or one in ~/.fly/bin.
function isFlyProgram(word) {
  const b = base(word);
  if (b !== "fly" && b !== "flyctl") return false;
  if (!word.includes("/")) return true;
  const segs = lowerSegs(canon(word));
  return segs.length === FLY_BIN_S.length + 1 && certainlyInside(segs, FLY_BIN_S);
}

// git config that only reads (change of 2026-12-06, point 2): a read option and no write option.
const GIT_CONFIG_READ = new Set(["--get", "--get-all", "--get-regexp", "--get-urlmatch", "--list", "-l", "--show-origin", "--show-scope", "--name-only", "--null", "-z", "--includes", "--no-includes", "--file", "-f", "--global", "--system", "--local", "--worktree", "--type", "--bool", "--int", "--path", "--default"]);
function isGitConfigRead(args) {
  const k = args.indexOf("config");
  if (k < 0 || gitSub(args) !== "config") return false;
  // -c and --config-env set a setting for this run (a pager, a program to run): not only a read (round 2, item 5).
  if (args.some((a) => a === "-c" || a.startsWith("--config-env"))) return false;
  const rest = args.slice(k + 1);
  let read = false;
  for (let i = 0; i < rest.length; i++) {
    tick();
    const a = rest[i];
    const name = a.startsWith("--") && a.includes("=") ? a.slice(0, a.indexOf("=")) : a;
    if (i === 0 && (a === "get" || a === "list")) {
      read = true;
      continue;
    }
    if (!a.startsWith("-")) continue; // a key, a value pattern or a file name
    if (!GIT_CONFIG_READ.has(name)) return false; // any other option may write
    if (["--get", "--get-all", "--get-regexp", "--get-urlmatch", "--list", "-l"].includes(name)) read = true;
  }
  return read;
}

// exc: the word is the program or one of its own arguments (not a wrapper's word, a redirect target or a heredoc
// body): only then do the fly and git exceptions apply (change of 2026-12-06, points 1 and 2).
function checkShellPath(p, prog, env, destructive, data = false, exc = false) {
  const segs = lowerSegs(p);
  for (const t of env.targets) {
    if (destructive && (couldBeInside(segs, t) || couldBeAncestorOrEqual(segs, t))) refuse(MSG.e, p);
    if (!data && couldBeInside(segs, t) && env.state.protectedPath === null) env.state.protectedPath = p;
  }
  if (couldBeInside(segs, CLAUDE_TMP_S) && !tmpAllowed(segs, env.isSub, env.sid)) refuse(MSG.d, p);
  if (env.rootSegs.some((r) => certainlyInside(segs, r))) return;
  if (couldBeInside(segs, HOME_S)) {
    if (exc && isFlyProgram(prog.word) && certainlyInside(segs, FLY_S)) return;
    if (exc && base(prog.word) === "git" && prog.gitConfigRead && GIT_SETTINGS_S.some((g) => sameSegs(segs, g))) return;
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

// ---------- text that only looks like a path (change of 2026-12-06, point 4) ----------
// Each reader returns the word indexes that are text, not paths, or nothing when anything is unclear (then every
// word is checked as before). Redirect targets are never text.

const ANY_MARK = new RegExp("[" + ch(0xe000) + "-" + ch(0xe015) + "]");

// grep and rg options the guard knows. Short options: no value, or one value (the next word or the rest of the
// word). Long options without "=": only these, which take no value. A letter listed as taking no value must take
// none in ugrep, GNU grep and BSD grep alike: if one did take a value it could swallow a following -e and turn a
// file name into the text this exempts. ugrep's -J, -M and -O take a value (measured 2026-12-06), so they are out.
const GREP_SHORT_NOVAL = new Set("abcEFGhHiIlLnoPqrRsvwx");
const GREP_SHORT_VAL = new Set("ABCDdefm");
const GREP_LONG_NOVAL = new Set([
  "--recursive", "--dereference-recursive", "--ignore-case", "--no-ignore-case", "--line-number", "--count",
  "--files-with-matches", "--files-without-match", "--fixed-strings", "--extended-regexp", "--basic-regexp",
  "--perl-regexp", "--invert-match", "--word-regexp", "--line-regexp", "--no-filename", "--with-filename",
  "--only-matching", "--quiet", "--silent", "--null", "--null-data", "--no-messages", "--text", "--byte-offset",
  "--line-buffered", "--initial-tab", "--color", "--colour",
]);
const RG_SHORT_NOVAL = new Set("cFHhiIlLnNoqsSvwx");
const RG_SHORT_VAL = new Set("ABCdEefgjMmrTt");
const RG_LONG_NOVAL = new Set([
  "--hidden", "--no-ignore", "--fixed-strings", "--ignore-case", "--smart-case", "--case-sensitive", "--line-number",
  "--no-line-number", "--no-heading", "--heading", "--count", "--files-with-matches", "--word-regexp",
  "--invert-match", "--multiline", "--pcre2", "--only-matching", "--with-filename", "--no-filename", "--follow",
  "--text", "--null", "--no-messages", "--line-regexp", "--vimgrep", "--json",
]);
// Long options written as --name=value: only these exact names, which take a value and give no pattern, no pattern
// file and no program to run (round 3). Shortened names, ugrep's --and= family, --config= and the rest give no text
// position.
const GREP_LONG_VAL = new Set([
  "--color", "--colour", "--context", "--after-context", "--before-context", "--max-count", "--include", "--exclude",
  "--exclude-dir", "--binary-files", "--directories", "--devices", "--label",
]);
const RG_LONG_VAL = new Set([
  "--color", "--colors", "--context", "--after-context", "--before-context", "--max-count", "--glob", "--iglob",
  "--type", "--type-not", "--max-depth", "--sort", "--sortr", "--threads",
]);
// Words that can change which program a name runs, or run text the guard does not read, for the rest of the call:
// any word equal to one of these gives no text position anywhere in the command (round 3; source, autoload, trap,
// emulate and zmodload from the round 3 check, measured on 2026-12-07 in /bin/bash and /bin/zsh -f with stand-in
// files: ". file; grep PATTERN x" ran a function grep defined in the file, and fpath=(dir); autoload grep ran a
// file named grep in dir). eval too: its text is read only when the guard reaches it, but in a loop it can run
// before a grep written earlier runs again (for i in 1 2; do grep PATTERN x; eval 'hash -p /bin/cat grep'; done
// ran cat on the pattern in the second pass; measured on 2026-12-07 in /bin/bash with stand-in files).
const REDEFINE_WORDS = new Set([
  "hash", "alias", "unalias", "enable", "disable", "functions", "function", "source", "autoload", "trap", "emulate",
  "zmodload", "eval", "unfunction", "unhash",
]);
// typeset and its kin define or autoload a function with an option holding f (typeset -fu grep); unset -f removes
// one (round 4, for consistency).
const TYPESET_LIKE = new Set(["typeset", "declare", "local", "readonly", "export", "integer", "float", "unset"]);
// Shell variables that choose the program a name runs or a file the shell reads first: assigned (NAME=, NAME+=),
// subscripted (path[1]=, functions[grep]=, aliases[grep]=, commands[grep]=) or named alone (for PATH in ..., read
// PATH, export PATH).
const REDEFINE_VARS =
  /^(PATH|path|FPATH|fpath|functions|aliases|galiases|saliases|commands|builtins|reswords|dis_[a-z_]+|BASH_ENV|ENV|ZDOTDIR)(\[[^\]]*\])?(\+?=|$)/;

// The pattern of grep, egrep, fgrep or rg: the first argument that is not an option, or each -e or --regexp value.
function grepText(prog, words, idx) {
  const rg = prog.name === "rg";
  const noval = rg ? RG_SHORT_NOVAL : GREP_SHORT_NOVAL;
  const val = rg ? RG_SHORT_VAL : GREP_SHORT_VAL;
  const longNoval = rg ? RG_LONG_NOVAL : GREP_LONG_NOVAL;
  const longVal = rg ? RG_LONG_VAL : GREP_LONG_VAL;
  const skip = new Set();
  let fromOpt = false;
  let firstPos = -1;
  let endOpts = false;
  for (let q = 0; q < idx.length; q++) {
    tick();
    const j = idx[q];
    const a = words[j].text;
    const isOpt = !endOpts && a.startsWith("-") && a !== "-";
    if (!isOpt) {
      if (firstPos < 0) firstPos = j;
      continue;
    }
    // An option after the first plain argument: one grep reads it as an option, another as a file name.
    if (firstPos >= 0) return null;
    if (a === "--") {
      endOpts = true;
      continue;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const name = eq < 0 ? a : a.slice(0, eq);
      if (name === "--regexp" || name === "--file") {
        fromOpt = true;
        if (eq < 0) {
          q++;
          if (q >= idx.length) return null;
          if (name === "--regexp") skip.add(idx[q]);
        } else if (name === "--regexp") skip.add(j);
        continue;
      }
      // --name=value only for exact names that take a value and give no pattern or pattern file (round 3: macOS
      // grep accepts shortened names, so --reg=x is --regexp=x, and ugrep has --and=, --not=, --andnot= and
      // --neg-regexp=); any other --name=value gives no text position.
      if (eq >= 0 ? longVal.has(name) : longNoval.has(name)) continue;
      return null;
    }
    for (let c = 1; c < a.length; c++) {
      const o = a[c];
      if (noval.has(o)) continue;
      if (!val.has(o)) return null;
      const attached = c + 1 < a.length;
      if (o === "e" || o === "f") fromOpt = true;
      if (attached) {
        if (o === "e") skip.add(j);
      } else {
        q++;
        if (q >= idx.length) return null;
        if (o === "e") skip.add(idx[q]);
      }
      break;
    }
  }
  if (!fromOpt && firstPos >= 0) {
    // A pattern given by position stays a pattern only if no later word can become an option: grep reads options
    // after the pattern too, so {-e,x} or a variable holding -e there would turn the pattern into a file name. A
    // later word holds no variable, command output or other $ form, and a later word with an unquoted wildcard or
    // brace starts with a plain character other than - (round 2, item 7; builds/*.md stays fine).
    for (const j of idx) {
      if (j <= firstPos) continue;
      const w = words[j];
      if (w.unq) return null;
      if (w.glob && (w.text === "" || "-*?[]{}".includes(w.text[0]))) return null;
    }
    skip.add(firstPos);
  }
  return skip;
}

// A sed script of the narrow shapes only: commands separated by ; or newlines, each an optional address (a line
// number, $ or /regex/, optionally ",address", optionally "!") and then p, d or s/pattern/replacement/flags with
// flags from g, p, i, I and digits. A regex part may not hold "[" (two seds split a bracket differently).
function sedSimple(s) {
  let i = 0;
  const n = s.length;
  const ws = () => {
    while (i < n && (s[i] === " " || s[i] === "\t")) i++;
  };
  const delimited = (d, regex) => {
    while (i < n) {
      tick();
      const c = s[i];
      if (c === "\n") return false;
      if (c === "\\") {
        if (i + 1 >= n || s[i + 1] === "\n") return false;
        i += 2;
        continue;
      }
      if (regex && c === "[") return false;
      i++;
      if (c === d) return true;
    }
    return false;
  };
  const addr = () => {
    if (/[0-9]/.test(s[i] ?? "")) {
      while (i < n && /[0-9]/.test(s[i])) i++;
      return true;
    }
    if (s[i] === "$") {
      i++;
      return true;
    }
    if (s[i] === "/") {
      i++;
      return delimited("/", true);
    }
    return true; // no address
  };
  while (i < n) {
    tick();
    if (" \t\n;".includes(s[i])) {
      i++;
      continue;
    }
    if (!addr()) return false;
    ws();
    if (s[i] === ",") {
      i++;
      ws();
      if (!/[0-9$/]/.test(s[i] ?? "") || !addr()) return false;
      ws();
    }
    if (s[i] === "!") {
      i++;
      ws();
    }
    const cmd = s[i++];
    if (cmd === "s") {
      const d = s[i++];
      if (d === undefined || /[A-Za-z0-9\\\s]/.test(d)) return false;
      if (!delimited(d, true) || !delimited(d, false)) return false;
      while (i < n && /[gpiI0-9]/.test(s[i])) i++;
    } else if (cmd !== "p" && cmd !== "d") return false;
    ws();
    if (i < n && s[i] !== ";" && s[i] !== "\n") return false;
  }
  return true;
}

const SED_SHORT_NOVAL = new Set("nErsu");
const SED_LONG_NOVAL = new Set(["--quiet", "--silent", "--regexp-extended", "--separate", "--unbuffered", "--posix"]);

// The script of sed. "whole" is set when -i took its suffix as a separate word: another sed would read that word
// as the script and the script word as a file, so the script word is also checked as one whole path.
function sedText(words, idx) {
  const scripts = [];
  let firstPos = -1;
  let fromFile = false;
  let whole = false;
  let endOpts = false;
  for (let q = 0; q < idx.length; q++) {
    tick();
    const j = idx[q];
    const a = words[j].text;
    const isOpt = !endOpts && a.startsWith("-") && a !== "-";
    if (!isOpt) {
      if (firstPos < 0) firstPos = j;
      continue;
    }
    if (firstPos >= 0) return null;
    if (a === "--") {
      endOpts = true;
      continue;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const name = eq < 0 ? a : a.slice(0, eq);
      if (name === "--expression") {
        if (eq >= 0) return null; // the word holds the option name too: not read
        q++;
        if (q >= idx.length) return null;
        scripts.push(idx[q]);
        continue;
      }
      if (eq < 0 && SED_LONG_NOVAL.has(name)) continue;
      return null;
    }
    for (let c = 1; c < a.length; c++) {
      const o = a[c];
      if (SED_SHORT_NOVAL.has(o)) continue;
      const attached = c + 1 < a.length;
      if (o === "e") {
        if (attached) return null; // the script shares the word with the option: not read
        q++;
        if (q >= idx.length) return null;
        scripts.push(idx[q]);
      } else if (o === "f") {
        fromFile = true;
        if (!attached) q++;
      } else if (o === "i") {
        if (!attached) {
          q++;
          const sfx = q < idx.length ? words[idx[q]].text : null;
          if (sfx === null || !/^(\.[A-Za-z0-9_.~-]*)?$/.test(sfx)) return null;
          whole = true;
        }
      } else return null;
      break;
    }
  }
  if (fromFile) return null;
  // A script given by position: no later word may become an option (GNU sed reads options after the script, so
  // {-e,p} there would make the script a file name; macOS sed stops at the script, so this is a precaution; round 3).
  if (scripts.length === 0 && firstPos >= 0) {
    for (const j of idx) {
      if (j <= firstPos) continue;
      const w = words[j];
      if (w.unq) return null;
      if (w.glob && (w.text === "" || "-*?[]{}".includes(w.text[0]))) return null;
    }
  }
  const useWords = scripts.length ? scripts : firstPos >= 0 ? [firstPos] : [];
  if (useWords.length === 0) return null;
  if (useWords.some((j) => ANY_MARK.test(words[j].raw))) return null;
  if (!sedSimple(useWords.map((j) => words[j].text).join("\n"))) return null;
  return { skip: new Set(useWords), whole: whole && scripts.length === 0 ? [firstPos] : [] };
}

// Every redirect target of the segment is certainly inside the project or a scratch folder.
function targetsCertain(words, loc, env) {
  const t = words.filter((w) => w.target);
  if (t.length === 0) return false;
  for (const w of t) {
    for (const cwd of loc.cwds) {
      tick();
      const s = subst(w.text, cwd, loc);
      if (UNK_RE.test(s) || ANY_MARK.test(w.raw) || /[*?[\]{}()|$`]/.test(s)) return false;
      if (!s.startsWith("/") && !isKnown(cwd)) return false;
      const segs = lowerSegs(s.startsWith("/") ? canon(s) : canon(cwd + "/" + s));
      if (!env.rootSegs.some((r) => certainlyInside(segs, r)) && !tmpAllowed(segs, env.isSub, env.sid)) return false;
    }
  }
  return true;
}

// git commit, tag, merge and notes options that take the next word as their value (any that may: a wrong entry only
// means more words are checked).
const GIT_VALUE_OPTS = new Set([
  "-F", "--file", "-t", "--template", "-C", "-c", "--reuse-message", "--reedit-message", "--author", "--date",
  "--cleanup", "--fixup", "--squash", "--trailer", "--pathspec-from-file", "--local-user", "--strategy", "-X",
  "--strategy-option", "--ref", "--into-name",
]);

// A word the shell keeps as exactly one word with exactly this text: no unquoted wildcard or brace (brace and
// file name expansion), and no variable, command output or other $ form at all, quoted or not (round 2, items 1
// and 7: a tracked value is not trusted, since an empty value, an array, IFS, "$@", zsh's $=X or eval can turn
// it into no words or several).
function oneWord(w) {
  return !w.glob && !w.unq;
}

// The words and heredoc bodies of one segment that are text, not paths.
function textPositions(seg, prog, words, loc, env) {
  const none = { skip: new Set(), whole: [], bodyFree: false };
  if (prog.idx < 0 || seg.inSub || seg.psub || prog.viaXargs) return none;
  // Every word from the start of the segment up to the last text word (all of them when a heredoc body is text)
  // must stay one word: otherwise the shell may move a real file name into a text position (round 2, item 1).
  const settled = (r) => {
    let last = prog.idx;
    for (const j of [...r.skip, ...r.whole]) if (j > last) last = j;
    if (r.bodyFree) last = words.length - 1;
    for (let j = 0; j <= last; j++) {
      tick();
      if (j < prog.idx && RESERVED.has(words[j].text)) continue; // a keyword such as { or if, never expanded
      if (!words[j].target && !oneWord(words[j])) return none;
    }
    return r;
  };
  const piped = seg.sepAfter === "|";
  const idx = [];
  for (let j = prog.idx + 1; j < words.length; j++) if (!words[j].target) idx.push(j);
  // A command that may change which program a name runs (hash, alias, enable, disable, a function definition, or
  // PATH) gives no text position: the program run may not be the one named (round 3).
  if (env.state.redefine) return none;
  // A program named by a path counts only in the system's own folders (a scratch script named grep or cat is not
  // that program; round 3).
  if (prog.word.includes("/") && !/^\/(usr\/)?(local\/)?bin\/[^/]+$|^\/opt\/homebrew\/bin\/[^/]+$/.test(prog.word)) return none;
  const name = prog.name;
  if (name === "grep" || name === "egrep" || name === "fgrep" || name === "rg") {
    // A setting for this run (NAME=value before grep or rg, directly or through env) or a command that names
    // GREP_OPTIONS or RIPGREP_CONFIG_PATH: macOS grep reads GREP_OPTIONS (GREP_OPTIONS=-ex adds a pattern, so the
    // first plain word becomes a file) and rg reads its config file (round 3).
    if (env.state.grepEnv) return none;
    for (let j = 0; j < prog.idx; j++) if (!words[j].target && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(words[j].text)) return none;
    const skip = grepText(prog, words, idx);
    if (skip === null) return none;
    // A pattern holding a variable or command output the guard cannot know is checked as before (round 2, item 6).
    for (const j of skip) if (ANY_MARK.test(words[j].raw)) return none;
    return settled({ skip, whole: [], bodyFree: false });
  }
  if (piped) return none;
  if (name === "sed") {
    const r = sedText(words, idx);
    return r === null ? none : settled({ skip: r.skip, whole: r.whole, bodyFree: false });
  }
  // A heredoc body can be data only when every delimiter is a plain word in single quotes and the segment is not
  // inside (( )) (round 2, item 3).
  const quotedBodies = seg.heredocs.length > 0 && seg.heredocs.every((h) => h.quoted && h.plain) && !seg.hereString && !seg.inArith;
  const args = idx.map((j) => words[j].text);
  if (name === "git" && GIT_MESSAGE.has(gitSub(args))) {
    // No message position when the same command gives git a setting, which can name a program for git to run on
    // the message (core.editor, GIT_EDITOR, core.hooksPath, another repository's settings; round 4): a GIT_ setting
    // named anywhere, a NAME=value word before git (directly or through env), or any word between git and its
    // subcommand (-c, --config-env, --git-dir, -C and the rest).
    if (env.state.gitEnv) return none;
    for (let j = 0; j < prog.idx; j++) if (!words[j].target && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(words[j].text)) return none;
    if (!GIT_MESSAGE.has(args[0])) return none;
  }
  if (name === "git" && GIT_MESSAGE.has(gitSub(args))) {
    const skip = new Set();
    for (let q = 0; q < idx.length; q++) {
      const a = args[q];
      // An option that takes the next word as its value (git commit -F -m x reads a file named -m): that word is
      // not a message option. Reading one wrongly only checks more words.
      if (GIT_VALUE_OPTS.has(a)) {
        q++;
        continue;
      }
      if ((a === "-m" || a === "--message") && q + 1 < idx.length) skip.add(idx[q + 1]);
      else if ((a.startsWith("-m") && a.length > 2) || a.startsWith("--message=")) skip.add(idx[q]);
    }
    // -e or --edit opens the editor on the message (round 4): no message position. Any short option word holding e
    // counts (git bundles short options, as in -ae); a message word is never read as an option here.
    for (let q = 0; q < idx.length; q++) {
      if (skip.has(idx[q])) continue;
      const a = args[q];
      if (a === "--edit" || (/^-[^-]/.test(a) && a.slice(1).includes("e"))) return none;
    }
    const fromStdin = args.some((a, q) => ((a === "-F" || a === "--file") && args[q + 1] === "-") || a === "--file=-" || a === "-F-");
    return settled({ skip, whole: [], bodyFree: quotedBodies && fromStdin });
  }
  if (name === "cat" && quotedBodies && args.every((a) => a.startsWith("-")) && targetsCertain(words, loc, env)) {
    return settled({ skip: new Set(), whole: [], bodyFree: true });
  }
  return none;
}

// A word checked as one whole path that a program writes, the way it would read it as a file name. Text holding
// no shell wildcard (* ? [ ] { }) is compared letter for letter, since $ | ( ) in it were quoted; text holding one
// (it may have been unquoted) gets the usual check.
function checkWhole(text, loc, prog, env) {
  const literal = !/[*?[\]{}]/.test(text);
  for (const cwd of loc.cwds) {
    tick();
    if (!text.startsWith("/") && !isKnown(cwd)) {
      unknownRel(text, cwd, env, true);
      continue;
    }
    const p = canon(text.startsWith("/") ? text : cwd + "/" + text);
    if (!literal) {
      checkShellPath(p, prog, env, true);
      continue;
    }
    const segs = lowerSegs(p);
    const within = (a, root) => a.length >= root.length && root.every((r, i) => a[i] === r);
    for (const t of env.targets) if (within(segs, t) || within(t, segs)) refuse(MSG.e, p);
    if (within(segs, CLAUDE_TMP_S) && !tmpAllowed(segs, env.isSub, env.sid)) refuse(MSG.d, p);
    if (env.rootSegs.some((r) => within(segs, r))) continue;
    if (within(segs, HOME_S)) refuse(MSG.b, p);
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

  const allSegs = lex(src);
  // Before any word is judged as text (round 3), read the whole command's words (never heredoc bodies) for: a
  // change to which program a name runs (REDEFINE_WORDS anywhere in the words, a program named "." directly or
  // after noglob, nocorrect or -, typeset and its kin with an option holding f, a name followed by ( ), or a
  // REDEFINE_VARS name assigned, subscripted or named alone); GREP_OPTIONS or RIPGREP_CONFIG_PATH; any GIT_ setting.
  // Each flag lasts for the call.
  for (const s of allSegs) {
    tick();
    const p = findProgram(s.words);
    if (p.name === "." || (["noglob", "nocorrect", "-"].includes(p.name) && s.words[p.idx + 1]?.text === ".")) env.state.redefine = true;
    if (TYPESET_LIKE.has(p.name) && s.words.slice(p.idx + 1).some((w) => !w.target && /^[-+][A-Za-z]*f/.test(w.text))) env.state.redefine = true;
    const lastWord = s.words[s.words.length - 1];
    if (s.sepAfter === "(" && lastWord && !/=$/.test(lastWord.text) && !RESERVED.has(lastWord.text)) env.state.redefine = true;
    // A ${ } that assigns or uses the P flag, in any word (a redirect target too) or in an unquoted heredoc body,
    // which the shell expands (round 4).
    for (const h of s.heredocs) if (!h.quoted && /\$\{/.test(h.body)) env.state.redefine = true;
    // print with a P option expands its text as a prompt, which can run a stored ${PATH::=dir} (round 5).
    if (p.name === "print" && s.words.slice(p.idx + 1).some((w) => !w.target && /^-[A-Za-z]*P/.test(w.text))) env.state.redefine = true;
    for (const w of s.words) {
      // Any ${ } read by the shell (w.assigns), or a literal ${ in a word's text in any quoting: a value stored
      // for later evaluation by (e), print -P or PS4 (round 5). Quoted heredoc bodies are not words and stay data.
      if (w.assigns || w.text.includes("${")) env.state.redefine = true;
      // setopt PROMPT_SUBST, set -o promptsubst, unsetopt no_prompt_subst and the like: zsh ignores case and
      // underscores in option names (round 5).
      if (w.text.toLowerCase().replaceAll("_", "").includes("promptsubst")) env.state.redefine = true;
      if (w.target) continue;
      if (REDEFINE_WORDS.has(w.text) || REDEFINE_VARS.test(w.text)) env.state.redefine = true;
      if (/GREP_OPTIONS|RIPGREP_CONFIG_PATH/.test(w.text)) env.state.grepEnv = true;
      if (/GIT_[A-Z0-9_]/.test(w.text)) env.state.gitEnv = true;
    }
  }

  for (const seg of allSegs) {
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
    // Not a settings read when a GIT_ setting is named anywhere in the command (GIT_CONFIG_COUNT and its keys set
    // values as -c does) or any NAME=value word comes before git (round 3).
    prog.gitConfigRead =
      prog.name === "git" &&
      isGitConfigRead(args) &&
      !env.state.gitEnv &&
      !words.slice(0, prog.idx).some((w) => !w.target && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w.text));
    const destructive = prog.idx >= 0 && isDestructiveSeg(prog, args);
    if (!isReadOnlySeg(prog, args)) env.state.readOnlyAll = false;
    if (seg.writes) env.state.writes = true;

    checkFeed(seg, prog, args);

    // Words that are text, not paths (change of 2026-12-06, point 4).
    const text = textPositions(seg, prog, words, loc, env);

    // A word starting with an unknown variable or command output is an unknown path. The time-limit script's DIR
    // and OUT words count too.
    for (let j = 0; j < words.length; j++) {
      tick();
      if (!words[j].unknownStart) continue;
      if (words[j].target || j === prog.idx || prog.dirs.includes(j) || prog.outs.includes(j) || (prog.idx >= 0 && j > prog.idx && !NO_FILE.has(prog.name))) {
        refuse(MSG.bvar, words[j].text);
      }
    }

    checkSearch(prog, args, loc);

    // Words after git commit -m (and tag, merge, notes) are a message: where point 4 does not apply (in a pipe or a
    // substitution), absolute paths are still checked.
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
      if (text.skip.has(j)) continue;
      // The time-limit script writes its OUT file, and the program it runs may write in its DIR (made TMPDIR), so
      // both count for rule e (DIR: round 2, item 4). The fly and git exceptions cover only the program, its own
      // arguments and NAME=value words (settings for the program), never a redirect target or a time-limit word.
      const destr = destructive || prog.outs.includes(j) || prog.dirs.includes(j);
      const own = j >= prog.idx || (/^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(words[j].text) && !prog.dirs.includes(j) && !prog.outs.includes(j));
      const exc = prog.idx >= 0 && own && !words[j].target;
      for (const p of candidates(words[j].text, loc, j === prog.idx, !message.has(j), env, destr)) checkShellPath(p, prog, env, destr, false, exc);
    }
    for (const j of text.whole) checkWhole(words[j].text, loc, prog, env);

    const shell = SHELLS.has(prog.name);
    for (const h of seg.heredocs) {
      if (hasControl(h.body)) refuse(MSG.gctl);
      if (shell || prog.name === "eval" || prog.name === "source" || prog.name === ".") analyze(h.body, env, cwds, old, vars, depth + 1);
      if (text.bodyFree) continue; // a quoted heredoc that is data (change of 2026-12-06, point 4)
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

    // A cd run by a program outside the shell (cdMode "none") leaves the shell's folder as it was.
    if ((prog.name === "cd" || prog.name === "pushd" || prog.name === "popd") && prog.cdMode === "none") {
      if (prog.name === "cd" && args.filter((a) => !/^-[LPe@]+$/.test(a) && a !== "--").length === 0) refuse(MSG.bcd);
    } else if (prog.name === "cd" || prog.name === "pushd" || prog.name === "popd") {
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
      // the background, next to ||, or inside an if, a loop or a case, and not run through command or time.
      const precise =
        seg.depth === 0 &&
        block === 0 &&
        seg.sepBefore !== "|" &&
        seg.sepBefore !== "||" &&
        !["|", "&", "||"].includes(seg.sepAfter) &&
        prog.cdMode === "moves";
      const prev = cwds;
      if (precise) {
        chainBase = uniq([...(chainBase ?? []), ...cwds]);
        cwds = uniq(targets);
      } else {
        cwds = uniq([...cwds, ...targets]);
      }
      old = prog.cdMode === "maybe" ? uniq([...old, ...prev]) : prev;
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
      state: { protectedPath: null, readOnlyAll: true, writes: false, redefine: false, grepEnv: false, gitEnv: false },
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
