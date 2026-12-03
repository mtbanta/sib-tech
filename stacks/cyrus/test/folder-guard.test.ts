// Folder safety, stage 1 (Michael's approval of 2026-12-03, about 7:15 AM): the guard hook and the project settings.
// Each case spawns .claude/hooks/folder-guard.mjs with one tool call as JSON on stdin and checks the exit code
// (0 allow, 2 refuse) and that a refusal names its rule. The guard touches no file, so no probe path is ever read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const GUARD = fileURLToPath(new URL("../../../.claude/hooks/folder-guard.mjs", import.meta.url));
const SETTINGS = fileURLToPath(new URL("../../../.claude/settings.json", import.meta.url));

const PROJECT = "/Users/mtbanta/Projects/sib-tech";
const TMPROOT = "/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech";
const SID = "11111111-2222-3333-4444-555555555555";
const OTHER_SID = "99999999-8888-7777-6666-555555555555";

type Call = { tool: string; input: Record<string, unknown>; sub?: boolean; cwd?: string };

function run(raw: string): { code: number | null; err: string } {
  // An explicit environment: never the caller's.
  const r = spawnSync(process.execPath, [GUARD], { input: raw, env: { CLAUDE_PROJECT_DIR: PROJECT }, encoding: "utf8", timeout: 10_000 });
  return { code: r.status, err: r.stderr };
}

function guard(c: Call): { code: number | null; err: string } {
  const payload: Record<string, unknown> = {
    session_id: SID,
    transcript_path: `${TMPROOT}/${SID}/transcript.jsonl`,
    cwd: c.cwd ?? PROJECT,
    permission_mode: "default",
    hook_event_name: "PreToolUse",
    tool_name: c.tool,
    tool_input: c.input,
    tool_use_id: "toolu_test",
  };
  if (c.sub) {
    payload.agent_id = "agent-test";
    payload.agent_type = "general-purpose";
  }
  return run(JSON.stringify(payload));
}

function allow(c: Call): void {
  const r = guard(c);
  assert.equal(r.code, 0, `expected allow for ${JSON.stringify(c)}; stderr: ${r.err}`);
  assert.equal(r.err, "");
}

function refuse(c: Call, rule: string): void {
  const r = guard(c);
  assert.equal(r.code, 2, `expected refuse for ${JSON.stringify(c)}`);
  assert.match(r.err, new RegExp(`refused by rule ${rule} \\(`), `stderr should name rule ${rule}: ${r.err}`);
  assert.equal(r.err.trim().split("\n").length, 1, "one line only");
}

const bash = (command: string, extra: Partial<Call> = {}): Call => ({ tool: "Bash", input: { command, description: "test" }, ...extra });

test("Read: the project is allowed; the home folder and a look-alike project folder are refused", () => {
  allow({ tool: "Read", input: { file_path: `${PROJECT}/CLAUDE.md` } });
  refuse({ tool: "Read", input: { file_path: "/Users/mtbanta/sib-tech-probe-does-not-exist" } }, "a");
  refuse({ tool: "Read", input: { file_path: "/Users/mtbanta/Projects/sib-tech-wt-cap60/x" } }, "a");
  refuse({ tool: "Read", input: { file_path: `${PROJECT}/../x` } }, "a");
  refuse({ tool: "Read", input: { file_path: "/USERS/MTBANTA/sib-tech-probe" } }, "a");
});

test("Grep and Glob: no path uses the working folder; a pattern or path that leaves the project is refused", () => {
  allow({ tool: "Grep", input: { pattern: "x" } });
  allow({ tool: "Glob", input: { pattern: "**/*.ts" } });
  refuse({ tool: "Glob", input: { pattern: "/Users/mtbanta/**" } }, "a");
  refuse({ tool: "Glob", input: { pattern: "../**" } }, "a");
  refuse({ tool: "Grep", input: { pattern: "x", path: "../" } }, "a");
  refuse({ tool: "Grep", input: { pattern: "x", path: "/" } }, "a");
});

test("the temporary folder: the main session reads its own task outputs only; a subagent reads scratchpads only", () => {
  allow({ tool: "Read", input: { file_path: `${TMPROOT}/${SID}/tasks/x.output` } });
  allow({ tool: "Read", input: { file_path: `/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/${SID}/tasks/x.output` } });
  refuse({ tool: "Read", input: { file_path: `${TMPROOT}/${OTHER_SID}/tasks/x.output` } }, "a");
  refuse({ tool: "Read", input: { file_path: `${TMPROOT}/${SID}/tasks/x.output` }, sub: true }, "a");
  allow({ tool: "Read", input: { file_path: `${TMPROOT}/${SID}/scratchpad/y` }, sub: true });
  allow({ tool: "Read", input: { file_path: `${PROJECT}/CLAUDE.md` }, sub: true });
  refuse({ tool: "Read", input: { file_path: `${TMPROOT}/${SID}/scratchpad/../tasks/x` }, sub: true }, "a");
  refuse({ tool: "Read", input: { file_path: `${TMPROOT.toUpperCase()}/${SID}/TASKS/x.output` }, sub: true }, "a");
});

