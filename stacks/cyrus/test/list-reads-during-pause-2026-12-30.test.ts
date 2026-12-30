// Michael's item 1 of 2026-12-30 (entry 245): "The 12:20 price reads for the 12:30 list also run while the first pause has its list and is waiting
// for my `go`." The case behind it: Wednesday 2026-12-30, `go` at 12:25:28 PM CT, so the window's first read (12:20) was never made and session 3
// had no list. Real price watches driven by the worker's own passes, with the worker's own "not now" (shadowBusy), as main.ts wires them; the live
// settings (list at 8:55, "aggressive": the window is the 10 minutes before a pause). Simulator only. Paper only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rig, settle, z } from "./rig.ts";
import { FakeBot, FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";
import { OpenWatch } from "../src/after-open.ts";
import { firstPauseWaitsForGo, noStartPricesWhy } from "../src/pause-list.ts";
import { rescreenPhase, rescreenValue } from "../src/rescreen.ts";
import { holdPhase, listHoldOn, listWrittenValue, writtenPhase } from "../src/list-hold.ts";
import { MIDDAY2_PHASE, MIDDAY2_SKIPPED_PHASE, middayKey, readPause, secondPauseAt } from "../src/midday.ts";
import { TURN_DOWN_CONTROL } from "../src/turn-down.ts";

const D = "2026-11-02";
const WATCH = ["WAA", "WAB", "WAC"];
const at = (t: string) => z(t).getTime();
const S2 = at("18:20:00"); // 12:20:00 PM CT, the second window's start
const L2 = at("18:29:30"); // 12:29:30 PM CT, its last read
const clockOf = (ms: number) => new Date(ms).toISOString().slice(11, 19);

interface Opts {
  up1?: string | null; // the name that rises in the first pause's window (null: none, an empty list)
  fail?: (now: number) => boolean; // a read at this time fails
  busy?: (now: number) => boolean; // a sale holds the reads back at this time (besides the worker's own "not now")
  close?: string; // the close in UTC, "18:00" for a half day
  stuck?: boolean; // a position cannot be sold at the first pause, so its close-out is not flat until `free()`
}

// One process of the worker: its own watches, on the shared clock, store, bot and broker.
function boot(o: Opts, shared: { sim: { simMs: number; advanceTo(ms: number): void }; store: MemoryStore; bot: FakeBot; broker: FakeBroker }) {
  const reads: Array<{ n: 0 | 1 | 2; at: number }> = [];
  const logs: Array<{ event: string; data?: Record<string, any> }> = [];
  const { sim } = shared;
  let r: ReturnType<typeof rig<FakeBroker, MemoryStore>>;
  const make = (n: 0 | 1 | 2) =>
    new OpenWatch({
      now: () => new Date(sim.simMs),
      clock: () => sim.simMs,
      log: () => undefined,
      busy: () => r.worker.shadowBusy() || (o.busy?.(sim.simMs) ?? false),
      snapshots: async (s) => {
        const now = sim.simMs;
        reads.push({ n, at: now });
        if (o.fail?.(now)) throw new Error("The operation was aborted due to timeout");
        // Each window's own riser: its first read at 50, then 2% up; the day's volume grows all day.
        const riser = n === 0 ? "WAA" : n === 1 ? (o.up1 === undefined ? "WAB" : o.up1) : "WAC";
        const start = n === 0 ? at("14:30:00") : n === 1 ? at("16:20:00") : S2;
        return { body: Object.fromEntries(s.map((x) => [x, { latestTrade: { p: x === riser && now >= start + 15_000 ? 51 : 50, t: new Date(now).toISOString() }, dailyBar: { o: 50, t: `${D}T05:00:00Z`, v: 100_000 + (now - at("14:30:00")) / 100, vw: 50 }, minuteBar: { l: 50.2, t: new Date(now - 60_000).toISOString() } }])), rateRemaining: 190 };
      },
    });
  const pauses = [make(1), make(2)];
  r = rig<FakeBroker, MemoryStore>({
    store: shared.store, bot: shared.bot, broker: shared.broker, simClock: sim,
    liveList: ["BBB", "CCC"], liveListTime: 25, trendPreset: "aggressive", loadAfternoon: true,
    watchSet: async () => ({ symbols: WATCH, names: {}, passFloor: 700 }),
    openWatch: make(0),
    pauseWatch: (n: 1 | 2) => pauses[n - 1]!,
    log: (_l, event, data) => logs.push({ event, ...(data ? { data } : {}) }),
  });
  return { r, reads, logs };
}

async function day(o: Opts = {}) {
  const sim = { simMs: z("2026-11-01T22:00:00Z").getTime(), advanceTo(ms: number) { this.simMs = Math.max(this.simMs, ms); } };
  const shared = { sim, store: new MemoryStore(), bot: new FakeBot(), broker: new FakeBroker() };
  if (o.close) shared.broker.calendar = [{ date: D, open: "09:30", close: "13:00" }];
  let p = boot(o, shared);
  const said = (ch: string) => shared.bot.posts.filter((x) => x.channel === ch).map((x) => x.text);
  const run = async (from: string, to: string) => { for (let t = at(from); t <= at(to); t += 5_000) await p.r.at(new Date(t).toISOString()); await settle(); };
  const say = (text: string, t: string) => p.r.ownerSays(text, t);
  await p.r.at("2026-11-01T22:10:00Z");
  say("position 500\napprove", "2026-11-01T22:20:00Z");
  await p.r.at("2026-11-01T22:20:10Z");
  shared.broker.clock = { isOpen: false, timestamp: "", nextOpen: "", nextClose: `${D}T${o.close ?? "21:00"}:00Z` };
  await p.r.at("14:15:00");
  await settle();
  await run("14:25:00", "14:56:00");
  assert.deepEqual((await shared.store.getDay(D))!.liveList, ["WAA"], "the 8:55 list");
  if (o.stuck) {
    shared.broker.sellsStick = true;
    shared.broker.positions = [{ symbol: "WAA", qty: 1, qtyAvailable: 1, side: "long", avgEntryPrice: 50, marketValue: 50 } as never];
  }
  await run("16:19:00", "16:32:00");
  const free = () => { shared.broker.positions = []; shared.broker.orders = []; shared.broker.sellsStick = false; };
  const get = async () => (await shared.store.getDay(D))!;
  const second = () => p.reads.filter((x) => x.n === 2).map((x) => x.at);
  return {
    ...shared, free, run, say, said, get, second,
    logs: () => p.logs,
    alerts3: () => said("alerts").filter((t) => /No live list for/.test(t)),
    restart: () => { p = boot(o, shared); },
    ramp: (symbol: string, prices: number[], t: string) => p.r.ramp(symbol, prices, t),
    streams: () => p.r.streamSymbols,
    entries: () => shared.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => (c.args[0] as { symbol: string }).symbol),
  };
}
type Day = Awaited<ReturnType<typeof day>>;
const goWorked = (m: Day) => m.said("commands").filter((t) => /^Resumed: the mid-day pause is over/.test(t)).length;
// Session 3 has its list: built from the window's 39 reads (every 15 s from 12:20:00 to 12:29:30 PM CT), in force, posted, no alert.
async function session3Listed(m: Day) {
  const d = await m.get();
  assert.match(String(d.phases[rescreenPhase(2)]), /^done\|/);
  assert.deepEqual(d.liveList, ["WAC"]);
  assert.ok(d.phases[MIDDAY2_PHASE], "the second close-out ran");
  assert.ok(!listHoldOn(d));
  assert.deepEqual(m.alerts3(), []);
  assert.equal(m.said("trading").filter((t) => /^\*\*Session 3 list \(12:30 PM CT\): 1 name\*\*\nWAC \+2\.00/.test(t)).length, 1);
}
const EVERY_READ = Array.from({ length: 39 }, (_, i) => S2 + i * 15_000);

