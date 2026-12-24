// Types for paper-tests-core.mjs (the tests import it).
/* eslint-disable @typescript-eslint/no-explicit-any */
export const TESTS: Record<string, string>;
export const SYMBOLS: string[];
export const PREFIX: string;
export const MAX_BODY_SENDS: number;
export const CLEANUP_SALES: number;
export const BODY_MS: number;
export const CLEANUP_MS: number;
export function answerOf(status: number, json: any, scrub: (s: unknown) => string): Record<string, any>;
export function parseArgs(argv: string[]): any;
export function planLines(test: string, symbol: string, market?: boolean): string[];
export function yesProblem(yes: any, date: string, test: string, market: boolean): string | null;
export function machinesProblem(machines: any): string | null;
export function quoteOf(snap: any, nowMs: number): { bid: number; ask: number; ageMs: number } | null;
export function quantityRefusal(r: { refused: boolean; status: number; json: any }): boolean;
export function runTag(date: string, test: string): string;
export function yesSentence(date: string, test: string, market: boolean): string;
export interface PaperTestDeps {
  http: (r: { host: "trade" | "data"; method: string; path: string; body: any; timeoutMs: number }) => Promise<{ status: number; json: any }>;
  fly: () => Promise<any>;
  clock: { now: () => number; sleep: (ms: number) => Promise<unknown> };
  nyDate: (t: number) => string;
  record: (row: any) => void;
  say: (m: string) => void;
  scrub: (s: unknown) => string;
  date: string;
  test: string;
  symbol: string;
  yes: string;
  market?: boolean;
}
export class PaperTestRunner {
  constructor(d: PaperTestDeps);
  stop(why: string): void;
  send(kind: string, method: string, path: string, body: any): Promise<any>;
  run(): Promise<{ code: number; refused: string[] | null; verdict?: string; cleanup?: any }>;
}
