// Michael's messaging fix of 2026-12-17 (night; group 2, wording only), word for word in the C2 log: "The reply to a block of commands is far
// too long. ... A message with several commands gets ONE reply, in ONE Discord message, well under the 2,000-character limit. Fold the
// day's summary into it ... One short line per command, no explanations. ... Keep every limit listed explicitly. Anything refused, unclear
// or carrying a warning still gets its full reason, on its own line under the summary and marked clearly. Never shorten a refusal. The long
// explanations move to `help <command>` (for example `help capped`), word for word, so nothing is lost. A single command sent alone gets the
// same one-line style. Tests for the combined reply: its length, one message, every refusal kept, and the limits lines present."
//
// This file: (1) the differential test: the message blocks of test/msg-reply-scenarios.ts run on this code give exactly the store writes,
// broker calls, log rows, worker copies, final day records and stop flag that the v78 code (6664ebe) gave, recorded in
// test/fixtures/msg-reply-v78.json before the change; (2) the parser gives v78's result for every command string except `help <command>`;
// (3) Michael's tests: tonight's block is ONE post, under 2,000 characters (well under: under 900), with all four limits named; (4) every
// refusal, warning and line not understood that v78 said is in the new reply word for word, marked; (5) nothing lost: every sentence of
// every v78 confirmation is in the new reply or in a `help <command>` text; (6) the over-2,000 policy. Every test ends on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DISCORD_MAX, LOAD_AFTERNOON_HELP, REPLY_LABEL, helpPieces, helpText, helpTopic, packReply } from "../src/commands.ts";
import { HELP_TOPICS } from "../src/morning.ts";
import { dayWord } from "../src/time.ts";
import { withFlattenWords } from "./flatten-words.ts";
import { withStatusWords } from "./status-words.ts";
import { FRI, MON, SCENARIOS, THU, TONIGHT, parseAll, runScenario, type ScenarioResult } from "./msg-reply-scenarios.ts";

const fixture = JSON.parse(withStatusWords(withFlattenWords(readFileSync(new URL("./fixtures/msg-reply-v78.json", import.meta.url), "utf8")))) as { scenarios: Record<string, ScenarioResult>; parse: Array<{ text: string; cmd: unknown }> };

const results = new Map<string, ScenarioResult>();
async function result(name: string): Promise<ScenarioResult> {
  if (!results.has(name)) results.set(name, await runScenario(SCENARIOS.find((s) => s.name === name)!));
  return results.get(name)!;
}
const replyOf = (r: ScenarioResult, i: number) => r.posts.filter((p) => p.message === i).map((p) => p.text);

// ---------------------------------------------------------------- (1) what each command does: unchanged ----------------------------------------------------------------

test("differential: every message block stores, calls the broker and logs exactly what v78 did (store writes, broker calls, log rows, worker copies, final days, stop flag)", async () => {
  assert.equal(Object.keys(fixture.scenarios).length, SCENARIOS.length, "the fixture has every scenario");
  for (const sc of SCENARIOS) {
    const now = await result(sc.name);
    const v78 = fixture.scenarios[sc.name]!;
    assert.ok(v78, `the fixture has "${sc.name}"`);
    for (const k of ["storeWrites", "brokerCalls", "events", "written", "days", "stop"] as const) assert.deepEqual(now[k], v78[k], `${sc.name}: ${k}`);
    assert.ok(now.storeWrites.length > 0 || sc.messages.every((m) => !/^(approve|bracket|pair|capped|trail|r1|load|position|loss|trades|cap)/m.test(m)), `${sc.name}: writes were recorded`);
  }
});

