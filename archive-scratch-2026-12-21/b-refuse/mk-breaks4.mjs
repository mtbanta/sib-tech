import { readFileSync, writeFileSync } from "node:fs";
const d = "/private/tmp/claude-501/s/586247586514/scratchpad/b-refuse/";
let s = readFileSync(d + "breaks.mjs", "utf8");
const end = `if (req.stopPrice === undefined && msg === \\"\\") this.d.log?.(\\"sell_failed\\""],\n`;
if (s.split(end).length !== 2) throw new Error("anchor");
s = s.replace(end, () => end + `  ["8 slower: the order sync is due after 15 s, not 10 (one pass later in practice)", "worker.ts", "export const SYNC_EVERY_MS = 10_000;", "export const SYNC_EVERY_MS = 15_000;"],
  ["9 slower: the close-out's retry after 25 s, not 20", "worker.ts", "const CLOSEOUT_RETRY_MS = 20_000;", "const CLOSEOUT_RETRY_MS = 25_000;"],
  ["10 slower: the mid-day retry after 25 s, not 20", "midday.ts", "export const MIDDAY_RETRY_MS = 20_000;", "export const MIDDAY_RETRY_MS = 25_000;"],
  ["11 slower: the liquidator's wait between rounds 2 s, not 1", "sells.ts", "pauseFor(1_000)", "pauseFor(2_000)"],
  ["12 the emergency close-out may try again the same day (the known gap closed)", "worker.ts", "    this.emergencyDate = date;\\n", ""],
  ["13 the emergency close-out never runs", "worker.ts", "    if (!clock.isOpen || minutesToClose > this.d.settings.closeoutMinutesBeforeClose) return;\\n", "    return;\\n"],
`);
writeFileSync(d + "breaks4.mjs", s);
