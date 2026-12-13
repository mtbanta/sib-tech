// Piece 4 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md: "turns down" (section 4.4; Michael's answer 7, sticky; reading R4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig, settle, z } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { BusyPlaceholder } from "../src/strategy.ts";
import { TURN_DOWN_CONTROL, TURN_DOWN_PCT, isTurnedDown, parseTurnDownState, sameList } from "../src/turn-down.ts";
import { STORED_INFO_EVENTS } from "../src/run-log.ts";
import type { NameRead, Round } from "../src/shadow-watch.ts";

const D = "2026-11-02";
const OPEN = z("14:30:00").getTime();
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const tr = (symbol: string, price: number, ms: number) => ({ symbol, price, size: 100, time: new Date(ms).toISOString() });
// Twelve rising prints from `from`, one a second: enough to signal on the 12th (an uptick at or above the mean).
const warm = (s: BusyPlaceholder, symbol: string, from: number, at: number) => { const out = []; for (let i = 0; i < 12; i++) out.push(s.onTrade(tr(symbol, from + i * 0.01, at + i * 1000))); return out; };

test("the band: more than Y percent below the reference (the edge itself is not down); Y per preset", () => {
  assert.equal(isTurnedDown(99.5, 100, 0.5), false, "exactly 0.5 percent: not more than");
  assert.equal(isTurnedDown(99.49, 100, 0.5), true);
  assert.equal(isTurnedDown(101, 100, 0.5), false);
  assert.equal(isTurnedDown(0, 100, 0.5), false);
  assert.equal(isTurnedDown(99, 0, 0.5), false);
  assert.deepEqual(TURN_DOWN_PCT, { conservative: 0.5, aggressive: 1.0 });
});

test("the strategy: a name that turns down gets no signal until a new strategy (sticky, even after it recovers); others are unchanged; told once", () => {
  const told: string[] = [];
  const s = new BusyPlaceholder(["AAA", "BBB"], { turnDown: { refs: new Map([["AAA", 100], ["BBB", 50]]), pct: 0.5, onTurn: (sym) => void told.push(sym) } });
  assert.ok(warm(s, "AAA", 100, OPEN).at(-1), "AAA signals while above its band");
  assert.equal(s.onTrade(tr("AAA", 99.4, OPEN + 20_000)), null, "turns down");
  assert.deepEqual(told, ["AAA"]);
  // Recovers well above its reference: still nothing (sticky).
  const later = warm(s, "AAA", 101, OPEN + 40_000);
  assert.ok(later.every((x) => x === null));
  assert.equal(s.onTrade(tr("AAA", 99.0, OPEN + 60_000)), null);
  assert.deepEqual(told, ["AAA"], "told once only");
  assert.ok(warm(s, "BBB", 50, OPEN + 70_000).at(-1), "BBB unchanged");
  assert.deepEqual(s.turnedDown(), ["AAA"]);
  // A new strategy (the next list) starts clean.
  const next = new BusyPlaceholder(["AAA"], { turnDown: { refs: new Map([["AAA", 101]]), pct: 0.5 } });
  assert.ok(warm(next, "AAA", 101, OPEN + 100_000).at(-1));
});

test("the strategy: names already turned down (after a restart) stay blocked; a name with no reference has no turn-down; a throwing listener never breaks it", () => {
  const s = new BusyPlaceholder(["AAA", "CCC"], { turnDown: { refs: new Map([["AAA", 100]]), pct: 0.5, already: ["AAA"], onTurn: () => { throw new Error("boom"); } } });
  assert.ok(warm(s, "AAA", 100, OPEN).every((x) => x === null));
  assert.ok(warm(s, "CCC", 10, OPEN).at(-1), "no reference: as before");
  const t = new BusyPlaceholder(["DDD"], { turnDown: { refs: new Map([["DDD", 100]]), pct: 0.5, onTurn: () => { throw new Error("boom"); } } });
  assert.doesNotThrow(() => t.onTrade(tr("DDD", 98, OPEN)));
  assert.deepEqual(t.turnedDown(), ["DDD"]);
});

