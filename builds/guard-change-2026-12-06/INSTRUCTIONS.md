# Piece D: the folder guard's false refusals (prepared 2026-12-06, round 2 confirmed 2026-12-07)

Michael's request (2026-12-06, about 12:30 PM CT), word for word: "D. The guard's false refusals: allow ~/.fly/bin/fly (my allowed exception), git's settings, reads of the guard itself, and text that only looks like a path (inside quotes or regular expressions). Since I change the guard by hand, prepare the exact change and plain step-by-step instructions, reviewed by group 2, and give them to me."

The folder guard is the small program Claude Code runs before every tool call. It refuses a call that reaches outside the project folder or changes the guard and the settings files. No tool call may change it, so you copy the new version in by hand. Everything here is paper only. It is research input for your decision, not an instruction to act.

Files in this folder:

- `folder-guard.mjs`: the full proposed guard (the live guard plus this change).
- `folder-guard.diff`: the exact lines that change, from the live guard to the proposed one. You do not need it to apply the change; it is there to read.
- `folder-guard-proposed.test.ts`: the test. It holds every case of the project's own guard test (33 groups, copied unchanged), plus 33 new groups of cases (18 from the first version, 13 from group 2's first review, 2 from the round 2 check of 2026-12-07).
- `INSTRUCTIONS.md`: this file.

## 1. What the change does

Each point is the builder's reading of your words, for you to confirm.

**Point 1. The Fly program (your exception 1).**

- Allowed: `~/.fly/bin/fly` and `~/.fly/bin/flyctl` (or plain `fly` and `flyctl`) may name files in `~/.fly`. This now also works when they run through the project's time-limit script (`perl ~/Projects/sib-tech/builds/session-tools/timelimit.pl SECONDS FOLDER OUTPUT-FILE COMMAND`) and through the usual wrappers such as `env` and `timeout`. That route is what was refused on Thursday night (2026-12-03, about 11:25 PM CT), when the builder tried to read the release number. A setting written before the program (such as `PATH=~/.fly/bin:$PATH fly status`) keeps working.
- Still refused:
  - any other program naming anything in `~/.fly`, for example `cat ~/.fly/config.yml`;
  - the time-limit script's own folder and output file, if they point into `~/.fly`. Neither may be the guard, a settings file or a folder holding them, because the script writes its output file and the program it runs may write temporary files in its folder.
- Newly refused (stricter than today):
  - a shell redirect into `~/.fly`, for example `fly status > ~/.fly/out.txt`. That would be the shell writing there, not Fly;
  - a `~/.fly` path written in a heredoc fed to Fly;
  - a program merely named `fly` that is not in `~/.fly/bin`.
- **A side effect, for every program, not only Fly:** the guard now sees through the time-limit script to the program it runs. Today it sees only `perl` and checks every word against that.
  - Some commands become stricter (live allows them, the new guard refuses), because that program's own rules now apply: a search started at `/` or `/Users` (`find / ...`, `grep -r x /Users`), `bash -c` text that names a home path, and a git command that changes files given the project folder.
  - A command that opens no file, such as `echo $X`, becomes allowed.
  - The time-limit script's folder word is now checked like its output file. So `.claude`, or the project folder itself, as that folder is refused (today both pass). Use the scratch folder there, as every builder and reviewer already does.
  - Each case is in the test.
