// Copies a code folder for tests or a review WITHOUT any key file (Michael, 2026-12-22, morning; the rule is in CLAUDE.md, "Copies for tests").
//
//   node builds/session-tools/copy-for-tests.mjs <folder to copy> <new folder in the session's scratch folder>
//
// Never copied: any file, folder or link named .env, .env.<anything> or <anything>.env (in any letter case, inside node_modules too), and any link
// that points at one. It looks at names only and opens no such file. The new folder must not exist yet and must be inside a "scratchpad" folder under
// /private/tmp. At the end the copy is walked again; if such a name is found there, the whole copy is deleted and the exit code is 1.
import { constants, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, realpathSync, rmSync } from "node:fs";
import path from "node:path";

const stop = (why) => { console.error(`COPY REFUSED: ${why}`); process.exit(1); };
const isKeyName = (name) => /^\.env($|\.)|\.env$/i.test(name);
const linksToKey = (f) => {
  if (!lstatSync(f).isSymbolicLink()) return false;
  if (isKeyName(path.basename(readlinkSync(f)))) return true;
  try { return isKeyName(path.basename(realpathSync(f))); } catch { return false; } // a link to nothing
};
const skip = (f) => isKeyName(path.basename(f)) || linksToKey(f);

const [from, to, extra] = process.argv.slice(2).map((x) => path.resolve(x));
if (!from || !to || extra) stop("give the folder to copy and the new folder");
if (!existsSync(from) || !lstatSync(from).isDirectory()) stop("the folder to copy is not a folder");
if (existsSync(to)) stop("the new folder is already there");
mkdirSync(path.dirname(to), { recursive: true });
if (!/^\/private\/tmp\/.*\/scratchpad(\/|$)/.test(realpathSync(path.dirname(to)))) stop("the new folder must be inside the session's scratch folder");

let left = 0;
cpSync(from, to, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE, filter: (f) => { if (!skip(f)) return true; left++; return false; } });
let files = 0;
const found = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (skip(f)) found.push(f);
    if (e.isDirectory()) walk(f); else files++;
  }
};
walk(to);
if (found.length) { rmSync(to, { recursive: true, force: true }); stop("a key file name was found in the copy; the copy is deleted"); }
console.log(`copied ${files} files; ${left} key file name(s) left out; none in the copy`);