test("without the option the strategy is exactly as before", () => {
  const a = new BusyPlaceholder(["AAA"]);
  const b = new BusyPlaceholder(["AAA"], {});
  const prices = [100, 99, 98, 97, 96, 95, 94, 93, 92, 91, 90, 91, 92, 93, 80, 81, 82];
  prices.forEach((p, i) => assert.deepEqual(a.onTrade(tr("AAA", p, OPEN + i * 1000)), b.onTrade(tr("AAA", p, OPEN + i * 1000))));
});

test("the stored state: parsed field by field; applied only to the same list in the same order", () => {
  assert.equal(parseTurnDownState(null), null);
  assert.equal(parseTurnDownState({ list: ["A"], pct: 0, writtenAt: "x" }), null);
  assert.deepEqual(parseTurnDownState({ list: ["A", "B"], refs: { A: 10, B: -1, C: "x" }, turned: { A: "t", B: 3 }, pct: 0.5, writtenAt: "w" }), { list: ["A", "B"], refs: { A: 10 }, turned: { A: "t" }, pct: 0.5, writtenAt: "w" });
  assert.equal(sameList(["A", "B"], ["A", "B"]), true);
  assert.equal(sameList(["A", "B"], ["B", "A"]), false);
  assert.equal(sameList(["A"], ["A", "B"]), false);
  assert.ok(STORED_INFO_EVENTS.has("turned_down"));
});

// ---------------- through the worker ----------------

const read = (over: Partial<NameRead>): NameRead => ({ p: 50, tt: OPEN + 60_000, dayO: 50, dayT: `${D}T05:00:00Z`, dayV: 100_000, dayVW: 50, mT: null, mL: null, ...over });
function rounds(): Round[] {
  const out: Round[] = [];
  for (let t = OPEN; t <= OPEN + 15 * 60_000; t += 30_000) out.push({ at: t, ok: true, reads: new Map([["WAA", read({ p: 51, dayO: 50, tt: t, dayV: 5_000_000, dayVW: 50.5, mT: t - 30_000, mL: 50.5 })], ["WAB", read({ p: 102, dayO: 100, tt: t, dayV: 1_000, dayVW: 101, mT: t - 30_000, mL: 101 })]]) });
  return out;
}
const watch = () => ({ begin: () => undefined, onPass: () => undefined, result: () => ({ state: "ready" as const, rounds: rounds() }), freshRound: async () => undefined, dayOf: () => D, causes: () => ({}) });

async function listedMorning(o: { store?: MemoryStore; listTime?: number | null } = {}) {
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const store = o.store ?? new MemoryStore();
  const r = rig<FakeBroker, MemoryStore>({ store, liveList: ["WAA", "WAB"], log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }), ...(o.listTime === null ? {} : { liveListTime: o.listTime ?? 15 }), watchSet: async () => ({ symbols: ["WAA", "WAB"], names: {}, passFloor: 1 }), openWatch: watch() });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 250\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:45:00");
  await settle();
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return { r, logs, store };
}

test("the list step stores the reference prices (each name's opening price) with the list; a drop below the band: one row, no more entries for it", async () => {
  const { r, logs, store } = await listedMorning();
  const st = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
  assert.deepEqual(st.list, ["WAA", "WAB"]);
  assert.deepEqual(st.refs, { WAA: 50, WAB: 100 });
  assert.equal(st.pct, 0.5);
  await r.ramp("WAA", [51, 51.01, 51.02, 51.03, 51.04, 51.05, 51.06, 51.07, 51.08, 51.09, 51.1, 51.11, 51.12], "14:46:00");
  const before = r.broker.count("submitEntry");
  assert.ok(before > 0, "WAA trades above its band");
  await r.trade("WAA", 49.7, "14:47:00"); // 0.6 percent below 50
  assert.equal(logs.filter((l) => l.event === "turned_down").length, 1);
  await r.ramp("WAA", [51.2, 51.21, 51.22, 51.23, 51.24, 51.25, 51.26, 51.27, 51.28, 51.29, 51.3, 51.31, 51.32, 51.33], "14:48:00");
  assert.equal(r.broker.count("submitEntry"), before, "no new entry for WAA after it turned down, though it recovered");
  await settle();
  const after = parseTurnDownState(await store.getControl(TURN_DOWN_CONTROL(D)))!;
  assert.deepEqual(Object.keys(after.turned), ["WAA"]);
});

