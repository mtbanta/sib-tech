// Types for step0-core.mjs (the tests import it).
export const READ_TRIES: number;
export const READ_WAITS_MS: number[];
export const READ_TIMEOUT_MS: number;
export const STREAM_TRIES: number;
export const STREAM_WAITS_MS: number[];
export const STREAM_HOLD_MS: number;
export const STREAM_WATCH_AFTER_MS: number;
export const PAPER_TRADING: string;
export const DATA: string;
export const STREAM_URL: string;
export interface RateInfo { limit: string | null; remaining: string | null; reset: string | null }
export function rateHeaders(headers: { get(name: string): string | null } | undefined): RateInfo;
export interface GetResult { url: string; ok: boolean; status: number; ms: number; bytes: number; tries: number; rate: RateInfo | null; body: any; error: string | null }
export function boundedGet(url: string, opts: { keyId: string; secretKey: string; fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void>; clock?: () => number; tries?: number; timeoutMs?: number }): Promise<GetResult>;
export function redactUrl(u: string | URL): string;
export function floorPass(barsBySymbol: ReadonlyMap<string, unknown[]>, opts: { minPrice: number; maxPrice: number; minDollarVolume: number; minSessions: number }): Array<{ symbol: string; lastClose: number; avgDollarVolume: number; sessions: number }>;
export function tradableSet(assets: unknown): Set<string>;
export function spread(xs: number[]): { n: number; median: number; min: number; max: number } | null;
export function firstTrades(tradesBySymbol: Record<string, Array<{ p: number; t: string }>> | undefined): Map<string, { p: number; t: string }>;
export interface SocketLike { send(data: string): void; close(): void; onopen: ((e: unknown) => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onclose: ((e: unknown) => void) | null; onerror: ((e: unknown) => void) | null }
export function runStreamTest(opts: { makeSocket: (url: string) => SocketLike; sleep?: (ms: number) => Promise<void>; now?: () => number; keyId: string; secretKey: string; symbol: string; holdMs?: number }): Promise<{ holdMs: number; tries: number; firstTries: any[]; first: any; second: any; firstAfterSecond: any; verdict: string }>;
export function etDateOf(d: Date): string;
export function easternOffsetHours(dateStr: string): number;
export function easternToUtcMs(dateStr: string, hhmm: string): number;
export function streamTestAllowed(clock: { ok: boolean; body: any } | null | undefined, cal: { ok: boolean; body: any } | null | undefined, now: Date): { ok: boolean; why: string | null; etDate: string };
export function measureAllowed(clock: { ok: boolean; body: any } | null | undefined, nowMs: number): { ok: boolean; why: string | null };
export function outPathAllowed(p: unknown): boolean;
export function pageProgress(counts: Record<string, number>, names: string[]): { seen: number; with12: number };
