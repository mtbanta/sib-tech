// Michael's two backlog items of 2026-11-30, built 2026-12-02:
//  - `bracket default`: "a \"bracket default\" command that returns the day to the default bracket before Armed";
//  - the stop hint: "when \"stop\" gets extra words, it still stops, but the reply adds \"Did you mean bracket stop ...?\"".
// Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BRACKET_DEFAULT_VALUE, BRACKET_PHASE, DEFAULT_BRACKET_IN_WORDS, bracketAt, bracketLine, decideBracket, decideBracketDefault, storedBracket } from "../src/bracket.ts";
import { LOAD_PHASE, parseLoadExits } from "../src/load-mode.ts";
import { parseCommand } from "../src/morning.ts";
import { TRAIL_PHASE, parseTrail } from "../src/trail.ts";
import { CONTROL_STOP, MemoryStore, type StopFlag } from "../src/store.ts";
import { ensureDay, NextSessionFinder } from "../src/morning.ts";
import { CommandProcessor, SCREEN_CANCELLED, helpTopic } from "../src/commands.ts";
import { rig, D as RD, settle } from "./rig.ts";
import { FakeBot, FakeBroker, liquidatorFor, order, settings } from "./helpers.ts";

const D = "2026-11-30"; // open 8:30 AM Central (14:30Z)
const z = (s: string) => new Date(`${D}T${s}Z`);
const day = (phases: Record<string, string> = {}, over: object = {}): any => ({ tradeDate: D, isTradingDay: true, status: "approved", openAt: z("14:30:00"), closeAt: z("21:00:00"), phases: { request: "2026-11-27T18:10:05Z", ...phases }, ...over });
const set = { [BRACKET_PHASE]: "stop 1.00 take 2.00" };
const before = z("13:00:00");

// ---- the parser ----

test("parse: `bracket default` exactly (any case, a leading / or !); anything more or different stays refused", () => {
  for (const t of ["bracket default", "  Bracket DEFAULT ", "/bracket default", "!bracket default"]) assert.deepEqual(parseCommand(t), { kind: "bracketDefault" }, t);
  for (const t of ["bracket default now", "bracket defaults", "bracket default stop 1% take 2%", "bracket stop default", "bracket", "bracket off"]) assert.equal(parseCommand(t).kind, "bracketInvalid", t);
  assert.equal(parseCommand("default").kind, "unknown");
});

test("parse: the usage text a malformed bracket line gets also names `bracket default` (group 2, round 1)", () => {
  const want = "write it as `bracket stop 1% take 2%` (stop 1% to 2%, take-profit 1% to 20%, at most two decimals), or `bracket default` for the default exits";
  for (const t of ["bracket default now", "bracket defaults", "bracket off", "bracket"]) assert.deepEqual(parseCommand(t), { kind: "bracketInvalid", why: want }, t);
});

test("parse: `stop` with extra words is still the stop, carrying the words; a plain `stop` is exactly as before", () => {
  assert.deepEqual(parseCommand("stop"), { kind: "stop" });
  assert.deepEqual(parseCommand("  Stop "), { kind: "stop" });
  assert.deepEqual(parseCommand("/stop"), { kind: "stop" });
  assert.deepEqual(parseCommand("stop 1% take 2%"), { kind: "stop", extra: "1% take 2%" });
  assert.deepEqual(parseCommand("STOP 1%   Take 2%"), { kind: "stop", extra: "1% take 2%" });
  assert.deepEqual(parseCommand("!stop now"), { kind: "stop", extra: "now" });
  assert.deepEqual(parseCommand("stop `1%` take ` 2%"), { kind: "stop", extra: "1% take 2%" }, "backticks dropped, spaces collapsed");
  assert.deepEqual(parseCommand("stop ``"), { kind: "stop" }, "nothing but backticks: a plain stop");
  const long = parseCommand(`stop ${"x".repeat(100)}`) as { kind: string; extra: string };
  assert.equal(long.kind, "stop");
  assert.equal(long.extra, `${"x".repeat(60)}...`);
  // Only the first word counts.
  assert.equal(parseCommand("stopper").kind, "unknown");
  assert.equal(parseCommand("please stop").kind, "unknown");
});