test("a position already held is not touched when its name turns down (no sale, no cancel)", async () => {
  const { r } = await listedMorning();
  await r.ramp("WAA", [51, 51.01, 51.02, 51.03, 51.04, 51.05, 51.06, 51.07, 51.08, 51.09, 51.1, 51.11, 51.12], "14:46:00");
  const sells = r.broker.count("submitSell");
  const cancels = r.broker.count("cancelOrder");
  await r.trade("WAA", 49.0, "14:47:00");
  await r.at("14:47:05");
  assert.equal(r.broker.count("submitSell"), sells);
  assert.equal(r.broker.count("cancelOrder"), cancels);
  assert.doesNotMatch(src("src/turn-down.ts") + src("src/strategy.ts"), /submitSell|cancelOrder|flatten/);
});

test("a restart keeps the names turned down for the same list", async () => {
  const store = new MemoryStore();
  const { r } = await listedMorning({ store });
  await r.trade("WAA", 49.0, "14:47:00");
  await settle();
  const r2 = rig<FakeBroker, MemoryStore>({ store, liveListTime: 15, watchSet: async () => { throw new Error("not again"); }, openWatch: watch() });
  r2.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r2.at("14:50:00");
  await r2.at("14:50:05");
  assert.deepEqual(r2.streamSymbols.at(-1), ["WAA", "WAB"]);
  const n = r2.broker.count("submitEntry");
  await r2.ramp("WAA", [51.2, 51.21, 51.22, 51.23, 51.24, 51.25, 51.26, 51.27, 51.28, 51.29, 51.3, 51.31, 51.32, 51.33], "14:51:00");
  assert.equal(r2.broker.count("submitEntry"), n, "WAA still blocked after the restart");
  await r2.at("14:52:00");
  await r2.ramp("WAB", [102, 102.01, 102.02, 102.03, 102.04, 102.05, 102.06, 102.07, 102.08, 102.09, 102.1, 102.11, 102.12], "14:52:00");
  assert.ok(r2.broker.count("submitEntry") > n, "WAB still trades");
});

test("switched off (no list time): no turn-down state, no rows; the strategy is built without the option", async () => {
  const { r, logs, store } = await listedMorning({ listTime: null });
  assert.equal(await store.getControl(TURN_DOWN_CONTROL(D)), null);
  await r.trade("BBB", 1, "14:47:00");
  assert.equal(logs.filter((l) => l.event === "turned_down").length, 0);
  assert.match(src("src/worker.ts"), /if \(!this\.listMode\(day\)\) return null;/);
});

test("a later list (another list than the stored one) has no turn-down; structure: the list step stores before the switch", () => {
  const w = src("src/worker.ts");
  assert.match(w, /if \(!c \|\| c\.date !== day\.tradeDate \|\| !c\.state \|\| !sameList\(c\.state\.list, symbols\)\) return null;/);
  assert.ok(w.indexOf("this.turnDownState = { date, state: td };") < w.indexOf("    // The switch first, with no wait: from here no signal comes from a name that is not on the list."));
});

test("the first print on the list that is below the band never signals, even an uptick on prices carried from the provisional stream", () => {
  const old = new BusyPlaceholder(["AAA"]);
  for (let i = 0; i < 12; i++) old.onTrade(tr("AAA", 98 + i * 0.01, OPEN + i * 1000));
  const told: string[] = [];
  const next = new BusyPlaceholder(["AAA"], { turnDown: { refs: new Map([["AAA", 100]]), pct: 0.5, onTurn: (s) => void told.push(s) } });
  assert.equal(next.carryPricesFrom(old), 1);
  assert.equal(next.onTrade(tr("AAA", 98.5, OPEN + 13_000)), null, "an uptick above the mean, but 1.5 percent below the reference");
  assert.deepEqual(told, ["AAA"]);
  // Without the turn-down the same print would have signalled.
  const plain = new BusyPlaceholder(["AAA"]);
  plain.carryPricesFrom(old);
  assert.ok(plain.onTrade(tr("AAA", 98.5, OPEN + 13_000)));
});
