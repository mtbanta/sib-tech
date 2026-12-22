// The documents trim (Michael's item 1 of 2026-12-21, night): moves whole passages of history out of CLAUDE.md and PROJECT_STATE.md,
// byte for byte, and writes a manifest of every move with its reason. Nothing is rewritten; only labelled pointer lines are added.
// It reads both files as committed at <base>, so it can be run again on a later main (run it in a checkout of that main).
// Usage: node builds/session-tools/docs-trim.mjs <base commit>     Proof: node builds/session-tools/check-docs-trim.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const REPO = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const given = process.argv[2];
if (!given) throw new Error("usage: docs-trim.mjs <base commit>");
const git = (...a) => execFileSync("git", ["-C", REPO, ...a], { encoding: "utf8", maxBuffer: 64 << 20 });
const base = git("rev-parse", "--short", given).trim();
const old = { "CLAUDE.md": git("show", `${base}:CLAUDE.md`), "PROJECT_STATE.md": git("show", `${base}:PROJECT_STATE.md`) };
const LOG_INDEX = "builds/build-c2-log-index.md";
const PS_ARCHIVE = "PROJECT_STATE-archive-trim-1.md";
const PS = "PROJECT_STATE.md";

const find = (file, needle, from = 0) => {
  const s = old[file];
  const at = s.indexOf(needle, from);
  if (at < 0) throw new Error(`${file}: not found: ${needle.slice(0, 90)}`);
  if (from === 0 && s.indexOf(needle, at + 1) >= 0) throw new Error(`${file}: found twice: ${needle.slice(0, 90)}`);
  return at;
};
const moves = [];
const move = (id, file, to, start, end, title, reason, pointer = "") => {
  if (!(end > start)) throw new Error(`${id}: empty passage`);
  moves.push({ id, file, to, start, end, title, reason, pointer });
};
// One whole line (with its line break), found by its start.
const line = (id, starts, title, reason, pointer = "") => {
  const at = find(PS, "\n" + starts) + 1;
  move(id, PS, PS_ARCHIVE, at, old[PS].indexOf("\n", at) + 1, title, reason, pointer);
};
// From the start of one line up to the start of another.
const range = (id, starts, before, title, reason, pointer = "") =>
  move(id, PS, PS_ARCHIVE, find(PS, "\n" + starts) + 1, find(PS, "\n" + before) + 1, title, reason, pointer);

// CLAUDE.md: the list of the log's archives, inside the "Build C2" paragraph.
{
  const a = find("CLAUDE.md", " and its archives `builds/build-c2-log-archive-") + " and its archives ".length;
  const endText = "(from 2026-11-02 up to the trailing-stop request; split 2026-12-01)";
  const b = find("CLAUDE.md", endText) + endText.length;
  move("C1", "CLAUDE.md", LOG_INDEX, a, b, "The archives of the C2 log and what each holds",
    "A file index, not a rule: which numbered archive holds which stretch of the log, and when it was split. The rule on archiving and the sentence that says what \"The C2 log\" means stay in CLAUDE.md.",
    "(builder's pointer: each archive, `builds/build-c2-log-archive-<n>.md`, and what it holds is listed in `builds/build-c2-log-index.md`; at each split the new archive's entry is added there; in this paragraph only the split named above and the count of files below change)");
}
// CLAUDE.md: the start-up reading; an added line only, nothing moved.
const adds = [{
  file: "CLAUDE.md",
  before: "## Project context",
  text: "(Builder's pointer, not Michael's words.) The start-up reading is the current parts only: this file; PROJECT_STATE.md; the live C2 log's last handoff (`builds/build-c2-log.md`); `builds/c2-decisions-in-force.md`. The archives (`PROJECT_STATE-archive-*.md`, `builds/build-c2-log-archive-*.md`, `builds/claude-md-archive-1.md`) and `builds/build-c2-log-index.md` are opened only when something needs them.\n\n",
}, {
  file: PS,
  before: "Raised by run 1 on 2026-10-08. Each is quoted and sourced in the run 1 deliverable. None is resolved.",
  text: "(Builder's pointer, not Michael's words.) Still not confirmed by a test order (note of 2026-11-03): whether Alpaca accepts fractional shares with our entry order (a bracket order); its documentation and forum suggest it does not. One paper test, with Michael's approval, would settle it. Until then, whole shares only; for load days Michael chose option A on 2026-11-03: a live list of 30 symbols priced well under 75 dollars, positions at most 75 dollars (that cap now holds only while a load window is on; see CLAUDE.md, \"Hard stop added\"). The note is in `PROJECT_STATE-archive-trim-1.md`, passage P28; the sources are in `builds/build-c2-log-archive-1.md`, \"Load day: whole shares\".\n\n",
}];
for (const x of adds) x.at = find(x.file, `\n${x.before}\n`) + 1;

