// The first entry time on a normal day (Michael's decision of 2026-12-02, option B of builds/c2-proposal-2026-12-02-slow-fill-stop.md, default
// "10 minutes after the open (8:40 AM CT on a regular day), counted from Alpaca's open"): one deploy-time setting, FIRST_ENTRY_MINUTES_AFTER_OPEN,
// stored in `worker_started`, shown in the morning and Armed lines and in status; load days and load windows unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_FIRST_ENTRY_MINUTES_AFTER_OPEN, MAX_FIRST_ENTRY_MINUTES_AFTER_OPEN, MIN_FIRST_ENTRY_MINUTES_AFTER_OPEN, loadSettings, parseFirstEntryMinutes } from "../src/config.ts";
import { checkEntry, MIN_MINUTES_AFTER_OPEN, SUGGESTED_LIMITS, type EntryContext } from "../src/limits.ts";
import { firstEntryClock, firstEntryMinutes } from "../src/first-entry.ts";
import { armedLine, formatMorningLine } from "../src/morning.ts";
import { firstEntryStatus } from "../src/commands.ts";
import { logWorkerStarted } from "../src/start-note.ts";
import { makeLogAndStore } from "../src/run-log.ts";
import { MemoryStore, type DayRecord } from "../src/store.ts";
import { FAKE_ENV } from "./fakes.ts";
import { D, rig, settle, z } from "./rig.ts";

