// Types for trail-trials-judge.mjs (the tests import it through trail-trials-core.mjs).
export const TOL_MS: number;
export const PARTIAL_MAX_MS: number;
export const STEP_NAMES: Record<string, string>;
export function judgeRow(row: any): { verdict: "pass" | "fail" | "not settled"; checks: Record<string, boolean | null> };
export function judgePartial(row: any): { partial: boolean | null; stop: boolean | null; why: string };
export function k4Category(row: any): string;
export function k1Why(row: any): string;
export function k1Category(row: any): string;
export function judgeK8Trigger(row: any): string;
export function judgeK5(row: any): string;
export function recordProblems(rows: any[]): string[];
export function overall(rows: any[], extraProblems?: string[]): Record<string, any>;
export function holdSummary(rows: any[]): any;
export function holdLines(rows: any[]): string[];
export function readSummary(rows: any[]): any;
export function criteriaLines(rows: any[], extraProblems?: string[]): string[];