test("Bash: searches started at / or the home folder are refused before they run", () => {
  refuse(bash("find / -maxdepth 0 -name x"), "c");
  allow(bash("find /var/empty/sib-tech-probe -name x"));
  refuse(bash("grep -r token /Users/mtbanta"), "c");
  refuse(bash("grep -rn token ~"), "c");
  refuse(bash("ls -laR /Users"), "c");
  refuse(bash("cd /tmp && perl -e 'alarm 60; exec @ARGV' find / -name x"), "c");
  refuse(bash("bash -c 'find / -name x'"), "c");
  refuse(bash("cd / && find . -name x"), "c");
  refuse(bash("find /System/Volumes/Data -name x"), "c");
  allow(bash("grep -rn token stacks/cyrus/src"));
  allow(bash("ls /"));
});

test("Bash: home folder paths outside the project are refused, with the fly and git exceptions per command", () => {
  refuse(bash("cat ~/sib-tech-probe"), "b");
  refuse(bash("ls ~"), "b");
  refuse(bash("echo $HOME"), "b");
  refuse(bash('cat "${HOME}/sib-tech-probe"'), "b");
  refuse(bash("cd"), "b");
  refuse(bash("cat ../sib-tech-probe"), "b");
  refuse(bash("cat /Users/mtbanta/Projects/sib-tech-wt-cap60/x"), "b");
  allow(bash("git status"));
  allow(bash("git log HEAD~1 --oneline"));
  allow(bash("perl -ne 'print if $_ =~ /x/' CLAUDE.md"));
  allow(bash("~/.fly/bin/fly status -a sib-tech-cyrus"));
  allow(bash("perl -e 'alarm 60; exec @ARGV' ~/.fly/bin/fly releases -a sib-tech-cyrus"));
  allow(bash(`cd ${PROJECT} && perl -e 'alarm 60; exec @ARGV' ~/.fly/bin/fly status -a sib-tech-cyrus`));
  refuse(bash("cat ~/.fly/config.yml"), "b");
  refuse(bash("~/.fly/bin/fly status -a sib-tech-cyrus; cat ~/.fly/config.yml"), "b");
  allow(bash("git config -f ~/.gitconfig --get user.name"));
  refuse(bash("cat ~/.gitconfig"), "b");
  allow(bash("node --test test/x.test.ts", { cwd: `${PROJECT}/stacks/cyrus` }));
  allow(bash(`TMPDIR=${TMPROOT}/${SID}/scratchpad/b node -e "console.log(1)" > ${TMPROOT}/${SID}/scratchpad/b/out.txt 2>&1`));
});

test("Bash: task output folders (rule d)", () => {
  allow(bash(`cat ${TMPROOT}/${SID}/tasks/x.output`));
  refuse(bash(`cat ${TMPROOT}/${OTHER_SID}/tasks/x.output`), "d");
  refuse(bash(`cat ${TMPROOT}/${SID}/tasks/x.output`, { sub: true }), "d");
  refuse(bash(`cat ${TMPROOT}/*/tasks/x.output`), "d");
  allow(bash(`cat ${TMPROOT}/${SID}/scratchpad/y`, { sub: true }));
});

test("Bash and the file tools: the settings files and the guard are not changed by a tool call (rule e)", () => {
  refuse(bash("echo x > .claude/settings.json"), "e");
  allow(bash("cat .claude/settings.json"));
  allow(bash("git diff .claude/settings.json"));
  refuse(bash("cat ../../.claude/settings.json > /dev/null", { cwd: `${PROJECT}/stacks/cyrus` }), "e");
  refuse(bash("cd .claude && rm settings.json"), "e");
  refuse(bash("rm -rf .claude"), "e");
  refuse(bash("sed -i '' s/x/y/ .claude/hooks/folder-guard.mjs"), "e");
  refuse(bash("cat x | tee .claude/settings.local.json"), "e");
  refuse({ tool: "Write", input: { file_path: `${PROJECT}/.claude/hooks/folder-guard.mjs`, content: "x" } }, "e");
  refuse({ tool: "Edit", input: { file_path: `${PROJECT}/.Claude/Settings.json`, old_string: "a", new_string: "b" } }, "e");
  allow({ tool: "Write", input: { file_path: `${PROJECT}/builds/x.md`, content: "x" } });
  refuse(bash("git log --format='{}' -1 --output=.claude/settings.json"), "e");
  refuse(bash("git -c core.pager=x show HEAD:.claude/hooks/folder-guard.mjs"), "e");
  refuse({ tool: "Edit", input: { file_path: "~/Projects/sib-tech/.claude/settings.json", old_string: "a", new_string: "b" } }, "e");
});

