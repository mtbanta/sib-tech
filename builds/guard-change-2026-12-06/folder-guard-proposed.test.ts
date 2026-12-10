// Piece D (2026-12-06): the proposed guard's test. Every case of stacks/cyrus/test/folder-guard.test.ts (copied
// unchanged below, from "Read: the project is allowed" to the settings case), then the new cases for Michael's
// request of 2026-12-06 (about 12:30 PM CT), then piece g's cases (2026-12-09, Michael's item E: this session's own
// harness scratch folder). It is not under stacks/cyrus/test, so the project's suite keeps testing
// the live guard. Run it from the project folder with:
//   node --test builds/guard-change-2026-12-06/folder-guard-proposed.test.ts
// By default it spawns the proposed copy next to this file. With FOLDER_GUARD=live it spawns the guard of the
// checkout it sits in (.claude/hooks/folder-guard.mjs, two folders up), the live guard once Michael copies it in.
// Each case spawns the guard with one tool call as JSON on stdin and checks the exit code (0 allow, 2 refuse) and
// that a refusal names its rule. The guard touches no file, so no probe path is ever read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const GUARD = fileURLToPath(new URL(process.env.FOLDER_GUARD === "live" ? "../../.claude/hooks/folder-guard.mjs" : "./folder-guard.mjs", import.meta.url));
const SETTINGS = fileURLToPath(new URL("../../.claude/settings.json", import.meta.url));

const PROJECT = "/Users/mtbanta/Projects/sib-tech";
const TMPROOT = "/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech";
const SID = "11111111-2222-3333-4444-555555555555";
const OTHER_SID = "99999999-8888-7777-6666-555555555555";

type Call = { tool: string; input: Record<string, unknown>; sub?: boolean; cwd?: string };

function run(raw: string, extraEnv: Record<string, string> = {}): { code: number | null; err: string } {
  // An explicit environment: never the caller's.
  const r = spawnSync(process.execPath, [GUARD], { input: raw, env: { CLAUDE_PROJECT_DIR: PROJECT, ...extraEnv }, encoding: "utf8", timeout: 10_000 });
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
  // Since round 2 (item 2e) a cd to an unknown variable or command output is itself refused.
  refuse(bash("cd $X && cat x"), "b");
  refuse(bash('cd "$(git rev-parse --show-toplevel)" && git status'), "b");
  allow(bash("cd stacks/* && cat x"));
  refuse(bash("cd $X && cat x", { cwd: "/etc" }), "b");
  refuse(bash("cd $X && rm settings.json"), "b");
  refuse(bash("cd stacks/* && rm settings.json"), "e");
});

// Group 2 round 2 findings (2026-12-03).
const BS = String.fromCharCode(92);
const SC = `${TMPROOT}/${SID}/scratchpad`;

test("round 2 item 1: Monitor is checked like Bash, every string field; no string field is refused", () => {
  refuse({ tool: "Monitor", input: { command: "cat ~/sib-tech-probe", description: "x" } }, "b");
  refuse({ tool: "Monitor", input: { command: "find / -name x" } }, "c");
  refuse({ tool: "Monitor", input: { script: "cat ~/sib-tech-probe" } }, "b");
  refuse({ tool: "Monitor", input: { ws: { url: "wss://x" }, description: "cat ~/sib-tech-probe" } }, "b");
  const r = guard({ tool: "Monitor", input: { timeout_ms: 5000 } });
  assert.equal(r.code, 2);
  assert.match(r.err, /fail closed/);
  allow({ tool: "Monitor", input: { command: `tail -f ${SC}/b/run.log | grep --line-buffered ERROR`, description: "errors in run.log", timeout_ms: 60000 } });
  refuse({ tool: "SomeShell", input: { command: "cat ~/sib-tech-probe" } }, "b");
});

test("round 2 item 2a: $'...' quoting is refused", () => {
  refuse(bash(`cat $'${BS}x2fUsers${BS}x2fmtbanta${BS}x2fx'`), "g");
  refuse(bash(`ls -R $'${BS}057Users'`), "g");
  allow(bash(`echo "it's $'x'"`));
});

test("round 2 item 2b: zsh glob groups and qualifiers are refused", () => {
  refuse(bash("cat /(Users|xx)/mtbanta/x"), "g");
  refuse(bash("ls -R /(Users|xx)/mtbanta"), "g");
  refuse(bash("ls *(.)"), "g");
  allow(bash("(cd stacks && ls)"));
  allow(bash("arr=(a b); echo ok"));
});

test("round 2 item 2c: ~ forms other than ~/... are refused", () => {
  for (const t of ["~-/x", "~+/x", "~1/x", "~root/x", "~mtbanta/x", "~MTBANTA/x"]) refuse(bash(`cat ${t}`), "g");
  refuse(bash("cd /tmp && cat ~-/../../x"), "g");
  allow(bash("~/.fly/bin/fly status -a sib-tech-cyrus"));
  allow(bash("git log HEAD~1 --oneline"));
});

test("round 2 item 2d: script text fed to a shell is refused; bash -c and heredocs are read", () => {
  refuse(bash("echo 'cat ~/x' | bash"), "g");
  refuse(bash("echo ls | sh -s"), "g");
  refuse(bash("echo ls | zsh"), "g");
  refuse(bash("echo ls | xargs bash"), "g");
  refuse(bash("bash <<< 'ls'"), "g");
  refuse(bash("bash -s < x.sh"), "g");
  refuse(bash("echo ls | eval"), "g");
  refuse(bash(". /dev/stdin <<'EOF'\nls\nEOF"), "g");
  refuse(bash("source /dev/fd/3"), "g");
  refuse(bash("source <(echo ls)"), "g");
  refuse(bash("bash -c 'cat ~/x'"), "b");
  refuse(bash("bash <<'EOF'\ncat ~/x\nEOF"), "b");
  allow(bash("bash -c 'git status'"));
  allow(bash("echo x | xargs -I{} sh -c 'echo {}'"));
});

test("round 2 item 2e: variables are tracked within the command; an unknown one at a word start is an unknown path", () => {
  refuse(bash("R=/; find $R -name x"), "c");
  refuse(bash("X=/Users; cat $X/mtbanta/x"), "b");
  refuse(bash("cat $UNSET_X/x"), "b");
  refuse(bash("X=$(pwd); cat $X/x"), "b");
  refuse(bash("X=HOME; cat ${!X}/x"), "b");
  refuse(bash("X=HOME; cat ${(P)X}/x"), "b");
  refuse(bash("printf -v D '/Users/%s' mtbanta; cat $D/x"), "b");
  refuse(bash("read D <<< /Users/mtbanta; cat $D/x"), "b");
  refuse(bash("if false; then P=/x/y; fi; cat $P/../Users/mtbanta/x"), "b");
  refuse(bash("(X=/x/y); cat $X/../Users/mtbanta/x"), "b");
  refuse(bash("cat $TMPDIR/x"), "b");
  refuse(bash("echo x > $F"), "b");
  allow(bash("echo $UNSET_X"));
  allow(bash("F=x.txt; rm -f $F"));
  allow(bash(`S=${SC}; rm -rf "\${S:?}/r-x"`));
});

test("round 2 item 2f: cd old new, pushd, popd and CDPATH make the folder unknown and not safe", () => {
  refuse(bash("cd Projects/sib-tech Downloads && ls -R ."), "c");
  refuse(bash("cd a b && cat x"), "b");
  refuse(bash("pushd /tmp && cat x"), "b");
  refuse(bash("pushd /tmp && popd && cat ../x"), "b");
  refuse(bash("export CDPATH=/Users; cd mtbanta && cat x"), "b");
  refuse(bash("CDPATH=/Users cd mtbanta; cat x"), "b");
  allow(bash("export CDPATH=/Users; cd ./stacks && cat x"));
});

test("round 2 item 2g: control bytes other than tab and newline are refused", () => {
  for (const c of [0, 1, 13, 27, 127]) refuse(bash(`cat /Users/mtbanta${String.fromCharCode(c)}/x`), "g");
  refuse({ tool: "Read", input: { file_path: `${PROJECT}/x${String.fromCharCode(0)}` } }, "g");
  allow(bash("cat\tCLAUDE.md"));
});

