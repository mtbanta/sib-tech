// One-time: the reviewer's round 2 notes. Exact-once replacements, then the index lines and hashes of the entries changed.
import { readFileSync, writeFileSync } from "node:fs";
import { splitEntries } from "../wt-docs/builds/session-tools/decisions-index-common.mjs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/", S = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/";
const DIF = W + "c2-decisions-in-force.md", IDX = W + "c2-decisions-index.md", TOOL = W + "session-tools/decisions-index.mjs", MUT = S + "mutate-index.mjs";
const texts = new Map([DIF, IDX, TOOL, MUT].map((f) => [f, readFileSync(f, "utf8")]));
const blocks = (t) => t.match(/^<!-- copy begins[\s\S]*?^<!-- copy ends -->$/gm).join("\n");
const was = texts.get(DIF), before = blocks(was);
const rep = (f, from, to) => {
  const p = texts.get(f).split(from);
  if (p.length !== 2) throw new Error(`${p.length - 1} times: ${from.slice(0, 80)}`);
  texts.set(f, p.join(to));
};
// Appends to the note line of one entry (the line after its heading's blank line).
const addNote = (n, more) => {
  const ls = texts.get(DIF).split("\n"), i = ls.findIndex((l) => l.startsWith(`### ${n}. `));
  if (i < 0 || !ls[i + 2].startsWith("Builder's note (not Michael's words): ")) throw new Error(`note ${n}`);
  ls[i + 2] += " " + more;
  texts.set(DIF, ls.join("\n"));
};
const BUILT = "built on `paging-worker-2026-12-15` (`bcf6c9d`), never reviewed or merged";
rep(DIF, "was shelved before it was built (entry 219, 2026-12-21 night).", `was ${BUILT}, and is shelved (entry 219, 2026-12-21 night).`);
rep(DIF, "for the close-out retry (CLOSEOUT_RETRY_MOST 49) the builder finds the cause of the extra requests and brings him a size, building nothing.",
  "for the close-out retry the builder finds the cause of the extra requests and brings him a size, building nothing (the question's 49 is not what the code has: CLOSEOUT_RETRY_MOST in midday.ts is 60, the most a retry reserves; it reserves the last try's cost up to that).");
rep(DIF, "Replaced in part (entry 219, 2026-12-21 night): the fewer-reads design and the re-sell's larger reservation (not built).",
  `Replaced in part (entry 219, 2026-12-21 night): the fewer-reads design (option B, ${BUILT}) and the re-sell's larger reservation (not built).`);
rep(DIF, "Replaced in part (entry 219, 2026-12-21 night): instruction 2, paging part 2 as option B, and its reservations (not built).",
  `Replaced in part (entry 219, 2026-12-21 night): instruction 2, paging part 2 as option B (${BUILT}), and its reservations (not built).`);
rep(DIF, `("Shelve paging part 2"): the fewer-reads design and the re-sell's larger reservation (not built)`, `("Shelve paging part 2"): the fewer-reads design (option B, ${BUILT}) and the re-sell's larger reservation (not built)`);
rep(DIF, `("Shelve paging part 2"): instruction 2, paging part 2 as option B, and its reservations (not built)`, `("Shelve paging part 2"): instruction 2, paging part 2 as option B (${BUILT}), and its reservations (not built)`);
rep(DIF, `The rollback order is in force: rollback-v77, then rollback-v74 (replacing entry 206's "Rollback stays rollback-v74").`,
  `The rollback order of that night was rollback-v77, then rollback-v74 (replacing entry 206's "Rollback stays rollback-v74").`);