test("the parser: every command string parses as on v78, except `help <command>` for the topics, which now carries its topic", () => {
  const now = parseAll();
  assert.equal(now.length, fixture.parse.length);
  let topics = 0;
  for (const [i, p] of now.entries()) {
    const old = fixture.parse[i]!;
    assert.equal(p.text, old.text);
    const m = /^\s*[/!]?(help|\?)\s+(\S+)\s*$/i.exec(p.text);
    if (m && (HELP_TOPICS as readonly string[]).includes(m[2]!.toLowerCase())) {
      topics++;
      assert.deepEqual(old.cmd, { kind: "help" }, p.text);
      assert.deepEqual(p.cmd, { kind: "help", topic: m[2]!.toLowerCase() }, p.text);
    } else assert.deepEqual(p.cmd, old.cmd, p.text);
  }
  assert.ok(topics >= 9, "the topics were in the corpus");
  // Words after `help` that are not a topic: the plain help, as before.
  for (const t of ["help me", "help ?", "helpme"]) assert.deepEqual(now.find((p) => p.text === t)!.cmd, fixture.parse.find((p) => p.text === t)!.cmd, t);
  assert.deepEqual(now.find((p) => p.text === "help me")!.cmd, { kind: "help" });
});

// ---------------------------------------------------------------- (3) Michael's tests on tonight's block ----------------------------------------------------------------

const TONIGHT_REPLY = [
  "**Friday 2026-12-18: set (approved)**",
  "- Limits: position $250, loss stop $500, 100 orders a minute, borrowing cap 1 (no borrowing)",
  "- Bracket: stop 1%, take-profit 2%",
  "- Exit pairs: on",
  "- Capped entries: on, cushion 0.2%, 5 s",
  "- Trail: on, uncapped (take-profit 20%), distance 1%, start 0.5%, step 0.25%",
  "- Mode: normal",
  "Change any of these until Armed (8:25 AM CT). `help <command>` explains one.",
].join("\n");

test("Michael's tests: tonight's block (approve, bracket, pair on, capped on, trail on uncapped) gets ONE reply in ONE message, well under 2,000 characters, with every limit named", async () => {
  const r = await result("tonight's block, evening");
  assert.equal(SCENARIOS.find((s) => s.name === "tonight's block, evening")!.messages[0], TONIGHT);
  assert.deepEqual(r.postsPerMessage, [1], "one post (v78: two)");
  assert.deepEqual(fixture.scenarios["tonight's block, evening"]!.postsPerMessage, [2], "v78 took two");
  const [reply] = replyOf(r, 0);
  assert.equal(reply, TONIGHT_REPLY);
  assert.ok(reply!.length < DISCORD_MAX && reply!.length < 900, `well under 2,000: ${reply!.length}`);
  assert.equal(reply!.length, 391);
  // The limits line: all four limits, explicitly.
  const limits = reply!.split("\n").find((l) => l.startsWith("- Limits: "))!;
  for (const part of ["position $250", "loss stop $500", "100 orders a minute", "borrowing cap 1 (no borrowing)"]) assert.ok(limits.includes(part), part);
  // No second "Friday (approved)" message repeating the settings, and nothing from the long explanations.
  assert.doesNotMatch(reply!, /\*\*Friday 2026-12-18\*\* \(approved\)|leftover shares|limit buy priced|Start: the stop/);
  assert.doesNotMatch(reply!, /[\u2013\u2014]/);
});

test("Michael's tests: every block in the scenarios is one post when it fits in 2,000 characters; each post is at most 2,000", async () => {
  for (const sc of SCENARIOS) {
    const r = await result(sc.name);
    for (const [i] of sc.messages.entries()) {
      const posts = replyOf(r, i);
      for (const p of posts) assert.ok(p.length <= DISCORD_MAX, `${sc.name} message ${i}: ${p.length}`);
      // The flatten line's later "account is flat" is its own post by design (a result that arrives later).
      const later = /flatten/.test(sc.messages[i]!) ? 1 : 0;
      if (posts.slice(0, posts.length - later).join("\n").length <= DISCORD_MAX) assert.equal(posts.length - later, 1, `${sc.name} message ${i} is one post`);
    }
  }
});

