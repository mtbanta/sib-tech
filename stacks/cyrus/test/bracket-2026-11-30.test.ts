// Michael's answer 4 of 2026-11-30: `bracket stop X% take Y%` (stop 1 to 2, take 1 to 20, normal days only, that day only).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BRACKET_PHASE, bracketAt, bracketLine, decideBracket, formatBracket, parseBracket, storedBracket } from "../src/bracket.ts";
import { LOAD_AFTERNOON_PHASE, LOAD_PHASE } from "../src/load-mode.ts";
import { parseCommand } from "../src/morning.ts";
import { helpTopic } from "../src/commands.ts";
import { BusyPlaceholder } from "../src/strategy.ts";

const D = "2026-11-30"; // open 8:30 AM Central (14:30Z)
const z = (s: string) => new Date(`${D}T${s}Z`);
const day = (phases: Record<string, string> = {}, over: object = {}): any => ({ tradeDate: D, isTradingDay: true, status: "approved", openAt: z("14:30:00"), closeAt: z("21:00:00"), phases: { request: "2026-11-27T18:10:05Z", ...phases }, ...over });
const set = { [BRACKET_PHASE]: "stop 1.00 take 2.00" };

test("the command: the ranges' edges are accepted, anything outside or malformed is refused", () => {
  for (const [s, t] of [["1", "1"], ["2", "20"], ["1.5", "2.25"], ["1", "2"]]) {
    const c = parseCommand(`bracket stop ${s}% take ${t}%`);
    assert.deepEqual(c, { kind: "bracket", bracket: { stopPct: Number(s), takePct: Number(t) } });
  }
  assert.equal(parseCommand("  Bracket STOP 1% Take 2% ").kind, "bracket");
  for (const bad of ["bracket", "bracket on", "bracket stop 1%", "bracket stop 0.99% take 2%", "bracket stop 2.01% take 2%", "bracket stop 1% take 0.99%", "bracket stop 1% take 20.01%", "bracket stop 1 take 2", "bracket take 2% stop 1%", "bracket stop -1% take 2%", "bracket stop 1% take 2% now", "bracket stop 1.005% take 2%", "bracket stop NaN% take 2%", "bracket stop 100% take 2%", "bracket stop 1e0% take 2%", "bracket stop 1 % take 2 %"])
    assert.equal(parseCommand(bad).kind, "bracketInvalid", bad);
});

test("a refused value names the ranges, whatever it is", () => {
  for (const bad of ["bracket stop 1% take 100%", "bracket stop -1% take 2%", "bracket stop 0.5% take 2%", "bracket off", "bracket stop 1 take 2"]) {
    const c = parseCommand(bad) as { kind: string; why: string };
    assert.equal(c.kind, "bracketInvalid", bad);
    assert.match(c.why, /1% to (2|20)%/, `${bad}: ${c.why}`);
  }
});

test("stored and read back; a stored value out of range or malformed gives the defaults", () => {
  for (const b of [{ stopPct: 1, takePct: 20 }, { stopPct: 1.25, takePct: 2.5 }]) assert.deepEqual(storedBracket(day({ [BRACKET_PHASE]: formatBracket(b) })), b);
  for (const v of ["stop 0.40 take 0.25", "stop 3.00 take 2.00", "stop 1.00 take 21.00", "on", "", "stop 1 take 2"]) assert.equal(storedBracket(day({ [BRACKET_PHASE]: v })), null, v);
  assert.equal(storedBracket(day()), null, "a new day's record: the defaults");
  assert.equal(storedBracket(null), null);
});

test("applies on normal days only: not on a load day (its afternoon included), not inside an afternoon load window", () => {
  const t = z("15:00:00");
  assert.deepEqual(bracketAt(day(set), t), { stopPct: 1, takePct: 2 });
  for (const v of ["on", "ended"]) {
    assert.equal(bracketAt(day({ ...set, [LOAD_PHASE]: v }), t), null, v);
    assert.equal(bracketAt(day({ ...set, [LOAD_PHASE]: v }), z("18:00:00")), null, `${v}, afternoon`);
  }
  assert.deepEqual(bracketAt(day({ ...set, [LOAD_PHASE]: "off" }), t), { stopPct: 1, takePct: 2 });
  const aft = day({ ...set, [LOAD_AFTERNOON_PHASE]: z("16:40:00").toISOString() });
  assert.deepEqual(bracketAt(aft, z("16:39:59")), { stopPct: 1, takePct: 2 });
  assert.equal(bracketAt(aft, z("16:45:00")), null);
  assert.equal(bracketAt(null, t), null);
});

