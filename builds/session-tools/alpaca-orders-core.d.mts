// Types for alpaca-orders-core.mjs (the tests import it).
export const HOUR_MS: number;
export const MAX_RANGE_MS: number;
export const WINDOW_PAGES: number;
export const WINDOW_TIME_LIMIT_MS: number;
export function argsProblem(a: { from?: string; to?: string; out?: string; status: string }): string | null;
export function windowsFor(from: string, to: string, status: string): { after: string; until: string }[];
export type Row = { id: string; side?: string; status?: string; order_class?: string; submitted_at?: string | null; created_at?: string; legs?: { id: string }[] | null; legWithoutParent?: boolean };
export function readOrders(o: {
  from: string;
  to: string;
  flat: boolean;
  status: string;
  getPage: (after: string, until: string) => Promise<Row[]>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
}): Promise<{
  from: string;
  to: string;
  nested: boolean;
  status: string;
  complete: boolean;
  legRowsDropped: number;
  legRowsUnmatched: number;
  replacedRows: number;
  buys: number;
  windows: { after: string; until: string; pages: number; orders: number; complete: boolean; stoppedBy: string }[];
  orders: Row[];
}>;
