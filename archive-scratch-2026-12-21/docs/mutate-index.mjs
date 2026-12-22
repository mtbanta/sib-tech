// Damage the index or the decisions file, expect the check to fail for that reason (the regular expression), put the file back.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
const B = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/";
const D = "/private/tmp/claude-501/s/586247586514/scratchpad/docs/";
const CHECK = B + "session-tools/check-decisions-in-force.mjs", TOOL = B + "session-tools/decisions-index.mjs";
const node = (...a) => spawnSync("node", a, { encoding: "utf8", maxBuffer: 1 << 26 });
const I = "c2-decisions-index.md", F = "c2-decisions-in-force.md";
const row = (s, n) => s.split("\n").find((l) => l.startsWith(`- ${n} | `));
const cell = (s, n, k, v) => { const r = row(s, n), p = r.split(" | "); if (k === 4) p.splice(4, 99, v); else p[k] = v; return s.replace(r, () => p.join(" | ")); };
const cases = [
  ["entry missing from the index", I, (s) => s.replace(row(s, 57) + "\n", ""), /entry 57 .*has no line/],
  ["last entry missing", I, (s) => s.replace(row(s, 224) + "\n", ""), /entry 224 .*has no line/],
  ["extra line (retired 188)", I, (s) => s.replace(row(s, 189), (r) => r.replace("- 189 ", "- 188 ") + "\n" + r), /entry 188 is in the index but not in force/],
  ["a line twice", I, (s) => s.replace(row(s, 40), (r) => r + "\n" + r), /entry 40 is in the index twice/],
  ["two lines swapped", I, (s) => { const a = row(s, 100), b = row(s, 101); return s.replace(a + "\n" + b, () => b + "\n" + a); }, /entry 100 is out of order/],
  ["a wrong date", I, (s) => cell(s, 60, 1, "2026-11-19"), /entry 60: the index says/],
  ["no area", I, (s) => cell(s, 60, 2, ""), /entry 60 has no area/],
  ["an unknown area", I, (s) => cell(s, 60, 2, "money code, tests"), /unknown area "tests"/],
  ["all five beside another area", I, (s) => cell(s, 60, 2, "all five, reviews"), /unknown area "all five"/],
  ["an empty summary", I, (s) => cell(s, 60, 4, ""), /entry 60 has an empty summary/],
  ["a wrong hash", I, (s) => cell(s, 60, 3, "00000000"), /entry 60: its text changed/],
  ["part replaced not said", I, (s) => s.replace(row(s, 36), (r) => r.replace(/part replaced/i, "")), /entry 36: its note says/],
  ["a line that does not parse", I, (s) => s.replace(row(s, 60), "- 60, money code"), /does not parse/],
  ["the list heading gone", I, (s) => s.replace("## Entries in force\n", ""), /has no line "## Entries in force"/],
  ["a word changed in an entry's note", F, (s) => s.replace("Keep it (the missing-exit check stands aside", "Keep it (the missing-exit check steps aside"), /entry 20: its text changed/],
  ["a new Superseded in part line for a whole entry", F, (s) => s.replace("\n- Entry 3, ", "\n- Entry 60, 2026-11-18, archive 1: \"X\" | replaced in part by entry 224: x\n- Entry 3, "), /entry 60: its text changed/],
  ["a second Superseded in part line for an entry", F, (s) => s.replace("\n- Entry 3, ", "\n- Entry 3, 2026-11-03, archive 1: \"X\" | replaced in part by entry 224: x\n- Entry 3, "), /entry 3: its text changed/],
  ["a Superseded in part line reworded", F, (s) => s.replace("(refused sales now back off from 5 s", "(refused sales now back off from 6 s"), /entry 3: its text changed/],
  ["an entry added to the file only", F, (s) => s.replace("\n## Superseded\n", "\n### 225. 2026-12-21, live log: \"X\"\n\nBuilder's note (not Michael's words): x.\n\n## Superseded\n"), /entry 225 .*has no line/],
  ["an entry taken out of the file only", F, (s) => s.replace(/### 21\. [\s\S]*?(?=### 22\. )/, ""), /entry 21 is in the index but not in force/],
  ["an old check still works: a copied word changed", F, (s) => s.replace("The loss stop checks every 5 seconds, not 10.", "The loss stop checks every 6 seconds, not 10."), /check 2: entry 3/],
];
let bad = 0;
const say = (ok, name, extra = "") => { console.log(ok ? "caught" : "MISSED", name, extra); if (!ok) bad++; };
for (const [name, f, change, want] of cases) {
  const was = readFileSync(B + f, "utf8"), next = change(was);
  if (next === was) { say(false, name, "NO CHANGE MADE"); continue; }
  writeFileSync(B + f, next);
  const r = node(CHECK);
  writeFileSync(B + f, was);
  say(r.status === 1 && want.test(r.stdout) && /RESULT: FAIL/.test(r.stdout), name);
}
renameSync(B + I, D + "index-away.md");
const gone = node(CHECK);
renameSync(D + "index-away.md", B + I);
say(gone.status === 1 && /index cannot be read/.test(gone.stdout), "the index file missing");
console.log("-- other behavior (caught = as expected)");
const idx = readFileSync(B + I, "utf8");
writeFileSync(B + I, idx.replace(row(idx, 57) + "\n", ""));
const ref = node(TOOL, "--area", "money code"), need = node(TOOL, "--need");
writeFileSync(B + I, idx);
say(ref.status === 2 && /differ/.test(ref.stderr), "the helper refuses an area while they differ");
say(/^- 57 \| 2026-11-18 \| AREAS/.test(need.stdout) && /1 of 222/.test(need.stdout), "--need prints just the entry without a line");
writeFileSync(D + "draft.md", readFileSync(B + F, "utf8").replace("Keep it (the missing-exit check stands aside", "Keep it (the missing-exit check steps aside"));
const d1 = node(CHECK, "--file", D + "draft.md"), d2 = node(CHECK, "--file", D + "draft.md", "--index", B + I), d3 = node(CHECK, "--file", B + F, "--index", B + I);
say(d1.status === 0 && /check 11 NOT RUN/.test(d1.stdout), "a draft alone passes and says check 11 did not run");
say(d2.status === 1 && /entry 20: its text changed/.test(d2.stdout), "a draft against the index");
say(d3.status === 0, "file and index given by path");
const { splitEntries } = await import(B + "session-tools/decisions-index-common.mjs");
const texts = new Map(splitEntries(readFileSync(B + F, "utf8")).map((e) => [e.n, [e.text, ...e.partLines].join("\n\n")]));
for (const area of ["money code", "messaging", "reviews", "deploys", "accounts"]) {
  const [, count, , parts] = /: (\d+) of (\d+) entries, (\d+) parts/.exec(node(TOOL, "--area", area).stdout).map(Number);
  let all = "", most = 0;
  for (let p = 1; p <= parts; p++) { const o = node(TOOL, "--area", area, "--part", String(p)).stdout; most = Math.max(most, Buffer.byteLength(o)); all += o; }
  const lines = idx.split("\n").filter((l) => /^- \d+ \|/.test(l)).map((l) => l.split(" | "));
  const want = lines.filter((p) => p[2] === "all five" || p[2].split(", ").includes(area)).map((p) => Number(p[0].slice(2)));
  say(want.length === count && want.every((n) => all.split(texts.get(n)).length === 2), `area ${area}: ${count} entries whole`, `${parts} parts, largest ${most} bytes`);
}
const all5 = idx.split("\n").filter((l) => /^- \d+ \|/.test(l) && l.split(" | ")[2] === "all five").map((l) => /\d+/.exec(l)[0]);
console.log(`all five: ${all5.length}: ${all5.join(", ")}`);
console.log(bad ? `${bad} MISSED` : "all as expected", "| check after restoring:", node(CHECK).status === 0 ? "passes" : "FAILS", "| dashes in the index:", (idx.match(/[\u2013\u2014]/g) ?? []).length);
