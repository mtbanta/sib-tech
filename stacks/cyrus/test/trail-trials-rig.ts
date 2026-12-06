// What the trail trials' tests share: the runner wired to the fake Alpaca (trail-trials-fake.ts) on a virtual clock, with no network, and the checks
// that must hold after any run. Paper only.
import assert from "node:assert/strict";
import * as T from "../tools/trail-trials-core.mjs";
import { FakeAlpaca, VirtualClock } from "./trail-trials-fake.ts";

globalThis.fetch = (() => {
  throw new Error("a test reached for the network");
}) as typeof fetch;

export const DATE = "2026-12-01";
export const START = Date.parse("2026-12-01T16:32:00Z"); // 10:32 AM Central
export const DAY = { is_trading_day: true, phases: { midday: "x", middayFlat: "yes" }, limits: { maxPositionUsd: 250, dailyLossStopUsd: 500 }, day_start_equity: "16000" };
export const STOP = { on: true, reason: "owner command (stop)", at: "x" };
export const part = (t: number, tz: string, k: string) => Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(t)).find((x) => x.type === k)!.value);

export function rig(o: { maxMs?: number; chosen?: string[] | null; start?: number; recordFails?: (r: any) => boolean; trials?: string | null } = {}) {
  const clock = new VirtualClock(o.start ?? START);
  const a = new FakeAlpaca(clock);
  const db = { day: DAY as any, stop: STOP as any, lossStopEvents: 0 as any, traded: [{ symbol: "AAA", n: 9, px: 50 }, { symbol: "BBB", n: 8, px: 120 }, { symbol: "CCC", n: 7, px: 33 }, { symbol: "PENNY", n: 6, px: 4 }] };
  const rows: any[] = [];
  const said: string[] = [];
  let dbReads = 0;
  const runner = new T.TrailRunner({
    http: a.http,
    clock,
    readDb: async () => {
      dbReads++;
      return db;
    },
    facts: { nyDate: (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)), central: (t) => ({ hour: part(t, "America/Chicago", "hour"), minute: part(t, "America/Chicago", "minute") }) },
    record: (r) => {
      if (o.recordFails?.(r)) throw new Error("disk full");
      rows.push(JSON.parse(JSON.stringify(r)));
    },
    say: (m) => said.push(m),
    scrub: (s) => String(s ?? ""),
    date: DATE,
    maxMs: o.maxMs ?? 15 * 60_000,
    chosen: o.chosen ?? null,
    trials: o.trials ?? null,
  });
  return { clock, a, db, rows, said, runner, trials: () => rows.filter((r) => r.event === "trial"), end: () => rows.find((r) => r.event === "end"), dbReads: () => dbReads };
}
export type Rig = ReturnType<typeof rig>;
export const buys = (r: Rig) => r.a.log.filter((x) => x.method === "POST" && x.body.side === "buy");
export const sells = (r: Rig) => r.a.log.filter((x) => x.method === "POST" && x.body.side === "sell" && x.body.type === "market");
// What must hold after any run whatsoever: nothing oversold, at most 60 in 60 s, one send per order and per replace, only this tool's ids.
export function invariants(r: Rig) {
  assert.deepEqual(r.a.oversells, [], "never sells more than held");
  assert.ok(r.a.busiest() <= 60, `at most 60 trading requests in 60 s (was ${r.a.busiest()})`);
  const sends = r.a.log.filter((x) => x.method === "POST").map((x) => x.body.client_order_id);
  assert.equal(new Set(sends).size, sends.length, "no order sent twice");
  for (const id of sends) assert.match(id, /^ptest-20261201-/);
  // No row and no line ever holds the account number.
  assert.ok(!/SECRETACCT99|acct-secret-id/.test(JSON.stringify(r.rows) + r.said.join("\n")));
  const patches = r.a.log.filter((x) => x.method === "PATCH");
  assert.equal(new Set(patches.map((x) => `${x.path} ${x.body.stop_price} ${x.body.limit_price}`)).size, patches.length, "no replace sent twice");
  for (const p of patches) {
    const same = patches.filter((x) => x.path === p.path);
    assert.ok(same.length === 1 || (same.length === 2 && same[0]!.status === 422), "one order replaced again only once, at another price, after a refusal");
  }
  for (const p of patches) assert.match(p.body.client_order_id, p.body.stop_price ? /^cyrus-t-20261201-[A-Z]+-/ : /^ptest-20261201-/);
  const dels = new Map<string, number>();
  for (const x of r.a.log.filter((y) => y.method === "DELETE")) dels.set(x.path, (dels.get(x.path) ?? 0) + 1);
  for (const n of dels.values()) assert.ok(n <= 2, "one order cancelled at most twice");
}
export const flat = (r: Rig) => {
  assert.equal(r.a.pos.size, 0, "flat");
  assert.ok([...r.a.orders.values()].every((o) => ["filled", "canceled", "replaced", "rejected", "expired"].includes(o.status)), "no order left open");
};
