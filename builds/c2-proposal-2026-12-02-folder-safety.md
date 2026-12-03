# Proposal: folder safety enforced by Claude Code itself (2026-12-02, night)

Michael's item 4 of 2026-12-02 (night): a proposal only; **nothing is changed until he approves.** Claude Code version on this Mac: 2.1.335. Sources: Claude Code's own documentation, read by one research agent under the folder rule (pages: code.claude.com/docs/en/settings, /permissions, /sandboxing, /settings-reference, /hooks, /sub-agents, /managed-settings, /debug-your-config). Where the documentation is silent, this says so; nothing below is a setting name from memory. (The research agent's web reader saved page copies under the home folder's `.claude` folder by itself; the agent did not open them. That is the harness, and the rules below would stop an agent from reading those copies.)

## Why

Three slips: the subagent's `find /` (2026-11-30), a reviewer reading a harness output file under the home folder (2026-12-02), and the builder's inline command that ran a whole-disk search (2026-12-02). Each was a written rule broken by mistake. Settings make the computer refuse instead.

## What changes: one file, `.claude/settings.json` in the project (new, committed)

Why this file: project settings apply to the main session and to every subagent ("Each inherits the parent conversation's permission rules"; settings hooks "also run inside subagents"). Deny rules from any file win over allow rules from any file and apply at once. Limit: a file the agent can edit is not tamper-proof (settings reload while the session runs); rule 4 below closes that for the agent's own file tools, and only an administrator-installed "managed settings" file is fully out of the agent's reach (its macOS path was not confirmed in the documentation; an option for later).

Recommended in two stages.

### Stage 1 (low risk; blocks the file tools and, by a guard, risky shell commands)

1. **`"permissions": { "blockReadsOutsideWorkingDirectories": true }`.** Documented: "Make the file tools refuse reads outside the working directories in every permission mode" (version 2.1.257 or later). Blocks: Read, and on a best-effort basis Grep and Glob, outside the project (this is what stops a reviewer reading a harness file under the home folder). To check in the test: whether the session's scratch folder counts as a working directory; if not, it must be added as one (the documentation's way of adding one was not confirmed by the research; it is checked before anything is written).
   - Not used: a deny rule like `Read(~/**)`. Deny always wins, so it would also block the project, which sits inside the home folder.
2. **A guard on every tool call (a PreToolUse hook)**, a small script in the repo (`.claude/hooks/folder-guard.mjs`), registered under `"hooks": { "PreToolUse": [...] }` with matchers for `Bash` and `Read|Grep|Glob`, and set to block if it fails or times out (the documentation warns that a hook that times out does not block unless configured to). It refuses (exit code 2, with the reason shown to the agent):
   - a shell command that starts a search at `/` or at the home folder (`find /`, `find ~`, `grep -r /`, `ls -R ~` and the like);
   - a shell command or a Read, Grep or Glob path naming a place under the home folder other than the project, `~/.fly` (only for the `fly` program) and git's own settings (only for `git`);
   - Documented: a hook's block "stops the tool call before permission rules are evaluated"; hooks run for subagents' tool calls too. It reads only the tool call's text, never a file.
   - Honest limit: a guard reads the command's text, so a command built cleverly at run time can slip past it. That is why stage 2 exists.
3. **The guard and the settings protected from the agent:** `"permissions": { "deny": ["Edit(/.claude/settings.json)", "Edit(/.claude/settings.local.json)", "Edit(/.claude/hooks/**)"] }` (Edit rules cover every built-in tool that edits files; `/` here means the project folder). The guard also refuses shell commands that write those paths. Michael changes them by hand.

### Stage 2 (stronger; the shell itself is fenced; needs testing first)

4. **The sandbox for shell commands** (macOS Seatbelt, off by default, present in this version):
   - `"sandbox": { "enabled": true, "failIfUnavailable": true, "allowUnsandboxedCommands": false, "filesystem": { "denyRead": ["~/"], "allowRead": [".", "~/.fly", "~/.gitconfig", "<the scratch folder>"] } }`
   - `denyRead ["~/"]` with `allowRead` for the project and the two exceptions: "the rule with the narrower path applies", so only those reopen. `allowUnsandboxedCommands: false` makes Claude Code ignore the shell tool's "run outside the sandbox" switch, so no command can step out.
   - Not used: `excludedCommands` for git or fly. An excluded command "runs with your full access", which would break the rule.
   - **Known risks, each tested before stage 2 is kept:** git pushes read the saved sign-in from the macOS keychain, and the documentation is silent on the keychain under the sandbox; the shell starts from Michael's profile files in the home folder (they may need to be readable); the sandbox's network list starts empty (`sandbox.network.allowedDomains`), so the domains the work needs (GitHub, Alpaca paper, Supabase, Fly, Discord, Healthchecks, npm) would have to be listed, and Fly deploys may need more. If any of these breaks pushes or deploys, stage 2 waits for a fix and stage 1 stays.

