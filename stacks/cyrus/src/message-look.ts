// The look of the routine Discord messages (Michael's request of 2026-12-23, entry 237; messaging only): "reformat every routine Discord
// message to the style of the approval reply: a bold headline, one fact per line, short lines, details moved to `help <topic>`". Pure: plain
// values in, text out. No clock, no network, no store; nothing here decides anything. Safety alerts and refusals keep their full words where
// they are made (only their layout may change).
import { centralClock } from "./time.ts";
import { PAPER_ONLY } from "./discord.ts";

// Names in compact rows: "ANT +0.73  MRVL +0.44  ..." (percent change), five a row; ten a row without a change.
export interface ListRow {
  symbol: string;
  chgPct?: number;
}
export function compactRows(rows: readonly ListRow[]): string {
  const perRow = rows.some((r) => r.chgPct !== undefined) ? 5 : 10;
  const cells = rows.map((r) => (r.chgPct === undefined ? r.symbol : `${r.symbol} ${r.chgPct >= 0 ? "+" : "-"}${Math.abs(r.chgPct).toFixed(2)}`));
  const out: string[] = [];
  for (let i = 0; i < cells.length; i += perRow) out.push(cells.slice(i, i + perRow).join("  "));
  return out.join("\n");
}

export const nameCount = (n: number): string => `${n} name${n === 1 ? "" : "s"}`;
export const HELP_LIST = "`help list` explains the rule and the skips.";

// One live list post. `title` is the headline's first part ("Session 3 list (12:30 PM CT)"); `foot` its short facts, joined on one line;
// `notes` are whole lines kept as they are (a failed last read, a held list, an interrupted switch).
export function listPost(o: { title: string; rows: readonly ListRow[]; foot?: readonly string[]; notes?: readonly string[] }): string {
  const foot = (o.foot ?? []).filter(Boolean).join(" · ");
  return [`**${o.title}: ${nameCount(o.rows.length)}**`, compactRows(o.rows), foot, ...(o.notes ?? []), HELP_LIST, PAPER_ONLY].filter(Boolean).join("\n");
}

export const changeWords = (c: { in: readonly string[]; out: readonly string[] }): string => (c.in.length === 0 && c.out.length === 0 ? "same names as before" : `${c.in.length} in, ${c.out.length} out`);

// "10:45 AM to 12:30 PM CT".
export const clockSpan = (from: Date, to: Date): string => `${centralClock(from).replace(/ CT$/, "")} to ${centralClock(to)}`;

// "-$25.61" and "15,269.72".
export const signedUsd = (x: number): string => `${x < 0 ? "-" : "+"}$${Math.abs(x).toFixed(2)}`;
export const grouped = (x: number): string => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// The summary posted at each pause once the account is flat.
export interface SessionDone {
  n: 1 | 2;
  from: Date;
  to: Date;
  sent: number;
  filled: number;
  unconfirmed: number;
  refused: number;
  rateLimitAnswers: number;
  countedSince?: Date | null; // the worker started after the open: its rate-limit count begins then
  start: number | null;
  equity: number | null; // null: the account could not be read
  next: string;
}
export function sessionDone(s: SessionDone): string {
  const refused = s.refused > 0 ? ` · ${s.refused} refused by Alpaca` : "";
  const unconfirmed = s.unconfirmed > 0 ? `, ${s.unconfirmed} not yet confirmed` : "";
  const since = s.countedSince ? ` since the worker started at ${centralClock(s.countedSince)}` : "";
  const pl = s.equity !== null && s.start ? `${signedUsd(s.equity - s.start)} (equity ${grouped(s.equity)})` : "not known (the account could not be read)";
  return [
    `**Session ${s.n} done (${clockSpan(s.from, s.to)})**`,
    `- ${s.sent} ${s.sent === 1 ? "entry" : "entries"}, ${s.filled} filled${unconfirmed}${refused} · 429s${since}: ${s.rateLimitAnswers}`,
    `- Day P and L: ${pl}`,
    `- Next: ${s.next}`,
    "`help pause` explains holds and deploys during the pause.",
  ].join("\n");
}