test("a single day setting sent alone gets the same summary (here `capped on` after the bracket)", async () => {
  const r = await result("single commands, evening, one at a time");
  const reply = replyOf(r, 2);
  assert.equal(reply.length, 1);
  assert.equal(reply[0], [
    "**Friday 2026-12-18: set (pending)**",
    "- Limits: position $250 (waiting), loss stop $500 (waiting), 100 orders a minute (waiting), borrowing cap 1 (no borrowing) (waiting)",
    "- Bracket: stop 1%, take-profit 2%",
    "- Exit pairs: off",
    "- Capped entries: on, cushion 0.2%, 5 s",
    "- Trail: off",
    "- Mode: normal",
    "Not all decided yet: if any limit is still waiting at the open, I will not trade that day.",
    "Change any of these until Armed (8:25 AM CT). `help <command>` explains one.",
  ].join("\n"));
});

test("the summary: an armed day says only lowering is allowed; a load day says what is stored but NOT used; a lapsed day says so; two days touched give two summaries", async () => {
  const armed = replyOf(await result("armed day in session: tighten only"), 0)[0]!;
  assert.match(armed, /\nArmed: a limit can only be lowered until the next evening post\. `help <command>` explains one\.\n/);
  const load = replyOf(await result("a load day with settings stored first (stored but not used)"), 1)[0]!;
  assert.match(load, /- Bracket: stop 1%, take-profit 2%, stored but NOT used: a load day\n/);
  assert.match(load, /- Trail: on but NOT used: a load day\n/);
  assert.match(load, /- Mode: load day \(/);
  const lapsed = replyOf(await result("lapsed day"), 0)[0]!;
  assert.match(lapsed, /^\*\*Monday 2026-12-21 \(pending\): none of these settings changed, 4 lines refused\*\*\n/);
  assert.match(lapsed, /\n\*\*Friday 2026-12-18 \(lapsed\): set in part, 2 lines refused\*\*\n/);
  assert.match(lapsed, /\nThat day opened with limits undecided, so there is no trading that day\. /);
});

// ---------------------------------------------------------------- (4) and (5) every refusal kept; nothing lost ----------------------------------------------------------------

// The v78 reply of one message, as items: in a several-line message each line's reply starts "**<line>**: "; the limits list that ended a
// reply (limitsListFor) is taken apart (its lines are checked against `help approve` and `help load`).
function v78Items(text: string, message: string): { items: string[]; list: string[] } {
  const lines = message.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const multi = lines.length > 1;
  const at = text.search(/\n\n\*\*\w+day \d{4}-\d{2}-\d{2}\*\* \(\w+\):\n/);
  const body = at >= 0 ? text.slice(0, at) : text;
  const list = at >= 0 ? text.slice(at).trim().split("\n").slice(1) : [];
  if (!multi) return { items: [body], list };
  const items: string[] = [];
  const heads = new Set(lines.slice(0, 20).map((l) => `**${l.slice(0, 40)}**: `));
  for (const l of body.split("\n")) {
    const head = [...heads].find((h) => l.startsWith(h));
    if (head) items.push(l.slice(head.length));
    else if (items.length > 0 && !/^I only read the first/.test(l)) items[items.length - 1] += `\n${l}`;
    else items.push(l);
  }
  return { items, list };
}

// Words that name a day, a time or a value, and the "was" words (the state before, which the summary now shows), made general.
const STATE = [" (they were already on)", " (it was already on)", "; they were already on for that day", "; it was already on for that day", " (it was already stored for that day)", "; they were not on for that day", "; it was not on for that day", "; they were not on", "; it was not on", " (it was off already)", "; the `pair on` stored for that day is cleared", "; the `capped on` stored for that day is cleared", "; the `r1 on` stored for that day is cleared"];
function norm(t: string): string {
  let s = t.replaceAll(dayWord(FRI), "<day>").replaceAll(dayWord(MON), "<day>").replaceAll(dayWord(THU), "<the day it was sent>").replaceAll("8:30 AM CT", "<open time>");
  s = s.replace(/\d+(\.\d+)?/g, "N").replace(/ \(the cushion was N%\)|; the cushion stored for that day was N%/g, "");
  for (const x of STATE) s = s.replaceAll(x, "");
  return s.replace(/^(approve \w+): accepted\.$/, "approve cap: accepted.").replace(/^(position|loss|trades|cap) N: noted\.$/, "position N: noted.");
}
// A list line: which limits are decided, where a suggestion came from, and whether the trail distance is the bracket's stop are values too.
const listNorm = (l: string) => norm(l).replace(/\((decided|waiting for you)\)/g, "(D)").replace(/ \[[^\]]*\]$/, "").replace(" (the bracket's stop)", "");
const HELP_ALL = (["approve", "limits", "bracket", "pair", "capped", "trail", "r1", "load", "afternoon", "pause"] as const).map((t) => helpTopic(t, { loadAfternoon: true })).join("\n");

