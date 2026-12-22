// The 9:00 split, option A (Michael's approval of 2026-12-21, evening, word for word: "a new deploy setting (for example FIRST_ENTRIES_GAP_SECONDS),
// off by default, set to 3 for this release; one entry every 3 s for the first minute. The position cap and the first-signal rule stay as they
// are."). A signal inside the gap is refused, not queued. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadSettings, parseFirstEntriesGap } from "../src/config.ts";
import { firstEntriesGapLeftMs } from "../src/first-entry.ts";
import { FIRST_ENTRIES_SPACED, OPEN_CAP_REACHED, OrderGate, clientOrderIdFor } from "../src/gate.ts";
import type { Signal } from "../src/strategy.ts";
import { ensureDay } from "../src/morning.ts";
import { MemoryStore } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { LOAD_AFTERNOON_PHASE, LOAD_PHASE } from "../src/load-mode.ts";
import { FakeBroker } from "./helpers.ts";
import { FAKE_ENV } from "./fakes.ts";

const D = "2026-11-02";
const FIRST = Date.parse("2026-11-02T15:00:00.000Z"); // the open (14:30 UTC) and 30 minutes: 9:00 AM Central

async function setup(o: { gap?: number | null; cap?: number | null; phases?: Record<string, string>; store?: MemoryStore; at?: number } = {}) {
  const c = { ms: o.at ?? FIRST };
  const now = () => new Date(c.ms);
  const store = o.store ?? new MemoryStore();
  const broker = new FakeBroker();
  const say = async () => true;
  if (!o.store) {
    await ensureDay({ broker, store, now, say } as any, D);
    await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z", ...o.phases } });
  }
  const logged: Array<{ event: string; data: any }> = [];
  const gate = new OrderGate({ broker, store, view: new BrokerView(broker, () => c.ms), governor: new Governor(() => c.ms), now, say: say as any, note: () => undefined, log: (event, data) => void logged.push({ event, data }), firstEntryMinutesAfterOpen: 30, ...(o.gap !== undefined ? { firstEntriesGapSeconds: o.gap } : {}), ...(o.cap !== undefined ? { maxOpenPositions: o.cap } : {}) });
  const enter = (symbol: string) => gate.enter({ symbol, price: 50, tradeTime: new Date(c.ms - 200), stopPrice: 49.25, takeProfitPrice: 50.5 } as Signal);
  return { c, store, broker, gate, enter, logged };
}
const word = (r: { status: string; reason?: string }) => (r.status === "sent" ? "sent" : r.reason);

test("FIRST_ENTRIES_GAP_SECONDS: off by default and when absent; \"off\"; 1 to 30; anything else is off with a warning naming it", () => {
  for (const off of [undefined, "", " ", "off", "OFF"]) assert.deepEqual(parseFirstEntriesGap(off), { seconds: null, warning: null }, String(off));
  for (const ok of ["1", "3", " 30 "]) assert.deepEqual(parseFirstEntriesGap(ok), { seconds: Number(ok), warning: null });
  for (const bad of ["0", "31", "-3", "2.5", "3s", "three", "1e1", "0x3", "300"]) {
    const p = parseFirstEntriesGap(bad);
    assert.equal(p.seconds, null, bad);
    assert.match(p.warning ?? "", /^Setting FIRST_ENTRIES_GAP_SECONDS is ".+", not "off" or a whole number of seconds from 1 to 30: using the default, off$/);
  }
  assert.equal(loadSettings({ ...FAKE_ENV }).firstEntriesGapSeconds, null);
  assert.deepEqual(loadSettings({ ...FAKE_ENV }).warnings, []);
  assert.equal(loadSettings({ ...FAKE_ENV, FIRST_ENTRIES_GAP_SECONDS: "3" }).firstEntriesGapSeconds, 3);
  assert.equal(loadSettings({ ...FAKE_ENV, FIRST_ENTRIES_GAP_SECONDS: "3 s" }).warnings.length, 1);
});

test("fly.toml ships 3; the worker gives it to the gate; worker_started shows it", () => {
  const file = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");
  assert.match(file("../fly.toml"), /\n  FIRST_ENTRIES_GAP_SECONDS = "3"\n/);
  assert.match(file("../src/worker.ts"), /firstEntriesGapSeconds: deps\.settings\.firstEntriesGapSeconds \?\? null,/);
  assert.match(file("../src/main.ts"), /logWorkerStarted\([^}]*firstEntriesGapSeconds: settings\.firstEntriesGapSeconds === null \? "off" : settings\.firstEntriesGapSeconds,/);
});

test("the gap's arithmetic: only from the first entry time and for one minute; counted from the last entry", () => {
  const day = { phases: {}, openAt: new Date("2026-11-02T14:30:00Z") } as any;
  const left = (atMs: number, lastEntryMs: number | null, gapSeconds: number | null = 3) => firstEntriesGapLeftMs(day, { now: new Date(FIRST + atMs), firstEntryMinutes: 30, gapSeconds, lastEntryMs: lastEntryMs === null ? null : FIRST + lastEntryMs });
  assert.equal(left(0, null), 0);
  assert.equal(left(1_000, 0), 2_000);
  assert.equal(left(2_999, 0), 1);
  assert.equal(left(3_000, 0), 0);
  assert.equal(left(59_999, 59_000), 2_001);
  assert.equal(left(60_000, 59_000), 0, "the minute is over");
  assert.equal(left(-1, -500), 0);
  assert.equal(left(1_000, 0, null), 0, "off");
  assert.equal(firstEntriesGapLeftMs(null, { now: new Date(FIRST), firstEntryMinutes: 30, gapSeconds: 3, lastEntryMs: FIRST }), 0);
});