test("the file tools: ~ and $HOME at the start of a path mean the home folder", () => {
  refuse({ tool: "Read", input: { file_path: "~/sib-tech-probe" } }, "a");
  refuse({ tool: "Read", input: { file_path: "$HOME/x" } }, "a");
  refuse({ tool: "Grep", input: { pattern: "x", path: "~" } }, "a");
  allow({ tool: "Read", input: { file_path: "~/Projects/sib-tech/CLAUDE.md" } });
});

test("input that is not valid JSON, or names no tool, is refused (fail closed)", () => {
  const r = run("{not json");
  assert.equal(r.code, 2);
  assert.match(r.err, /fail closed/);
  const r2 = run(JSON.stringify({ session_id: SID, cwd: PROJECT, tool_input: { command: "cat ~/.zshrc" } }));
  assert.equal(r2.code, 2);
  assert.match(r2.err, /fail closed/);
});

// Group 2 round 1 findings (2026-12-03).
test("round 1 item 1: a segment holding a variable, $( ) or a backtick may match anything", () => {
  refuse(bash("find /Users/$USER -name x"), "c");
  refuse(bash("cat /Users/$USER/.zshrc"), "b");
  refuse(bash("cat /Users/$(whoami)/x"), "b");
  refuse(bash("cat /Users/`whoami`/x"), "b");
  refuse(bash("cat /Users/$X/.zshrc"), "b");
  refuse(bash("cat '/Users/$X/.zshrc'"), "b");
});

test("round 1 item 2: $PWD, $OLDPWD and $CLAUDE_PROJECT_DIR are expanded before .. is resolved", () => {
  refuse(bash("cat $PWD/../sib-tech-wt-cap60/x"), "b");
  refuse(bash("cat ${PWD}/../x"), "b");
  refuse(bash('cat "$CLAUDE_PROJECT_DIR/../x"'), "b");
  refuse(bash("cat ${CLAUDE_PROJECT_DIR}/../x"), "b");
  refuse(bash("cd stacks && cat $OLDPWD/../x"), "b");
  allow(bash("cat $PWD/CLAUDE.md"));
  allow(bash('cat "$CLAUDE_PROJECT_DIR/CLAUDE.md"'));
});

test("round 1 item 3: braces are expanded before commas split a word", () => {
  refuse(bash("cat /{Users,x}/mtbanta/x"), "b");
  refuse(bash("cat /Users/mtbanta/{Projects/sib-tech,Downloads}/x"), "b");
  refuse(bash("cat /Users/mtbanta/{a..z}x"), "b");
  allow(bash("ls stacks/cyrus/{src,test}"));
});

test("round 1 item 4: any ${HOME...} or ${USER...} form counts as home", () => {
  for (const f of ["${HOME?}", "${HOME=x}", "${HOME[1]}", "${HOME:-x}", "${HOME#/Users/}", "${X:-$HOME}", "${X:-~}"]) {
    refuse(bash(`cat ${f}/x`), "b");
  }
  refuse(bash("cat /Users/${USER:-x}/x"), "b");
  refuse(bash("cat /Users/${USER}/x"), "b");
});

test("round 1 item 5: a cd in a subshell, a pipeline, after || or past its && chain leaves every folder it could be in", () => {
  refuse(bash("(cd /tmp); cat ../x"), "b");
  refuse(bash("cd /tmp | true; cat ../x"), "b");
  refuse(bash("cd /nonexistent/a; cat ../../x"), "b");
  refuse(bash("true || cd /usr && cat ../x"), "b");
  refuse(bash("if cd /usr; then cat ../Users/mtbanta/x; fi", { cwd: `${PROJECT}/stacks/cyrus` }), "b");
  allow(bash(`cd ${PROJECT}/stacks/cyrus && cat ../../CLAUDE.md`));
  allow(bash(`cd ${PROJECT}/stacks/cyrus && node --test test/x.test.ts; echo "exit $?"`));
});