## How to test without touching anything outside the project

Every probe names a path that does not exist, so a missing block reads nothing ("No such file or directory") and a working block says it was refused.
1. After saving the file: `/status` (setting sources), `/permissions`, `/sandbox`, and `claude doctor` (lists settings it rejected; a broken file drops every rule in it, hooks included).
2. Probes in the main session: Read of `/Users/mtbanta/sib-tech-probe-does-not-exist`; Grep and Glob on the same; shell `cat ~/sib-tech-probe-does-not-exist`; shell `find /var/empty/sib-tech-probe -name x` and `find / -maxdepth 0 -name sib-tech-probe-none` (the guard must refuse the second before it runs). Expected: refused each time.
3. The same probes from a subagent (one short agent told to try them and report).
4. Things that must still work: `git status`, `git ls-remote origin` (the keychain sign-in), a test commit on a scratch branch with the secret scan (then deleted), `~/.fly/bin/fly status -a sib-tech-cyrus` (read only), `npx tsc --noEmit` and a test file run, reading the scratch folder.
5. Stage 2 adds a dry run of a push and of the deploy checker's check-only mode before any real deploy.

## Update, 2026-12-03 (morning): Michael's clarification of about 5:00 AM

Michael's words, added to CLAUDE.md: "You may read the output of background commands you started yourself, inside this session's own temporary folder. Nothing else outside ~/Projects/sib-tech and your scratch folder." What this changes in the proposal:
- **Where that folder is (measured):** Claude Code keeps it at `/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/<session id>/`. The scratch folder is `scratchpad/` in it, and the background commands' output files are `tasks/<id>.output` in it. It is outside the home folder.
- **Stage 1, rule 1 (`blockReadsOutsideWorkingDirectories`):** it would also make the Read tool refuse that `tasks/` folder unless that folder is a working directory. Proposed: add only the current session's folder, never the whole `/private/tmp`. Whether a session's own folder can be named in settings without knowing the session id in advance is not yet confirmed. If it cannot, the builder keeps reading its own command output with the shell (`cat`), which rule 1 does not cover.
- **Stage 1, rule 2 (the guard):** allow paths under `/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/` and refuse everything else outside the project. **Honest limit:** the same `tasks/` folder also holds the subagents' own transcripts (`tasks/<agent id>.output`), which the written rule keeps reviewers and builders away from. A guard reading only a command's text cannot tell a background command's output from a subagent's transcript by name, so that line stays a written rule. One option: the guard refuses `tasks/` for subagent tool calls, if a hook can tell a subagent's call from the main session's. The documentation shows that hooks run for subagents, but this proposal has not confirmed that a hook can tell which one called. That is checked before it is written.
- **Stage 2 (the sandbox):** `denyRead ["~/"]` does not touch `/private/tmp`, so nothing changes.
- **Test added:** read one of the builder's own background command outputs with `cat` (must still work), and Read a made-up path under `/private/tmp/claude-501/` outside the session folder (must be refused by rule 1 or the guard).

**Where it stands (2026-12-03, morning):** written and committed on 2026-12-02 (night), not applied. Nothing in `.claude/settings.json` or any hook has changed. It waits for Michael's yes to stage 1; on a yes, the builder writes the file and the guard, group 2 reviews them, and they are tested as above after the close.

## Recommendation

Approve stage 1 now (rules 1 to 3, one new committed file and one guard script, reviewed by group 2 like any other change, tested as above after the close); stage 2 after stage 1 has run for a day and the keychain, profile and network tests pass. If Michael wants the settings out of the agent's reach entirely, an administrator-installed managed settings file is the documented route; its exact macOS path is to be confirmed first.

Paper only. Research input for a human decision.