test("set with the limits: before Armed; refused after Armed, after the open, on a load day, a lapsed day, no request, an older message", () => {
  const b = { stopPct: 1, takePct: 2 };
  const before = z("13:00:00");
  assert.deepEqual(decideBracket(day(), b, before, before, "edit"), { ok: true, value: "stop 1.00 take 2.00" });
  assert.equal(decideBracket(day({}, { status: "pending" }), b, before, before, "edit").ok, true, "limits not all decided yet");
  const refused: Array<[string, any, Date, Date, "edit" | "tighten"]> = [
    ["armed", day({ armed: "x" }), before, before, "edit"],
    ["re-arming", day({ rearm: "x" }), before, before, "edit"],
    ["tighten", day(), before, before, "tighten"],
    ["open", day(), z("14:30:00"), before, "edit"],
    ["load", day({ [LOAD_PHASE]: "on" }), before, before, "edit"],
    ["lapsed", day({}, { status: "lapsed" }), before, before, "edit"],
    ["not a trading day", day({}, { isTradingDay: false }), before, before, "edit"],
    ["old message", day(), before, new Date("2026-11-27T18:00:00Z"), "edit"],
    ["no request", day({ request: "skipped" }), before, before, "edit"],
  ];
  for (const [name, d, now, at, mode] of refused) assert.equal(decideBracket(d, b, now, at, mode).ok, false, name);
});

test("the limits list says the bracket in force, the defaults, or that a load day does not use it; no dashes", () => {
  assert.equal(bracketLine(day()), null);
  assert.match(bracketLine(day(set))!, /stop 1%, take-profit 2%, that day only/);
  assert.match(bracketLine(day({ ...set, [LOAD_PHASE]: "on" }))!, /NOT used/);
  for (const d of [day(), day(set), day({ ...set, [LOAD_PHASE]: "on" })]) assert.ok(!/[–—]/.test(bracketLine(d) ?? ""));
});

function signalAt(price: number, opts: ConstructorParameters<typeof BusyPlaceholder>[1]) {
  const s = new BusyPlaceholder(["AAA"], opts);
  let sig = null;
  for (let i = 0; i < 12; i++) sig = s.onTrade({ symbol: "AAA", price: i < 11 ? price - 0.01 : price, size: 1, time: new Date(z("15:00:00").getTime() + i * 1000).toISOString() });
  return sig!;
}

test("the strategy: the day's percent bracket, else exactly the old prices; load entries never use it", () => {
  const own = { normalExits: () => ({ stopPct: 1, takePct: 2 }) };
  const s = signalAt(100, own);
  assert.deepEqual([s.stopPrice, s.takeProfitPrice], [99, 102]);
  const d = signalAt(100, {});
  assert.deepEqual([d.stopPrice, d.takeProfitPrice], [99.6, 100.25]);
  assert.deepEqual([signalAt(100, { normalExits: () => null }).stopPrice, signalAt(100, { normalExits: () => null }).takeProfitPrice], [99.6, 100.25]);
  const far = signalAt(12.9, { normalExits: () => ({ stopPct: 2, takePct: 20 }) });
  assert.deepEqual([far.stopPrice, far.takeProfitPrice], [12.64, 15.48]);
  const load = new BusyPlaceholder(["AAA"], { loadActive: () => true, ...own }).onTrade({ symbol: "AAA", price: 13.415, size: 1, time: z("14:46:00").toISOString() })!;
  const plain = new BusyPlaceholder(["AAA"], { loadActive: () => true }).onTrade({ symbol: "AAA", price: 13.415, size: 1, time: z("14:46:00").toISOString() })!;
  assert.deepEqual([load.stopPrice, load.takeProfitPrice], [plain.stopPrice, plain.takeProfitPrice]);
});

