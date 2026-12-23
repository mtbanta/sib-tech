// Michael's request of 2026-12-02: "the screen skips names priced above the day's largest position". On 2026-12-02 two of the 20
// listed names (priced about 266 and above, against a 250 dollar largest position) did not trade that day. The screen now passes over a name
// whose last close is above the day's decided largest position, before the list is cut to size, so the list is filled from the remaining names in rank order.
// The gate is not touched. Research input for a human decision, never an instruction to act.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_SCREEN, TRADABLE_SPARE, priceCeilingFor, priceSkipLine, screen, screenLiveList, screenWithSkips, type Bar } from "../src/screen.ts";
import { LOAD_SCREEN } from "../src/load-mode.ts";
import { STORED_INFO_EVENTS, makeLogAndStore } from "../src/run-log.ts";
import { MemoryStore } from "../src/store.ts";
import { SUGGESTED_LIMITS } from "../src/limits.ts";
import { rig, D, settle } from "./rig.ts";
import type { FakeBroker } from "./helpers.ts";

// Five sessions at one close; `last` is the last session's volume (the normal screen ranks by last volume over the earlier average).
const bars = (c: number, v: number, last = v): Bar[] => Array.from({ length: 5 }, (_, i) => ({ t: `2026-11-2${i}`, o: c, h: c, l: c, c, v: i === 4 ? last : v }));
// A name with a given close and rank weight: a higher `ratio` ranks it higher on a normal day.
const named = (c: number, ratio: number): Bar[] => bars(c, 2_000_000, 2_000_000 * ratio);

// ---------- screen() with a price ceiling ----------
test("screen() with a ceiling: names above it are skipped, the list is filled from the remaining names in rank order, and the order is otherwise unchanged", () => {
  const m = new Map<string, Bar[]>([
    ["A", named(100, 9)],
    ["DEAR1", named(266, 8)],
    ["B", named(120, 7)],
    ["DEAR2", named(300, 6)],
    ["C", named(80, 5)],
    ["D", named(90, 4)],
  ]);
  const opts = { ...DEFAULT_SCREEN, listSize: 3 };
  assert.deepEqual(screen(m, opts).map((c) => c.symbol), ["A", "DEAR1", "B"], "no ceiling: today's list");
  const capped = screenWithSkips(m, { ...opts, priceCeilingUsd: 250 });
  assert.deepEqual(capped.list.map((c) => c.symbol), ["A", "B", "C"], "the dear names are passed over and the list is filled from the remaining names in rank order");
  assert.deepEqual(capped.skippedForPrice.map((s) => [s.symbol, s.lastClose]), [["DEAR1", 266], ["DEAR2", 300]]);
  assert.deepEqual(screen(m, { ...opts, priceCeilingUsd: 250 }).map((c) => c.symbol), ["A", "B", "C"], "screen() gives the same list");
  // A dear name ranked after the list filled is not looked at, so not counted as skipped.
  const m2 = new Map(m);
  m2.set("DEAR3", named(400, 1));
  assert.deepEqual(screenWithSkips(m2, { ...opts, priceCeilingUsd: 250 }).skippedForPrice.map((s) => s.symbol), ["DEAR1", "DEAR2"]);
});

test("screen() with a ceiling: a name exactly at the ceiling is kept (skip only when the last close is above it)", () => {
  const m = new Map<string, Bar[]>([["AT", named(250, 9)], ["OVER", named(250.01, 8)], ["LOW", named(50, 7)]]);
  const r = screenWithSkips(m, { ...DEFAULT_SCREEN, listSize: 5, priceCeilingUsd: 250 });
  assert.deepEqual(r.list.map((c) => c.symbol), ["AT", "LOW"]);
  assert.deepEqual(r.skippedForPrice.map((s) => s.symbol), ["OVER"]);
});