test("`go` before 12:20: as before, 39 reads and session 3's list", async () => {
  const m = await day();
  m.say("go", "16:33:00");
  await m.run("16:33:00", "16:33:10");
  assert.equal(goWorked(m), 1);
  await m.run("18:15:00", "18:31:30");
  assert.deepEqual(m.second(), EVERY_READ);
  await session3Listed(m);
});

for (const [name, before, sent, next] of [["at 12:25", "18:24:55", "18:25:00", "18:25:00"], ["at 12:25:28, Wednesday 2026-12-30's case", "18:25:25", "18:25:28", "18:25:30"], ["just before 12:30 (12:29:50)", "18:29:45", "18:29:50", "18:29:50"]] as const) {
  test(`\`go\` ${name}: the reads began at 12:20, the same 39 reads, and session 3 gets its list`, async () => {
    const m = await day();
    await m.run("18:15:00", before);
    assert.equal(goWorked(m), 0);
    assert.equal((await readPause(m.store, D))?.on, true);
    assert.equal(m.second()[0], S2, "the first read, at 12:20:00, while the pause is on");
    m.say("go", sent);
    await m.run(next, "18:31:30");
    assert.equal(goWorked(m), 1);
    assert.deepEqual(m.second(), EVERY_READ);
    await session3Listed(m);
    assert.equal((await readPause(m.store, D))?.on, false);
    m.say("go", "18:32:00");
    await m.run("18:32:00", "18:32:10");
    assert.equal(m.said("commands").filter((t) => /^Resumed: the second mid-day pause is over/.test(t)).length, 1, JSON.stringify(m.said("commands").slice(-2)));
  });
}

