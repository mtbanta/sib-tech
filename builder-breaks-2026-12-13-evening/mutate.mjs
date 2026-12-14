// Deliberate-break checks: each break replaces one exact text in one file, runs the given test files, records caught or survived, restores.
// Usage: node mutate.mjs <breaks.json>   (a list of { name, file, from, to, tests: [paths] })
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const breaks = JSON.parse(readFileSync(process.argv[2], 'utf8'));
let caught = 0;
for (const b of breaks) {
  const orig = readFileSync(b.file, 'utf8');
  const n = orig.split(b.from).length - 1;
  if (n !== 1) { console.log(`${b.name}: SKIPPED (text found ${n} times)`); continue; }
  writeFileSync(b.file, orig.replace(b.from, b.to));
  try {
    const r = spawnSync('node', ['--test', '--test-reporter=dot', ...b.tests], { encoding: 'utf8', timeout: 240_000, env: { ...process.env } });
    const failed = r.status !== 0;
    if (failed) caught++;
    console.log(`${b.name}: ${failed ? 'caught' : 'SURVIVED'}`);
  } finally {
    writeFileSync(b.file, orig);
  }
}
console.log(`caught ${caught} of ${breaks.length}`);