test("every refusal, line not understood and warning v78 said is in the new reply word for word, on its own line, marked; nothing v78 confirmed is lost (it is in the summary's facts or, word for word, in `help <command>`)", async () => {
  const helpNorm = norm(HELP_ALL);
  const helpListNorm = HELP_ALL.split("\n").map(listNorm).join("\n");
  let kept = 0;
  let toHelp = 0;
  let listLines = 0;
  for (const sc of SCENARIOS) {
    const now = await result(sc.name);
    const v78 = fixture.scenarios[sc.name]!;
    for (const [i, message] of sc.messages.entries()) {
      const before = v78.posts.filter((p) => p.message === i).map((p) => p.text);
      const after = replyOf(now, i).join("\n");
      // v78 sent `flatten`'s later message as its own post: kept as it is.
      const later = /flatten/.test(message) ? before.pop()! : null;
      if (later) assert.ok(replyOf(now, i).includes(later), `${sc.name}: flatten's later message`);
      const { items, list } = v78Items(before.join("\n"), message);
      for (const item of items) {
        // `help capped` gave the plain help on v78; it now gives its topic (plain `help` is unchanged, tested below).
        if (item.startsWith("**Commands**") && /help \w/i.test(message)) continue;
        // `limits` lists the day's settings since 2026-12-23 (tested below); the old list's lines are in `help limits` and `help load`.
        if (message === "limits") {
          for (const l of item.split("\n").filter((x) => /^\d\. /.test(x))) assert.ok(helpListNorm.includes(listNorm(l)) || helpNorm.includes(norm(l)), `limits: ${l}`);
          continue;
        }
        if (after.includes(item)) {
          kept++;
          continue;
        }
        // A confirmation: each sentence (the explanation after its head) is in the new reply or in a help text.
        for (const piece of helpPieces(item)) {
          const p = { body: norm(piece.body) };
          // The values themselves are the summary's (for example its Trail line, without the sentence's full stop).
          assert.ok(helpNorm.includes(p.body) || norm(after).includes(p.body.replace(/\.$/, "")), `${sc.name} message ${i}: lost: ${p.body}\n(from: ${item})`);
          toHelp++;
        }
      }
      for (const l of list) {
        listLines++;
        if (/^\*\*/.test(l)) continue;
        assert.ok(helpListNorm.includes(listNorm(l)) || helpNorm.includes(norm(l)), `${sc.name} message ${i}: list line lost: ${l}`);
      }
    }
  }
  assert.ok(kept > 40 && toHelp > 40 && listLines > 40, `kept ${kept}, in help ${toHelp}, list lines ${listLines}`);
  for (const mark of ["(decided)", "(waiting for you)", "[new suggestion: no earlier approved value]", "[suggested from your approval for <date>]", "where 1 means no borrowing", "no daily total"]) assert.ok(HELP_ALL.includes(mark), mark);
});