test("parse: every existing command reads exactly as before, `bracket stop` and `load afternoon stop` included", () => {
  const exits = (w: string[]) => (parseLoadExits(w) as { exits: unknown }).exits;
  const trail = parseTrail(["on", "uncapped"]) as { on: true; settings: unknown };
  const cases: Array<[string, unknown]> = [
    ["bracket stop 1% take 2%", { kind: "bracket", bracket: { stopPct: 1, takePct: 2 } }],
    ["Bracket STOP 1.5% take 20%", { kind: "bracket", bracket: { stopPct: 1.5, takePct: 20 } }],
    ["load afternoon stop 5 take 3", { kind: "loadAfternoon", exits: exits(["stop", "5", "take", "3"]), given: true }],
    ["load afternoon", { kind: "loadAfternoon", exits: exits([]), given: false }],
    ["trail on uncapped", { kind: "trail", on: true, settings: trail.settings }],
    ["trail off", { kind: "trail", on: false }],
    ["status", { kind: "status" }],
    ["help", { kind: "help" }],
    ["resume", { kind: "resume" }],
    ["flatten", { kind: "flatten" }],
    ["limits", { kind: "limits" }],
    ["go", { kind: "go" }],
    ["hold", { kind: "hold" }],
    ["pair on", { kind: "pair", on: true }],
    ["load on", { kind: "load", on: true }],
    ["load off", { kind: "load", on: false }],
    ["approve", { kind: "approve", name: "all" }],
    ["approve cap", { kind: "approve", name: "cap" }],
    ["position 1500", { kind: "set", name: "position", value: "1500" }],
    ["Yes, deploy abcdef1 now.", { kind: "deployApproval", commit: "abcdef1" }],
  ];
  for (const [t, want] of cases) assert.deepEqual(parseCommand(t), want, t);
  for (const t of ["go now", "load afternoon stop 50 take 3", "bracket stop 3% take 2%", "trail on"]) assert.notEqual(parseCommand(t).kind, "stop", t);
});

// ---- the decision (pure) ----

test("decide: before Armed a set bracket goes back to the default; the stored word reads back as the defaults everywhere", () => {
  const d = decideBracketDefault(day(set), before, before, "edit", false);
  assert.deepEqual(d, { ok: true, value: BRACKET_DEFAULT_VALUE, was: { stopPct: 1, takePct: 2 } });
  const after = day({ [BRACKET_PHASE]: BRACKET_DEFAULT_VALUE });
  assert.equal(storedBracket(after), null);
  assert.equal(bracketAt(after, z("15:00:00")), null);
  assert.equal(bracketLine(after), null);
  assert.equal(DEFAULT_BRACKET_IN_WORDS, "stop 0.4%, take-profit 0.25%");
  // A pending day (limits not all decided yet) may be changed, as with `bracket stop`.
  assert.equal(decideBracketDefault(day(set, { status: "pending" }), before, before, "edit", false).ok, true);
});

test("decide: no bracket set (a new record, or one already back to the default): already the default, nothing to write", () => {
  for (const d of [day(), day({ [BRACKET_PHASE]: BRACKET_DEFAULT_VALUE })]) {
    const r = decideBracketDefault(d, before, before, "edit", false);
    assert.equal(r.ok, false);
    assert.equal((r as { already?: boolean }).already, true);
  }
});

