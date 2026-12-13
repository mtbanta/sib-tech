// "TURNS DOWN" (piece 4 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, section 4.4; Michael's answer 7 of 2026-12-13, "Blocked
// until the next list"; reading R4: sticky in both presets). Paper trading only. Research input for a human decision, never an instruction.
//
// A name on a list built at the list time turns down when a live price from the stream falls more than Y percent below its reference price
// (the opening price the list was built from). From then on the strategy makes no new signal for it until the next list, even if it recovers
// (sticky). A position already held is not touched: its stop, take-profit, trail and close-out work as today. It costs no request (the stream
// already carries every listed name), and it writes one run-log row when a name turns down, not a refusal row on every later uptick.
//
// Only with the after-open list on (LIVE_LIST_TIME, shipped "off"), on a normal day, for a list the list step wrote (it stores the reference
// prices with the list). Today's pause re-screen writes no reference prices, so it has no turn-down until piece 5 builds the pause lists.
import type { DayRecord } from "./store.ts";

// Y, per preset (section 2: conservative 0.5, aggressive 1.0). Fixed in code, like the presets' other values.
export const TURN_DOWN_PCT: Readonly<Record<"conservative" | "aggressive", number>> = { conservative: 0.5, aggressive: 1.0 };

// The stored state of the current list's turn-down: the list it belongs to, the reference prices, and the names turned down so far (with the
// time). Kept in one control row per day, so a restart keeps it; applied only to the very list it was written for.
export const TURN_DOWN_CONTROL = (date: string) => `turn_down:${date}`;

export interface TurnDownState {
  list: string[];
  refs: Record<string, number>;
  turned: Record<string, string>;
  pct: number;
  writtenAt: string;
}

// True when a price is more than `pct` percent below the reference (exactly at the band edge is not down).
export function isTurnedDown(price: number, ref: number, pct: number): boolean {
  if (!(price > 0) || !(ref > 0) || !(pct > 0)) return false;
  return ((ref - price) / ref) * 100 > pct;
}

// Reads a stored state, or null when it is missing or malformed (every field checked; a bad reference price is left out).
export function parseTurnDownState(v: unknown): TurnDownState | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.list) || !o.list.every((s) => typeof s === "string")) return null;
  if (typeof o.pct !== "number" || !(o.pct > 0) || typeof o.writtenAt !== "string") return null;
  const refs: Record<string, number> = {};
  for (const [s, p] of Object.entries((o.refs && typeof o.refs === "object" ? o.refs : {}) as Record<string, unknown>)) if (typeof p === "number" && p > 0 && Number.isFinite(p)) refs[s] = p;
  const turned: Record<string, string> = {};
  for (const [s, t] of Object.entries((o.turned && typeof o.turned === "object" ? o.turned : {}) as Record<string, unknown>)) if (typeof t === "string") turned[s] = t;
  return { list: o.list as string[], refs, turned, pct: o.pct, writtenAt: o.writtenAt };
}

// The state applies to a strategy only for the same list, in the same order, on the same day.
export function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((s, i) => s === b[i]);
}

export type TurnDownDay = Pick<DayRecord, "tradeDate">;
