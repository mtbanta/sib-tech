// usage: node patch.mjs DIR PART... ; parts: S1 S2 R1 C1 POLL (prototypes for measuring only)
import { readFileSync, writeFileSync } from "node:fs";
const [dir, ...parts] = process.argv.slice(2);
const src = dir + "/stacks/cyrus/src/";
const edit = (f, pairs) => {
  let s = readFileSync(src + f, "utf8");
  for (const [a, b, all] of pairs) {
    const n = s.split(a).length - 1;
    if (n === 0 || (n > 1 && !all)) throw new Error(`${f}: ${n} of ${a}`);
    s = s.replaceAll(a, b);
  }
  writeFileSync(src + f, s);
};
if (parts.includes("S1")) edit("risk.ts", [["export const STUCK_TRY_REQUESTS = 10;", "export const STUCK_TRY_REQUESTS = 13;"]]);
if (parts.includes("S2")) edit("risk.ts", [["...(timedOutTry ? { waitCancelMs: 500 } : {}),", "...(timedOutTry || (ordinaryRetry && !extra.fast) ? { waitCancelMs: 500 } : {}),"]]);
if (parts.includes("R1")) edit("risk.ts", [
  ["await withReservation(res, () => retryLossStopCheck(d, day, mem));", "await withReservation(res, () => retryLossStopCheck(d, day, mem, res));"],
  ["async function retryLossStopCheck(d: RiskDeps, day: DayRecord, mem: LossStopMemory): Promise<void> {", "async function retryLossStopCheck(d: RiskDeps, day: DayRecord, mem: LossStopMemory, res: Reservation): Promise<void> {"],
  ["  let spentHere = 0;\n", ""],
  ["const canSpend = (n: number) => spentHere + n <= LOSS_STOP_RETRY_PER_CHECK;", "const canSpend = (n: number) => res.used + n <= LOSS_STOP_RETRY_PER_CHECK;"],
  ["  const spend = (n: number) => {\n    spentHere += n;\n  };", "  const spend = (_n: number) => {};"],
  ["  if (!canSpend(2)) return;\n  spend(2);", "  if (!canSpend(3)) return;\n  spend(3);"],
  ["const cost = gate.needsRead() ? 3 : 1;", "const cost = gate.needsRead() ? 4 : 1;"],
]);
if (parts.includes("C1")) edit("worker.ts", [
  ["{ alert: this.notFlatAlertDate !== date, closeAt: closeAt ?? undefined, path,", "{ alert: this.notFlatAlertDate !== date, closeAt: closeAt ?? undefined, path, ...(path === \"retry\" ? { maxRounds: 1, waitForOwnSells: false } : {}),"],
  ["Math.min(CLOSEOUT_RETRY_MOST, this.closeoutLastCost ?? CLOSEOUT_RETRY_MOST)", "50"],
  ["Math.min(CLOSEOUT_RETRY_MOST, this.middayLastCost ?? CLOSEOUT_RETRY_MOST)", "50"],
  ["Math.min(CLOSEOUT_RETRY_MOST, this.midday2LastCost ?? CLOSEOUT_RETRY_MOST)", "50"],
  ["Math.min(CLOSEOUT_RETRY_MOST, this.afternoonLastCost ?? CLOSEOUT_RETRY_MOST)", "50"],
]);
// One stock's own sale: a poll look reads the positions first; while Alpaca's free count is below what is left of the entry (at most the shares held), the
// open list is not read and the wait goes on. A look that could end the wait reads both, as today.
if (parts.includes("POLL")) edit("sells.ts", [
  ["if (wholeAccount && polls > 0 && !(waited >= waitMs)) {", "if ((wholeAccount || (own && !cheapOk && cancelledInAttempt)) && polls > 0 && !(waited >= waitMs)) {"],
  ["          if (freeCountHolds(first)) {", "          if (own ? [...symbols].some((sym) => { const p = first.find((x) => x.symbol === sym); return p != null && p.qtyAvailable != null && p.qtyAvailable < Math.min(own[sym] ?? 0, p.qty) - EPS; }) : freeCountHolds(first)) {"],
]);