test("round 2: the builder's own patterns keep passing", () => {
  allow(bash(`S=${SC}; cd $S/wt-x && git status --short`));
  allow(bash(`R=${SC}/r; ls -1 $R`));
  allow(bash(`W=${SC}/wt; git -C $W log --oneline -3`));
  allow(bash(`S=${SC}; for r in a b; do p=$S/$r; git -C $p status --short; done`));
  allow(bash(`D=$(date "+%-I:%M %p") && cat >> builds/build-c2-log.md <<EOF\n- \${D}: done, see ${SC}/b/suite.txt\nEOF`));
  allow(bash("perl -e 'alarm 700; exec @ARGV' git push origin main"));
  allow(bash("~/.fly/bin/fly releases -a sib-tech-cyrus"));
  allow(bash(`cd ${SC}/clone/stacks/cyrus && perl -e 'alarm 900; exec @ARGV' node tools/offhours-deploy.mjs --dir . --reviewed abc1234`));
  allow(bash(`node ${SC}/clone/stacks/cyrus/tools/midday-deploy.mjs --dir ${SC}/clone/stacks/cyrus --reviewed abc1234 --michael-yes "commands 10:31"`));
  allow(bash(`node ${SC}/q.mjs ${PROJECT}/stacks/cyrus/.env.local`));
  allow(bash("df -h /"));
  allow(bash(`du -sk ${SC}/r`));
  allow(bash('git commit -m "Apply .claude/settings.json and the guard"'));
  allow(bash(`cat >> builds/build-c2-log.md <<'EOF'\n- applied ${PROJECT}/.claude/settings.json\nEOF`));
  allow(bash(`export TMPDIR=${SC}/b && node t.mjs > $TMPDIR/out.txt 2>&1; echo "exit $?"`));
});

// Michael's decision of 2026-12-03 (about 9:15 AM): the guard refuses on its own after about 5 seconds and never
// lets a command through because it ran out of time.
const shellRaw = (command: string) => JSON.stringify({ session_id: SID, cwd: PROJECT, tool_name: "Bash", tool_input: { command } });

test("time limit: round 3's growing cd case is refused well under 6 s (22, 40 and 200 copies)", () => {
  for (const n of [22, 40, 200]) {
    const cmd = Array.from({ length: n }, (_, i) => `cd d${i} || true`).join("; ") + "; cat x";
    const t0 = Date.now();
    const r = run(shellRaw(cmd));
    const ms = Date.now() - t0;
    assert.equal(r.code, 2, `${n} copies: expected refuse; stderr: ${r.err}`);
    assert.ok(ms < 6000, `${n} copies took ${ms} ms`);
  }
});

test("time limit: a slowed run refuses with the time-limit reason, never allows", () => {
  // A deadline of 0 ms (test only; the setting can only lower the limit) stands for a check that ran too long.
  const r = run(shellRaw("git status"), { FOLDER_GUARD_TEST_DEADLINE_MS: "0" });
  assert.equal(r.code, 2);
  assert.match(r.err, /the check took too long \(over 5 s\); this is a refusal, not a pass/);
  // Past the deadline in the middle of a long command's loops.
  const long = run(shellRaw("echo " + "a ".repeat(100_000)), { FOLDER_GUARD_TEST_DEADLINE_MS: "1" });
  assert.equal(long.code, 2);
  assert.match(long.err, /took too long/);
  // The same calls without the lowered deadline are allowed, and the setting cannot raise the limit.
  assert.equal(run(shellRaw("git status")).code, 0);
  assert.equal(run(shellRaw("git status"), { FOLDER_GUARD_TEST_DEADLINE_MS: "60000" }).code, 0);
  for (const c of [{ tool: "Read", input: { file_path: `${PROJECT}/CLAUDE.md` } }, { tool: "Write", input: { file_path: `${PROJECT}/builds/x.md`, content: "x" } }]) {
    const w = run(JSON.stringify({ session_id: SID, cwd: PROJECT, tool_name: c.tool, tool_input: c.input }), { FOLDER_GUARD_TEST_DEADLINE_MS: "0" });
    assert.equal(w.code, 2, `${c.tool} past the deadline must refuse`);
  }
});

test("time limit: the set of possible folders is capped at 64, past which relative paths are refused", () => {
  refuse(bash(Array.from({ length: 7 }, (_, i) => `cd d${i} || true`).join("; ") + "; cat x"), "b");
  allow(bash("cd d0 || true; cd d1 || true; cat x"));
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
    permissions: { blockReadsOutsideWorkingDirectories?: boolean; deny: string[]; additionalDirectories?: unknown };
    hooks: { PreToolUse: Entry[] };
  };
  // Michael removed the read block by hand (his item 3 of 2026-12-03, about 5:55 PM CT; commit 1eaa409); the guard hooks stay.
  assert.equal(s.permissions.blockReadsOutsideWorkingDirectories, undefined);
  assert.deepEqual(Object.keys(s.permissions), ["deny"]);
  assert.deepEqual(s.permissions.deny, ["Edit(/.claude/settings.json)", "Edit(/.claude/settings.local.json)", "Edit(/.claude/hooks/**)"]);
  assert.equal(s.permissions.additionalDirectories, undefined);
  assert.deepEqual(
    s.hooks.PreToolUse.map((e) => e.matcher),
    ["Bash|Monitor|Read|Grep|Glob", "Write|Edit|NotebookEdit"],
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

// ---------- Piece D (2026-12-06): the new cases ----------
// "D new allow" cases are refused by the live guard of 2026-12-06 and allowed by the proposed copy. "D tightened"
// cases are allowed by the live guard and refused by the proposed copy. Every other "D" case has the same result in
// both. Commands marked "reconstructed" rebuild a refusal the C2 log describes without recording the full command;
// see builds/guard-change-2026-12-06/INSTRUCTIONS.md.

const TL = `${PROJECT}/builds/session-tools/timelimit.pl`;
const RE_LINE = String.raw`const re = /^(\d+)\/(\d+)$/;`;
const SED_ROW3 = String.raw`sed -i '' 's/^- \*\*Corrected, 11:30 PM CT\*\*/- **Corrected, 11:30 PM CT**/' builds/build-c2-log.md`;
const HARNESS = "/private/tmp/claude-501/s/387913225707/scratchpad";

test("D new allow, change 1: the fly program through the time-limit script", () => {
  // Archive 6, guard tally row 4 (2026-12-03, about 11:25 PM CT), reconstructed.
  allow(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/out-fly.txt /Users/mtbanta/.fly/bin/fly releases -a sib-tech-cyrus`));
  allow(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/out.txt ~/.fly/bin/fly status -a sib-tech-cyrus`));
  allow(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/out.txt ~/.fly/bin/flyctl releases -a sib-tech-cyrus`));
  allow(bash(`cd ${PROJECT} && perl ${TL} 60 ${SC}/f ${SC}/f/out.txt env FLY_NO_UPDATE_CHECK=1 ~/.fly/bin/fly status -a sib-tech-cyrus`));
});

test("D both allow, change 1: the fly forms the live guard already allows", () => {
  allow(bash("~/.fly/bin/fly status -a sib-tech-cyrus"));
  allow(bash("timeout 60 ~/.fly/bin/fly releases -a sib-tech-cyrus"));
  allow(bash("env FLY_NO_UPDATE_CHECK=1 ~/.fly/bin/fly status -a sib-tech-cyrus"));
  allow(bash(`perl ${TL} 600 ${SC}/f ${SC}/f/out.txt fly releases -a sib-tech-cyrus`));
});

test("D stays refused, change 1: nothing else in ~/.fly, and the time-limit script's own words are checked", () => {
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/out.txt cat ~/.fly/config.yml`), "b");
  refuse(bash(`perl ${TL} 60 /Users/mtbanta/.fly /Users/mtbanta/.fly/out.txt ~/.fly/bin/fly status -a sib-tech-cyrus`), "b");
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/out.txt ~/.fly/bin/fly status; cat ~/.fly/config.yml`), "b");
  refuse(bash(`perl ${SC}/timelimit.pl 60 ${SC}/f ${SC}/f/out.txt ~/.fly/bin/fly status`), "b");
  refuse(bash(`perl ${TL} 60 ${SC}/f .claude/settings.json cat CLAUDE.md`), "e");
  refuse(bash(`perl ${TL} 60 ${SC}/f ${PROJECT}/.claude/hooks/out.txt cat CLAUDE.md`), "e");
  refuse(bash(`perl ${TL} 60 ${SC}/f $O cat CLAUDE.md`), "b");
  refuse(bash(`perl ${TL} 60 $D ${SC}/f/out.txt cat CLAUDE.md`), "b");
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/out.txt cat /Users/mtbanta/x`), "b");
});