test("round 1 item 6: /Volumes/<name>/Users and /System/Volumes/Data/Users count as /Users", () => {
  refuse(bash('cd "/Volumes/Macintosh HD/Users" && cat mtbanta/x'), "b");
  refuse(bash("cat '/Volumes/Macintosh HD/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("cat /System/Volumes/Data/Users/mtbanta/.zshrc"), "b");
  refuse(bash('find "/Volumes/Macintosh HD" -name x'), "c");
});

test("round 1 item 7: mdfind checks every -onlyin", () => {
  refuse(bash("mdfind -onlyin stacks/cyrus -onlyin ~ token"), "c");
  refuse(bash("mdfind -onlyin stacks/cyrus -onlyin / token"), "c");
  refuse(bash("mdfind token"), "c");
  allow(bash("mdfind -onlyin stacks/cyrus token"));
});

test("round 1 items 9 and 11: the file tools write only inside the project and the scratch folders (auto-memory pending)", () => {
  refuse({ tool: "Write", input: { file_path: "/Users/mtbanta/sib-tech-probe", content: "x" } }, "f");
  refuse({ tool: "Edit", input: { file_path: "/etc/sib-tech-probe", old_string: "a", new_string: "b" } }, "f");
  refuse({ tool: "NotebookEdit", input: { notebook_path: "/Users/mtbanta/Projects/sib-tech-wt-cap60/x.ipynb", new_source: "x" } }, "f");
  refuse({ tool: "Write", input: { file_path: `${TMPROOT}/${SID}/scratchpad/../tasks/x`, content: "x" }, sub: true }, "f");
  refuse({ tool: "Write", input: { file_path: "/private/tmp/claude-501/-Users-mtbanta-Projects-other/s/scratchpad/x", content: "x" } }, "f");
  allow({ tool: "Write", input: { file_path: `${TMPROOT}/${SID}/scratchpad/x`, content: "x" }, sub: true });
  const mem = "/Users/mtbanta/.claude/projects/-Users-mtbanta-Projects-sib-tech/memory/x.md";
  allow({ tool: "Write", input: { file_path: mem, content: "x" } });
  allow({ tool: "Edit", input: { file_path: mem, old_string: "a", new_string: "b" } });
  refuse({ tool: "Read", input: { file_path: mem } }, "a");
  refuse(bash(`cat ${mem}`), "b");
});

test("round 1 item 10: only this project's claude temporary folder", () => {
  const other = "/private/tmp/claude-501/-Users-mtbanta-Projects-other/s/scratchpad/x";
  refuse(bash(`cat ${other}`), "d");
  refuse(bash("cat /tmp/claude-501/-Users-mtbanta-Projects-other/s/tasks/x.output"), "d");
  refuse(bash("ls /private/tmp/claude-501"), "d");
  refuse({ tool: "Read", input: { file_path: other } }, "a");
  allow(bash(`cat ${TMPROOT}/${OTHER_SID}/scratchpad/x`));
});

test("round 1 item 12: after cd - or cd $X the folder is unknown", () => {
  refuse(bash("cd -; cat ../x"), "b");
  refuse(bash("cd $X && cat ../x"), "b");
  allow(bash("cd $X && cat x"));
  allow(bash('cd "$(git rev-parse --show-toplevel)" && git status'));
  refuse(bash("cd $X && cat x", { cwd: "/etc" }), "b");
  refuse(bash("cd $X && rm settings.json"), "e");
});

test("the guard reads only stdin: no file system or child process module in its source", () => {
  const src = readFileSync(GUARD, "utf8");
  assert.doesNotMatch(src, /node:fs|["']fs["']|child_process|readFile|require\(/);
  assert.doesNotMatch(src, /[\u2013\u2014]/, "no en or em dashes");
});

test(".claude/settings.json carries the documented keys and both hooks block on failure", () => {
  type Hook = { type: string; command: string; timeout: number; onFailure: string };
  type Entry = { matcher: string; hooks: Hook[] };
  const s = JSON.parse(readFileSync(SETTINGS, "utf8")) as {
    permissions: { blockReadsOutsideWorkingDirectories: boolean; deny: string[]; additionalDirectories?: unknown };
    hooks: { PreToolUse: Entry[] };
  };
  assert.equal(s.permissions.blockReadsOutsideWorkingDirectories, true);
  assert.deepEqual(s.permissions.deny, ["Edit(/.claude/settings.json)", "Edit(/.claude/settings.local.json)", "Edit(/.claude/hooks/**)"]);
  assert.equal(s.permissions.additionalDirectories, undefined);
  assert.deepEqual(
    s.hooks.PreToolUse.map((e) => e.matcher),
    ["Bash|Read|Grep|Glob", "Write|Edit|NotebookEdit"],
  );
  for (const e of s.hooks.PreToolUse) {
    assert.equal(e.hooks.length, 1);
    const h = e.hooks[0];
    assert.ok(h);
    assert.equal(h.type, "command");
    assert.equal(h.command, 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/folder-guard.mjs"');
    assert.equal(h.timeout, 10);
    assert.equal(h.onFailure, "block");
  }
});
