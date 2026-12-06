// Types for trail-trials-core.mjs (the tests import it).
/* eslint-disable @typescript-eslint/no-explicit-any */
export * from "./trail-trials-judge.mjs";
export const NO_FIT: string;
export const MAX_PRICE: number;
export const FINAL_WAIT_MS: number;
export const UNCLEAR_BUY_MS: number;
export function buyCost(price: any, qty: number): number;
export function needOf(kind: string, run: number): number;
export const MAX_PER_MINUTE: number;
export const BODY_PER_MINUTE: number;
export const MIN_REMAINING: number;
export const MAX_RUN_MS: number;
export const CLEANUP_MS: number;
export const CUTOFF: { hour: number; minute: number };
export const NEED: Record<string, number>;
export const LIMIT_MS: Record<string, number>;
export interface Slot {
  kind: string;
  guaranteed?: boolean;
  reserve?: boolean;
}
export const PLAN: Slot[];
export const EXTRA_MOST: number;
export const FINAL: Set<string>;
export function requestUrl(host: "trade" | "data", path: string): URL;
export function entryBody(o: { symbol: string; qty: number; stopPrice: number; takeProfitPrice?: number; clientOrderId: string }): Record<string, unknown>;
export function sellBody(symbol: string, qty: number, clientOrderId: string): Record<string, unknown>;
export function replaceBody(o: { limitPrice?: number; stopPrice?: number; clientOrderId?: string }): Record<string, unknown>;
export function testId(date: string, kind: string, symbol: string, nowMs: number): string;
export function raiseId(date: string, symbol: string, nowMs: number): string;
export function guardProblems(facts: any, date: string, cutoff?: { hour: number; minute: number }): string[];
export function acceptedSymbols(traded: any[], band?: { min: number; max: number }): string[];
export function rankSymbols(accepted: string[], snapshots: any, nowMs: number, band?: { min: number; max: number }): string[];
export function usablePrice(snap: any, nowMs: number, band?: { min: number; max: number }): any;
export const KC: { tries: number; qty: number; perMinute: number; bodyPerMinute: number; cutoff: { hour: number; minute: number }; minPrice: number; maxPrice: number; enough: number; watchReads: number; watchGapMs: number; afterReads: number; afterGapMs: number; burst: number; notRunInARow: number };
export function kcBracket(day: any, price: number): { from: string; stopPct: number; takePct: number; stopPrice: number; takeProfitPrice: number };
export function kcId(date: string, part: string, symbol: string, stamp: number): string;
export function stopView(orders: any, ids: { symbol: string; entryId: string | null; oldId: string; newId: string | null }): { label: string; parentListed: boolean; stops: any[] };
export function workerMisreads(orders: any, entryId: string, pair: boolean): boolean | null;
export function nextSlot(pending: Slot[], leftMs: number): Slot | null;
export function watchPrice(snap: any, nowMs: number, answeredAtMs: number, pricedQuoteAt?: string | null): { price: number; from: string; at: string } | null;
export const CLOCK_MARGIN_MS: number;
export const FINAL_ROOM_MS: number;
export function chooseTrial(pending: Slot[], rows: any[], extras: Record<string, number>, leftMs: number): { slot: Slot | null; kind: string | null };
export function extraKind(rows: any[], extras: Record<string, number>, leftMs: number): string | null;
export interface RunnerDeps {
  http: (r: { host: "trade" | "data"; method: string; path: string; body: any; timeoutMs: number }) => Promise<{ status: number; json: any; remaining: number | null }>;
  clock: { now: () => number; sleep: (ms: number) => Promise<unknown> };
  readDb: () => Promise<{ day: any; stop: any; lossStopEvents: any; traded: any[] }>;
  facts: { nyDate: (t: number) => string; central: (t: number) => { hour: number; minute: number } };
  record: (row: any) => void;
  say: (m: string) => void;
  scrub: (s: unknown) => string;
  date: string;
  maxMs: number;
  chosen: string[] | null;
  trials?: string | null;
}
export class TrailRunner {
  constructor(d: RunnerDeps);
  rows: any[];
  stopReason: string | null;
  firstBuyAt: number | null;
  symbols: string[];
  all: any[];
  maxPos: number;
  seen: Map<string, number>;
  sent: number[];
  kcMode: boolean;
  kcEnd: string | null;
  ownNet(ctx: any): number;
  stop(why: string): void;
  trial(kind: string, run: number, opts?: any): Promise<any>;
  req(method: string, path: string, body?: any, o?: any): Promise<any>;
  run(o?: { checkOnly?: boolean }): Promise<any>;
}