test("decide: the same timing rule and the same reasons as `bracket stop` (after Armed, re-arming, tighten, open, lapsed, not a trading day, old message, no request, load day)", () => {
  const b = { stopPct: 1, takePct: 2 };
  const refused: Array<[string, any, Date, Date, "edit" | "tighten"]> = [
    ["armed", day({ ...set, armed: "x" }), before, before, "edit"],
    ["re-arming", day({ ...set, rearm: "x" }), before, before, "edit"],
    ["tighten", day(set), before, before, "tighten"],
    ["open", day(set), z("14:30:00"), before, "edit"],
    ["after the close", day(set), z("21:30:00"), before, "edit"],
    ["load", day({ ...set, [LOAD_PHASE]: "on" }), before, before, "edit"],
    ["lapsed", day(set, { status: "lapsed" }), before, before, "edit"],
    ["not a trading day", day(set, { isTradingDay: false }), before, before, "edit"],
    ["old message", day(set), before, new Date("2026-11-27T18:00:00Z"), "edit"],
    ["no request", day({ ...set, request: "skipped" }), before, before, "edit"],
  ];
  for (const [name, d, now, at, mode] of refused) {
    const mine = decideBracketDefault(d, now, at, mode, false);
    const theirs = decideBracket(d, b, now, at, mode);
    assert.equal(mine.ok, false, name);
    assert.equal(theirs.ok, false, name);
    assert.equal((mine as { reply: string }).reply, (theirs as { reply: string }).reply, name);
    assert.equal((mine as { already?: boolean }).already, undefined, name);
  }
  // After Armed, the timing reason comes first even with trailing on or no bracket set.
  for (const d of [day({ ...set, armed: "x" }), day({ armed: "x" })]) assert.match((decideBracketDefault(d, before, before, "tighten", true) as { reply: string }).reply, /^Locked: the day is armed/);
});

test("decide: refused while trailing is on for that day, with `trail off` named first", () => {
  const r = decideBracketDefault(day(set), before, before, "edit", true);
  assert.equal(r.ok, false);
  assert.equal((r as { reply: string }).reply, "Not changed: trailing is on for that day, and it needs a bracket set. Send `trail off` first, then `bracket default`.");
});

test("structure: the row is stored in the run log; the command reads trailing from the same record it decides on; help names it; no dashes", () => {
  assert.ok(readFileSync(new URL("../src/run-log.ts", import.meta.url), "utf8").includes('"bracket_default"'));
  const c = readFileSync(new URL("../src/commands.ts", import.meta.url), "utf8");
  assert.ok(c.includes("decideBracketDefault(latest, this.d.now(), m.at, target.mode, storedTrail(latest) !== null)"));
  assert.ok(c.includes("\"`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`\""));
  const b = readFileSync(new URL("../src/bracket.ts", import.meta.url), "utf8");
  for (const text of [c, b]) assert.ok(!/[\u2013\u2014]/.test(text));
});

// ---- through the worker ----

type Log = { event: string; data?: Record<string, unknown> };
const RAMP = [...Array(12).fill(50), 50.4];
const entryOf = (r: { broker: FakeBroker }) => r.broker.calls.filter((c) => c.fn === "submitEntry").at(-1)?.args[0] as { stopPrice: number; takeProfitPrice: number } | undefined;
const TWO_DAYS = [{ date: "2026-11-02", open: "09:30", close: "16:00" }, { date: "2026-11-03", open: "09:30", close: "16:00" }];
const DEFAULT_REPLY = "Bracket for Monday 2026-11-02: back to the default, stop 0.4%, take-profit 0.25%, for normal entries that day.";
// Messaging fix of 2026-12-17: the confirmation is now the day's summary (its Bracket line); the old words are in `help bracket`.
const DEFAULT_LINE = "\n- Bracket: default (stop 0.4%, take-profit 0.25%)\n";
const DEFAULT_HELP = "back to the default, stop 0.4%, take-profit 0.25%, for normal entries that day.";

