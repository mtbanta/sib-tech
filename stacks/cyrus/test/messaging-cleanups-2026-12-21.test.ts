// Michael's messaging cleanups of 2026-12-21 (group 2, wording only), word for word: "the heading must not say "set" when every line was
// refused, and go, hold and load afternoon refusals get the Refused label."
// (1) nothing but text changed: the messages of test/messaging-cleanups-scenarios.ts give exactly the store writes, broker calls, log rows,
// worker copies, screens asked for, final days and controls that main (5469d44) gave, recorded in test/fixtures/messaging-cleanups-main.json
// before the change; (2) every reply is main's, except the label in front of the refusals listed here and the headings listed here; (3) the
// headings: all refused, some refused, all accepted. Every test ends on its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summaryHeading, type LineOutcomes } from "../src/day-summary.ts";
import { replyLine } from "../src/commands.ts";
import { CLEANUPS, runCleanup, type CleanupResult } from "./messaging-cleanups-scenarios.ts";
import { SCENARIOS, runScenario } from "./msg-reply-scenarios.ts";
import { withFlattenWords } from "./flatten-words.ts";

const main = JSON.parse(withFlattenWords(readFileSync(new URL("./fixtures/messaging-cleanups-main.json", import.meta.url), "utf8"))) as Record<string, CleanupResult>;
const results = new Map<string, CleanupResult>();
async function result(name: string): Promise<CleanupResult> {
  if (!results.has(name)) results.set(name, await runCleanup(CLEANUPS.find((s) => s.name === name)!));
  return results.get(name)!;
}