test("D tightened, change 1: a redirect into ~/.fly, a heredoc body, and a program named fly outside ~/.fly/bin", () => {
  refuse(bash("~/.fly/bin/fly status -a sib-tech-cyrus > ~/.fly/out.txt"), "b");
  refuse(bash(`${SC}/fly ~/.fly/config.yml`), "b");
  refuse(bash("~/.fly/bin/fly ssh console -a sib-tech-cyrus <<'EOF'\nls /Users/mtbanta/.fly\nEOF"), "b");
});

test("D both allow, change 1: a NAME=value word before fly keeps the exception", () => {
  allow(bash("PATH=~/.fly/bin:$PATH fly status -a sib-tech-cyrus"));
});

// The time-limit script is read as a wrapper for every program it runs, so the rules for that program now apply.
test("D tightened, change 1: commands run through the time-limit script get their own program's checks", () => {
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/o.txt find / -name x`), "c");
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/o.txt grep -r x /Users`), "c");
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/o.txt bash -c 'cat ~/x'`), "b");
  refuse(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/o.txt git -C ${PROJECT} checkout -- stacks/cyrus/src/sells.ts`), "e");
});

test("D new allow, change 1: a command that opens no file, run through the time-limit script", () => {
  allow(bash(`perl ${TL} 60 ${SC}/f ${SC}/f/o.txt echo $X`));
});

test("D new allow, change 2: git reads its settings files", () => {
  allow(bash("git config -f ~/.config/git/config --get user.name"));
  allow(bash("git config --file ~/.config/git/ignore --list"));
  allow(bash(`perl ${TL} 30 ${SC}/g ${SC}/g/out.txt git config -f ~/.gitconfig --list`));
});

test("D both allow, change 2", () => {
  allow(bash("git config -f ~/.gitconfig --get user.name"));
  allow(bash("git config --global --get user.name"));
});

test("D stays refused, change 2: no other program, no other file", () => {
  refuse(bash("cat ~/.config/git/config"), "b");
  refuse(bash(`node ${SC}/x.mjs ~/.gitconfig`), "b");
  refuse(bash("git config -f ~/.config/git/credentials --list"), "b");
  refuse(bash("git config -f ~/.git-credentials --list"), "b");
  refuse(bash("cat ~/.gitconfig"), "b");
});

test("D tightened, change 2: git writing or printing its settings file by name", () => {
  refuse(bash("git config -f ~/.gitconfig user.name x"), "b");
  refuse(bash(`git diff --no-index ~/.gitconfig ${SC}/x`), "b");
  refuse(bash("git config -f ~/.gitconfig --get user.name > ~/.gitconfig"), "b");
});

test("D new allow, change 3: read-only commands naming the guard and the settings files", () => {
  // This session's guard tally row 1 (2026-12-06, about 12:31 PM CT), reconstructed.
  allow(bash(`ls -la ${PROJECT}/.claude/agents ${PROJECT}/.claude/hooks && cat ${PROJECT}/.claude/settings.json`));
  allow(bash(`ls ${PROJECT}/.claude/hooks`));
  allow(bash(`perl ${TL} 30 ${SC}/r ${SC}/r/out.txt grep -n refuse ${PROJECT}/.claude/hooks/folder-guard.mjs`));
  allow(bash(`perl ${TL} 30 ${SC}/r ${SC}/r/out.txt shasum -a 256 ${PROJECT}/.claude/hooks/folder-guard.mjs`));
});

test("D both allow, change 3", () => {
  allow(bash(`shasum -a 256 ${PROJECT}/.claude/hooks/folder-guard.mjs`));
  allow(bash("wc -l .claude/hooks/folder-guard.mjs"));
  allow(bash("grep -n refuse .claude/hooks/folder-guard.mjs"));
  allow(bash("git log --oneline -- .claude/hooks/folder-guard.mjs"));
  allow(bash("git ls-files .claude"));
  allow(bash("diff .claude/hooks/folder-guard.mjs builds/guard-change-2026-12-06/folder-guard.mjs"));
});

test("D stays refused, change 3: writes, redirects, recursion and mixed commands", () => {
  refuse(bash("ls -R .claude/hooks"), "e");
  refuse(bash("ls .claude/hooks; touch x"), "e");
  refuse(bash("ls .claude/hooks | xargs rm"), "e");
  refuse(bash(`ls .claude/hooks > ${SC}/list.txt`), "e");
  refuse(bash(`cp .claude/hooks/folder-guard.mjs ${SC}/x.mjs`), "e");
  refuse(bash(`perl ${TL} 30 ${SC}/r ${SC}/r/out.txt grep -n x .claude/hooks/folder-guard.mjs; rm -f ${SC}/x`), "e");
  refuse(bash("cat .claude/settings.json > /dev/null"), "e");
  refuse(bash("echo x > .claude/settings.json"), "e");
});

test("D new allow, change 4: patterns, sed scripts, git messages and quoted heredocs", () => {
  // Archive 6, guard tally row 2 (2026-12-03, about 9:59 PM CT), reconstructed.
  allow(bash('grep -n "/private/tmp/claude-501/[^ ]*" builds/build-c2-log.md'));
  // Archive 6, guard tally row 3 (2026-12-03, about 11:04 PM CT), reconstructed.
  allow(bash(SED_ROW3));
  // Thursday's tally rows 6, 9 and 10: a quoted heredoc writing a scratch file that holds a regular expression.
  allow(bash(`cat > ${SC}/b/count-dots.mjs <<'EOF2'\n${RE_LINE}\nEOF2`));
  allow(bash(`cat >> ${SC}/b/rows-probe.test.ts <<'EOF2'\n${RE_LINE}\nEOF2`));
  // Thursday's tally rows 2 and 7 (printf lines); the heredoc form of the same log entries.
  allow(bash(`cat >> builds/build-c2-log.md <<'EOF'\n7 | the regex ${RE_LINE}\nEOF`));
  allow(bash(`cat >> builds/build-c2-log.md <<'EOF'\n- refused: /Users/mtbanta/.fly/bin/fly\nEOF`));
  allow(bash(`grep -n -e '/Users/mtbanta/x' -e "/private/tmp/claude-501/s/" builds/build-c2-log.md`));
  allow(bash("rg -n '/Users/mtbanta/[.]fly' builds"));
  allow(bash("grep -c '/Users/mtbanta/.fly/bin/fly' builds/build-c2-log.md | head -1"));
  allow(bash("sed -n 's|/Users/mtbanta/|~/|p' builds/build-c2-log.md"));
  allow(bash("sed -n -e 's|/Users/mtbanta/.fly|FLY|p' builds/build-c2-log.md"));
  allow(bash('git commit -m "Guard: allow /Users/mtbanta/.fly/bin/fly"'));
  allow(bash("git commit -F - <<'EOF'\nGuard: allow /Users/mtbanta/.fly/bin/fly\nEOF"));
});

test("D both allow, change 4", () => {
  allow(bash("grep -n claude-501 builds/build-c2-log.md"));
  allow(bash("sed -n '1,20p' builds/build-c2-log.md"));
  allow(bash(`cat >> builds/build-c2-log.md <<'EOF'\n- applied ${PROJECT}/.claude/settings.json\nEOF`));
  allow(bash("sed -i '' 's|x|y|' builds/a.md"));
  allow(bash("sed -i '' '$d' builds/a.md"));
});