async function evening(cmds: string, o: { calendar?: boolean } = {}) {
  const logs: Log[] = [];
  const r = rig<FakeBroker, MemoryStore>({ log: (_l: string, event: string, data?: Record<string, unknown>) => void logs.push({ event, data }) });
  if (o.calendar) r.broker.calendar = TWO_DAYS;
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(cmds, "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  return { r, logs };
}
const last = (r: { said: (c: string) => string[] }) => r.said("commands").at(-1)!;

test("worker: set the evening before (a non-trading Sunday), then `bracket default`: the reply, the list without line 6, the row, and the entry at the default prices", async () => {
  const { r, logs } = await evening("position 500\napprove\nbracket stop 1% take 2%");
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
  r.ownerSays("bracket default", "2026-11-01T22:30:00Z");
  await r.at("2026-11-01T22:30:10Z");
  const reply = last(r);
  assert.ok(reply.startsWith("**Monday 2026-11-02: set (approved)**\n") && reply.includes(DEFAULT_LINE), reply);
  assert.ok(helpTopic("bracket").includes(DEFAULT_HELP));
  assert.ok(!reply.includes("6. bracket") && !reply.includes("- Bracket: stop"), reply);
  const rec = (await r.store.getDay(RD))!;
  assert.equal(rec.phases[BRACKET_PHASE], BRACKET_DEFAULT_VALUE);
  assert.equal(rec.status, "approved", "no limit changed");
  assert.deepEqual(logs.filter((l) => l.event === "bracket_default").map((l) => l.data), [{ date: RD, was: "stop 1%, take-profit 2%" }]);
  await r.at("14:15:00");
  await r.at("14:25:00");
  assert.ok(r.said("commands").some((t) => t.startsWith("**Armed for") && !/bracket:/i.test(t)));
  r.ownerSays("status", "14:26:00");
  await r.at("14:26:10");
  assert.ok(!last(r).includes("Bracket today"), last(r));
  await r.at("14:40:00");
  await r.ramp("AAA", RAMP, "14:40:01");
  await settle();
  assert.deepEqual([entryOf(r)!.stopPrice, entryOf(r)!.takeProfitPrice], [50.2, 50.53]);
});

test("worker: multi-line messages, one command per line, in the order written", async () => {
  const a = await evening("position 500\napprove\nbracket stop 1% take 2%\nbracket default");
  assert.equal((await a.r.store.getDay(RD))!.phases[BRACKET_PHASE], BRACKET_DEFAULT_VALUE);
  assert.ok(last(a.r).includes(DEFAULT_LINE) && !last(a.r).includes("**bracket default**"), last(a.r));
  const b = await evening("position 500\napprove\nbracket default\nbracket stop 1% take 2%");
  assert.equal((await b.r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
  assert.ok(last(b.r).includes("**No change** `bracket default`: The bracket for Monday 2026-11-02 was already the default (stop 0.4%, take-profit 0.25%), so nothing changed."), last(b.r));
});

test("worker: with no bracket set it says it was already the default and writes nothing", async () => {
  const { r, logs } = await evening("position 500\napprove");
  r.ownerSays("bracket default", "2026-11-01T22:30:00Z");
  await r.at("2026-11-01T22:30:10Z");
  assert.ok(last(r).startsWith("**Monday 2026-11-02 (approved): none of these settings changed**\n") && last(r).endsWith("\n**No change** `bracket default`: The bracket for Monday 2026-11-02 was already the default (stop 0.4%, take-profit 0.25%), so nothing changed."), last(r));
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], undefined);
  assert.equal(logs.filter((l) => l.event === "bracket_default").length, 0);
});

test("worker: after Armed it is refused with `bracket stop`'s own reason, and the entry keeps the bracket", async () => {
  const { r, logs } = await evening("position 500\napprove\nbracket stop 1% take 2%");
  await r.at("14:15:00");
  await r.at("14:25:00");
  r.ownerSays("bracket default", "14:26:00");
  await r.at("14:26:10");
  assert.ok(last(r).includes("\n**Refused** `bracket default`: Locked: the day is armed, so the bracket can no longer be changed. It opens again with the next evening post."), last(r));
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
  assert.equal(logs.filter((l) => l.event === "bracket_default").length, 0);
  await r.at("14:40:00");
  await r.ramp("AAA", RAMP, "14:40:01");
  await settle();
  assert.deepEqual([entryOf(r)!.stopPrice, entryOf(r)!.takeProfitPrice], [49.9, 51.41]);
});

test("worker: trailing on for the same day (the trading morning before Armed): refused, `trail off` named; after `trail off` it works", async () => {
  const { r } = await evening("position 500\napprove\nbracket stop 1% take 2%");
  r.ownerSays("trail on uncapped", "13:00:00");
  await r.at("13:00:10");
  // Michael's answer of 2026-12-11 (evening): before the open the reply names the day.
  assert.ok(last(r).startsWith("**Monday 2026-11-02: set (approved)**\n") && last(r).includes("\n- Trail: on, uncapped (take-profit 20%), distance 1%, start 0.5%, step 0.25%\n"), last(r));
  r.ownerSays("bracket default", "13:01:00");
  await r.at("13:01:10");
  assert.ok(last(r).includes("\n**Refused** `bracket default`: Not changed: trailing is on for that day, and it needs a bracket set. Send `trail off` first, then `bracket default`."), last(r));
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
  r.ownerSays("trail off", "13:02:00");
  await r.at("13:02:10");
  r.ownerSays("bracket default", "13:03:00");
  await r.at("13:03:10");
  assert.ok(last(r).startsWith("**Monday 2026-11-02: set (approved)**\n") && last(r).includes(DEFAULT_LINE), last(r));
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], BRACKET_DEFAULT_VALUE);
  assert.equal((await r.store.getDay(RD))!.phases[TRAIL_PHASE], undefined, "before the open `trail off` clears the switch (Michael's answer of 2026-12-11, evening)");
});