// A text's words in order, without the layout (bold marks, line starts, line ends, full stops, colons and semicolons, capitals).
const words = (t: string): string => t.replace(/^- /gm, "").replace(/\*\*/g, "").replace(/[.;:](?=\s|$)/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const WINDOW_STARTS = ["load afternoon: a load day starts at once", "load afternoon: starts later"];

// The scenarios whose every reply is a refusal of the command sent alone.
const HOLD_REFUSED = ["hold: no mid-day cycle", "hold: already resumed", "hold: already resumed after the second"];
const GO_ACCEPTED = ["go: resumed", "go: second resumed", "go: resumed, a pending window cancelled", "go: over, no entries left"];
const AFTERNOON_NOT_REFUSED = ["load afternoon: already running", "load afternoon: screen started", "load afternoon: screen started, own stop", "load afternoon: a load day starts at once", "load afternoon: starts later"];
const refusedAlone = (name: string) => HOLD_REFUSED.includes(name) || (name.startsWith("go: ") && !GO_ACCEPTED.includes(name)) || (name.startsWith("load afternoon: ") && !AFTERNOON_NOT_REFUSED.includes(name));

test("nothing but text changed: every message stores, calls the broker, logs and starts exactly what main did", async () => {
  assert.deepEqual(Object.keys(main), CLEANUPS.map((s) => s.name), "the fixture has every scenario, each name once");
  for (const sc of CLEANUPS) {
    const now = await result(sc.name);
    for (const k of ["storeWrites", "brokerCalls", "events", "written", "screens", "days", "controls"] as const) assert.deepEqual(now[k], main[sc.name]![k], `${sc.name}: ${k}`);
    assert.deepEqual(now.posts.map((p) => p.message), main[sc.name]!.posts.map((p) => p.message), `${sc.name}: the same number of posts for each message`);
  }
});

test("every refusal of `go`, `hold` and `load afternoon` sent alone is main's reply word for word with the Refused label and the line in front", async () => {
  let n = 0;
  for (const sc of CLEANUPS.filter((s) => refusedAlone(s.name))) {
    const now = await result(sc.name);
    assert.ok(now.posts.length > 0, sc.name);
    for (const [i, p] of now.posts.entries()) {
      // The later line of a window that did not start is its own post, with the command's name.
      const line = sc.messages[p.message] ?? "load afternoon";
      assert.equal(p.text, `**Refused** \`${line}\`: ${main[sc.name]!.posts[i]!.text}`, sc.name);
      n++;
    }
  }
  assert.equal(n, 46);
});

test("a confirmation or information of the three commands is main's reply exactly, with no label", async () => {
  const names = CLEANUPS.map((s) => s.name).filter((x) => /^(go|hold|load afternoon): /.test(x) && !refusedAlone(x));
  assert.equal(names.length, 14);
  for (const name of names) {
    const now = await result(name);
    assert.ok(now.posts.length > 0, name);
    // The window-start reply was laid out in lines on 2026-12-23: the same words in the same order.
    if (WINDOW_STARTS.includes(name)) assert.deepEqual(now.posts.map((p) => ({ ...p, text: words(p.text) })), main[name]!.posts.map((p) => ({ ...p, text: words(p.text) })), name);
    else assert.deepEqual(now.posts, main[name]!.posts, name);
    for (const p of now.posts) assert.doesNotMatch(p.text, /\*\*Refused\*\*/, name);
  }
});

test("in a several-line message the three commands' refusals are marked, `hold` now as Refused; a stored hold is not", async () => {
  const a = await result("several lines: go and load afternoon refused, hold noted");
  assert.deepEqual(a.posts, main["several lines: go and load afternoon refused, hold noted"]!.posts);
  const b = (await result("several lines: hold refused, a limit lowered")).posts[0]!.text;
  assert.ok(b.endsWith("\n**Refused** `hold`: Trading has already resumed after the second mid-day pause, so `hold` changes nothing. Send `stop` to halt new entries."), b);
  // Other commands' marks sent alone are as before: only a refusal is always marked.
  assert.equal(replyLine({ kind: "warning", text: "x" }, "stop", false), "x");
  assert.equal(replyLine({ kind: "refused", text: "x" }, "go", false), "**Refused** `go`: x");
});

const D = "**Friday 2026-12-18";
const M = "**Monday 2026-12-21";
const NONE1 = `${D} (approved): none of these settings changed, 1 line refused**`;
// Each heading scenario: the headings of each message, in order. A message with no summary has none.
const HEADINGS: Record<string, string[][]> = {
  "several lines: hold refused, a limit lowered": [[`${D} (approved): set, 1 line refused**`]],
  "heading: one line, refused": [[`${D} (approved): none of these settings changed, refused**`], [], [], []],
  "heading: armed day, one line refused each": [[`${D} (approved): none of these settings changed, refused**`], [`${D} (approved): none of these settings changed, refused**`], [`${D} (approved): none of these settings changed, refused**`], [`${D} (approved): none of these settings changed, refused**`], [`${D}: set (approved)**`]],
  "heading: every line refused": [[`${D} (approved): none of these settings changed, every line refused**`]],
  "heading: some refused": [[`${D} (approved): set in part, 1 line refused**`], [`${D} (approved): set in part, 2 lines refused**`]],
  "heading: refused lines that name no day": [[`${D} (pending): set in part, 1 line refused**`], [`${D} (approved): set in part, 2 lines refused**`], [`${D} (approved): set in part, 1 line refused**`]],
  "heading: all accepted": [[`${D}: set (approved)**`], [`${D}: set (approved)**`], [`${D}: set (approved)**`]],
  "heading: a line not understood": [[`${D} (pending): set in part, 1 line not done**`], [`${D} (pending): none of these settings changed, 2 lines not done**`]],
  "heading: nothing to change": [[`${D} (approved): none of these settings changed**`], [`${D} (approved): none of these settings changed, 1 line refused**`], [`${D}: set (approved)**`]],
  "heading: the account cannot be read": [[`${D} (pending): as stored now, 1 line not fully done**`], [`${D} (pending): set in part, 1 line not fully done**`], [`${D} (pending): as stored now, 3 lines not fully done**`]],
  "heading: two days, one refused": [[`${M} (pending): none of these settings changed, 1 line refused**`, `${D}: set (lapsed)**`], [`${D}: set (lapsed)**`]],
  "heading: two days, both set": [[`${M}: set (pending)**`, `${D}: set (lapsed)**`], [`${M} (pending): none of these settings changed, 1 line refused**`, `${D}: set (lapsed)**`]],
  "heading: more than 20 lines": [[`${D} (pending): set in part, 2 lines not done**`]],
  "heading: with a refused go": [[`${D} (approved): set, 1 line refused**`]],
  // Group 2, round 1: beside a line that did act, only the settings are said not to have changed.
  "heading: stop beside a refused setting": [[NONE1]],
  "heading: flatten beside a refused setting": [[NONE1], []], // its later "the account is flat" is its own post
  "heading: resume beside a refused setting": [[NONE1]],
  "heading: go beside a refused setting": [[NONE1]],
  "heading: hold beside a refused setting": [[NONE1]],
  "heading: load afternoon beside a refused setting, the screen starts": [[NONE1]],
  "heading: load afternoon beside a refused setting, the window starts": [[NONE1]],
  "heading: stop beside nothing to change": [[`${D} (approved): none of these settings changed**`]],
  "heading: every setting stored, the others refused": [[`${D} (approved): set, 2 lines refused**`], [`${D} (approved): set in part, 2 lines refused**`]],
  "heading: stop whose cancels failed": [[`${D} (approved): none of these settings changed, 2 lines not fully done**`], [`${D} (approved): set, 1 line not fully done**`]],
  "heading: flatten whose stop flag was not saved": [[`${D} (approved): none of these settings changed, 2 lines not fully done**`], [], [`${D} (approved): set, 1 line not fully done**`], []],
};
const NEVER = /nothing changed/;
const isHeading = (l: string) => /^\*\*\w+day \d{4}-\d{2}-\d{2}/.test(l);

test("the headings: never \"set\" when every line was refused; true of the whole when some were; unchanged when every line was accepted; nothing else in the reply changed", async () => {
  assert.deepEqual(Object.keys(HEADINGS).filter((x) => x.startsWith("heading")), CLEANUPS.map((s) => s.name).filter((x) => x.startsWith("heading")));
  for (const [name, want] of Object.entries(HEADINGS)) {
    const now = await result(name);
    const was = main[name]!;
    assert.equal(now.posts.length, want.length, name);
    for (const [i, p] of now.posts.entries()) {
      const lines = p.text.split("\n");
      assert.deepEqual(lines.filter(isHeading), want[i], `${name}, message ${i}`);
      for (const h of lines.filter(isHeading)) assert.doesNotMatch(h, NEVER, name);
      assert.doesNotMatch(p.text, /[\u2013\u2014]/);
      const rest = (t: string) => t.split("\n").filter((l) => !isHeading(l)).map((l) => l.replace("**No change** `hold`", "**Refused** `hold`"));
      if (name.endsWith("the window starts")) assert.equal(words(rest(p.text).join("\n")), words(rest(was.posts[i]!.text).join("\n")), `${name}, message ${i}: only the heading and the layout changed`);
      else assert.deepEqual(rest(p.text), rest(was.posts[i]!.text), `${name}, message ${i}: only the heading changed`);
    }
  }
});

test("beside a refused setting, `stop`, `flatten`, `resume`, `go`, `hold` and `load afternoon` did act, yet every setting the summary lists is as it was", async () => {
  const listed = (d: unknown) => {
    const day = d as { limits: unknown; decided: unknown; status: string; phases: Record<string, string> };
    return [day.limits, day.decided, day.status, ...["bracket", "exitPair", "capped", "trail", "load", "r1"].map((k) => day.phases[k])];
  };
  for (const [name, load] of [["stop"], ["flatten"], ["resume"], ["go"], ["hold"], ["load afternoon", ", the window starts"]] as const) {
    const r = await result(`heading: ${name} beside a refused setting${load ?? ""}`);
    assert.ok(r.storeWrites.some((w) => !JSON.stringify(w).includes("cursor")), `${name} stored something`);
    const day = r.days["2026-12-18"] as { phases: Record<string, string> };
    assert.deepEqual(listed(day), [{ maxPositionUsd: 250, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, { position: true, loss: true, trades: true, cap: true }, "approved", undefined, undefined, undefined, undefined, load ? "on" : undefined, undefined], name);
    if (load) assert.ok(day.phases.loadAfternoon && day.phases.loadAfternoonExits, "the window was written into the day's record");
  }
});

test("the heading in a message where every line was refused never holds the word \"set\", for any day status and any number of lines", () => {
  for (const status of ["approved", "pending", "lapsed"] as const)
    for (const lines of [1, 2, 20]) {
      const o: LineOutcomes = { stored: false, lines, refused: lines, failed: 0, error: false, settingMissed: true, settingError: false };
      const h = summaryHeading({ tradeDate: "2026-12-18", status }, o);
      assert.doesNotMatch(h, /\bset\b/, h);
      assert.match(h, /refused/);
      assert.equal(summaryHeading({ tradeDate: "2026-12-18", status }, { ...o, stored: true, refused: 0 }), `${D}: set (${status})**`);
    }
});

test("each day setting accepted alone keeps the heading \"set\" exactly as before (the bracket, the pair, the trail, the mode, R1, each limit)", async () => {
  const sc = SCENARIOS.find((x) => x.name === "single commands, evening, one at a time")!;
  const posts = (await runScenario(sc)).posts;
  for (const line of ["bracket stop 1% take 2%", "pair on", "pair off", "trail on uncapped", "r1 on", "r1 off", "position 300", "loss 600", "trades 50", "cap 2", "approve", "capped off", "load on", "load off"]) {
    const p = posts.find((x) => sc.messages[x.message] === line)!;
    assert.match(p.text, /^\*\*Friday 2026-12-18: set \((pending|approved)\)\*\*\n/, line);
  }
});