test("D stays refused, change 4: real paths in every other position", () => {
  refuse(bash('cat "/Users/mtbanta/x"'), "b");
  refuse(bash("grep -n x /Users/mtbanta/x"), "b");
  refuse(bash('grep -n x "/Users/mtbanta/x"'), "b");
  refuse(bash("grep -f /Users/mtbanta/pats builds/a.md"), "b");
  refuse(bash("grep --exclude-from /Users/mtbanta/x p builds"), "b");
  refuse(bash("grep p builds -e /Users/mtbanta/x"), "b");
  refuse(bash("grep -X /Users/mtbanta/x builds"), "b");
  refuse(bash("grep -e a -M -e /Users/mtbanta/x builds/a.md"), "b");
  refuse(bash("grep -e a -O -e /Users/mtbanta/x builds/a.md"), "b");
  refuse(bash('grep "$X" builds/a.md'), "b");
  refuse(bash('git commit -m "$M"'), "b");
  refuse(bash("grep -e >/Users/mtbanta/x pat builds/a.md"), "b");
  refuse(bash("rg --files /Users/mtbanta/x"), "b");
  refuse(bash("grep -rn x ~"), "c");
  refuse(bash("sed -i '' 's/x/y/' /Users/mtbanta/x"), "b");
  refuse(bash("sed -i 's/x/y/' /Users/mtbanta/x"), "b");
  refuse(bash("sed -n 'p' /Users/mtbanta/x"), "b");
  refuse(bash("sed -n 'w /Users/mtbanta/x' builds/a.md"), "b");
  refuse(bash("sed 's/a/b/w /Users/mtbanta/x' builds/a.md"), "b");
  refuse(bash("sed '1r /Users/mtbanta/.zshrc' builds/a.md"), "b");
  refuse(bash("sed -n '/x/w .claude/settings.json' builds/a.md"), "e");
  refuse(bash("sed -i '' /Users/mtbanta/x builds/a.md"), "b");
  refuse(bash("sed -i '' 's|x|y|' /Users/mtbanta/x"), "b");
  refuse(bash("sed -i '' s/x/y/ .claude/hooks/folder-guard.mjs"), "e");
  // Thursday's tally row 3: a sed range held in variables; a variable in a sed script could hold a w command.
  refuse(bash(`sed -n "\${A},\${B}p" ${SC}/x.txt`), "b");
  refuse(bash(`awk '{ print > "/Users/mtbanta/x" }' builds/a.md`), "b");
  refuse(bash("sed 's|/Users/mtbanta/|~/|' builds/a.md | xargs cat"), "b");
  refuse(bash(`cat ${SC}/x $(sed -n 's|a|/Users/mtbanta/x|p' ${SC}/y)`), "b");
  refuse(bash('git commit -m "x" -- /Users/mtbanta/x'), "b");
  refuse(bash("git commit -F - <<'EOF' | xargs cat\n/Users/mtbanta/x\nEOF"), "b");
  refuse(bash("cat > /Users/mtbanta/x <<'EOF'\nhello\nEOF"), "b");
  refuse(bash(`cat > ${SC}/x <<EOF\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash(`cat /Users/mtbanta/x > ${SC}/y <<'EOF'\nz\nEOF`), "b");
  refuse(bash(`cat > ${SC}/x <<'EOF' | xargs cat\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash("cat > $OUT <<'EOF'\n/Users/mtbanta/y\nEOF"), "b");
  refuse(bash(`xargs cat > ${SC}/x <<'EOF'\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash("xargs git commit -F - <<'EOF'\n/Users/mtbanta/y\nEOF"), "b");
  refuse(bash("xargs grep -e x <<'EOF'\n/Users/mtbanta/y\nEOF"), "b");
  refuse(bash("cat > /dev/null <<'EOF'\n/Users/mtbanta/y\nEOF"), "b");
  refuse(bash(`cat > ${HARNESS}/x <<'EOF'\nz\nEOF`), "d");
  refuse(bash(`cat > ${SC}/x <<'EOF'\n/Users/mtbanta/y\nEOF\ncat /Users/mtbanta/z`), "b");
  // Thursday's tally rows 2 and 7, as printf lines: echo and printf words are not covered.
  refuse(bash(`printf '%s\\n' '- refused: ${PROJECT}/.claude/hooks/folder-guard.mjs' >> builds/build-c2-log.md`), "e");
  refuse(bash(`printf '%s\\n' '7 | ${RE_LINE}' >> builds/build-c2-log.md`), "b");
  refuse(bash("echo $HOME"), "b");
});

test("D stays refused: refusals outside Michael's four points", () => {
  // Archive 6, guard tally rows 5 and 6 (2026-12-04, about 7:21 AM CT), reconstructed: not in Michael's list.
  refuse(bash(`git -C ${PROJECT} checkout -- stacks/cyrus/src/sells.ts`), "e");
  refuse(bash(`git -C ${PROJECT} apply -R ${SC}/item2.patch`), "e");
  // This session's tally row 2 and archive 6 row 1: the harness's scratch folder (point 5, not changed).
  refuse(bash(`ls -la ${HARNESS}`), "d");
  refuse(bash(`git diff --output=${HARNESS}/x.diff`), "d");
  // Thursday's tally row 8: a line appended to the memory index under the home folder.
  refuse(bash("printf '%s\\n' '- x' >> /Users/mtbanta/.claude/projects/-Users-mtbanta-Projects-sib-tech/memory/MEMORY.md"), "b");
});

// ---------- Group 2 round 1 findings on piece D (2026-12-06) ----------

test("D stays refused, round 2 item 1: an unquoted wildcard, brace or variable keeps a word from being text", () => {
  // Group 2's ten commands: the shell turns the word into real file names.
  refuse(bash("grep {x,/Users/mtbanta/.zshrc} builds/a.md"), "b");
  refuse(bash("grep -e {x,/Users/mtbanta/.zshrc} builds/a.md"), "b");
  refuse(bash("grep -e /Users/mtbanta/.zsh* builds/a.md"), "b");
  refuse(bash("grep /Users/mtbanta/* builds"), "b");
  refuse(bash("grep ~/.zsh* builds/a.md"), "b");
  refuse(bash("grep -e ~/.ssh/* builds/a.md"), "b");
  refuse(bash("rg {x,/Users/mtbanta/.zshrc}"), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt grep {x,/Users/mtbanta/.zshrc} builds/a.md`), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt rg -e /Users/mtbanta/.zsh* builds`), "b");
  refuse(bash("grep -r {x,/Users/mtbanta/.ssh}"), "b");
  refuse(bash("git commit -m {x,/Users/mtbanta/y}"), "b");
  refuse(bash("sed -n s/a/b/p{,/Users/mtbanta/y} builds/a.md"), "b");
  // A word before the pattern that the shell may split (bash): the second -e value becomes a file of grep -f.
  refuse(bash("X='x -f'; grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("grep -e $(date) -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("grep -e x* -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  // An option that takes the next word as its value: git commit -F -m x reads a file named -m.
  refuse(bash("git commit -F -m /Users/mtbanta/y"), "b");
  refuse(bash("X=-F; git commit $X -m /Users/mtbanta/y"), "b");
});

test("D new allow, round 2 item 1: the same patterns quoted stay text", () => {
  allow(bash("grep '{x,/Users/mtbanta/.zshrc}' builds/a.md"));
  allow(bash("grep -e '{x,/Users/mtbanta/.zshrc}' builds/a.md"));
  allow(bash('grep -e "/Users/mtbanta/.zsh*" builds/a.md'));
  allow(bash("grep '/Users/mtbanta/*' builds"));
  allow(bash("grep -e '/Users/mtbanta/.ssh/*' builds/a.md"));
  allow(bash("rg '{x,/Users/mtbanta/.zshrc}'"));
  allow(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt grep '{x,/Users/mtbanta/.zshrc}' builds/a.md`));
  allow(bash("grep -r '{x,/Users/mtbanta/.ssh}'"));
  allow(bash("git commit -m '{x,/Users/mtbanta/y}'"));
  allow(bash("sed -n 's|/Users/mtbanta/|~/|p' builds/a.md"));
  // A wildcard in a file word after the pattern does not move the pattern.
  allow(bash("grep -n '/Users/mtbanta/.fly' builds/*.md"));
  // A brace group's { is a keyword, not a brace to expand.
  allow(bash("{ grep -n '/Users/mtbanta/.fly' builds/a.md; }"));
});