test("worker: trailing on, then `bracket default` in the same message: refused", async () => {
  const { r } = await evening("position 500\napprove\nbracket stop 1% take 2%");
  r.ownerSays("trail on uncapped\nbracket default", "13:00:00");
  await r.at("13:00:10");
  // The several-command reply is one post now (messaging fix of 2026-12-17); the refusal is marked in it.
  const posts = r.said("commands").slice(-3).join("\n");
  assert.ok(posts.includes("**Refused** `bracket default`: Not changed: trailing is on for that day"), posts);
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
});

test("worker: after the close it is for the next trading day: before its request nothing changes; after it, that day's own bracket", async () => {
  const { r } = await evening("position 500\napprove\nbracket stop 1% take 2%", { calendar: true });
  for (const t of ["13:30:00", "14:25:00", "15:00:00", "21:00:00"]) await r.at(t);
  r.ownerSays("bracket default", "21:00:30");
  await r.at("21:00:40");
  assert.equal(last(r), "**Refused** `bracket default`: There is no limits request for Tuesday 2026-11-03 yet, so the bracket was not changed. I post it after the market closes.");
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00", "the day that ran keeps its record");
  for (const t of ["21:05:00", "21:10:00", "21:15:00", "22:10:00"]) await r.at(t);
  r.ownerSays("bracket stop 2% take 5%\nbracket default", "22:11:00");
  await r.at("22:11:10");
  assert.ok(last(r).startsWith("**Tuesday 2026-11-03: set (") && last(r).includes(DEFAULT_LINE), last(r));
  assert.equal((await r.store.getDay("2026-11-03"))!.phases[BRACKET_PHASE], BRACKET_DEFAULT_VALUE);
  assert.equal((await r.store.getDay(RD))!.phases[BRACKET_PHASE], "stop 1.00 take 2.00");
});

// ---- the stop hint, through the worker ----