test("no `go` by 12:30: as before. The second pause does not run, no list is built, no alert, the pause stays on; a later `go` trades the 10:30 list", async () => {
  const m = await day();
  await m.run("18:15:00", "18:33:00");
  const d = await m.get();
  assert.equal(m.second().length, 39, "the reads ran");
  assert.match(String(d.phases[MIDDAY2_SKIPPED_PHASE]), /trading was still paused from the first mid-day pause/);
  assert.equal(d.phases[MIDDAY2_PHASE], undefined);
  assert.equal(d.phases[rescreenPhase(2)], undefined);
  assert.equal(d.phases[holdPhase(2)], undefined);
  assert.deepEqual(d.liveList, ["WAB"]);
  assert.deepEqual(m.alerts3(), []);
  assert.ok(!m.said("trading").some((t) => /Session 3 list/.test(t)));
  assert.equal((await readPause(m.store, D))?.on, true);
  m.say("go", "18:40:00");
  await m.run("18:40:00", "18:40:10");
  assert.equal(goWorked(m), 1);
  m.broker.clock = { ...m.broker.clock, isOpen: true };
  await m.ramp("WAB", [...Array(12).fill(50), 50.4], "18:41:00");
  await m.run("18:41:15", "18:41:20");
  assert.deepEqual([...new Set(m.entries())], ["WAB"], "it trades the 10:30 list");
  const after = await m.get();
  assert.equal(after.phases[MIDDAY2_PHASE], undefined, "no late second close-out");
  assert.equal(after.phases[rescreenPhase(2)], undefined);
});

test("the waiting 10:30 list, the pause and the orders are untouched by the reads", async () => {
  const m = await day();
  await m.run("18:15:00", "18:19:55");
  const orderCalls = () => m.broker.calls.filter((c) => /^(submit|cancel|replace)/.test(c.fn)).length;
  const state = async () => { const d = await m.get(); return JSON.stringify({ day: d, names: await m.store.getControl(`live_names:${D}`), turnDown: await m.store.getControl(TURN_DOWN_CONTROL(D)), pause: await readPause(m.store, D), pause2: await readPause(m.store, D, 2), streams: m.streams(), orders: orderCalls(), posts: m.bot.posts.length }); };
  const before = await state();
  assert.equal(m.second().length, 0);
  await m.run("18:20:00", "18:29:55");
  assert.equal(m.second().length, 39);
  assert.equal(await state(), before);
  assert.match(String((await m.get()).phases[writtenPhase(1)]), /\|rescreen\|1$/);
});