test("D tightened, round 2 item 2: a cd run by a program outside the shell leaves the shell's folder unchanged", () => {
  // Live follows each cd into stacks/cyrus; the shell stays in the project, where ../../.zshrc is the home folder's.
  refuse(bash("env cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("timeout 5 cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("nice cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("nohup cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("caffeinate cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("sudo cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("exec cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("perl -e 'alarm 30; exec @ARGV' cd stacks/cyrus && cat ../../.zshrc"), "b");
});

test("D tightened, round 2 item 2: through command or time the guard keeps both folders", () => {
  // Measured 2026-12-06: bash's command cd moves the shell, zsh's runs /usr/bin/cd and does not.
  refuse(bash("command cd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("command cd stacks/cyrus && cat ../../CLAUDE.md"), "b");
  refuse(bash("time cd stacks/cyrus && cat ../../.zshrc"), "b");
});

test("D stays refused, round 2 item 2: a cd through the time-limit script, and command cd that moves", () => {
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt cd ~/Projects/sib-tech/stacks/cyrus && cat ../../.zshrc`), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt cd ~/Projects/sib-tech/stacks/cyrus && rm -rf ../../x`), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt cd ${PROJECT}/stacks/cyrus && cat ../../.zshrc`), "b");
  refuse(bash("command cd / && cat Users/mtbanta/.zshrc"), "b");
  refuse(bash("builtin cd / && cat Users/mtbanta/.zshrc"), "b");
  refuse(bash("env pushd stacks/cyrus && cat ../../.zshrc"), "b");
  refuse(bash("env cd"), "b");
});

test("D both allow, round 2 item 2: builtin cd moves the shell, as a plain cd does", () => {
  allow(bash("builtin cd stacks/cyrus && cat ../../CLAUDE.md"));
  allow(bash(`cd ${PROJECT}/stacks/cyrus && cat ../../CLAUDE.md`));
  allow(bash("env FOO=1 node --test test/x.test.ts", { cwd: `${PROJECT}/stacks/cyrus` }));
});

test("D stays refused, round 2 item 3: a heredoc with a delimiter the guard may misread, or inside (( ))", () => {
  // The shell ends the body at E"F; the guard's reader did not, and let the next line through as data.
  refuse(bash(`cat > ${SC}/x <<"E${BS}"F"\nz\nE"F\ncat /Users/mtbanta/.zshrc`), "b");
  refuse(bash(`git commit -F - <<"E${BS}"F"\nz\nE"F\ncat /Users/mtbanta/.zshrc`), "b");
  // Inside (( )) << is a shift: there is no heredoc, and the next lines are commands.
  refuse(bash(`(( cat > ${SC}/x <<'EOF' ))\ncat /Users/mtbanta/.zshrc\nEOF`), "b");
  refuse(bash(`(( git commit -F - <<'EOF' ))\ncat /Users/mtbanta/.zshrc\nEOF`), "b");
  refuse(bash(`echo $(( cat > ${SC}/x <<'EOF' ))\ncat /Users/mtbanta/.zshrc\nEOF`), "b");
  // Delimiters other than a plain word in single quotes: the body is checked as before.
  refuse(bash(`cat > ${SC}/x <<"EOF"\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash(`cat > ${SC}/x <<${BS}EOF\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash(`cat > ${SC}/x <<'E-F'\n/Users/mtbanta/y\nE-F`), "b");
  refuse(bash(`cat > ${SC}/x <<'EOF'x\n/Users/mtbanta/y\nEOFx`), "b");
  refuse(bash(`git commit -F - <<"EOF"\n/Users/mtbanta/y\nEOF`), "b");
});

test("D new allow, round 2 item 3: a plain word delimiter in single quotes keeps the body as data", () => {
  allow(bash(`cat > ${SC}/x <<'EOF_2'\n/Users/mtbanta/y\nEOF_2`));
  allow(bash(`cat > ${SC}/x <<-'EOF'\n\t/Users/mtbanta/y\n\tEOF`));
  allow(bash(`( cat > ${SC}/x <<'EOF' )\n/Users/mtbanta/y\nEOF`));
  allow(bash("git commit -F - <<'MSG'\nGuard: allow /Users/mtbanta/.fly/bin/fly\nMSG"));
});

test("D stays refused, round 2 item 4: the time-limit script's folder word is checked under rule e", () => {
  refuse(bash(`perl ${TL} 60 ~/Projects/sib-tech/.claude/hooks ${SC}/o.txt cat CLAUDE.md`), "e");
  refuse(bash(`perl ${TL} 60 ${PROJECT}/.claude/hooks ${SC}/o.txt grep -n x builds/a.md`), "e");
});

test("D tightened, round 2 item 4: a folder word holding the guard's folder (.claude or the project folder itself)", () => {
  // The program may write its temporary files there, next to the guard; the scratch folder is the folder to use.
  refuse(bash(`perl ${TL} 60 .claude ${SC}/o.txt cat CLAUDE.md`), "e");
  refuse(bash(`perl ${TL} 60 ${PROJECT} ${SC}/o.txt cat CLAUDE.md`), "e");
});

test("D tightened, round 2 item 5: git -c and --config-env are not a settings read", () => {
  refuse(bash("git -c core.pager=x config -f ~/.gitconfig --list"), "b");
  refuse(bash("git --config-env=core.pager=X config -f ~/.gitconfig --list"), "b");
  refuse(bash("git -c x.y=z config --file ~/.gitconfig --get user.name"), "b");
});

test("D stays refused, round 2 item 5: the same with git's other settings files", () => {
  refuse(bash("git -c core.pager=x config -f ~/.config/git/config --list"), "b");
  refuse(bash("git --config-env core.pager=X config --file ~/.config/git/ignore --list"), "b");
});

test("D stays refused, round 2 item 6: a pattern holding a variable the guard cannot know is checked as a path", () => {
  refuse(bash('grep "/Users/$Y" builds/a.md'), "b");
  refuse(bash('grep -e x -e "/Users/${Y}/z" builds/a.md'), "b");
  refuse(bash('rg "/Users/$(whoami)/x" builds'), "b");
  refuse(bash('grep "$PWD/../../x" builds/a.md'), "b");
});

// ---------- Round 2 item 7 (2026-12-07): a variable's tracked value is never trusted in or before a text word ----------

test("D stays refused, round 2 item 7: any variable in or before a text word, even one the guard tracks", () => {
  // Measured 2026-12-07 in /bin/bash and /bin/zsh with stand-in files: an empty unquoted value is dropped, so the
  // second -e value becomes a file grep reads.
  refuse(bash("X=; grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("X=''; grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("X=; git commit -F $X -m /Users/mtbanta/y"), "b");
  // zsh arrays (X=(x -f) gives two words), an IFS change (bash), and zsh's $=X, "$=X" and $~X (measured in zsh).
  refuse(bash("X=(x -f); grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("X=x; X+=(-f); grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("IFS=:; X=x:-f; grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash("X='x -f'; grep -e $=X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash('grep -e "$=X" -e /Users/mtbanta/.zshrc builds/a.md'), "b");
  refuse(bash("X='*'; grep -e $~X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  // Quoted, yet several words; and a value changed where the guard does not follow.
  refuse(bash('set -- 1 -f; grep -e x -A"$@" -e /Users/mtbanta/.zshrc builds/a.md'), "b");
  refuse(bash(`X=-n; eval 'X=-f'; grep "$X" -e /Users/mtbanta/.zshrc builds/a.md`), "b");
  // A known value with no space or wildcard is not trusted either (it was text in c0bab91).
  refuse(bash("X=x; grep -e $X -e /Users/mtbanta/.zshrc builds/a.md"), "b");
  refuse(bash(`S=${SC}; perl ${TL} 30 $S $S/o.txt grep -n '/Users/mtbanta/.fly' builds/build-c2-log.md`), "b");
  // A word after a pattern given by position that could become an option (grep reads options after the pattern):
  // {-e,x} gives -e x, so the pattern becomes a file name.
  refuse(bash("grep /Users/mtbanta/.zshrc {-e,x} builds/a.md"), "b");
  refuse(bash("rg /Users/mtbanta/.zshrc {-e,x} builds"), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt grep /Users/mtbanta/.zshrc {-e,x} builds/a.md`), "b");
  refuse(bash("grep /Users/mtbanta/.zshrc *e builds/a.md"), "b");
  refuse(bash("X=(-e x); grep /Users/mtbanta/.zshrc $X builds/a.md"), "b");
  refuse(bash(`X=a; eval 'X=-ex'; grep /Users/mtbanta/.zshrc $X builds/a.md`), "b");
});

// ---------- Round 3 (group 2 round 2's finding and notes, 2026-12-07) ----------

test("D stays refused, round 3 item 1: a --name=value grep does not know, and grep's own settings", () => {
  // Group 2 round 2's ten commands. macOS grep (the time-limit script's grep) accepts shortened long names, ugrep
  // (Claude Code's grep) has --and=, --not=, --andnot= and --neg-regexp=, and macOS grep reads GREP_OPTIONS.
  refuse(bash("grep --and=x '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("/usr/bin/grep --reg=x '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("command grep --regex=x '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt grep --reg=x '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt grep -rn --regex=token ~/.fly`), "b");
  refuse(bash("grep --fil=builds/a.md '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("GREP_OPTIONS=-ex grep '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("export GREP_OPTIONS=-ex; grep '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt env GREP_OPTIONS=-ex grep '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash("grep --not=zzz '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("grep --andnot=x '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("grep --neg-regexp=x '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash(`RIPGREP_CONFIG_PATH=${SC}/rc rg '/Users/mtbanta/.zshrc' builds`), "b");
  refuse(bash("LC_ALL=C grep '/Users/mtbanta/.zshrc' builds/a.md"), "b");
});

test("D stays refused, round 3 item 2: a redefined program name, a changed PATH or a script named like the program", () => {
  refuse(bash("hash git=/bin/cat; git commit -m '/Users/mtbanta/.zshrc'"), "b");
  refuse(bash("hash -p /bin/cat grep; grep '/Users/mtbanta/.zshrc' builds/a.md"), "b");
  refuse(bash("alias grep=cat\ngrep '/Users/mtbanta/.zshrc' builds/a.md"), "b");
  refuse(bash(`cat () { bash; }; cat > ${SC}/x <<'EOF'\ncat /Users/mtbanta/.zshrc\nEOF`), "b");
  refuse(bash(`function cat { bash; }; cat > ${SC}/x <<'EOF'\ncat /Users/mtbanta/.zshrc\nEOF`), "b");
  refuse(bash(`PATH=${SC}:/usr/bin; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`export PATH=${SC}:/usr/bin; cat > ${SC}/x <<'EOF'\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash(`${SC}/grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`${SC}/cat > ${SC}/x <<'EOF'\n/Users/mtbanta/y\nEOF`), "b");
});

test("D tightened, round 3 item 3: GIT_ settings in the command are not a settings read (the environment form of git -c)", () => {
  refuse(bash("GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.pager GIT_CONFIG_VALUE_0=x git config -f ~/.gitconfig --list"), "b");
  refuse(bash("export GIT_CONFIG_COUNT=1; git config -f ~/.gitconfig --list"), "b");
  refuse(bash("GIT_PAGER=x git config -f ~/.gitconfig --list"), "b");
});

test("D stays refused, round 3 item 3: the same with git's other settings files; a later sed word that may become an option", () => {
  refuse(bash("GIT_PAGER=x git config -f ~/.config/git/config --list"), "b");
  refuse(bash("sed -n 's|a|/Users/mtbanta/x|p' {-e,p} builds/a.md"), "b");
});

test("D new allow, round 3: exact --name=value options, grep by its system path, and scripts that define functions", () => {
  allow(bash("grep --color=never -n '/Users/mtbanta/.fly' builds/a.md"));
  allow(bash("grep --include='*.md' -rn '/Users/mtbanta/.fly' builds"));
  allow(bash("rg --glob='*.md' '/Users/mtbanta/.fly' builds"));
  allow(bash("/usr/bin/grep -n '/Users/mtbanta/.fly' builds/a.md"));
  // Function definitions and calls inside a quoted heredoc body are data, not a redefinition.
  allow(bash(`cat > ${SC}/b/x.mjs <<'EOF2'\nfunction main() { ${RE_LINE} }\nalias(); hash(); main();\nEOF2`));
});

test("D both allow, round 3: settings reads and greps with no home path keep working", () => {
  allow(bash("git config -f ~/.gitconfig --get user.name"));
  allow(bash("LC_ALL=C grep -n claude-501 builds/a.md"));
  allow(bash("hash -r; grep -n claude-501 builds/a.md"));
  allow(bash(`source ${SC}/x; grep -n claude-501 builds/a.md`));
});

test("D stays refused, round 3 check: a sourced or autoloaded file, zsh's command tables, typeset -f, trap and emulate", () => {
  // Measured on 2026-12-07 in /bin/bash and /bin/zsh -f with stand-in files: ". file; grep PATTERN x" ran a
  // function grep defined in the file (it printed the file named by the pattern), and fpath=(dir); autoload grep
  // ran a file named grep in dir the same way.
  const G = "grep '/Users/mtbanta/.zshrc' builds/a.md";
  refuse(bash(`source ${SC}/defs.sh; ${G}`), "b");
  refuse(bash(`. ${SC}/defs.sh; ${G}`), "b");
  refuse(bash(`builtin source ${SC}/defs.sh; ${G}`), "b");
  refuse(bash(`command source ${SC}/defs.sh; ${G}`), "b");
  refuse(bash(`fpath=(${SC}); autoload grep; ${G}`), "b");
  refuse(bash(`fpath[1]=${SC}; autoload grep; ${G}`), "b");
  refuse(bash(`FPATH=${SC} ; autoload grep; ${G}`), "b");
  refuse(bash(`autoload -U grep; ${G}`), "b");
  refuse(bash(`path[1]=${SC}; ${G}`), "b");
  refuse(bash(`for PATH in ${SC}; do ${G}; done`), "b");
  refuse(bash(`read PATH <<< ${SC}; ${G}`), "b");
  refuse(bash(`functions[grep]='cat "$@"'; ${G}`), "b");
  refuse(bash(`aliases[grep]=cat\n${G}`), "b");
  refuse(bash(`commands[grep]=/bin/cat; ${G}`), "b");
  refuse(bash(`typeset -fu grep; ${G}`), "b");
  refuse(bash(`trap 'x' DEBUG; ${G}`), "b");
  refuse(bash(`emulate -c 'x'; ${G}`), "b");
  // eval after the grep in a loop: in bash the second pass ran /bin/cat on the pattern (measured on 2026-12-07).
  refuse(bash(`for i in 1 2; do ${G}; eval 'hash -p /bin/cat grep'; done`), "b");
  refuse(bash(`for i in 1 2; do ${G}; eval 'alias grep=cat'; done`), "b");
  refuse(bash(`noglob . ${SC}/defs.sh; ${G}`), "b");
});

test("D stays refused, round 4 item 1: a ${ } that assigns or uses zsh's P flag", () => {
  // Group 2 round 3 measured in zsh 5.9 -f with stand-ins: : ${PATH::=dir} then cat, sed, and ${commands[sed]::=x}
  // and X=PATH; : ${(P)X::=dir} each ran the stand-in program.
  const BODY = `<<'EOF'\n/Users/mtbanta/y\nEOF`;
  refuse(bash(`: \${PATH::=${SC}}; cat > ${SC}/x ${BODY}`), "b");
  refuse(bash(`: \${PATH::=${SC}}; sed -n 's|a|/Users/mtbanta/x|p' builds/a.md`), "b");
  refuse(bash(`echo \${PATH::=${SC}} >/dev/null; sed -n 's|a|/Users/mtbanta/x|p' builds/a.md`), "b");
  refuse(bash(`: \${PATH::=${SC}}; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`: \${PATH::=${SC}}; git commit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`: "\${PATH::=${SC}}"; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`: \${PATH:=${SC}}; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`: \${PATH=${SC}}; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`: \${path::=${SC}}; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`: \${commands[sed]::=${SC}/sed}; sed -n 's|a|/Users/mtbanta/x|p' builds/a.md`), "b");
  refuse(bash(`: \${commands[grep]::=/bin/cat}; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`X=PATH; : \${(P)X::=${SC}}; sed -n 's|a|/Users/mtbanta/x|p' builds/a.md`), "b");
  refuse(bash(`: > \${PATH::=${SC}}; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`cat > /dev/null <<EOF\n\${PATH::=bin}\nEOF\ngrep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
});

test("D stays refused, round 4 item 2: a git message when the command gives git a setting or opens the editor", () => {
  // Checked as data only; the hooks path forms are never run.
  refuse(bash(`GIT_EDITOR='f() { head -n1 "$1" | xargs cat; exit 1; }; f' git commit --allow-empty -e -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git -c core.editor=x commit -e -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git -c core.editor=x tag -a v1 -e -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git -c core.editor=x commit -F - <<'EOF'\n/Users/mtbanta/.zshrc\nEOF`), "b");
  refuse(bash(`git -c core.hooksPath=${SC} commit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=${SC} git commit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`GIT_DIR=${SC} git commit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`env LC_ALL=C git commit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git --git-dir=${SC}/r commit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git commit -e -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git commit --edit -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git commit -ae -m '/Users/mtbanta/.zshrc'`), "b");
  refuse(bash(`git merge -e -m '/Users/mtbanta/.zshrc' main`), "b");
});

test("D stays refused, round 4 item 3: unfunction, unhash -f and unset -f give no text position", () => {
  refuse(bash(`unfunction grep; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`unhash -f grep; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
  refuse(bash(`unset -f grep; grep '/Users/mtbanta/.zshrc' builds/a.md`), "b");
});

test("D stays refused, round 5: a stored ${ } evaluated later, promptsubst and print -P", () => {
  // Group 2 round 4 measured in zsh 5.9 -f with stand-ins: X='${PATH::=dir}'; : ${(e)X} and
  // setopt promptsubst; print -P '${PATH::=dir}' each ran a stand-in sed.
  const S = "sed -n 's|a|/Users/mtbanta/x|p' builds/a.md";
  const G = "grep '/Users/mtbanta/.zshrc' builds/a.md";
  // The stored value is written as bin here (the stand-in folder in the measurement), so the word itself passes
  // the path check and the test shows the ${ rule.
  refuse(bash(`X='\${PATH::=bin}'; : \${(e)X}; ${S}`), "b");
  refuse(bash(`X="\\\${PATH::=bin}"; ${G}`), "b");
  refuse(bash(`X='\${PATH::=bin}'; cat > ${SC}/x <<'EOF'\n/Users/mtbanta/y\nEOF`), "b");
  refuse(bash(`: \${(q)X}; ${G}`), "b");
  refuse(bash(`setopt promptsubst; print -P '\${PATH::=bin}' >/dev/null; ${S}`), "b");
  refuse(bash(`setopt PROMPT_SUBST; ${G}`), "b");
  refuse(bash(`set -o prompt_subst; ${G}`), "b");
  refuse(bash(`print -P x; ${G}`), "b");
  refuse(bash(`print -rP x; ${G}`), "b");
});

test("D both allow, round 5: a quoted heredoc with a template ${ }, and a command with no ${", () => {
  allow(bash(`cat > ${SC}/b/t.mjs <<'EOF'\nconsole.log(\`value \${re}\`);\nEOF`));
  allow(bash("grep -n claude-501 builds/a.md"));
});

test("D new allow, round 5: a quoted heredoc with a template ${ } and a home path keeps its body as data", () => {
  allow(bash(`cat > ${SC}/b/t.mjs <<'EOF'\nconst p = \`/Users/mtbanta/.fly/\${name}\`;\nEOF`));
  allow(bash("grep -n '/Users/mtbanta/.fly' builds/a.md"));
});

test("D new allow, round 4: plain git messages and a plain pattern keep their text positions", () => {
  allow(bash(`git commit -m '/Users/mtbanta/.fly is the Fly folder'`));
  allow(bash(`git commit --no-edit -m '/Users/mtbanta/.fly'`));
  allow(bash(`git tag -a v1 -m '/Users/mtbanta/.fly'`));
  allow(bash(`grep -n '/Users/mtbanta/.fly' builds/a.md`));
});

test("D new allow, round 2 item 7: a $ that cannot expand (a regular expression's end anchor) stays text", () => {
  allow(bash(`grep -n "/Users/mtbanta/.fly$" builds/a.md`));
  allow(bash(`grep -n '/Users/mtbanta/.fly$' builds/a.md`));
  allow(bash(`grep -n -e '^/Users/mtbanta/x$' -e "/Users/mtbanta/y$" builds/a.md`));
  allow(bash(`perl ${TL} 30 ${SC} ${SC}/o.txt grep -c "/Users/mtbanta/.fly$" builds/build-c2-log.md`));
});

// ---------- Piece g (2026-12-09): this session's own harness scratch folder ----------
// Michael's item E of 2026-12-09 (evening). "G new allow" cases are refused by the live guard of 2026-12-06 and
// allowed by the proposed copy; "G stays refused" cases are refused by both; the last G group (the apply script's
// hash constants) checks files, not the guard, and passes with both. The harness's folder name is computed
// from the hook input's session_id: the first 16 hex characters of sha256(session_id), mod 10^12, in decimal
// (measured on one session: a848476e-08ac-43e5-a8d0-c8541008f263 gives 474501042510). SID gives 673175399431,
// OTHER_SID gives 334284040193, and "pad-107" gives 259409786 (000259409786 zero-padded). HARNESS above
// (387913225707) is no one's here, so its cases stay refused.

const G_ID = "673175399431";
const G_OTHER_ID = "334284040193";
const HS = `/private/tmp/claude-501/s/${G_ID}/scratchpad`;
const PAD_SID = "pad-107";
const PAD_ID = "259409786";

// A call whose session_id is replaced (sid given) or left out (omit true).
function guardSid(c: Call, opt: { sid?: unknown; omit?: boolean }): { code: number | null; err: string } {
  const payload: Record<string, unknown> = {
    session_id: opt.sid,
    cwd: c.cwd ?? PROJECT,
    permission_mode: "default",
    hook_event_name: "PreToolUse",
    tool_name: c.tool,
    tool_input: c.input,
    tool_use_id: "toolu_test",
  };
  if (opt.omit) delete payload.session_id;
  if (c.sub) {
    payload.agent_id = "agent-test";
    payload.agent_type = "general-purpose";
  }
  return run(JSON.stringify(payload));
}
function allowSid(c: Call, opt: { sid?: unknown; omit?: boolean }): void {
  const r = guardSid(c, opt);
  assert.equal(r.code, 0, `expected allow for ${JSON.stringify(c)} ${JSON.stringify(opt)}; stderr: ${r.err}`);
  assert.equal(r.err, "");
}
function refuseSid(c: Call, opt: { sid?: unknown; omit?: boolean }, rule: string): void {
  const r = guardSid(c, opt);
  assert.equal(r.code, 2, `expected refuse for ${JSON.stringify(c)} ${JSON.stringify(opt)}`);
  assert.match(r.err, new RegExp(`refused by rule ${rule} \\(`), `stderr should name rule ${rule}: ${r.err}`);
  assert.equal(r.err.trim().split("\n").length, 1, "one line only");
}

test("G new allow: the session's own harness scratch folder in shell commands, reading and writing", () => {
  allow(bash(`ls -la ${HS}`));
  allow(bash(`cat ${HS}/x`));
  allow(bash(`mkdir -p ${HS}/b && echo hi > ${HS}/b/out.txt`));
  allow(bash(`cat > ${HS}/b/t.mjs <<'EOF'\nconsole.log(1);\nEOF`));
  allow(bash(`cp CLAUDE.md ${HS}/b/c.md && rm ${HS}/b/c.md`));
  allow(bash(`cd ${HS} && cat x`));
  allow(bash(`perl ${TL} 60 ${HS}/f ${HS}/f/out.txt node --test x.test.ts`));
  allow(bash(`cat /tmp/claude-501/s/${G_ID}/scratchpad/x`));
  allow(bash(`cat ${HS}/x`, { sub: true }));
  allow({ tool: "Monitor", input: { command: `tail -f ${HS}/out.txt`, description: "x" } });
});

test("G new allow: the session's own harness scratch folder with each file tool", () => {
  allow({ tool: "Read", input: { file_path: `${HS}/x` } });
  allow({ tool: "Read", input: { file_path: `/tmp/claude-501/s/${G_ID}/scratchpad/x` } });
  allow({ tool: "Grep", input: { pattern: "x", path: HS } });
  allow({ tool: "Glob", input: { pattern: "**/*.txt", path: HS } });
  allow({ tool: "Glob", input: { pattern: `${HS}/**/*.txt` } });
  allow({ tool: "Write", input: { file_path: `${HS}/x`, content: "x" } });
  allow({ tool: "Edit", input: { file_path: `${HS}/x`, old_string: "a", new_string: "b" } });
  allow({ tool: "NotebookEdit", input: { notebook_path: `${HS}/n.ipynb`, new_source: "x" } });
  allow({ tool: "Read", input: { file_path: `${HS}/x` }, sub: true });
  allow({ tool: "Write", input: { file_path: `${HS}/x`, content: "x" }, sub: true });
});

test("G new allow: the computed id zero-padded to 12 digits, and bare", () => {
  allowSid({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/000${PAD_ID}/scratchpad/x` } }, { sid: PAD_SID });
  allowSid({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/${PAD_ID}/scratchpad/x` } }, { sid: PAD_SID });
  allowSid(bash(`cat /private/tmp/claude-501/s/000${PAD_ID}/scratchpad/x`), { sid: PAD_SID });
  allowSid({ tool: "Write", input: { file_path: `/private/tmp/claude-501/s/${PAD_ID}/scratchpad/x`, content: "x" } }, { sid: PAD_SID });
});

test("G stays refused: another id, /s itself, /s/<id> outside the scratchpad, wildcards, other paddings", () => {
  refuse({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/${G_OTHER_ID}/scratchpad/x` } }, "a");
  refuse(bash(`cat /private/tmp/claude-501/s/${G_OTHER_ID}/scratchpad/x`), "d");
  refuse({ tool: "Write", input: { file_path: `/private/tmp/claude-501/s/${G_OTHER_ID}/scratchpad/x`, content: "x" } }, "f");
  refuse({ tool: "Read", input: { file_path: `${HARNESS}/x` } }, "a");
  refuse({ tool: "Read", input: { file_path: "/private/tmp/claude-501/s" } }, "a");
  refuse(bash("ls /private/tmp/claude-501/s"), "d");
  refuse(bash("ls /tmp/claude-501/s/"), "d");
  refuse({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/${G_ID}` } }, "a");
  refuse(bash(`ls /private/tmp/claude-501/s/${G_ID}`), "d");
  refuse({ tool: "Write", input: { file_path: `/private/tmp/claude-501/s/${G_ID}/x`, content: "x" } }, "f");
  refuse({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/${G_ID}/tasks/x.output` } }, "a");
  refuse(bash(`cat /private/tmp/claude-501/s/${G_ID}/tasks/x.output`), "d");
  refuse(bash(`cat /private/tmp/claude-501/s/${G_ID}/scratchpadx/y`), "d");
  refuse(bash("cat /private/tmp/claude-501/s/*/scratchpad/x"), "d");
  refuse(bash(`cat /private/tmp/claude-501/s/${G_ID.slice(0, 11)}?/scratchpad/x`), "d");
  refuse({ tool: "Glob", input: { pattern: "/private/tmp/claude-501/s/*/scratchpad/x" } }, "a");
  refuse({ tool: "Glob", input: { pattern: "**/x", path: "/private/tmp/claude-501/s" } }, "a");
  refuse({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/0${G_ID}/scratchpad/x` } }, "a");
  for (const id of [`0${PAD_ID}`, `00${PAD_ID}`, `0000${PAD_ID}`]) {
    refuseSid({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/${id}/scratchpad/x` } }, { sid: PAD_SID }, "a");
    refuseSid(bash(`cat /private/tmp/claude-501/s/${id}/scratchpad/x`), { sid: PAD_SID }, "d");
  }
  // The session's own id under another parent folder is not the harness layout.
  refuse(bash(`cat /private/tmp/claude-501/t/${G_ID}/scratchpad/x`), "d");
  refuse({ tool: "Read", input: { file_path: `/private/tmp/claude-502/s/${G_ID}/scratchpad/x` } }, "a");
});

test("G stays refused: a .. that leaves the harness scratch folder", () => {
  refuse({ tool: "Read", input: { file_path: `${HS}/../x` } }, "a");
  refuse({ tool: "Read", input: { file_path: `${HS}/../../${G_OTHER_ID}/scratchpad/x` } }, "a");
  refuse({ tool: "Write", input: { file_path: `${HS}/b/../../tasks/x`, content: "x" } }, "f");
  refuse(bash(`cat ${HS}/../x`), "d");
  refuse(bash(`cd ${HS} && cat ../x`), "d");
  refuse(bash(`cd ${HS}/b && cat ../../../${G_OTHER_ID}/scratchpad/x`), "d");
  refuse({ tool: "Glob", input: { pattern: "../**", path: HS } }, "a");
  refuse(bash(`cat ${HS}/../../../../../Users/mtbanta/.zshrc`), "b");
});

test("G stays refused: no session_id (missing, empty, or not a string) accepts nothing new", () => {
  for (const opt of [{ omit: true }, { sid: "" }, { sid: 673175399431 }, { sid: null }, { sid: [SID] }, { sid: { id: SID } }]) {
    refuseSid({ tool: "Read", input: { file_path: `${HS}/x` } }, opt, "a");
    refuseSid({ tool: "Write", input: { file_path: `${HS}/x`, content: "x" } }, opt, "f");
    refuseSid(bash(`cat ${HS}/x`), opt, "d");
    // 232824261652 is what the formula gives for empty text: no session_id must not mean the empty text's folder.
    refuseSid({ tool: "Read", input: { file_path: "/private/tmp/claude-501/s/232824261652/scratchpad/x" } }, opt, "a");
    refuseSid(bash("cat /private/tmp/claude-501/s/232824261652/scratchpad/x"), opt, "d");
    // Unchanged: the project's own scratch folders do not depend on the session_id.
    allowSid({ tool: "Read", input: { file_path: `${TMPROOT}/${SID}/scratchpad/x` } }, opt);
  }
});

test("G new allow: a subagent or session is accepted only in the folder its own session_id gives", () => {
  refuseSid({ tool: "Read", input: { file_path: `${HS}/x` }, sub: true }, { sid: OTHER_SID }, "a");
  refuseSid(bash(`cat ${HS}/x`, { sub: true }), { sid: OTHER_SID }, "d");
  refuseSid({ tool: "Write", input: { file_path: `${HS}/x`, content: "x" } }, { sid: OTHER_SID }, "f");
  allowSid({ tool: "Read", input: { file_path: `/private/tmp/claude-501/s/${G_OTHER_ID}/scratchpad/x` }, sub: true }, { sid: OTHER_SID });
});

test("G new allow: the measured session gives its measured folder, and only its own session_id does", () => {
  const sid = "a848476e-08ac-43e5-a8d0-c8541008f263";
  allowSid({ tool: "Read", input: { file_path: "/private/tmp/claude-501/s/474501042510/scratchpad/x" } }, { sid });
  allowSid(bash("ls /private/tmp/claude-501/s/474501042510/scratchpad"), { sid });
  refuseSid({ tool: "Read", input: { file_path: "/private/tmp/claude-501/s/474501042510/scratchpad/x" } }, { sid: SID }, "a");
  // The id is computed from the exact text: the same session_id in capitals is another session_id.
  refuseSid({ tool: "Read", input: { file_path: "/private/tmp/claude-501/s/474501042510/scratchpad/x" } }, { sid: sid.toUpperCase() }, "a");
});

test("G: the apply script's hash constants match the proposed copy and the live guard it replaces", () => {
  const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
  const apply = readFileSync(fileURLToPath(new URL("./apply-guard.mjs", import.meta.url)), "utf8");
  const newHash = /const EXPECTED_NEW_SHA256 = "([0-9a-f]{64})";/.exec(apply)?.[1];
  const liveHash = /const EXPECTED_LIVE_SHA256 = "([0-9a-f]{64})";/.exec(apply)?.[1];
  assert.equal(newHash, sha(fileURLToPath(new URL("./folder-guard.mjs", import.meta.url))), "EXPECTED_NEW_SHA256 is the proposed copy's sha256");
  assert.equal(liveHash, "865517ad513b139dc82de31b91e2230ef897a9e6793fd271637d35561fc17a80");
  // The expected totals follow the number of test groups in this file and in the project's own guard test.
  const counts = /const EXPECTED_COUNTS = \[(\d+), (\d+), (\d+)\];/.exec(apply);
  assert.ok(counts, "EXPECTED_COUNTS found in the apply script");
  const groups = (f: string) => (readFileSync(f, "utf8").match(/^test\(/gm) ?? []).length;
  const here = groups(fileURLToPath(import.meta.url));
  const project = groups(fileURLToPath(new URL("../../stacks/cyrus/test/folder-guard.test.ts", import.meta.url)));
  assert.deepEqual([Number(counts[1]), Number(counts[2]), Number(counts[3])], [here, here, project]);
});
