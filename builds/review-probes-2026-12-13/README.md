# Archived, never reviewed, never merge

The round 3 reviewers' probes of Sunday 2026-12-13, kept so a reboot cannot lose them (Michael's disk hygiene rule of 2026-12-03). Not part of any piece; piece 4's probe A2 fails on the current code by design (it shows the round 3 finding). See builds/build-c2-log.md, the piece 3 and piece 4 round 3 entries.

- zz-rev-p4-r3-probes.test.ts, zz-rev-p4-r3-probe-a2.test.ts: piece 4 group 1 round 3 (probes C, A, A2).
- probe-r3-inplace.test.ts, probe-r3-none-restart.test.ts: piece 3 group 1 round 3 (probes I and N).
- zz-g2r3-probe.test.ts.txt: piece 3 group 2 round 3, its probe's description and outputs.

## builder-breaks/

The builder's deliberate-break scripts for pieces 1 to 5 and the full-suite runner (`suite.mjs`), as run on 2026-12-13. Each script holds absolute paths to that session's scratch worktrees (`wt-p1` to `wt-p5`); a later session points `R` at its own copy. Each break is applied alone, the piece's test files are run, and the file is restored.