const day = (over: Partial<DayRecord> = {}): DayRecord => ({ tradeDate: D, isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00"), status: "approved", dayStartEquity: 20000, suggested: SUGGESTED_LIMITS, limits: SUGGESTED_LIMITS, decided: { position: true, loss: true, trades: true, cap: true }, liveList: [], phases: {}, ...over });

// ---------------- the setting ----------------

test("the setting: default 10; a whole number from 5 to 60; anything else is the default with a warning naming the setting", () => {
  assert.equal(DEFAULT_FIRST_ENTRY_MINUTES_AFTER_OPEN, 10);
  assert.equal(MIN_FIRST_ENTRY_MINUTES_AFTER_OPEN, MIN_MINUTES_AFTER_OPEN, "never below the gate's own floor");
  assert.equal(MAX_FIRST_ENTRY_MINUTES_AFTER_OPEN, 60);
  assert.deepEqual(parseFirstEntryMinutes(undefined), { minutes: 10, warning: null });
  assert.deepEqual(parseFirstEntryMinutes("  "), { minutes: 10, warning: null });
  for (const ok of ["5", "10", " 12 ", "60"]) assert.deepEqual(parseFirstEntryMinutes(ok), { minutes: Number(ok.trim()), warning: null }, ok);
  for (const bad of ["4", "0", "61", "-10", "10.5", "abc", "1e1", "0x0a", "123456789012345678901234567890"]) {
    const p = parseFirstEntryMinutes(bad);
    assert.equal(p.minutes, 10, bad);
    assert.match(p.warning ?? "", /^Setting FIRST_ENTRY_MINUTES_AFTER_OPEN is ".{1,23}", not a whole number from 5 to 60: using the default, 10$/, bad);
  }
});

test("loadSettings: the value in use, and its warning beside the close-out's", () => {
  assert.equal(loadSettings({ ...FAKE_ENV }).firstEntryMinutesAfterOpen, 10);
  assert.equal(loadSettings({ ...FAKE_ENV, FIRST_ENTRY_MINUTES_AFTER_OPEN: "15" }).firstEntryMinutesAfterOpen, 15);
  const bad = loadSettings({ ...FAKE_ENV, FIRST_ENTRY_MINUTES_AFTER_OPEN: "3" });
  assert.equal(bad.firstEntryMinutesAfterOpen, 10);
  assert.equal(bad.warnings.length, 1);
  const both = loadSettings({ ...FAKE_ENV, FIRST_ENTRY_MINUTES_AFTER_OPEN: "x", CLOSEOUT_MINUTES_BEFORE_CLOSE: "y" });
  assert.equal(both.warnings.length, 2);
  assert.ok(both.warnings[0]!.includes("CLOSEOUT_MINUTES_BEFORE_CLOSE") && both.warnings[1]!.includes("FIRST_ENTRY_MINUTES_AFTER_OPEN"));
});

// Friday 2026-12-18 release (Michael's decision 1 of 2026-12-16 evening): the after-open list switched on.
test("fly.toml sets it to 30 (9:00 AM Central; Michael's decision 1 of 2026-12-16 evening, \"first entries 9:00 (30 minutes)\")", () => {
  const toml = readFileSync(new URL("../fly.toml", import.meta.url), "utf8");
  assert.match(toml, /\n  FIRST_ENTRY_MINUTES_AFTER_OPEN = "30"\n/);
});

test("worker_started stores the value in use", async () => {
  const store = new MemoryStore();
  const out = makeLogAndStore(() => undefined, store, (t) => t);
  logWorkerStarted(out, { feed: "iex", closeoutMinutesBeforeClose: 15, firstEntryMinutesAfterOpen: 10, recentStarts: 1, deploy: true });
  await settle();
  assert.equal(store.events.at(-1)!.event, "worker_started");
  assert.equal(store.events.at(-1)!.data?.firstEntryMinutesAfterOpen, 10);
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.match(main, /logWorkerStarted\(logAndStore, \{[^}]*firstEntryMinutesAfterOpen: settings\.firstEntryMinutesAfterOpen,/);
});

// ---------------- the rule ----------------

const base: EntryContext = {
  symbol: "AAPL", price: 100, limits: SUGGESTED_LIMITS, stopFlag: false, marketOpen: true, minutesSinceOpen: 60, minutesToClose: 300,
  tradesLastMinute: 0, heldSymbols: new Set(), dayStartEquity: 20000, equity: 20000, grossExposure: 0, priceAgeSeconds: 2,
};
const reason = (over: Partial<EntryContext>) => { const d = checkEntry({ ...base, ...over }); return d.ok ? "ok" : d.reason; };

test("checkEntry: no entry before the first entry minute; from it, the next checks decide; never below the floor of 5", () => {
  assert.equal(reason({ minutesSinceOpen: 9.99, firstEntryMinutes: 10 }), "first minutes of the session");
  assert.equal(reason({ minutesSinceOpen: 10, firstEntryMinutes: 10 }), "ok");
  assert.equal(reason({ minutesSinceOpen: 7, firstEntryMinutes: 10 }), "first minutes of the session");
  assert.equal(reason({ minutesSinceOpen: 7 }), "ok", "not given: the old 5 minutes");
  assert.equal(reason({ minutesSinceOpen: 4.9 }), "first minutes of the session");
  assert.equal(reason({ minutesSinceOpen: 4.9, firstEntryMinutes: 2 }), "first minutes of the session", "a smaller value never goes below 5");
  assert.equal(reason({ minutesSinceOpen: 4.9, firstEntryMinutes: Number.NaN }), "first minutes of the session", "not a number: never below the floor");
  assert.equal(reason({ minutesSinceOpen: 7, firstEntryMinutes: Number.POSITIVE_INFINITY }), "ok", "not finite: the floor, 5");
  assert.equal(reason({ minutesSinceOpen: 30, firstEntryMinutes: 45 }), "first minutes of the session");
  // The stop flag and the approval still come first.
  assert.equal(reason({ minutesSinceOpen: 7, firstEntryMinutes: 10, stopFlag: true }), "stop flag is set");
  assert.equal(reason({ minutesSinceOpen: 7, firstEntryMinutes: 10, limits: null }), "no limits approved for today");
});

test("firstEntryMinutes: the setting on a normal day; 5 on a load day (on or ended) or without a setting", () => {
  assert.equal(firstEntryMinutes(day(), 10), 10);
  assert.equal(firstEntryMinutes(day(), 25), 25);
  assert.equal(firstEntryMinutes(day(), 3), 5);
  assert.equal(firstEntryMinutes(day(), undefined), 5);
  assert.equal(firstEntryMinutes(day({ phases: { load: "on" } }), 10), 5);
  assert.equal(firstEntryMinutes(day({ phases: { load: "ended" } }), 10), 5);
  assert.equal(firstEntryMinutes(day({ phases: { load: "off" } }), 10), 10);
  assert.equal(firstEntryMinutes(null, 10), 10);
});

test("firstEntryClock: counted from Alpaca's open (a late open moves it); nothing on a load day or without the setting", () => {
  assert.equal(firstEntryClock(day(), 10), "8:40 AM CT");
  assert.equal(firstEntryClock(day({ openAt: z("15:30:00") }), 10), "9:40 AM CT");
  assert.equal(firstEntryClock(day(), 15), "8:45 AM CT");
  assert.equal(firstEntryClock(day({ phases: { load: "on" } }), 10), null);
  assert.equal(firstEntryClock(day({ phases: { load: "ended" } }), 10), null);
  assert.equal(firstEntryClock(day(), undefined), null);
  assert.equal(firstEntryClock(day({ openAt: null }), 10), null);
});

// ---------------- the lines ----------------

test("the morning line and Armed name the first entry on a normal day, not on a load day", () => {
  const m = formatMorningLine(day(), [], 10);
  assert.ok(m.includes("\n- Armed at 8:25 AM CT, market opens 8:30 AM CT\n- First entry 8:40 AM CT\nChange a limit"), m);
  assert.ok(!/first entry/i.test(formatMorningLine(day({ phases: { load: "on" } }), [], 10)));
  assert.ok(!/first entry/i.test(formatMorningLine(day(), [])), "without the setting: as before");
  assert.equal(armedLine(day(), 1, 20000, 10), "**Armed for Monday 2026-11-02**\n- Borrowing cap 1, long only\n- The day starts at $20,000.00\n- First entry 8:40 AM CT");
  assert.ok(!armedLine(day({ phases: { load: "on" } }), 1, 20000, 10).includes("first entry"));
  assert.ok(!armedLine(day({ phases: { load: "ended" } }), 1, 20000, 10).includes("first entry"));
  assert.equal(armedLine(day(), 1, 20000), "**Armed for Monday 2026-11-02**\n- Borrowing cap 1, long only\n- The day starts at $20,000.00");
});

test("status names the first entry on a normal day, not on a load day", () => {
  assert.equal(firstEntryStatus(day(), 10), "Entries from 8:40 AM CT today (10 minutes after the open)");
  // Group 1, round 3: the minutes come from the setting, not a fixed 10.
  assert.equal(firstEntryStatus(day(), 15), "Entries from 8:45 AM CT today (15 minutes after the open)");
  assert.equal(firstEntryStatus(day({ phases: { load: "on" } }), 10), "");
});

// ---------------- the worker, end to end ----------------

async function armedDay(opts: { firstEntryMinutes?: number } = {}) {
  const r = rig({ midday: false, ...opts });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 500", "2026-11-01T22:20:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:10Z");
  await r.at("2026-11-01T22:20:20Z");
  await r.at("13:30:00");
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.broker.clock = { ...r.broker.clock, isOpen: true };
  return r;
}

test("worker, default setting: the morning and Armed lines say 8:40; an 8:36 signal is refused; an 8:41 signal is sent; status says it", async () => {
  const r = await armedDay();
  assert.ok(r.said("commands").some((t) => t.startsWith("**Good morning") && t.includes("\n- First entry 8:40 AM CT\n")), r.said("commands").join(" | "));
  assert.ok(r.said("commands").some((t) => t.startsWith("**Armed for Monday 2026-11-02") && t.includes("\n- First entry 8:40 AM CT")));
  await r.at("14:35:55");
  await r.ramp("AAA", [...Array(12).fill(100), 101], "14:36:00");
  await settle();
  assert.equal(r.broker.calls.filter((c) => c.fn === "submitEntry").length, 0, "no entry before 8:40");
  const refusals = await r.store.listRefusals(D);
  assert.ok(refusals.some((x) => x.symbol === "AAA" && x.reason === "first minutes of the session"), JSON.stringify(refusals.map((x) => x.reason)));
  await r.at("14:40:55");
  await r.ramp("BBB", [...Array(12).fill(50), 51], "14:41:00");
  await settle();
  const sent = r.broker.calls.filter((c) => c.fn === "submitEntry");
  assert.equal(sent.length, 1, "the first entry after 8:40");
  assert.equal((sent[0]!.args[0] as any).symbol, "BBB");
  r.ownerSays("status", "14:42:00");
  await r.at("14:42:10");
  await settle();
  assert.ok(r.said("commands").at(-1)!.includes("Entries from 8:40 AM CT today (10 minutes after the open)"), r.said("commands").at(-1)!);
});

test("worker, a load day: unchanged (the load window at 8:45; no first-entry line in Armed or status)", async () => {
  const r = rig({ midday: false });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 500\nload on\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:20Z");
  await r.at("13:30:00");
  await r.at("14:15:00");
  await r.at("14:25:00");
  assert.ok(r.said("commands").some((t) => t.startsWith("**Armed for Monday 2026-11-02") && t.includes("Load day")));
  assert.ok(!r.said("commands").some((t) => t.includes("first entry 8:40")));
  r.broker.clock = { ...r.broker.clock, isOpen: true };
  r.ownerSays("status", "14:26:00");
  await r.at("14:26:10");
  await settle();
  assert.ok(!r.said("commands").at(-1)!.includes("Entries from"), r.said("commands").at(-1)!);
});

test("group 2, round 1: status names it only on an approved day (a pending or lapsed day has no entries to start)", async () => {
  // Pending: the request is out, nothing approved yet.
  const r = rig({ midday: false });
  await r.at("2026-11-01T22:10:00Z");
  await r.at("13:00:00"); // Monday 8:00 AM New York: Monday's day is pending (nothing approved)
  assert.equal((await r.store.getDay(D))!.status, "pending");
  r.ownerSays("status", "13:01:00");
  await r.at("13:01:10");
  await settle();
  // Lapsed: still undecided at the open.
  await r.at("14:31:00");
  assert.equal((await r.store.getDay(D))!.status, "lapsed");
  r.ownerSays("status", "14:32:00");
  await r.at("14:32:10");
  await settle();
  const statuses = r.said("commands").filter((t) => t.startsWith("**Status**"));
  assert.ok(statuses.length >= 2, String(statuses.length));
  for (const s of statuses) assert.ok(!s.includes("Entries from"), s);
  const src = readFileSync(new URL("../src/commands.ts", import.meta.url), "utf8");
  // Piece 3 fix (b) of 2026-12-13 (evening): the same approved-day condition; the line gives way to the hold's line while the hold refuses.
  assert.ok(src.includes('day && day.isTradingDay && day.status === "approved" ? (hold && hold.kind !== "pending" ? "" : firstEntryStatus(day, this.d.settings.firstEntryMinutesAfterOpen, liveListMinutes(this.d.settings))) : "",'));
});

test("group 1, round 1: the resume reply names the first entry time on a normal day (before the open, and between the open and it)", async () => {
  const r = await armedDay();
  const reply = async (text: string, t: string) => { const before = r.said("commands").length; r.ownerSays(text, t); await r.at(t.replace(/:00$/, ":10")); await settle(); return r.said("commands").slice(before).join(" | "); };
  r.broker.clock = { ...r.broker.clock, isOpen: false };
  await reply("stop", "14:26:00");
  assert.ok((await reply("resume", "14:27:00")).includes("Stop cleared. Today's limits are approved, so entries can start at 8:40 AM CT (the first entry time)."));
  r.broker.clock = { ...r.broker.clock, isOpen: true };
  await reply("stop", "14:31:00");
  assert.ok((await reply("resume", "14:32:00")).includes("Stop cleared. Entries start at 8:40 AM CT (the first entry time)."));
  await reply("stop", "14:40:00");
  assert.ok((await reply("resume", "14:41:00")).includes("Stop cleared. Entries resume now under today's approved limits."));
});

test("group 1, round 1: on a load day the resume reply is unchanged", async () => {
  const r = rig({ midday: false });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("position 500\nload on\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:20Z");
  await r.at("13:30:00"); await r.at("14:15:00"); await r.at("14:25:00");
  r.ownerSays("stop", "14:26:00"); await r.at("14:26:10"); await settle();
  const before = r.said("commands").length;
  r.ownerSays("resume", "14:27:00"); await r.at("14:27:10"); await settle();
  const said = r.said("commands").slice(before).join(" | ");
  assert.ok(said.includes("it is a load day, so entries start at 8:45 AM CT.") && !said.includes("first entry time"), said);
});

test("structure: the worker gives the gate and the morning steps the setting", () => {
  const w = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.ok(w.includes("firstEntryMinutesAfterOpen: deps.settings.firstEntryMinutesAfterOpen,"));
  assert.ok(w.includes("firstEntryMinutes: this.d.settings.firstEntryMinutesAfterOpen, ...(typeof this.d.settings.liveListTime === \"number\" && this.d.buildWatchSet && this.d.openWatch ? { liveListMinutes: this.d.settings.liveListTime } : {}) };"));
  const g = readFileSync(new URL("../src/gate.ts", import.meta.url), "utf8");
  assert.ok(g.includes("firstEntryMinutes: firstEntryMinutes(day, this.d.firstEntryMinutesAfterOpen),"));
});
