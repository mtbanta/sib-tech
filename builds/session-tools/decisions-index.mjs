// Reads the entries behind builds/c2-decisions-index.md (Michael's decision of 2026-12-21, night; entry 221). It writes nothing.
//
//   node builds/session-tools/decisions-index.mjs --area "money code" [--area reviews ...]            the parts and the entries in each
//   node builds/session-tools/decisions-index.mjs --area "money code" [--area reviews ...] --part 1   part 1: those entries, each whole
//   node builds/session-tools/decisions-index.mjs --entry 34,57                                       those entries, each whole
//   node builds/session-tools/decisions-index.mjs --need      each entry with no line, or whose text or list lines changed since its line was written:
//                                                             the start of its line (number, date, areas to choose, hash), then the entry
//
// Every print of an entry ends with its lines in the decisions file's "Superseded in part" list, if it has any.
// An area is one of: money code, messaging, reviews, deploys, accounts. Several areas give each entry once. A part holds whole entries, up
// to 27,000 characters (one longer entry is a part by itself), so a part fits in one command's output: read every part, 1 to the last.
// --area refuses while the index and the decisions file differ, because an entry could then be left out: put the index right first
// (--need), until check-decisions-in-force.mjs passes. How to read an entry is in the decisions file's opening text.
import { readFileSync } from "node:fs";
import path from "node:path";
import { AREAS, compareIndex } from "./decisions-index-common.mjs";

const builds = path.resolve(import.meta.dirname, "..");
const PART = 27000;
const stop = (why) => { console.error(why); process.exit(2); };
const argv = process.argv.slice(2);
const areas = [];
let part = null, wanted = null, need = false;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--area") areas.push(argv[++i] ?? "");
  else if (argv[i] === "--part") part = Number(argv[++i]);
  else if (argv[i] === "--entry") wanted = (argv[++i] ?? "").split(",").map(Number);
  else if (argv[i] === "--need") need = true;
  else stop(`unknown argument "${argv[i]}"; the usage is at the top of this script`);
}
for (const a of areas) if (!AREAS.includes(a)) stop(`unknown area "${a}"; the areas are: ${AREAS.join(", ")}`);
if ((areas.length > 0) + (wanted !== null) + need !== 1) stop("give one of --area, --entry or --need; the usage is at the top of this script");
if (part !== null && areas.length === 0) stop("--part goes with --area");

const { entries, rows, problems } = compareIndex(readFileSync(path.join(builds, "c2-decisions-in-force.md"), "utf8"), readFileSync(path.join(builds, "c2-decisions-index.md"), "utf8"));
// An entry as printed: its whole text, then its lines in the decisions file's "Superseded in part" list.
const whole = (e) => [e.text, ...e.partLines].join("\n\n");
const show = (list) => { for (const e of list) console.log(`${whole(e)}\n`); };

if (need) {
  const list = entries.filter((e) => !rows.some((r) => r.n === e.n && r.hash === e.hash));
  for (const e of list) console.log(`- ${e.n} | ${e.date} | AREAS | ${e.hash} | SUMMARY\n\n${whole(e)}\n`);
  console.log(`${list.length} of ${entries.length} entries need a line`);
} else if (wanted) {
  for (const n of wanted) if (!entries.some((e) => e.n === n)) stop(`no entry ${n} in force`);
  show(entries.filter((e) => wanted.includes(e.n)));
} else {
  if (problems.length) stop(`the index and the decisions file differ (${problems.length}), so an area could miss an entry; first: ${problems[0]}`);
  const inArea = new Set(rows.filter((r) => r.areas.some((a) => areas.includes(a))).map((r) => r.n));
  const parts = [];
  let size = Infinity;
  for (const e of entries.filter((x) => inArea.has(x.n))) {
    if (size + whole(e).length + 2 > PART) { parts.push([]); size = 0; }
    parts.at(-1).push(e);
    size += whole(e).length + 2;
  }
  if (part === null) {
    console.log(`${areas.join(" + ")}: ${inArea.size} of ${entries.length} entries, ${parts.length} parts; read every part with --part 1 to --part ${parts.length}`);
    parts.forEach((p, i) => console.log(`part ${i + 1}: ${p.map((e) => e.n).join(", ")}`));
  } else {
    if (!Number.isInteger(part) || part < 1 || part > parts.length) stop(`there is no part ${part}; the parts are 1 to ${parts.length}`);
    console.log(`${areas.join(" + ")}, part ${part} of ${parts.length} (entries ${parts[part - 1][0].n} to ${parts[part - 1].at(-1).n})\n`);
    show(parts[part - 1]);
    console.log(part < parts.length ? `end of part ${part} of ${parts.length}; next: --part ${part + 1}` : `end of the last part (${parts.length})`);
  }
}