// PROJECT_STATE.md
range("P1", "The earlier resume notes of 2026-12-14 (Monday, 1:44 AM", "## Current Stage\n", "Pointer lines to archives 6 to 16 (above Current Stage)",
  "Pointers only: each says where an older resume note is and that nothing in it is still open that later entries do not carry.");
{
  const s = old[PS];
  const from = find(PS, "\n## Current Stage\n");
  const m = /\nThe resume notes? of /.exec(s.slice(from));
  if (!m) throw new Error("P2: no pointer line");
  move("P2", PS, PS_ARCHIVE, from + m.index + 1, find(PS, "\n## Completed\n") + 1, "Pointer lines to archives 1 to 27 (under Current Stage)",
    "Pointers only: each says where an older resume note or stage entry is. The open items that splits 1 to 3 found in them are in Open Issues, which stays; later pointers (all but split 19's, which says nothing on it) say no item is open that is not carried.",
    "(Builder's pointer.) Older resume notes and stage entries are in `PROJECT_STATE-archive-<n>.md`; which archive holds which is listed in `PROJECT_STATE-archive-trim-1.md`, passages P1 and P2.\n\n\n");
}
move("P3", PS, PS_ARCHIVE, find(PS, "\n## Completed\n") + "\n## Completed\n\n".length, find(PS, "\n## Open Issues\n") + 1, "The Completed list",
  "History: work finished between 2026-10-08 and 2026-11-21, nearly every entry naming its own record (the two git set-up entries of October name none).",
  "(Builder's pointer.) The list of completed work (2026-10-08 to 2026-11-21) is in `PROJECT_STATE-archive-trim-1.md`, passage P3; later work is in the C2 log.\n\n");
line("P4", "- **Two items left out of the run 1 commit on purpose.**", "Open Issues, run 1: two items left out of the commit",
  "Resolved: \"the two items left out of the run 1 commit are now in `.gitignore`\" (passage P6).",
  "- (Builder's pointer.) Issues recorded as resolved are in `PROJECT_STATE-archive-trim-1.md`, passages P4 to P11.\n");
line("P5", "- **The HTML was filled in partly by script.**", "Open Issues, run 1: the HTML filled in by script", "Resolved: the owner approved it (passage P6; also the Decisions table, 2026-10-09).");
line("P6", "- **Resolved from run 1:**", "Open Issues, run 2: resolved from run 1", "A record that two issues are resolved.");
line("P7", "- **Perpetual contracts for a U.S. resident.**", "Open Issues, run 2: perpetual contracts",
  "Out of scope by the owner's ruling (the line \"Resolved from run 2\" and the Decisions table, 2026-10-13, both of which stay).");
line("P8", "- **Supabase \"nano\".**", "Open Issues, run 3: Supabase nano", "Marked resolved 2026-10-28 in its own text; the rule is in CLAUDE.md.");
line("P9", "- **Playwright did not connect**", "Open Issues, run 3: Playwright", "Marked resolved 2026-10-28 in its own text.");
line("P10", "- **Does Discord keep free server history forever?**", "Open Issues, run 4: Discord's free history", "Resolved in run 5 (passage P11).");
{
  const a = find(PS, "\n- **Run 3's Sources tab scrolls sideways on a phone**") + 1;
  move("P11a", PS, PS_ARCHIVE, a, old[PS].indexOf("\n", a) + 1, "Open Issues, run 4: the Sources tab on a phone", "Resolved in run 5: the tab now wraps at phone width (passage P11).");
}
line("P11", "- **Resolved from run 4:**", "Open Issues, run 5: resolved from run 4", "A record that issues of run 4 are resolved.");
line("P12", "| 2026-10-07 | Stack deliberately left unscoped", "Decisions: stack left unscoped (2026-10-07)", "Superseded by the decision of 2026-10-29 to build two stacks, which stays.",
  "");