- **Folder tracking through wrappers (from group 2's first review).** The guard follows `cd` to know which folder a relative path such as `../x` starts from.
  - A `cd` run by a program outside the shell does not move the shell, so the guard now leaves its folder unchanged. That covers the time-limit script, `perl -e 'alarm ...'`, `env`, `nohup`, `nice`, `timeout`, `xargs`, `sudo`, `caffeinate` and `exec`. Today the guard follows such a `cd`, so `env cd stacks/cyrus && cat ../../.zshrc` passes and really reads the home folder's `.zshrc`. The new guard refuses it.
  - Through `command` or `time` alone, the guard keeps both folders as possible, because the two shells differ. Measured on 2026-12-06: in bash, `command cd` moves the shell; in zsh (this Mac's shell) it runs a separate program and does not. So `command cd stacks/cyrus && cat ../../CLAUDE.md` is now refused. Write a plain `cd` instead.
  - `builtin cd` moves the shell, as a plain `cd` does.

**Point 2. git's settings (your exception 2).**

- Allowed: git may name its three settings files, `~/.gitconfig`, `~/.config/git/config` and `~/.config/git/ignore`, but only when git is the program and it only reads them (`git config` with a read option such as `--get` or `--list`). Today only `~/.gitconfig` is accepted.
- Still refused: any other program reading those files (for example `cat ~/.gitconfig`), and any other file, such as a credentials file.
- Newly refused (stricter than today):
  - git writing a settings file by name (`git config -f ~/.gitconfig user.name x`);
  - git printing it some other way (`git diff --no-index ~/.gitconfig ...`);
  - a shell redirect into it;
  - git given a setting for that one run, with `-c` or `--config-env` (`git -c core.pager=x config -f ~/.gitconfig --list`). Such a setting can name a program for git to run, so it is not only a read.
- No git settings refusal is recorded in the C2 log or its archives. This point covers git reading its normal files, as asked.

**Point 3. Reads of the guard and the settings files.**

- Allowed:
  - `ls` of the hooks folder (without `-R`) is now counted as read-only, next to `cat`, `head`, `tail`, `wc`, `grep`, `diff`, `shasum` and git's `diff`, `log`, `show`, `status` and `ls-files`;
  - a read of the guard run through the time-limit script.
  - This fixes today's refusal of a listing of the hooks folder (2026-12-06, about 12:31 PM CT).
- Still refused, exactly as today: anything that writes, moves, deletes or redirects those files, or a command in which any part is not read-only (for example `ls .claude/hooks; touch x`).

**Point 4. Text that only looks like a path.**

The guard now decides by where a word sits in the command, not by its quotes. A real quoted path such as `cat "/Users/mtbanta/x"` is still refused. These positions are treated as text, not as paths:

- **grep and rg patterns.** The pattern (the first word that is not an option), or each `-e` value. This applies only when every option before it is one the guard knows, and no option comes after it.
  - The guard's list of options comes from the tools' documentation. In Claude Code's shell on this Mac, grep runs ugrep 7.8.4 and rg runs the ripgrep that ships with Claude Code.
  - Measured on 2026-12-06: ugrep's `-C`, `-m`, `-d`, `-J`, `-M` and `-O` and rg's `-g` and `-r` each take the next word as their value. ugrep's `-a`, `-b`, `-G`, `-I`, `-P` and `-s` and rg's `-N`, `-S` and `-I` take none.
  - The guard's list of options that take no value keeps only letters that take none in every grep. A wrong letter there could swallow a following `-e` and let a file name pass as text. Any option missing from the lists only means the word is checked as today.
- **Simple sed scripts.** Only `s/old/new/` substitutions with plain flags, and `p` or `d` with simple line addresses. A script with any other command is checked as today: `w` (write a file), `r` (read a file), `e` (run a program) or a variable.
- **git messages.** The message of git commit, tag, merge and notes, including a message fed in from a quoted heredoc with `-F -`.
- **Quoted heredocs written with cat.** The body of a quoted heredoc written with `cat >` or `cat >>` to a file that is certainly inside the project or a scratch folder. This is how to write a log entry or a script that mentions a path or a regular expression.

Limits on all four (from group 2's first review and the round 2 check):

- **Quote the pattern, and write it out in full.** A word counts as text only when the shell is sure to keep it as exactly one word with exactly that text. The same must hold for every word before it in the command.
  - An unquoted wildcard or brace (`* ? [ { }`) can turn into real file names. So `grep {x,/Users/mtbanta/.zshrc} file` really reads `.zshrc` and stays refused. The same pattern in quotes, `grep '{x,/Users/mtbanta/.zshrc}' file`, is text.
  - Any variable or `$( )` in the pattern, or in a word before it, means the pattern is checked as a path, as today. This holds even when the variable was set earlier in the same command, and even inside quotes. Measured on 2026-12-07 with stand-in files in bash and zsh: an empty variable vanishes, so in `X=; grep -e $X -e /Users/mtbanta/.zshrc file` grep really reads `.zshrc`. zsh can also split a variable into several words (`X=(x -f)`, `$=X`, even `"$=X"` in quotes), and so can `"$@"` or a changed `IFS`.
  - grep also reads options written after the pattern. So when the pattern is given by position (not after `-e`), every later word must be unable to turn into an option: no variable, and no unquoted wildcard or brace at its start. Measured on 2026-12-07 in bash and zsh with stand-in files: in `grep /Users/mtbanta/.zshrc {-e,x} file` the braces become `-e x`, and grep reads `.zshrc` as a file. That stays refused. `grep -n '/Users/mtbanta/.fly' builds/*.md` is still text.
  - A `$` that cannot be a variable stays text: at the end of a word or before the closing quote, as in the pattern `"/Users/mtbanta/.fly$"`.
- **Heredoc delimiters.** A heredoc body counts as data only when its end word is a plain word of letters, digits and `_` in single quotes, such as `<<'EOF'` or `<<-'EOF'`. Any other form (`<<"EOF"`, `<<\EOF`, `<<'E-F'`) is checked as today, because the guard's reader and the shell could disagree about where the body ends. A heredoc inside `(( ))` is checked as today too: there `<<` is arithmetic, not a heredoc. Measured on 2026-12-07 in bash and zsh: an end line with a trailing space or tab, or (for `<<-`) with leading spaces, does not end the body, and the guard reads it the same way.
- **A script written and run in the same command.** `cat > x <<'EOF' ... EOF && bash x` passes even when the body names a home folder path. The guard does not read the written file when it is run, in the same command or later. This is listed in the guard's known limits.
- **A function or alias named cat or git.** Defined in the same command, it can turn a quoted heredoc into a script: `cat () { bash; }; cat > x <<'EOF'` runs the body (measured on 2026-12-07 in bash and zsh; the alias form works in zsh). The live guard refuses that command only because it checks the body for paths. This has the same reach as the script written and run above, and is listed with it.

None of these apply when the command's output goes on into a pipe, with one exception: grep's pattern stays text in a pipe. That is a limit, not a safeguard. grep's output is not checked, and with `-o` grep prints the matched text itself. So `grep -o` with a home folder path as the pattern, run on a project file that mentions that path, then piped to `xargs cat`, could read that home folder file. A file of names, or another program's output of names, read by `xargs` is not checked either. These positions also do not apply inside `$( )`, backticks, `<( )` or `>( )`, or when `xargs` runs the command, because there the text could become another program's argument.

Not covered, and checked as today:

- awk programs and `perl -e` (both can open files and run programs);
- the words of `echo` and `printf` (`echo $HOME` stays refused, as tested since 2026-12-03). To write a log line that quotes a path, use the cat heredoc form above.

**Point 5. Not changed.** A Claude Code session's own harness scratch folder (of the form `/private/tmp/claude-501/s/<number>/scratchpad`) stays refused. See step 9 for the optional change.

**Refusals in the log that this change does not touch (for you to decide later):**

- `git -C ~/Projects/sib-tech checkout -- <one source file>` and `git -C ... apply -R <patch>`: Friday 2026-12-04, about 7:21 AM CT. They are refused by rule e because a git command that changes files is given the project folder.
- A sed line range held in shell variables: Thursday 2026-12-03. A variable in a sed script could hold a write command, so it stays refused. Write the numbers in.
- A perl edit whose pattern looked like a path: Thursday evening. perl text is code.
- The memory index under the home folder: a correct refusal under the folder rule.

**Gaps found during the reviews (not changed, for you to know).** Each one passes the live guard today and still passes after this change. Each is listed in the guard's known limits, for stage 2 or a later fix.

- `env -C FOLDER` runs a program in another folder (measured: this Mac's `env` has `-C`), and so does `sudo -D FOLDER`. The guard reads the folder as the program's name and checks the program's relative paths from the shell's own folder, so `env -C stacks/cyrus cat ../../../../.zshrc` passes. (Group 2's first review.)
- The body of an unquoted heredoc (`<<EOF` without quotes) is checked only for the paths written in it. A `$( )` inside it is not read as a command, so `cat > x <<EOF` with a line `$(cat ~/.zshrc)` passes. (Found while testing.)
- zsh's words `noglob`, `nocorrect` and `-` run the next command inside the shell, so `noglob cd /` really moves the shell, but the guard does not follow that `cd`. So `noglob cd / && cat Users/mtbanta/.zshrc` passes and reads the home folder's `.zshrc` (measured on 2026-12-07 in zsh with a stand-in file). (Round 2 check.)
- zsh's `$=HOME`, `$~HOME` and `$^HOME` are the home folder, but the guard reads them as plain text, so `cat $=HOME/.zshrc` passes (measured on 2026-12-07 in zsh with a stand-in folder). This one was already listed in the live guard's known limits. (Round 2 check.)

## 2. Check that the live guard is the version this change was made from

Open the Terminal app, then type each line and press Return:

```
cd ~/Projects/sib-tech
```

```
git status
```

It should say `On branch main` and `nothing to commit, working tree clean`. CC merges this reviewed folder into main before giving you these steps. Check that the folder is there:

```
ls builds/guard-change-2026-12-06
```

It should list the four files above. Now check the live guard:

```
shasum -a 256 .claude/hooks/folder-guard.mjs
```

Expected: `865517ad513b139dc82de31b91e2230ef897a9e6793fd271637d35561fc17a80`. If it shows anything else, stop: the live guard has changed since this was prepared, so tell CC.

Then check the proposed copy is the reviewed one:

```
shasum -a 256 builds/guard-change-2026-12-06/folder-guard.mjs
```

Expected: `e319d7a29be5db0416ba5049614119e757e13ee3fc40a1e86005609ae158cb46`. If it differs, stop and tell CC.

## 3. Make a backup of the live guard

This copies the guard you have now to a file in your home folder, outside the project, where no tool call can change it:

```
cp .claude/hooks/folder-guard.mjs ~/folder-guard-backup-2026-12-07.mjs
```

Check the backup:

```
shasum -a 256 ~/folder-guard-backup-2026-12-07.mjs
```

Expected: `865517ad513b139dc82de31b91e2230ef897a9e6793fd271637d35561fc17a80` (the same as the live guard in step 2). If it differs, stop and tell CC.

## 4. Copy the new guard in

```
cp builds/guard-change-2026-12-06/folder-guard.mjs .claude/hooks/folder-guard.mjs
```

Check it:

```
shasum -a 256 .claude/hooks/folder-guard.mjs
```

Expected: `e319d7a29be5db0416ba5049614119e757e13ee3fc40a1e86005609ae158cb46`. It takes effect at the next tool call. No restart is needed, because Claude Code runs the guard file afresh for every call and the settings file does not change.

## 5. Run the tests

Each test prints a list of names, then a few summary lines near the end. Look at the lines that start with `ℹ tests`, `ℹ pass` and `ℹ fail`.

The proposed test against the proposed copy:

```
node --test builds/guard-change-2026-12-06/folder-guard-proposed.test.ts
```

It should end with `tests 66`, `pass 66`, `fail 0`.

The same test against the guard that is now live:

```
FOLDER_GUARD=live node --test builds/guard-change-2026-12-06/folder-guard-proposed.test.ts
```

It should also end with `tests 66`, `pass 66`, `fail 0`. (Before step 4, this run gives 51 passes and 15 failures: the 15 failing groups are exactly the new allowances and the stricter refusals.)

The project's own guard test, now testing the new live guard:

```
node --test stacks/cyrus/test/folder-guard.test.ts
```

It should end with `tests 33`, `pass 33`, `fail 0`. No old case changes its result: every one of them is also inside the proposed test and passes there.

If any test fails, undo with step 7 and tell CC.

## 6. Commit and push it yourself

```
git add .claude/hooks/folder-guard.mjs
```

```
git commit -m "Guard: piece D, the false refusals (copied in by Michael)"
```

The secret scan runs on the commit. If it refuses, stop and tell CC.

```
git push origin main
```

The push output must include the line `SECRET SCAN (push): clean`. If that line is missing, or the push is refused, stop and tell CC.

You may keep the backup from step 3 until CC has moved the new cases into the project's own test (see the last section). After that you can delete it with:

```
rm ~/folder-guard-backup-2026-12-07.mjs
```

## 7. How to undo it

**Before you commit** (step 6 not done), put the old guard back from the backup:

```
cp ~/folder-guard-backup-2026-12-07.mjs .claude/hooks/folder-guard.mjs
```

**After you have committed and pushed**, put the old guard back the same way (or, if the backup is gone, with `git checkout 7182b5b -- .claude/hooks/folder-guard.mjs`, which takes the old guard from a commit already on main), then commit and push as in step 6, with this message:

```
git add .claude/hooks/folder-guard.mjs
```

```
git commit -m "Guard: undo piece D"
```

```
git push origin main
```

Either way, check it:

```
shasum -a 256 .claude/hooks/folder-guard.mjs
```

It should show the old value, `865517ad513b139dc82de31b91e2230ef897a9e6793fd271637d35561fc17a80`. Then `git status` should say `nothing to commit, working tree clean`.

## 8. What changes for Claude after you apply it

Nothing to do on your side. Builders and reviewers can then read the release number through the time-limit script, list the hooks folder, and write log entries that quote a path with the cat heredoc form. Commands that hold a variable next to a path are still refused, as today.

## 9. Optional, separate step: the harness's own scratch folder

Not included in the copy above, and not built.

- **The issue:** Claude Code offers each session a scratch folder of the form `/private/tmp/claude-501/s/<number>/scratchpad`. The guard refuses it (rule d), because it accepts only this project's temporary folder, `/private/tmp/claude-501/-Users-mtbanta-Projects-sib-tech/<name>/scratchpad`. That project folder works today, and every builder and reviewer already uses it.
- **The option:** let the guard also accept `/private/tmp/claude-501/s/*/scratchpad`.
- **The trade-off:** the guard cannot tell which `<number>` belongs to this session, or whether it belongs to this project at all. Allowing the pattern would also open the scratch folders of other Claude Code sessions on this Mac, including those of other projects. Today's arrangement keeps every session inside this project's own temporary folder.
- **Recommendation:** leave it as it is. If you want it, CC prepares it as its own change with its own test and group 2 review.

## What CC does after you apply it

CC moves the new cases from `folder-guard-proposed.test.ts` into the project's own test, `stacks/cyrus/test/folder-guard.test.ts`, in one commit reviewed by group 2. From then on the project's suite tests the new guard on every run. CC also updates the guard's line in the C2 log and PROJECT_STATE.md.