addNote(206, "Replaced in part (entry 207, 2026-12-16 evening): the rollback target rollback-v74 (the order now is in entry 207's note).");
addNote(207, "Replaced in part (entry 214, 2026-12-21 evening): the rollback order, now rollback-v79 first, then rollback-v78, rollback-v77 and rollback-v74 (the order after rollback-v79 is from CLAUDE.md's state line for v80).");
addNote(208, "Replaced in part (entry 214, 2026-12-21 evening): item 2's Monday start (the 2:30 days are Tuesday 2026-12-22 to Thursday 2026-12-24), and item 1's open decision, made there (Friday's settings stay on; entry 215 takes away their end date).");
addNote(211, "Replaced in part (entry 212, 2026-12-17 about 2:27 PM): the fix as a proposal only, for fixes 1 and 2, which he told the builder to build (fix 3 is held).");
addNote(214, "Replaced in part (entry 215, 2026-12-21 about 8:20 PM): item 1's end date (the after-open settings stay on after Thursday 2026-12-24).");
// Entry 207's own line in the "Superseded in part" list, after entry 206's, in the list's form.
const head = (n) => { const m = new RegExp(`^### ${n}\\. (.*)$`, "m").exec(texts.get(DIF)); return m[1]; };
const [, date207, src207, title207] = /^(.*), (archive \d+): (".*")$/.exec(head(207)), [, , src214, title214] = /^(.*), (archive \d+): (".*")$/.exec(head(214));
const ls = texts.get(DIF).split("\n"), at = ls.findIndex((l) => l.startsWith("- Entry 206, "));
if (at < 0 || ls.some((l) => l.startsWith("- Entry 207, "))) throw new Error("the list");
ls.splice(at + 1, 0, `- Entry 207, ${date207}, ${src207}: ${title207} | replaced in part by ${src214}, entry 214, ${title214} ("A rollback goes to rollback-v79"): the rollback order "rollback-v77, then rollback-v74"`);
texts.set(DIF, ls.join("\n"));
if (blocks(texts.get(DIF)) !== before) throw new Error("a copy block changed");
// The print of an entry carries its "Superseded in part" lines, for every way of printing.
rep(TOOL, "const show = (list) => { for (const e of list) console.log(`${e.text}\\n`); };", `// An entry as printed: its whole text, then its lines in the decisions file's "Superseded in part" list.
const whole = (e) => [e.text, ...e.partLines].join("\\n\\n");
const show = (list) => { for (const e of list) console.log(\`\${whole(e)}\\n\`); };`);
rep(TOOL, `\${[e.text, ...e.partLines].join("\\n\\n")}\\n`, "${whole(e)}\\n");
rep(TOOL, "if (size + e.text.length + 2 > PART)", "if (size + whole(e).length + 2 > PART)");
rep(TOOL, "size += e.text.length + 2;", "size += whole(e).length + 2;");
rep(TOOL, `// An area is one of:`, `// Every print of an entry ends with its lines in the decisions file's "Superseded in part" list, if it has any.
// An area is one of:`);
rep(TOOL, "or whose text changed since", "or whose text or list lines changed since");
rep(MUT, "const texts = new Map(splitEntries(readFileSync(B + F, \"utf8\")).map((e) => [e.n, e.text]));", "const texts = new Map(splitEntries(readFileSync(B + F, \"utf8\")).map((e) => [e.n, [e.text, ...e.partLines].join(\"\\n\\n\")]));");
// The index.
const sum = {
  172: ["The leftover wording notes, held until the after-open list was switched on, are due now: it has been on since 2026-12-18.", "The leftover wording notes are held until the after-open list is switched on. It has been on since 2026-12-18, so the builder infers they are due; no later decision of his on them was found."],
  200: ["neither the fewer-reads design nor any larger reservation is built (entry 219).", "the fewer-reads design (option B) is shelved, built only on `paging-worker-2026-12-15`, never reviewed or merged, and no larger reservation is built (entry 219)."],
  204: ["paging option B and its reservations are not built (entry 219).", "paging option B is shelved, built only on `paging-worker-2026-12-15`, never reviewed or merged, and its reservations are not built (entry 219)."],
  205: ["paging B does not resume and its re-cancel guard is not built (entry 219).", "paging B (built only on its branch, never reviewed or merged) does not resume, and its re-cancel guard is not built (entry 219)."],
  206: ["its rollback target (entry 207, and since then entry 214).", "its rollback target (entry 207, then entry 214: `rollback-v79` first)."],
  207: ["Refined by entries 208, 210, 214 and 215.", "Refined by entries 208, 210, 214 and 215. Part replaced: the rollback order, now `rollback-v79`, `rollback-v78`, `rollback-v77`, `rollback-v74` (entry 214 and CLAUDE.md's v80 line)."],
  208: ["Part replaced.", "Part replaced: its Monday start and its open decision on the settings (entry 214)."],
  211: ["Part replaced.", "Part replaced: fixes 1 and 2 are no longer a proposal only (entry 212)."],
  214: ["Part replaced.", "Part replaced: the after-open settings' end date, now none (entry 215)."],
};
for (const [n, [from, to]] of Object.entries(sum)) {
  const l = texts.get(IDX).split("\n").find((x) => x.startsWith(`- ${n} | `));
  if (l.split(from).length !== 2) throw new Error(`index ${n}`);
  rep(IDX, l, l.replace(from, () => to));
}
const old = new Map(splitEntries(was).map((e) => [e.n, e.hash])), changed = [];
for (const e of splitEntries(texts.get(DIF))) if (old.get(e.n) !== e.hash) { changed.push(e.n); rep(IDX, `| ${old.get(e.n)} |`, `| ${e.hash} |`); }
for (const [f, t] of texts) writeFileSync(f, t);
console.log(`copy blocks unchanged; entries changed: ${changed.join(", ")}`);