test("structure: the worker reads the bracket from the latest copy of the day; the switch is stored in the run log", () => {
  const w = readFileSync(new URL("../src/worker.ts", import.meta.url), "utf8");
  assert.ok(w.includes("normalExits: (t) => bracketAt(latest(), t)"));
  assert.ok(readFileSync(new URL("../src/run-log.ts", import.meta.url), "utf8").includes('"bracket_set"'));
});

// Through the worker: the command the evening before, the list, the one-line posts, and the entry's own prices.
import { rig, D as RD, settle } from "./rig.ts";
import { FakeBroker } from "./helpers.ts";
import { MemoryStore } from "../src/store.ts";

const RAMP = [...Array(12).fill(50), 50.4];
const entryOf = (r: { broker: FakeBroker }) => r.broker.calls.filter((c) => c.fn === "submitEntry").at(-1)?.args[0] as { stopPrice: number; takeProfitPrice: number; qty: number } | undefined;

async function evening(cmds: string) {
  const r = rig<FakeBroker, MemoryStore>();
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(cmds, "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return r;
}

test("worker: set with the limits the evening before; shown in the list and the one-line posts; the entry carries it", async () => {
  const r = await evening("position 500\napprove\nbracket stop 1% take 2%");
  const day1 = (await r.store.getDay(RD))!;
  assert.equal(day1.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
  assert.equal(day1.status, "approved", "the bracket is no limit: it neither decides nor undecides one");
  const reply = r.said("commands").join("\n");
  // Messaging fix of 2026-12-17: the reply is the day's summary (its Bracket line); the old words are in `help bracket` and `help approve`.
  assert.ok(reply.includes("**Monday 2026-11-02: set (approved)**") && reply.includes("\n- Bracket: stop 1%, take-profit 2%\n"), reply.slice(-900));
  assert.ok(helpTopic("bracket").includes("stop 1%, take-profit 2%, for normal entries that day only") && helpTopic("limits").includes("6. bracket: stop 1%, take-profit 2%"));
  await r.at("13:30:00");
  await r.at("14:15:00");
  await r.at("14:25:00");
  assert.ok(r.said("commands").some((t) => t.startsWith("**Good morning") && t.includes("\n- Bracket: stop 1%, take-profit 2%\n")));
  assert.ok(r.said("commands").some((t) => t.startsWith("**Armed for") && t.includes("\n- Bracket: stop 1%, take-profit 2%")));
  await r.at("14:40:00");
  await r.ramp("AAA", RAMP, "14:40:01");
  await settle();
  const e = entryOf(r)!;
  assert.deepEqual([e.stopPrice, e.takeProfitPrice], [49.9, 51.41]);
});

test("worker: without it, and after a refused one, the entry has the defaults; after Armed it is locked", async () => {
  const r = await evening("position 500\napprove\nbracket stop 3% take 2%");
  assert.ok(r.said("commands").some((t) => t.includes("Not changed: the stop must be from 1% to 2% (got 3%)")));
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.ownerSays("bracket stop 1% take 2%", "14:26:00");
  await r.at("14:26:10");
  assert.ok(r.said("commands").some((t) => t.includes("Locked: the day is armed, so the bracket can no longer be changed")));
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], undefined);
  await r.at("14:40:00");
  await r.ramp("AAA", RAMP, "14:40:01");
  await settle();
  const e = entryOf(r)!;
  assert.deepEqual([e.stopPrice, e.takeProfitPrice], [50.2, 50.53]);
});

test("worker: set twice, the last counts; `status` shows it; a later `load on` leaves it unused and says so", async () => {
  const r = await evening("position 500\napprove\nbracket stop 2% take 5%\nbracket stop 1% take 2%");
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
  r.ownerSays("load on", "2026-11-01T22:30:00Z");
  await r.at("2026-11-01T22:30:10Z");
  assert.ok(r.said("commands").at(-1)!.includes("NOT used"));
  r.ownerSays("load off", "2026-11-01T22:40:00Z");
  await r.at("2026-11-01T22:40:10Z");
  assert.ok(r.said("commands").at(-1)!.includes("\n- Bracket: stop 1%, take-profit 2%\n"));
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.ownerSays("status", "14:26:00");
  await r.at("14:26:10");
  assert.ok(r.said("commands").at(-1)!.includes("Bracket today: stop 1%, take-profit 2%"), r.said("commands").at(-1)!);
});