line("P13", "| 2026-10-08 | Run 1 is stack scoping only", "Decisions: run 1's scope", "Spent: about run 1 only, which is finished.");
line("P14", "| 2026-10-09 | Run 2 changes one lever", "Decisions: run 2's lever", "Spent: about run 2 only, which is finished.");
line("P15", "| 2026-10-13 | Run 3 changes two levers", "Decisions: run 3's levers", "Spent: about run 3 only, which is finished.");
line("P16", "| 2026-10-29 | Piece 0 recommendation:", "Decisions: piece 0's recommendation (accounts per stack)", "A recommendation, reversed by the owner's rulings of 2026-10-30 (one Discord account, one Alpaca login), which stay.");
line("P17", "| 2026-10-28 | Section 12, item 6 lowers ease of running", "Decisions: run 3's scoring of item 6", "Spent: a scoring ruling for the finished run 3; the stack is chosen.");
move("P18", PS, PS_ARCHIVE, find(PS, "\n## Runs\n") + "\n## Runs\n\n".length, find(PS, "\n## Next Steps\n") + 1, "The Runs table",
  "History: the five finished research runs of October 2026 and what each found.",
  "(Builder's pointer.) The index of the research runs (runs 1 to 5, 2026-10-08 to 2026-10-28) is in `PROJECT_STATE-archive-trim-1.md`, passage P18; the runs themselves are in `runs/`.\n\n");
range("P19", "**As of 2026-12-15 (4:20 PM CT, stop before a restart):**", "**As of 2026-12-04 (3:55 PM CT, weekend handoff):**", "Next Steps of 2026-12-15, and pointer lines to archives 17 to 19",
  "Superseded: v80 has replaced v73; the five decisions it names are entry 202 of the decisions file (partly replaced by entry 204), and the paging work was shelved to the backlog on 2026-12-21 (entry 219; the backlog paragraph in Open Issues, which stays); the rest are pointers.",
  "(Builder's pointer.) The next steps are in the resume note above and the C2 log's last handoff. Below are only older lines that hold something not recorded as done; the rest are in `PROJECT_STATE-archive-trim-1.md`, passages P19 and P21 to P28.\n\n");
line("P21", "- C: **live in v35", "Next Steps: the 2:30 close-out of 2026-11-23", "Spent: it was for Monday 2026-11-23 only; the close-out time was then settled at 2:45 PM (decisions file, entry 71 item 3).");
line("P22", "- The OCO replacement protection for remainders", "Next Steps: the OCO proposal", "Answered: it became the exit pair, approved 2026-11-21 (decisions file, entries 61 and 67).");
line("P23", "As of 2026-11-06 (11:45 PM Central): v11 runs.", "Next Steps: v11 runs", "Superseded: v11 is long replaced.");
range("P24", "000000. **Monday 2026-11-09 and after:**", "**Proposals for later (Michael, 2026-11-04 evening).", "Next Steps of 2026-11-09, and a pointer line to archive 3",
  "The review is done. Of the proposals it names, the lighter polling and the loss stop retry's per-check cap of 15 are kept as open backlog in entry 14 of the decisions file, and raising its budget above 60 a minute was superseded (\"Free to 75\", the same entry's note). The rest is a pointer.");
