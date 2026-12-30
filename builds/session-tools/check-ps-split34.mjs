// Proof of split 34 of PROJECT_STATE.md (Michael's archiving rule of 2026-12-03: "prove with a script that the archive's body plus the live
// file's body equal the old file byte for byte"). Written apart from the script that made the split; it shares no code with it.
// Usage: node builds/session-tools/check-ps-split34.mjs <base commit> [<commit holding the split>]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const REPO = new URL("../..", import.meta.url).pathname.replace(/\/$/, "");
const [base, at] = process.argv.slice(2);
if (!base) throw new Error("usage: check-ps-split34.mjs <base commit> [<commit holding the split>]");
const show = (rev, file) => execFileSync("git", ["-C", REPO, "show", `${rev}:${file}`], { encoding: "utf8", maxBuffer: 64 << 20 });
const read = (file) => (at ? show(at, file) : readFileSync(`${REPO}/${file}`, "utf8"));
const old = show(base, "PROJECT_STATE.md");
const archive = read("PROJECT_STATE-archive-34.md");
const live = read("PROJECT_STATE.md");
const fails = [];
const ok = (c, w) => { if (!c) fails.push(w); else console.log("ok  " + w); };

const MARK = "\n## Block, byte for byte\n\n";
const k = archive.indexOf(MARK);
ok(k > 0 && archive.split(MARK).length === 2, "archive: one block section");
const block = archive.slice(k + MARK.length);
ok(block.startsWith("**Resume note, 2026-12-30 (Wednesday, about 3:12 PM CT") && block.includes("\n**Resume note, 2026-12-29 (Tuesday, 6:53 PM CT") && block.split("**Resume note,").length === 3, "archive: the block is Wednesday's 3:12 PM and Tuesday's 6:53 PM resume notes, and only they");
ok(old.split(block).length === 2, `archive: the block (${Buffer.byteLength(block)} bytes) is found once in PROJECT_STATE.md at ${base}`);
const POINTER = /^The resume notes of 2026-12-30 \(Wednesday, 3:12 PM CT\) and 2026-12-29 \(Tuesday, 6:53 PM CT\) are in `PROJECT_STATE-archive-34\.md`[^\n]*\n\n/m;
const m = live.match(POINTER);
ok(Boolean(m), "live file: the pointer line, then a blank line");
const rebuilt = m ? live.replace(m[0], block) : "";
ok(rebuilt === old, "live file with the pointer replaced by the archive's block equals the old file byte for byte");
const idx = archive.slice(0, k).split("\n").filter((l) => l.startsWith("- ")).length;
ok(idx === block.split("\n").filter((l) => l.trim() !== "").length, `archive: the index has one line per non-blank line of the block (${idx})`);
console.log(fails.length ? "FAIL:\n- " + fails.join("\n- ") : "ALL CHECKS PASSED");
process.exitCode = fails.length ? 1 : 0;