async function inSession(text: string) {
  const { r } = await evening("position 500\napprove\nbracket stop 1% take 2%");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at("14:40:00");
  await r.ramp("AAA", RAMP, "14:40:01");
  await settle();
  const mark = r.broker.calls.length;
  const posts = r.said("commands").length;
  r.ownerSays(text, "14:45:00");
  await r.at("14:45:10");
  const stop = await r.store.getControl<StopFlag>(CONTROL_STOP);
  return { r, calls: r.broker.calls.slice(mark).map((c) => `${c.fn} ${JSON.stringify(c.args)}`), replies: r.said("commands").slice(posts), stop };
}

test("stop hint: `stop 1% take 2%` does exactly what `stop` does (the flag, the broker calls, the reply), and the reply adds the hint line", async () => {
  const plain = await inSession("stop");
  const extra = await inSession("stop 1% take 2%");
  assert.equal(plain.stop?.on, true);
  assert.deepEqual({ ...extra.stop, at: "" }, { ...plain.stop, at: "" });
  assert.ok(plain.calls.some((c) => c.startsWith("cancelOrder") || c.startsWith("listOrders")), plain.calls.join("\n"));
  assert.deepEqual(extra.calls, plain.calls);
  assert.equal(plain.replies.length, 1);
  assert.ok(plain.replies[0]!.startsWith("Stopped. No new entries."), plain.replies.join("\n"));
  assert.ok(!plain.replies[0]!.includes("Did you mean"));
  assert.deepEqual(extra.replies, [`${plain.replies[0]}\nDid you mean \`bracket stop 1% take 2%\`?`]);
});

test("stop hint: in a multi-line message each line stands alone, and the hint carries that line's own prefix", async () => {
  const { replies, stop } = await inSession("stop 1% take 2%\nlimits");
  assert.equal(stop?.on, true);
  const text = replies.join("\n");
  assert.ok(text.includes("**stop 1% take 2%**: Stopped. No new entries."), text);
  assert.ok(text.includes("**Warning** `stop 1% take 2%`: Did you mean `bracket stop 1% take 2%`?"), text);
  assert.ok(text.includes("**limits**: "), text);
  assert.equal((text.match(/Did you mean/g) ?? []).length, 1);
});

test("stop hint: `bracket stop ...` and `load afternoon stop ...` never stop and never get the hint", async () => {
  for (const t of ["bracket stop 1% take 2%", "load afternoon stop 5 take 3", "Bracket Stop 1% take 2%\nload afternoon stop 5 take 3"]) {
    const { replies, stop } = await inSession(t);
    assert.ok(!stop?.on, t);
    const text = replies.join("\n");
    assert.ok(!text.includes("Did you mean") && !text.includes("Stopped."), `${t}: ${text}`);
  }
  const b = await inSession("bracket stop 1% take 2%");
  assert.ok(b.replies[0]!.includes("\n**Refused** `bracket stop 1% take 2%`: Locked: the day is armed, so the bracket can no longer be changed."), b.replies.join("\n"));
});

// ---- the stop hint when the stop does not fully work (group 2, round 1): the hint follows every outcome, last and once ----

const HINT = "Did you mean `bracket stop 1% take 2%`?";
type Failure = "save" | "cancel" | "screen";

// The command processor alone, two hours before the open, with one unfilled entry open at Alpaca.
async function stopWith(text: string, failure: Failure) {
  const store = new MemoryStore();
  const broker = new FakeBroker();
  const bot = new FakeBot();
  const now = new Date("2026-11-02T12:30:00Z");
  let screenCancels = 0;
  const proc = new CommandProcessor({
    settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => new Date()), now: () => now, sessions: new NextSessionFinder(broker),
    ...(failure === "screen" ? { cancelAfternoonScreen: () => (screenCancels++, true) } : {}),
  });
  await ensureDay({ store, broker }, "2026-11-02");
  await store.updateDay("2026-11-02", { phases: { request: "2026-11-02T12:00:00.000Z" } });
  await proc.poll(); // the first run sets the cursor
  broker.orders = [order({ id: "00000000-0000-0000-0000-00000000000a", side: "buy", filledQty: 0, status: "accepted" })];
  if (failure === "save") {
    const realSet = store.setControl.bind(store);
    store.setControl = async (k: string, v: unknown) => {
      if (k === CONTROL_STOP) throw new Error("db down (test)");
      return realSet(k, v);
    };
  }
  if (failure === "cancel") broker.failOn.add("cancelOrder");
  const mark = broker.calls.length;
  const posts = bot.posts.length;
  bot.say(text, now);
  await proc.poll();
  const stop = await store.getControl<StopFlag>(CONTROL_STOP);
  return { replies: bot.posts.slice(posts).map((p) => p.text), calls: broker.calls.slice(mark).map((c) => `${c.fn} ${JSON.stringify(c.args)}`), stop, screenCancels };
}