test("screen() with a ceiling: ties still break by symbol, and a missing or invalid ceiling is no ceiling", () => {
  const m = new Map<string, Bar[]>([["ZED", named(100, 5)], ["ABC", named(100, 5)], ["MID", named(260, 5)], ["QQ", named(40, 5)]]);
  assert.deepEqual(screen(m, { ...DEFAULT_SCREEN, priceCeilingUsd: 250 }).map((c) => c.symbol), ["ABC", "QQ", "ZED"]);
  for (const bad of [undefined, 0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const o = bad === undefined ? { ...DEFAULT_SCREEN } : { ...DEFAULT_SCREEN, priceCeilingUsd: bad };
    assert.deepEqual(screen(m, o).map((c) => c.symbol), ["ABC", "MID", "QQ", "ZED"], `ceiling ${bad}: no ceiling`);
  }
});

test("a load list is unchanged at a 250 dollar largest position (the cheap band, at most 35 dollars, is already under it)", async () => {
  const m = new Map<string, Bar[]>([
    ["CHEAP_BIG", bars(10, 9_000_000)],
    ["CHEAP_TOP", bars(35, 8_000_000)],
    ["CHEAP_SMALL", bars(20, 1_000_000, 3_000_000)],
    ["DEAR", bars(150, 50_000_000)],
    ["PENNY", bars(2, 90_000_000)],
  ]);
  const plain = screen(m, LOAD_SCREEN).map((c) => c.symbol);
  assert.deepEqual(plain, ["CHEAP_BIG", "CHEAP_TOP", "CHEAP_SMALL"]);
  const capped = screenWithSkips(m, { ...LOAD_SCREEN, priceCeilingUsd: 250 });
  assert.deepEqual(capped.list.map((c) => c.symbol), plain);
  assert.deepEqual(capped.skippedForPrice, []);
  const viaList = await screenLiveList({ bars: m, base: LOAD_SCREEN, size: 30, load: true, priceCeilingUsd: 250, tradable: async () => true });
  assert.deepEqual(viaList, { symbols: plain, skippedForPrice: [] });
});

// ---------- the live list step (main.ts calls screenLiveList) ----------
test("screenLiveList: the ceiling is applied before the cut, the list is filled from the remaining ranked names, the skipped count stops at the last name listed, no tradable check for a skipped name", async () => {
  const m = new Map<string, Bar[]>();
  // 25 names ranked R00 (highest) to R24; R01 and R05 are dear; R10 is dear too, among the spares after the last name listed; far
  // down, R23 is dear (beyond the spares).
  const dear = new Set([1, 5, 10, 23]);
  for (let i = 0; i < 25; i++) m.set(`R${String(i).padStart(2, "0")}`, named(dear.has(i) ? 300 : 100, 100 - i));
  const asked: string[] = [];
  const logs: Array<[string, string, Record<string, unknown> | undefined]> = [];
  const r = await screenLiveList({ bars: m, base: DEFAULT_SCREEN, size: 4, load: false, priceCeilingUsd: 250, tradable: async (s) => (asked.push(s), s !== "R02"), log: (l, e, d) => logs.push([l, e, d]) });
  assert.deepEqual(r.symbols, ["R00", "R03", "R04", "R06"], "R01 and R05 skipped for price, R02 not tradable, the next ranked fill in");
  assert.deepEqual(r.skippedForPrice, [{ symbol: "R01", lastClose: 300 }, { symbol: "R05", lastClose: 300 }], "R10 and R23 are beyond the last listed name: not counted");
  assert.ok(!asked.includes("R01") && !asked.includes("R05") && !asked.includes("R10"), "a skipped name is never checked at Alpaca");
  assert.ok(asked.length <= 4 + TRADABLE_SPARE, "the tradable checks keep their upper bound");
  assert.deepEqual(logs, [["info", "screen_not_tradable", { load: false, dropped: ["R02"], unchecked: [] }]], "screen_not_tradable is unchanged");
  // No ceiling: today's list, nothing skipped.
  const plain = await screenLiveList({ bars: m, base: DEFAULT_SCREEN, size: 4, load: false, tradable: async () => true });
  assert.deepEqual(plain, { symbols: ["R00", "R01", "R02", "R03"], skippedForPrice: [] });
  // A list that does not fill: every skipped name counts (all were looked at).
  const short = await screenLiveList({ bars: m, base: DEFAULT_SCREEN, size: 30, load: false, priceCeilingUsd: 250, tradable: async () => true });
  assert.equal(short.symbols.length, 21);
  assert.deepEqual(short.skippedForPrice.map((s) => s.symbol), ["R01", "R05", "R10", "R23"]);
});

test("main.ts passes the worker's price ceiling to the screen (structure)", () => {
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /async function buildLiveList\(opts: \{ load\?: boolean; priceCeilingUsd\?: number \}/);
  assert.match(main, /screenLiveList\(\{[^}]*\.\.\.\(opts\.priceCeilingUsd !== undefined \? \{ priceCeilingUsd: opts\.priceCeilingUsd \} : \{\}\)/);
  assert.match(main, /return \{ symbols, skippedForPrice,/);
});

// ---------- the day's decided limit ----------
test("priceCeilingFor: only a decided largest position counts, read from the day's limits (not the suggestion)", () => {
  const limits = { ...SUGGESTED_LIMITS, maxPositionUsd: 250 };
  assert.deepEqual(priceCeilingFor({ decided: { position: true }, limits }), { ceilingUsd: 250 });
  assert.equal(priceCeilingFor({ decided: {}, limits }).ceilingUsd, null);
  assert.equal(priceCeilingFor({ decided: { position: false, loss: true }, limits }).ceilingUsd, null);
  assert.equal(priceCeilingFor(null).ceilingUsd, null);
  assert.deepEqual(priceCeilingFor({ decided: { position: true }, limits: { maxPositionUsd: Number.NaN } }), { ceilingUsd: null, why: "the stored largest position is not a positive number" });
});

// A normal morning: the evening post, Michael's commands, then the clock to the 8:15 AM screen (14:15 UTC on D).
async function morning(commands: string | null, opts: { screenSkips?: Array<{ symbol: string; lastClose: number }>; store?: MemoryStore } = {}) {
  const logs: Array<{ event: string; data?: Record<string, unknown> }> = [];
  const r = rig<FakeBroker, MemoryStore>({ liveList: ["BBB", "CCC"], log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }), ...(opts.screenSkips ? { screenSkips: opts.screenSkips } : {}), ...(opts.store ? { store: opts.store } : {}) });
  await r.at("2026-11-01T22:10:00Z");
  if (commands) r.ownerSays(commands, "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("14:15:00");
  await settle();
  return { r, rows: () => logs.filter((l) => l.event === "screen_price_ceiling") };
}

test("the worker's screen passes the day's decided largest position (250), not the suggestion (1000), and stores one row", async () => {
  const { r, rows } = await morning("position 250\napprove");
  const day = (await r.store.getDay(D))!;
  assert.equal(day.suggested.maxPositionUsd, 1000, "the suggestion differs from the decided limit");
  assert.ok(day.phases.screen, "the screen ran");
  assert.deepEqual(r.screenOpts, [{ priceCeilingUsd: 250 }]);
  assert.deepEqual(rows(), [{ event: "screen_price_ceiling", data: { date: D, kind: "morning", load: false, ceilingUsd: 250, skipped: [] } }]);
});

test("a limit set by command alone (position decided, others still pending) is the ceiling too", async () => {
  const { r } = await morning("position 300");
  assert.equal((await r.store.getDay(D))!.status, "pending");
  assert.deepEqual(r.screenOpts, [{ priceCeilingUsd: 300 }]);
});

test("undecided at the screen: no price ceiling (today's call), and one row saying why", async () => {
  const { r, rows } = await morning("loss 150");
  const day = (await r.store.getDay(D))!;
  assert.equal(day.decided.position, undefined);
  assert.equal(day.limits.maxPositionUsd, 1000);
  assert.deepEqual(r.screenOpts, [undefined], "the screen is called as before");
  assert.deepEqual(rows(), [{ event: "screen_price_ceiling", data: { date: D, kind: "morning", load: false, ceilingUsd: null, why: "the largest position is not decided yet" } }]);
});

test("a day that cannot be read at the screen: no ceiling, the screen still runs, one row", async () => {
  const { r, rows } = await morning("position 250\napprove");
  const w = r.worker as unknown as { screenPhase(date: string, load?: boolean): Promise<void>; priceCeilingLogged: Set<string> };
  w.priceCeilingLogged.clear();
  const realGet = r.store.getDay.bind(r.store);
  let failOnce = true;
  r.store.getDay = async (d: string) => { if (failOnce) { failOnce = false; throw new Error("database down"); } return realGet(d); };
  await w.screenPhase(D, false);
  assert.deepEqual(r.screenOpts.at(-1), undefined);
  assert.deepEqual(rows().at(-1), { event: "screen_price_ceiling", data: { date: D, kind: "morning", load: false, ceilingUsd: null, why: "the day record could not be read" } });
});

test("the row is logged once a day per screen kind (a screen run again the same day does not repeat it)", async () => {
  const { r, rows } = await morning("position 250\napprove");
  const w = r.worker as unknown as { screenPhase(date: string, load?: boolean): Promise<void> };
  await w.screenPhase(D, false);
  assert.equal(r.screenOpts.length, 2, "the screen ran twice");
  assert.equal(rows().length, 1);
});

test("the row is stored in the run log (not only Fly's log)", async () => {
  assert.ok(STORED_INFO_EVENTS.has("screen_price_ceiling"));
  const store = new MemoryStore();
  const logAndStore = makeLogAndStore(() => undefined, store, (s: string) => s);
  logAndStore("info", "screen_price_ceiling", { date: D, kind: "morning", load: false, ceilingUsd: 250, skipped: [{ symbol: "DEAR", lastClose: 266 }] });
  await settle();
  assert.deepEqual(store.events, [{ level: "info", event: "screen_price_ceiling", data: { date: D, kind: "morning", load: false, ceilingUsd: 250, skipped: [{ symbol: "DEAR", lastClose: 266 }] } }], "stored with the skipped names");
});

// ---------- the live list post ----------
test("the live list post: one short line before the footer only when names were skipped; byte for byte unchanged otherwise", async () => {
  const none = await morning("position 250\napprove");
  assert.equal(none.r.said("trading").find((t) => t.startsWith("**Today's list")), "**Today's list: 2 names**\nBBB  CCC\n`help list` explains the rule and the skips.\nPaper trading only.");
  const two = await morning("position 250\napprove", { screenSkips: [{ symbol: "DEAR1", lastClose: 266 }, { symbol: "DEAR2", lastClose: 301 }] });
  assert.equal(two.r.said("trading").find((t) => t.startsWith("**Today's list")), "**Today's list: 2 names**\nBBB  CCC\nSkipped for price (above the 250 dollar largest position): 2 names.\n`help list` explains the rule and the skips.\nPaper trading only.");
  assert.deepEqual(two.rows()[0]!.data!.skipped, [{ symbol: "DEAR1", lastClose: 266 }, { symbol: "DEAR2", lastClose: 301 }], "the row names them");
  const one = await morning("position 250\napprove", { screenSkips: [{ symbol: "DEAR1", lastClose: 266 }] });
  assert.match(one.r.said("trading").find((t) => t.startsWith("**Today's list"))!, /: 1 name\.\n`help list` explains the rule and the skips\.\nPaper trading only\.$/);
  assert.equal(priceSkipLine(0, 250), "");
  assert.equal(priceSkipLine(3, null), "", "no ceiling: no line");
});

// ---------- the afternoon load window's screen ----------
test("the afternoon load window's screen passes the same ceiling with the cheap band", async () => {
  const { r, rows } = await morning("position 250\napprove");
  const w = r.worker as unknown as { afternoonLoadList(date: string): Promise<unknown> };
  await w.afternoonLoadList(D).catch(() => undefined); // not paused here: it stops after the screen, changing nothing
  assert.deepEqual(r.screenOpts.at(-1), { load: true, priceCeilingUsd: 250 });
  assert.deepEqual(rows().map((x) => x.data!.kind), ["morning", "afternoon"]);
});

// ---------- logging kept as it was (group 1 round 1's uncaught breaks R20, R21, R28) ----------
test("screenLiveList logs screen_not_tradable with the load flag, info when any name was dropped, warn when names were only unchecked", async () => {
  const m = new Map<string, Bar[]>();
  for (let i = 0; i < 6; i++) m.set(`L${i}`, bars(10 + i, 9_000_000 - i * 100_000));
  const logs: Array<[string, string, Record<string, unknown> | undefined]> = [];
  const log = (l: "info" | "warn" | "error", e: string, d?: Record<string, unknown>) => void logs.push([l, e, d]);
  await screenLiveList({ bars: m, base: LOAD_SCREEN, size: 3, load: true, priceCeilingUsd: 250, tradable: async (s) => s !== "L0", log });
  assert.deepEqual(logs, [["info", "screen_not_tradable", { load: true, dropped: ["L0"], unchecked: [] }]]);
  logs.length = 0;
  await screenLiveList({ bars: m, base: LOAD_SCREEN, size: 3, load: true, tradable: async (s) => { if (s === "L1") throw new Error("no answer"); return true; }, log });
  assert.deepEqual(logs, [["warn", "screen_not_tradable", { load: true, dropped: [], unchecked: ["L1"] }]]);
});

test("the afternoon row is stored even when the window was cancelled during its screen", async () => {
  const { r, rows } = await morning("position 250\napprove");
  const w = r.worker as unknown as { afternoonLoadList(date: string, cancelled: () => boolean): Promise<unknown> };
  const out = await w.afternoonLoadList(D, () => true).catch(() => "threw");
  assert.equal(out, null, "a cancelled window stops right after its screen");
  assert.deepEqual(rows().map((x) => x.data!.kind), ["morning", "afternoon"]);
});
