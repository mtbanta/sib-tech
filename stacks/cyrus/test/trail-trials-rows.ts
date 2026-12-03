// Recorded rows of the trail trials as they look when Alpaca works correctly, for the verdict tests. Times are Alpaca's own, as strings.
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as T from "../tools/trail-trials-core.mjs";

// A time n milliseconds after 16:40:00.
export const at = (n: number): string => new Date(Date.parse("2026-12-01T16:40:00.000Z") + n).toISOString();
export const raise = (o: any = {}) => ({ ok: true, refused: false, oldId: "s0", newId: "s1", replaces: "s0", seenInForce: true, oldAfter: { status: "replaced", replaced_by: "s1", replaced_at: at(1_000) }, newAtEnd: { status: "canceled" }, clientIdAsked: "c1", clientIdGot: "c1", lookup: { found: true, id: "s1" }, tpAfter: { status: "new" }, ...o });
const second = raise({ oldId: "s1", newId: "s2", replaces: "s1", oldAfter: { status: "replaced", replaced_by: "s2", replaced_at: at(10_000) }, newAtEnd: { status: "filled" } });
const base = { event: "trial", run: 1, symbol: "A", cancelsSentBeforeFinal: 0, cleanup: { flat: true, sales: 0 }, ended: "complete", notRun: null, surprise: null };
// K1: the second raise took effect at 10 s (replaced_at and created_at); the stop triggered and the take-profit was cancelled at 18.6 s; the stop was
// stamped submitted 11 ms later and sold at 20 s.
export const k1 = (o: any = {}): any => ({ ...base, trial: "K1", qty: 1, watch: [{ at: at(17_000), stop: "held" }, { at: at(19_000), stop: "new" }], raises: [raise(), second], final: { complete: true, stopReadAt: at(30_000), tpReadAt: at(30_000), stop: { id: "s2", status: "filled", filled_qty: "1", created_at: at(10_000), submitted_at: at(18_611), filled_at: at(20_000) }, tp: { id: "t0", status: "canceled", canceled_at: at(18_600) }, openLeft: 0, openConfirmed: 0, held: 0 }, ...o });
// K2: the moved take-profit filled at 10 s, the raised stop cancelled 2 ms later.
export const k2 = (o: any = {}): any => ({ ...base, trial: "K2", qty: 1, raises: [raise()], moves: [{ ok: true, newId: "t1" }], final: { complete: true, stopReadAt: at(30_000), tpReadAt: at(30_000), stop: { id: "s1", status: "canceled", canceled_at: at(10_002) }, tp: { id: "t1", status: "filled", filled_qty: "1", filled_at: at(10_000) }, openLeft: 0, openConfirmed: 0, held: 0 }, ...o });
// K4: 1 of 3 sold at 0 s, the raised stop cancelled 2 ms later, the rest still open when last read.
export const k4 = (o: any = {}): any => ({ ...base, trial: "K4", qty: 3, raises: [raise()], moves: [{ ok: true, newId: "t1" }], k4: { complete: true, polledPartial: true, polledPartialAt: at(300), firstQty: 1, steps: [{ at: at(500), stop: { status: "canceled" }, takeProfit: { filled: "1" } }], fills: [{ qty: 1, at: at(0) }], stopAfter: { id: "s1", status: "canceled", canceled_at: at(2) }, tpAfter: { status: "partially_filled", filled_qty: "1" } }, ...o });
export const noPartial = (o: any = {}): any => k4({ k4: { complete: true, polledPartial: false, steps: [], fills: [{ qty: 3, at: at(0) }], stopReadAt: at(3_000), stopAfter: { id: "s1", status: "canceled", canceled_at: at(2) }, tpAfter: { status: "filled", filled_qty: "3" } }, ...o });
// K1 with no price fall: the last raised stop still held, unsold, its take-profit live, the share held, the prices read all above that stop.
export const noFall = (o: any = {}): any => k1({ raises: [raise(), { ...second, newStop: 49.9, newAtEnd: { status: "held" } }], watch: [{ at: at(12_000), id: "s2", stop: "held", stopPrice: 49.9, price: 49.95 }, { at: at(16_000), id: "s2", stop: "held", stopPrice: 49.9, price: null }], final: { complete: true, stop: { id: "s2", status: "held", filled_qty: "0" }, tp: { id: "t0", status: "new", filled_qty: "0" }, openLeft: 1, openConfirmed: 1, held: 1 }, cleanup: { flat: true, sales: 1 }, ...o });
export const begin = (r: any): any => ({ event: "begin", trial: r.trial, run: r.run, symbol: r.symbol });
export const end = (o: any = {}): any => ({ event: "end", finalFlat: true, recordFailed: false, crashed: null, notFlatSeen: null, ...o });
export const whole = (rows: any[], e: any = {}): any[] => [...rows.flatMap((r) => [begin(r), r]), end(e)];
export const v = (r: any): string => T.judgeRow(r).verdict;