test("on: the first signal goes at once; those inside 3 s are refused, not queued; the first signal after it goes; at most 20 in the minute", async () => {
  const w = await setup({ gap: 3 });
  assert.equal(word(await w.enter("AAA")), "sent");
  assert.equal(word(await w.enter("BBB")), FIRST_ENTRIES_SPACED);
  w.c.ms = FIRST + 2_900;
  assert.equal(word(await w.enter("BBB")), FIRST_ENTRIES_SPACED);
  w.c.ms = FIRST + 3_000;
  assert.equal(word(await w.enter("CCC")), "sent", "a refused signal started no gap and holds no place");
  assert.equal(word(await w.enter("BBB")), FIRST_ENTRIES_SPACED);
  // A burst every half second for the whole minute.
  const v = await setup({ gap: 3 });
  let sent = 0;
  for (let i = 0; i < 120; i++) {
    v.c.ms = FIRST + i * 500;
    if (word(await v.enter(`S${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`)) === "sent") sent++;
  }
  assert.equal(sent, 20);
  // The minute over: no gap, though the last entry went 1 s before.
  const u = await setup({ gap: 3, at: FIRST + 59_000 });
  assert.equal(word(await u.enter("AAA")), "sent");
  assert.equal(word(await u.enter("BBB")), FIRST_ENTRIES_SPACED);
  u.c.ms = FIRST + 60_000;
  assert.equal(word(await u.enter("BBB")), "sent");
  assert.equal(word(await u.enter("CCC")), "sent");
});

test("signals that arrive together: exactly one goes", async () => {
  const w = await setup({ gap: 3 });
  const r = await Promise.all(["AAA", "BBB", "CCC", "DDD"].map((s) => w.enter(s)));
  assert.deepEqual(r.map(word), ["sent", FIRST_ENTRIES_SPACED, FIRST_ENTRIES_SPACED, FIRST_ENTRIES_SPACED]);
});

test("off (null, or not given): every signal goes, as before", async () => {
  for (const gap of [null, undefined]) {
    const w = await setup(gap === undefined ? {} : { gap });
    for (const s of ["AAA", "BBB", "CCC"]) assert.equal(word(await w.enter(s)), "sent");
  }
});

test("a full account still says the cap, inside the gap too; the gap never lets one past the cap", async () => {
  const w = await setup({ gap: 3, cap: 1 });
  assert.equal(word(await w.enter("AAA")), "sent");
  assert.equal(word(await w.enter("BBB")), OPEN_CAP_REACHED);
  w.c.ms = FIRST + 5_000;
  assert.equal(word(await w.enter("BBB")), OPEN_CAP_REACHED);
});

test("after a restart the last stored entry still counts; one Alpaca refused does not", async () => {
  const w = await setup({ gap: 3 });
  assert.equal(word(await w.enter("AAA")), "sent");
  await w.gate.settled();
  const again = await setup({ gap: 3, store: w.store, at: FIRST + 1_000 });
  again.broker.positions = w.broker.positions;
  assert.equal(word(await again.enter("BBB")), FIRST_ENTRIES_SPACED);
  await w.store.updateOrder(clientOrderIdFor(D, "AAA", 1), { status: "failed" });
  const third = await setup({ gap: 3, store: w.store, at: FIRST + 1_500 });
  assert.equal(word(await third.enter("BBB")), "sent");
});

test("never on a load day or in the afternoon load window", async () => {
  const cases: Array<Record<string, string>> = [{ [LOAD_PHASE]: "on" }, { [LOAD_AFTERNOON_PHASE]: new Date(FIRST - 60_000).toISOString() }];
  for (const phases of cases) {
    const w = await setup({ gap: 3, phases });
    const a = word(await w.enter("AAA"));
    const b = word(await w.enter("BBB"));
    assert.ok(a !== FIRST_ENTRIES_SPACED && b !== FIRST_ENTRIES_SPACED, `${a}, ${b}`);
  }
});

test("a refusal for the gap makes no database row of its own and no request: counted, one row a minute", async () => {
  const w = await setup({ gap: 3 });
  await w.enter("AAA");
  await w.gate.settled();
  const rows: any[] = [];
  const add = w.store.addRefusal.bind(w.store);
  w.store.addRefusal = async (r: any) => (rows.push(r), add(r));
  for (const s of ["BBB", "CCC", "DDD"]) assert.equal(word(await w.enter(s)), FIRST_ENTRIES_SPACED);
  assert.equal(rows.length, 0);
  await w.gate.flush();
  assert.deepEqual(rows.map((r) => [r.symbol, r.reason, r.detail.count]), [["(many)", FIRST_ENTRIES_SPACED, 3]]);
});