range("P25", "- **Live order updates on normal days.**", "- **No emergency NOT FLAT after 3:00", "Next Steps: the two proposals built in v10", "Done: the line above them says \"The first two were built in the speed release (v10)\".");
range("P26", "The Next Steps paragraph marked \"Done, superseded by item 0 above\"", "**For after Wednesday 2026-11-04's session, not before", "A pointer line to archive 3", "A pointer only: the paragraph it names is marked done and is already in archive 3.");
line("P27", "1. **Faster order check.**", "Next Steps of 2026-11-03, item 1: a faster order check", "Done: live order updates first, with the order sync every 10 seconds (speed release, v10; decisions file, entry 10 item 1 and entry 31 item 2).");
{
  const a = find(PS, "\n3. **Wording, from Michael's 10:31 AM note.**") + 1;
  move("P28", PS, PS_ARCHIVE, a, old[PS].length, "Next Steps of 2026-11-03, items 3 and 4 (wording; a load day), and a pointer line to archive 2",
    "Done: the wording went into the speed release (decisions file, entry 10 item 6), and the load day was approved (entry 6) and built. What it still carries, the unconfirmed fact about fractional shares and Michael's option A, is in a line added to Open Issues. Item 2 of the same list is still open and stays live.");
}

moves.sort((a, b) => (a.file === b.file ? a.start - b.start : a.file < b.file ? -1 : 1));
const live = {};
for (const file of Object.keys(old)) {
  let out = "", at = 0;
  const steps = [...moves.filter((m) => m.file === file), ...adds.filter((x) => x.file === file).map((x) => ({ start: x.at, end: x.at, pointer: x.text }))].sort((a, b) => a.start - b.start);
  for (const m of steps) {
    if (m.start < at) throw new Error(`overlap at ${m.id ?? "an added line"}`);
    out += old[file].slice(at, m.start) + m.pointer;
    at = m.end;
  }
  live[file] = out + old[file].slice(at);
  writeFileSync(`${REPO}/${file}`, live[file]);
}

const passage = (m) => {
  const text = old[m.file].slice(m.start, m.end);
  return `## ${m.id}. ${m.title}\n\nWhy it moved (the builder's words): ${m.reason}\n\n<!-- passage ${m.id} begins -->\n${text}${text.endsWith("\n") ? "" : "\n"}<!-- passage ${m.id} ends -->\n`;
};
const of = (to) => moves.filter((m) => m.to === to);
writeFileSync(`${REPO}/${LOG_INDEX}`, `# Index of the C2 log's archives

What each \`builds/build-c2-log-archive-<n>.md\` holds. Moved out of CLAUDE.md on 2026-12-21 (Michael's item 1 of 2026-12-21, night), byte for byte as in CLAUDE.md at \`${base}\`. At each split, the new archive's line is added in the section "Archives added since", newest first; the passage below is not edited.

## Archives added since

(none yet)

${of(LOG_INDEX).map(passage).join("\n")}`);
writeFileSync(`${REPO}/${PS_ARCHIVE}`, `# PROJECT_STATE archive, trim 1 (moved out of PROJECT_STATE.md on 2026-12-21 by Michael's item 1 of 2026-12-21, night)

Word for word from PROJECT_STATE.md as committed at \`${base}\`. These passages are history: finished, resolved, superseded, or pointers to older archives. Michael's decisions in them still stand unless a later entry, the C2 log or CLAUDE.md changes them. Proof: \`node builds/session-tools/check-docs-trim.mjs\`.

## Index

${of(PS_ARCHIVE).map((m) => `- ${m.id}. ${m.title}`).join("\n")}

${of(PS_ARCHIVE).map(passage).join("\n")}`);
writeFileSync(`${REPO}/builds/docs-trim-manifest.json`, JSON.stringify({
  base,
  note: "Every passage moved by the documents trim of 2026-12-21, with why it is not in force (the builder's reading), and every line added. Read by builds/session-tools/check-docs-trim.mjs.",
  moved: moves.map((m) => ({
    id: m.id, file: m.file, to: m.to, title: m.title, reason: m.reason,
    bytes: Buffer.byteLength(old[m.file].slice(m.start, m.end)),
    sha256: createHash("sha256").update(old[m.file].slice(m.start, m.end)).digest("hex"),
    begins: old[m.file].slice(m.start, m.start + 100), pointer: m.pointer,
  })),
  added: adds.map((x) => ({ file: x.file, before: x.before, text: x.text })),
}, null, 2) + "\n");
console.log(`${moves.length} passages moved from ${base}`);
