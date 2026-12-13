// Types for fly-logs-core.mjs (the tests import it).
export const FLY_API: string;
export const LOG_TRIES: number;
export const LOG_RETRY_WAITS_MS: number[];
export const LOG_MAX_PAGES: number;
export const LOG_MAX_PAGES_CEILING: number;
export const LOG_PAGE_WAIT_FIRST_MS: number;
export const LOG_PAGE_WAIT_MAX_MS: number;
export const LOG_REQUEST_TIMEOUT_MS: number;
export function tokenPieces(token: string | undefined): string[];
export function keyFileSecrets(text: string): string[];
export function makeScrub(secrets: Array<string | undefined | null>): (text: unknown) => string;
export function pageWaitMs(n: number): number;
export function printable(text: unknown): string;
export function authHeader(token: string | undefined): string;
export interface FlyLogLine { timestamp: string; region: string; instance: string; level: string; message: string }
export function readFlyLogs(opts: {
  token: string | undefined;
  app: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  sinceMs?: number;
  untilMs?: number;
  match?: string;
  maxPages?: number;
  secrets?: string[];
}): Promise<{ lines: FlyLogLine[]; pages: number; requests: number; stoppedBy: string }>;
