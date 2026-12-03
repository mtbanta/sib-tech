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

test("input that is not valid JSON is refused (fail closed)", () => {
  const r = run("{not json");
  assert.equal(r.code, 2);
  assert.match(r.err, /fail closed/);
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
