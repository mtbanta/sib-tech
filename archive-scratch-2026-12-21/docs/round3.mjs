import { readFileSync, writeFileSync } from "node:fs";
const W = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/";
const edit = (f, pairs) => {
  let s = readFileSync(W + f, "utf8");
  for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error(`${f}: not once: ${a.slice(0, 80)}`); s = s.replace(a, () => b); }
  writeFileSync(W + f, s);
};
edit("session-tools/docs-trim.mjs", [
  ["(partly replaced by entries 204 and 205), and the paging work is carried in the live C2 log (\\\"Paging part 2\\\") and Michael's item 3 of 2026-12-21, night; the rest are pointers.",
    "(partly replaced by entry 204), and the paging work was shelved to the backlog on 2026-12-21 (entry 219; the backlog paragraph in Open Issues, which stays); the rest are pointers."],
  ["positions at most 75 dollars. The note is in", "positions at most 75 dollars (that cap now holds only while a load window is on; see CLAUDE.md, \\\"Hard stop added\\\"). The note is in"],
]);
edit("session-tools/check-docs-trim.mjs", [
  ["//        node builds/session-tools/check-docs-trim.mjs <commit>   the files as committed there (use this once the live files have moved on)\n// The old files are read at the base commit the manifest names.",
    "//        node builds/session-tools/check-docs-trim.mjs <commit>   the files as committed there (use this once the live files have moved on:\n//                                                                 name the commit that merged the trim into main)\n// The old files are read at the base commit in builds/docs-trim-manifest.json (\"base\"): the main commit the trim was made from. If main's\n// CLAUDE.md or PROJECT_STATE.md changes before the merge, run docs-trim.mjs <that main commit> again first, or this proof does not cover it."],
]);
const size = readFileSync(W + "session-tools/startup-size.mjs", "utf8");
const cut = size.indexOf("const all = now(");
if (cut < 0) throw new Error("startup-size");
writeFileSync(W + "session-tools/startup-size.mjs", size.slice(0, cut)
  .replace("let saved = 0;", "let saved = 0, was = 0;").replace("  saved += a.tokens - b.tokens;", "  saved += a.tokens - b.tokens; was += a.tokens;")
  .replace("console.log(`saved by the trim: about ${saved} tokens a session`);", "console.log(`total: about ${was} tokens before, ${was - saved} after; saved by the trim: about ${saved} a session`);"));
edit("c2-proposal-startup-decisions-2026-12-21.md", [
  [/\*\*If he refuses:\*\*[^\n]*/.exec(readFileSync(W + "c2-proposal-startup-decisions-2026-12-21.md", "utf8"))[0],
    "**Where the parts are:** the index (`builds/c2-decisions-index.md`), its script (`builds/session-tools/decisions-index.mjs`) and the lines of `builds/session-tools/startup-size.mjs` that measure the index are not on `main`. They are on the branch `docs-trim-2026-12-21` at `f8e1285`, and come in only with his yes; the index is then made again from the decisions file of that day. His approval of the documents trim (2026-12-21, about 9:21 PM CT; entry 220) does not cover this proposal."],
  ["`node builds/session-tools/startup-size.mjs <commit>` prints the figures.", "The figures are those of `f8e1285`, printed there by `node builds/session-tools/startup-size.mjs 6e4defe`; the decisions file has grown a little since."],
]);
