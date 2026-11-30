// Types for trail-trials-core.mjs (the tests import it).
/* eslint-disable @typescript-eslint/no-explicit-any */
export const MAX_PER_MINUTE: number;
export const BODY_PER_MINUTE: number;
export const MIN_REMAINING: number;
export const MAX_RUN_MS: number;
export const CLEANUP_MS: number;
export const CUTOFF: { hour: number; minute: number };
export const NEED: Record<string, number>;
export const LIMIT_MS: Record<string, number>;
export const KEY_STEPS: string[];
export const PLAN: Array<{ kind: string; guaranteed: boolean }>;
export const EXTRA_MOST: number;
export const FINAL: Set<string>;
export function requestUrl(host: "trade" | "data", path: string): URL;
export function entryBody(o: { symbol: string; qty: number; stopPrice: number; takeProfitPrice?: number; clientOrderId: string }): Record<string, unknown>;
export function sellBody(symbol: string, qty: number, clientOrderId: string): Record<string, unknown>;
export function replaceBody(o: { limitPrice?: number; stopPrice?: number; clientOrderId?: string }): Record<string, unknown>;
export function testId(date: string, kind: string, symbol: string, nowMs: number): string;
export function raiseId(date: string, symbol: string, nowMs: number): string;
export function guardProblems(facts: any, date: string): string[];
export function acceptedSymbols(traded: any[]): string[];
export function rankSymbols(accepted: string[], snapshots: any, nowMs: number): string[];
export function usablePrice(snap: any, nowMs: number): any;
export function stopView(orders: any, ids: { symbol: string; entryId: string | null; oldId: string; newId: string | null }): { label: string; parentListed: boolean; stops: any[] };
export function workerMisreads(orders: any, entryId: string, pair: boolean): boolean | null;
export function judgeRow(row: any): { verdict: "pass" | "fail" | "not settled"; checks: Record<string, boolean | null> };
export function judgePartial(row: any): { partial: boolean; stop: boolean | null };
export function judgeK8Trigger(row: any): string;
export function judgeK5(row: any): string;
export function overall(rows: any[]): Record<string, { verdict: string; passes?: number; runs?: number; need?: number }>;
export function readSummary(rows: any[]): any;
export function nextSlot(pending: Array<{ kind: string; guaranteed: boolean }>, leftMs: number): { kind: string; guaranteed: boolean } | null;
export function extraKind(rows: any[], extras: Record<string, number>, leftMs: number): string | null;
export function criteriaLines(rows: any[]): string[];
export interface RunnerDeps {
  http: (r: { host: "trade" | "data"; method: string; path: string; body: any; timeoutMs: number }) => Promise<{ status: number; json: any; remaining: number | null }>;
  clock: { now: () => number; sleep: (ms: number) => Promise<unknown> };
  readDb: () => Promise<{ day: any; stop: any; traded: any[] }>;
  facts: { nyDate: (t: number) => string; central: (t: number) => { hour: number; minute: number } };
  record: (row: any) => void;
  say: (m: string) => void;
  scrub: (s: unknown) => string;
  date: string;
  maxMs: number;
  chosen: string[] | null;
}
export class TrailRunner {
  constructor(d: RunnerDeps);
  rows: any[];
  stopReason: string | null;
  firstBuyAt: number | null;
  symbols: string[];
  stop(why: string): void;
  trial(kind: string, run: number, opts?: any): Promise<any>;
  req(method: string, path: string, body?: any, o?: any): Promise<any>;
  run(o?: { checkOnly?: boolean }): Promise<any>;
}