test("the refusals of the refusal block: each marked and whole, in line order under the summary", async () => {
  const r = await result("refusals and lines not understood, evening");
  const reply = replyOf(r, 0).join("\n");
  const v78 = fixture.scenarios["refusals and lines not understood, evening"]!.posts.filter((p) => p.message === 0).map((p) => p.text).join("\n");
  const expect: Array<[string, string]> = [
    ["capped on", "refused"], ["trail on uncapped", "refused"], ["bracket stop 5% take 2%", "refused"], ["trades 500", "refused"], ["position abc", "refused"], ["foo bar", "unknown"], ["capped on 2%", "refused"], ["trail on 3%", "refused"], ["approve everything", "unknown"], ["pair maybe", "unknown"], ["go now", "unknown"], ["load afternoon stop 50", "refused"],
  ];
  let last = reply.indexOf("`help <command>` explains one.");
  assert.ok(last > 0, "the summary comes first");
  for (const [line, kind] of expect) {
    const old = new RegExp(`^\\*\\*${line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\*\\*: (.*)$`, "m").exec(v78)![1]!;
    const want = `${REPLY_LABEL[kind as "refused"]} \`${line}\`: ${old}`;
    const at = reply.indexOf(`\n${want}`);
    assert.ok(at > last, `${line}: kept whole and marked, after the line before it:\n${want}`);
    last = at;
  }
});

test("`help capped` gives the capped words word for word; plain `help` names every topic (its long lines moved there on 2026-12-23); `help <topic>` is accepted for every topic", async () => {
  const h = helpTopic("capped");
  assert.ok(h.startsWith("**help capped**: "));
  assert.ok(h.includes("from now on each new entry is a limit buy priced 0.2% above its signal price (the cushion rounded up to the cent, at least 1 cent; the limit price rounded down to the cent, never more than 1% above the signal price), cancelled if nothing has filled 5 seconds after Alpaca accepts it."));
  assert.ok(h.includes("With the stop flag on or not read, one partly filled keeps working and a part fill across the cancel is sold; a whole fill across it is always sold."));
  for (const t of HELP_TOPICS) assert.ok(helpTopic(t).startsWith("**help "), t);
  for (const t of HELP_TOPICS) assert.doesNotMatch(helpTopic(t), /[\u2013\u2014]|2026-01-0[56]|Tuesday|Monday/, t);
  const r = await result("commands that set nothing, evening");
  assert.equal(replyOf(r, 1)[0], helpText());
  const hr = await result("help with words after it");
  assert.ok(replyOf(hr, 0)[0]!.startsWith("**help capped**: "), "`help capped` gives the capped words");
  assert.ok(replyOf(hr, 2).join("\n").includes("**help bracket**"), "`help bracket` in a several-line message");
  assert.equal(replyOf(hr, 1)[0], helpText(), "`help` alone");
});

test("commands that set nothing, sent alone, reply exactly as on v78, except the Refused label on `go` and `load afternoon` refused (Michael, 2026-12-21) and the shorter `help` and `limits` (Michael, 2026-12-23)", async () => {
  const r = await result("commands that set nothing, evening");
  const v78 = fixture.scenarios["commands that set nothing, evening"]!;
  const messages = SCENARIOS.find((s) => s.name === "commands that set nothing, evening")!.messages;
  const labelled = v78.posts.map((p) => (["go", "load afternoon"].includes(messages[p.message]!) ? { ...p, text: `**Refused** \`${messages[p.message]}\`: ${p.text}` } : p));
  assert.equal(labelled.filter((p, i) => p.text !== v78.posts[i]!.text).length, 2);
  const settings = (mark: string) => [`- Limits: position $250${mark}, loss stop $500${mark}, 100 orders a minute${mark}, borrowing cap 1 (no borrowing)${mark}`, "- Bracket: default (stop 0.4%, take-profit 0.25%)", "- Exit pairs: off", "- Capped entries: off", "- Trail: off", "- Mode: normal"].join("\n");
  const now: Record<string, string> = {
    help: helpText(),
    limits: `**Today, Thursday 2026-12-17 (approved)**\n${settings("")}\n\n**Friday 2026-12-18 (pending)**\n${settings(" (waiting)")}\n\`help approve\` explains the limits.`,
  };
  assert.deepEqual(r.posts, labelled.map((p) => (now[messages[p.message]!] ? { ...p, text: now[messages[p.message]!]! } : p)));
});

