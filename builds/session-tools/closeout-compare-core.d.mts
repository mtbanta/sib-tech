// Types for closeout-compare-core.mjs (the tests import it).
export type StoredRow = { at: string | Date; data: Record<string, any> };
export type OrderRow = { symbol: string; side: string; type?: string; order_type?: string; status: string; filled_qty?: string | number | null; filled_avg_price?: string | number | null; filled_at?: string | null; canceled_at?: string | null; replaced_at?: string | null; updated_at?: string | null; stop_price?: string | null };
export type OrderFile = { from: string; to: string; nested: boolean; complete: boolean; orders: OrderRow[] };
export type Closeout = { path: string | null; startMs: number | null; fromDue: boolean; endMs: number; flat: boolean; remaining: unknown[]; retries: number };
export type Range = { n: number; lowest: number; median: number; highest: number } | null;
export type SessionResult = { usd: number; entries: number; boughtUsd: number; unbalanced: string[] };
export type Side = { days: string[]; nothingHeld: string[]; notFlat: string[]; worstIsAtLeast: boolean; noStopUnknown: string[]; positions: Range; lastSaleMs: Range; flatMs: Range; worstNoStopMs: Range; leftovers: number; stillHeld: number; marketSales: number; belowStop: { qty: number; usd: number }; resultUsd: Range };
export function groupCloseouts(rows: StoredRow[]): Closeout[];
export function measureCloseout(c: Closeout, orders: OrderRow[], liquidations: StoredRow[]): any;
export function sessionResult(orders: OrderRow[], fromMs: number, toMs: number): SessionResult;
export function measureDay(d: { date: string; openAt: string | Date; closeAt: string | Date; closeouts: StoredRow[]; liquidations: StoredRow[]; file: OrderFile | null }): any;
export function compareGroups(days: any[]): { at230: Side; at245: Side };