const STOPPED_ONE = "Stopped. No new entries. Cancelled 1 unfilled entry. Open positions keep their protective stops and will be closed at the end of the day (or type `flatten`).";
const FAILED_REPLY: Record<Failure, string> = {
  save: "**STOP DID NOT COMPLETE.** The stack could not save the stop flag. It also cannot place new entries while its database is unreachable, but check Alpaca's dashboard and cancel or close anything open by hand.",
  cancel: "Stop flag is set, so no new entries. But **cancelling unfilled entries failed**: check Alpaca's dashboard for open buy orders.",
  screen: `${STOPPED_ONE}\n${SCREEN_CANCELLED} To try again, send \`load afternoon\` again once the account is flat (accepted until 1:30 PM CT, or the last entry if earlier); for other values than the defaults, send the whole line, for example \`load afternoon stop 5 take 3\`.`,
};

for (const failure of ["save", "cancel", "screen"] as const) {
  test(`stop hint after ${failure === "save" ? "the stop flag cannot be saved (STOP DID NOT COMPLETE)" : failure === "cancel" ? "cancelling unfilled entries fails" : "the stop cancels a pending afternoon screen"}: the exact reply, the hint last and once, the same broker calls as a plain \`stop\``, async () => {
    const plain = await stopWith("stop", failure);
    const extra = await stopWith("stop 1% take 2%", failure);
    assert.deepEqual(plain.replies, [FAILED_REPLY[failure]]);
    assert.deepEqual(extra.replies, [`${FAILED_REPLY[failure]}\n${HINT}`]);
    const lines = extra.replies[0]!.split("\n");
    assert.equal(lines.at(-1), HINT);
    assert.equal(lines.filter((l) => l.includes("Did you mean")).length, 1);
    assert.deepEqual(extra.calls, plain.calls);
    assert.ok(plain.calls.some((c) => c.startsWith("cancelOrder")), plain.calls.join("\n"));
    assert.deepEqual({ ...extra.stop, at: "" }, { ...plain.stop, at: "" });
    assert.equal(extra.screenCancels, plain.screenCancels);
    if (failure === "save") assert.equal(extra.stop, null, "nothing saved");
    else assert.equal(extra.stop?.on, true);
  });
}

test("`help` sent inside a multi-line message (with its line prefix) is still one Discord message under 2000 characters", async () => {
  for (const loadAfternoon of [true, false]) {
    const r = rig({ loadAfternoon });
    await r.at("2026-11-01T22:10:00Z");
    r.ownerSays("help\nstatus", "2026-11-01T22:20:00Z");
    await r.at("2026-11-01T22:20:10Z");
    const help = r.said("commands").filter((t) => t.includes("**Commands**"));
    assert.equal(help.length, 1);
    assert.ok(help[0]!.startsWith("**help**: **Commands**"), help[0]!.slice(0, 60));
    assert.ok(help[0]!.length < 2000, String(help[0]!.length));
    assert.ok(!help[0]!.includes("(continued in the next message)") && !help[0]!.includes("(cut short)"));
    assert.ok(help[0]!.includes("\n`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`\n"));
  }
});