// ---------------------------------------------------------------- (6) the over-2,000 policy ----------------------------------------------------------------

test("over 2,000 characters: split between whole items into the fewest posts that fit, never inside a refusal; one post whenever it fits", () => {
  const summary = "S".repeat(400);
  const refusals = Array.from({ length: 20 }, (_, i) => `**Refused** \`line ${i}\`: ${"r".repeat(150 + i)}.`);
  const posts = packReply([summary, ...refusals]);
  assert.ok(posts.length > 1);
  for (const p of posts) assert.ok(p.length <= DISCORD_MAX, String(p.length));
  assert.ok(posts[0]!.startsWith(summary));
  for (const r of refusals) assert.equal(posts.filter((p) => p.split("\n").includes(r)).length, 1, "each refusal whole in exactly one post");
  assert.equal(posts.join("\n"), [summary, ...refusals].join("\n"), "nothing cut, nothing added, order kept");
  // The fewest posts: a greedy fill never leaves room for the next item.
  for (let i = 0; i + 1 < posts.length; i++) assert.ok(posts[i]!.length + 1 + posts[i + 1]!.split("\n")[0]!.length > DISCORD_MAX);
  assert.deepEqual(packReply(["a", "b"]), ["a\nb"]);
  assert.deepEqual(packReply([]), []);
});

test("a day whose summary cannot be read back: the reply says so (never an empty reply); what was stored is unchanged", async () => {
  const { MemoryStore } = await import("../src/store.ts");
  const { CommandProcessor } = await import("../src/commands.ts");
  const { NextSessionFinder, ensureDay } = await import("../src/morning.ts");
  const { FakeBot, FakeBroker, liquidatorFor, settings } = await import("./helpers.ts");
  class Failing extends MemoryStore {
    fail = false;
    override async getDay(d: string) {
      if (this.fail) throw new Error("read failed (test)");
      return super.getDay(d);
    }
  }
  const store = new Failing();
  const broker = new FakeBroker();
  broker.calendar = [THU, FRI].map((date) => ({ date, open: "09:30", close: "16:00" }));
  const bot = new FakeBot();
  const now = new Date("2026-12-17T23:30:00Z");
  for (const d of [THU, FRI]) await ensureDay({ store, broker }, d);
  const proc = new CommandProcessor({ settings, store, broker, bot, liquidator: liquidatorFor(broker, async () => true, () => now), now: () => now, sessions: new NextSessionFinder(broker) });
  await proc.poll();
  // The read fails only after the switch was stored (the processor reads the day first, then writes; the summary's read is the last).
  const origSet = store.updateDay.bind(store);
  store.updateDay = async (d, p) => {
    const r = await origSet(d, p);
    store.fail = true;
    return r;
  };
  bot.say("pair on", now);
  await proc.poll();
  store.fail = false;
  assert.equal((await store.getDay(FRI))!.phases.exitPair, "on");
  assert.equal(bot.last(), "**Warning**: I could not read Friday 2026-12-18 back to show its summary, so check `status` or `limits`.");
});

test("`help <command>` in a several-line message keeps its own heading, once", async () => {
  const r = await result("help with words after it");
  const reply = replyOf(r, 2).join("\n");
  assert.ok(reply.includes("\n**help bracket**: `bracket stop 1% take 2%`"));
  assert.doesNotMatch(reply, /\*\*help bracket\*\*: \*\*help bracket\*\*/);
});