test("`hold` sent during the first pause: the reads run all the same; `go` at 12:25 gives session 3 its list", async () => {
  const m = await day();
  m.say("hold", "16:40:00");
  await m.run("16:40:00", "16:40:10");
  await m.run("18:15:00", "18:24:55");
  assert.equal((await readPause(m.store, D))?.on, true, "the reads do not end the pause");
  m.say("go", "18:25:00");
  await m.run("18:25:00", "18:31:30");
  assert.deepEqual(m.second(), EVERY_READ);
  await session3Listed(m);
});

test("a worker restart at 12:24, still paused: the reads before it are lost, so no list (fails closed); the 10:30 list and the pause stay until `go`", async () => {
  const m = await day();
  await m.run("18:15:00", "18:23:55");
  m.sim.advanceTo(at("18:24:10"));
  m.restart();
  await m.run("18:24:15", "18:26:00");
  assert.deepEqual((await m.get()).liveList, ["WAB"]);
  assert.equal((await readPause(m.store, D))?.on, true);
  m.say("go", "18:27:00");
  await m.run("18:27:00", "18:31:30");
  assert.equal(goWorked(m), 1);
  const d = await m.get();
  assert.match(String(d.phases[rescreenPhase(2)]), /^nolist\|.*first price read failed or is missing/);
  assert.ok(listHoldOn(d));
  assert.equal(m.alerts3().length, 1);
  assert.match(m.alerts3()[0]!, /^\*\*No live list for session 3\*\* \(the list at the second mid-day pause \(12:30 PM CT\)\): the window's first price read failed or is missing \(the worker restarted at 12:24:10 PM CT, after the first read was due at 12:20:00 PM CT\), so there are no start prices\. The "list pending" hold stays/);
});

test("the first read (12:20) fails: no start prices, so no list; the last read (12:29:30) fails: the list is built from the one before it (P1)", async () => {
  const a = await day({ fail: (n) => n === S2 });
  await a.run("18:15:00", "18:24:55");
  a.say("go", "18:25:00");
  await a.run("18:25:00", "18:31:30");
  assert.match(String((await a.get()).phases[rescreenPhase(2)]), /^nolist\|.*first price read failed or is missing/);
  assert.equal(a.alerts3().length, 1);
  assert.match(a.alerts3()[0]!, /failed or is missing \(it was tried at 12:20:00 PM CT and failed\), so there are no start prices\./);
  const b = await day({ fail: (n) => n >= L2 && n < L2 + 30_000 });
  await b.run("18:15:00", "18:24:55");
  b.say("go", "18:25:00");
  await b.run("18:25:00", "18:31:30");
  assert.deepEqual(b.second(), EVERY_READ, "no retry, no extra read");
  await session3Listed(b);
  assert.ok(b.said("trading").some((t) => /^\*\*Session 3 list[\s\S]*Built from price reads up to 12:29:15 PM CT: the last read, at 12:29:30 PM CT, failed/.test(t)));
});

test("the first pause's list empty, or failed (the existing path, unchanged): the reads run, a list is built at 12:30 while the pause stays on, and `go` waits for it", async () => {
  for (const o of [{ up1: null }, { fail: (n: number) => n >= at("16:20:00") && n < at("16:21:00") }] as Opts[]) {
    const m = await day(o);
    assert.match(String((await m.get()).phases[rescreenPhase(1)]), /^(none|nolist)\|/);
    await m.run("18:15:00", "18:24:55");
    m.say("go", "18:25:00");
    await m.run("18:25:00", "18:31:30");
    assert.equal(goWorked(m), 0, "refused before the list");
    assert.deepEqual(m.second(), EVERY_READ);
    const d = await m.get();
    assert.match(String(d.phases[rescreenPhase(2)]), /^done\|/);
    assert.deepEqual(d.liveList, ["WAC"]);
    assert.ok(d.phases[MIDDAY2_SKIPPED_PHASE]);
    assert.equal((await readPause(m.store, D))?.on, true, "the pause stays on");
    m.say("go", "18:32:00");
    await m.run("18:32:00", "18:32:10");
    assert.equal(goWorked(m), 1);
  }
});

test("`load afternoon` during the first pause: its window before 12:20 means no reads at all; at 12:24 they stop, and no 12:30 list is built", async () => {
  const a = await day();
  a.say("load afternoon", "17:00:00");
  await a.run("17:00:00", "17:00:40");
  assert.ok((await a.get()).phases.loadAfternoon, "the window started");
  await a.run("18:15:00", "18:31:30");
  assert.deepEqual(a.second(), []);
  const b = await day();
  await b.run("18:15:00", "18:23:55");
  const n = b.second().length;
  assert.ok(n > 0);
  b.say("load afternoon", "18:24:00");
  await b.run("18:24:00", "18:31:30");
  const d = await b.get();
  assert.ok(d.phases.loadAfternoon, "the window started");
  assert.ok(b.second().length <= n + 1, `no reads once it started (${b.second().map(clockOf).at(-1)})`);
  assert.equal(d.phases[rescreenPhase(2)], undefined);
  assert.deepEqual(d.liveList, ["BBB", "CCC"], "the window's own list");
  assert.deepEqual(b.alerts3(), []);
});

test("a half day (12:00 PM close, no second pause): no second window, no reads", async () => {
  const m = await day({ close: "18:00" });
  await m.run("17:40:00", "17:44:00");
  assert.deepEqual(m.second(), []);
  assert.equal(secondPauseAt(await m.get()), null);
  const half = m.logs().filter((l) => l.event === "midday2_closeout" || l.event === "midday2_skipped");
  assert.deepEqual(half, []);
});

test("a failed read of the pause record at 12:20 starts no price read (fails closed); the next pass that reads it does", async () => {
  const m = await day();
  await m.run("18:15:00", "18:19:55");
  const real = m.store.getControl.bind(m.store);
  m.store.getControl = (async (key: string) => { if (key === middayKey(D)) throw new Error("database timeout"); return real(key); }) as typeof m.store.getControl;
  await m.run("18:20:00", "18:20:05");
  assert.deepEqual(m.second(), []);
  m.store.getControl = real as typeof m.store.getControl;
  await m.run("18:20:10", "18:20:10");
  assert.deepEqual(m.second(), [S2 + 10_000]);
});

// Item 2: the alert's cause. Each is a real run of the worker's passes.
test("the first pause's own list comes after 12:20 (its close-out was stuck): a `go` at 12:25 leaves no list, and the alert, the stored reason and the `go` refusal name the pause and the `go`, never a restart", async () => {
  const m = await day({ stuck: true });
  await m.run("18:15:00", "18:21:00");
  assert.deepEqual(m.second(), [], "its list is not in place, so no reads");
  m.free();
  await m.run("18:21:05", "18:25:25");
  assert.match(String((await m.get()).phases[rescreenPhase(1)]), /^done\|/);
  m.say("go", "18:25:28");
  await m.run("18:25:30", "18:31:30");
  assert.equal(goWorked(m), 1);
  const cause = "the window's first price read failed or is missing (the mid-day pause was still on at 12:20:00 PM CT without its own list in place; `go` came at 12:25:30 PM CT), so there are no start prices";
  assert.equal(m.alerts3().length, 1);
  assert.ok(m.alerts3()[0]!.includes(`: ${cause}. The "list pending" hold stays`), m.alerts3()[0]!);
  assert.ok(String((await m.get()).phases[rescreenPhase(2)]).endsWith(cause));
  m.say("go", "18:32:00");
  await m.run("18:32:00", "18:32:10");
  assert.ok(m.said("commands").some((t) => t.includes(`Not resumed: this session's live list could not be built (${cause})`)));
});

test("a restart after the window's last read was due, then `go`: no read ran at all, and the alert gives the restart", async () => {
  const m = await day();
  await m.run("18:15:00", "18:29:35");
  m.sim.advanceTo(at("18:29:40"));
  m.restart();
  await m.run("18:29:45", "18:29:45");
  m.say("go", "18:29:50");
  await m.run("18:29:50", "18:31:30");
  assert.deepEqual(m.second(), []);
  assert.equal(m.alerts3().length, 1);
  assert.match(m.alerts3()[0]!, /: no price reads ran in the window \(the worker restarted at 12:29:40 PM CT, after the first read was due at 12:20:00 PM CT\)\. The "list pending" hold stays/);
});

test("the first read held back by a sale past 12:20:15: no list, and the alert says what holds a read back, not a restart", async () => {
  const m = await day({ busy: (n) => n >= S2 && n < S2 + 15_000 });
  m.say("go", "16:33:00");
  await m.run("16:33:00", "16:33:10");
  await m.run("18:15:00", "18:31:30");
  assert.equal(m.alerts3().length, 1);
  assert.match(m.alerts3()[0]!, /failed or is missing \(a sale, a nearby close-out, a slow database or a late worker held the first read back at 12:20:00 PM CT\), so there are no start prices\./);
  assert.ok(!m.said("alerts").some((t) => /restart/.test(t)));
});

test("the words of each cause, in order", () => {
  const o = { dueMs: S2, failedAtMs: null, workerStartedMs: at("12:00:00"), heldByPause: false, goAt: null };
  assert.equal(noStartPricesWhy({ ...o, failedAtMs: S2 + 4_000, heldByPause: true }), "it was tried at 12:20:04 PM CT and failed");
  assert.equal(noStartPricesWhy({ ...o, workerStartedMs: S2 + 60_000, heldByPause: true }), "the worker restarted at 12:21:00 PM CT, after the first read was due at 12:20:00 PM CT");
  assert.equal(noStartPricesWhy({ ...o, heldByPause: true }), "the mid-day pause was still on at 12:20:00 PM CT without its own list in place");
  assert.equal(noStartPricesWhy(o), "a sale, a nearby close-out, a slow database or a late worker held the first read back at 12:20:00 PM CT");
});

test("firstPauseWaitsForGo: only a flat first pause whose `go` its list would not refuse", () => {
  const now = z("18:20:00");
  const o = { now, at2: z("18:30:00"), flat: true };
  const outcome = (x: Parameters<typeof rescreenValue>[0]) => ({ phases: { [holdPhase(1)]: "x", [rescreenPhase(1)]: rescreenValue(x, now, "1") } as Record<string, string> });
  assert.equal(firstPauseWaitsForGo(outcome("done"), o), true);
  assert.equal(firstPauseWaitsForGo(outcome("done"), { ...o, flat: false }), false);
  assert.equal(firstPauseWaitsForGo(outcome("none"), o), false, "answer 4's case, not this one");
  assert.equal(firstPauseWaitsForGo(outcome("nolist"), o), false);
  assert.equal(firstPauseWaitsForGo({ phases: { [holdPhase(1)]: "x" } }, o), false, "its list is not ready yet");
  assert.equal(firstPauseWaitsForGo({ phases: { [holdPhase(1)]: "x", [writtenPhase(1)]: listWrittenValue(now, "rescreen", 1) } }, o), true, "written, its outcome not saved");
  assert.equal(firstPauseWaitsForGo({ phases: { [holdPhase(1)]: "x", [writtenPhase(1)]: listWrittenValue(now, "list_time", 1) } }, o), false, "the morning list's late clear");
});
