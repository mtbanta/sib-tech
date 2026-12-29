// Michael's request of 2026-12-23 (entry 237, item 3; group 2, messaging only): every routine Discord message in the style of the approval
// reply. These tests cover the new shared pieces (message-look.ts, the 5-minute count) and the longest case of each message; the worker's
// own posts are pinned word for word in the tests of the pieces they belong to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compactRows, listPost, sessionDone, type SessionDone } from "../src/message-look.ts";
import { TradeDigest } from "../src/digest.ts";
import { armedLine, formatLimitsRequest, formatMorningLine, HELP_TOPICS } from "../src/morning.ts";
import { helpText, helpTopic } from "../src/commands.ts";
import { flatNextLine, flatNextShort, heldLine, lastReadFailedLine } from "../src/pause-list.ts";
import { listSkipsShort, skipWordsExplained } from "../src/after-open.ts";
import { configureMiddayPauses } from "../src/midday.ts";
import { NOT_ADVICE, PAPER_ONLY } from "../src/discord.ts";
import type { DayRecord } from "../src/store.ts";
import { D, z } from "./rig.ts";

const day = (over: Partial<DayRecord> = {}): DayRecord => ({ tradeDate: D, isTradingDay: true, openAt: z("14:30:00"), closeAt: z("21:00:00"), status: "approved", dayStartEquity: 20000, suggested: { maxPositionUsd: 500, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, limits: { maxPositionUsd: 500, dailyLossStopUsd: 500, maxTradesPerMinute: 100, borrowingCap: 1 }, decided: { position: true, loss: true, trades: true, cap: true }, liveList: [], phases: {}, ...over });

test("Michael's example of a list post, line for line", () => {
  const rows = [["ANT", 0.73], ["MRVL", 0.44], ["HOOD", 0.43], ["FLEX", 0.56], ["MRNA", 0.78], ["INTC", 0.55], ["TWLO", 0.32], ["SNDK", 0.48], ["BE", 0.43], ["KLAC", 0.42]].map(([symbol, chgPct]) => ({ symbol: symbol as string, chgPct: chgPct as number }));
  assert.equal(listPost({ title: "Session 3 list (12:30 PM CT)", rows, foot: ["27 in, 9 out", listSkipsShort({ "not up enough": 260, "no trade since the open": 6, "no volume": 0 })] }), [
    "**Session 3 list (12:30 PM CT): 10 names**",
    "ANT +0.73  MRVL +0.44  HOOD +0.43  FLEX +0.56  MRNA +0.78",
    "INTC +0.55  TWLO +0.32  SNDK +0.48  BE +0.43  KLAC +0.42",
    "27 in, 9 out · skipped: 260 not up enough, 6 no trade",
    "`help list` explains the rule and the skips.",
    PAPER_ONLY,
  ].join("\n"));
  assert.equal(compactRows([{ symbol: "A", chgPct: -0.004 }, { symbol: "B" }]), "A -0.00  B");
  assert.equal(compactRows([]), "");
});

test("the longest list post (30 names, every skip reason, a failed last read, a held list) stays well under 2,000 characters", () => {
  const skips = Object.fromEntries(["no read", "no trade since the open", "no opening price", "not up enough", "no minute bar", "not held above the reference", "too few reads in the hold time", "no decided ceiling", "above the ceiling", "no volume", "no usable watch data at the list time"].map((k) => [k, 300]));
  assert.equal(listSkipsShort(skips).split(", ").length, 11);
  const text = listPost({
    title: "List for the session after the mid-day pause (12:30 PM CT)",
    rows: Array.from({ length: 30 }, () => ({ symbol: "ABCDE", chgPct: 123.45 })),
    foot: ["30 in, 30 out", listSkipsShort(skips)],
    notes: [lastReadFailedLine({ lastGoodAt: z("18:29:19").getTime(), at: z("18:29:34").getTime(), cause: "timeout" } as Parameters<typeof lastReadFailedLine>[0]), heldLine("1:30 PM CT")],
  });
  assert.ok(text.length < 1500, String(text.length));
});

test("every skip reason has a short word, and `help list` gives each in full", () => {
  const help = helpTopic("list");
  for (const l of skipWordsExplained()) assert.ok(help.includes(`- ${l}\n`) || help.endsWith(`- ${l}`), l);
  assert.equal(skipWordsExplained().length, 11);
  assert.ok(!help.includes("undefined"));
});

const base: SessionDone = { n: 2, from: z("16:45:00"), to: z("18:30:00"), sent: 20, filled: 20, unconfirmed: 0, refused: 0, rateLimitAnswers: 0, start: 15295.33, equity: 15269.72, next: flatNextShort({ until: "1:30 PM CT", last: "2:00 PM CT", pauseLists: true }) };
test("Michael's example of a pause summary; the account unread, refusals, unconfirmed entries and a count from the worker's start are said", () => {
  assert.equal(sessionDone(base), [
    "**Session 2 done (10:45 AM to 12:30 PM CT)**",
    "- 20 entries, 20 filled · 429s: 0",
    "- Day P and L: -$25.61 (equity 15,269.72)",
    "- Next: send `go` once the list posts (by 1:30 PM CT); last entry 2:00 PM CT",
    "`help pause` explains holds and deploys during the pause.",
  ].join("\n"));
  const other = sessionDone({ ...base, n: 1, sent: 1, filled: 0, unconfirmed: 1, refused: 2, rateLimitAnswers: 3, countedSince: z("17:00:00"), equity: null, next: flatNextShort({ until: "1:30 PM CT", last: "2:00 PM CT", pauseLists: false }) });
  assert.ok(other.includes("\n- 1 entry, 0 filled, 1 not yet confirmed · 2 refused by Alpaca · 429s since the worker started at 11:00 AM CT: 3\n- Day P and L: not known (the account could not be read)\n- Next: send `go` to resume (by 1:30 PM CT); last entry 2:00 PM CT\n"), other);
});

test("`help pause` gives the full words of what a deploy does, for both kinds of day, and the set pause times", () => {
  for (const pauseLists of [true, false]) assert.ok(helpTopic("pause", { pauseLists }).includes(flatNextLine({ until: "1:30 PM CT", last: "2:00 PM CT", sameEnd: false, pauseLists })), String(pauseLists));
  assert.ok(helpTopic("pause").includes("`hold` no automatic resume after a deploy in the current or next pause (that resume ends at 1:30 PM CT, or the last entry if earlier)."));
  try {
    configureMiddayPauses({ first: 600, second: null });
    assert.ok(helpTopic("pause").includes("(at 10:00 AM CT)") && helpText().includes("(at 10:00 AM CT)"));
  } finally {
    configureMiddayPauses({ first: 630, second: 750 });
  }
});

test("the 5-minute count adds up to the entries sent: filled, unfilled, partly filled and still working; a later outcome is said apart", () => {
  const d = new TradeDigest();
  for (const id of ["a", "b", "c", "d"]) d.sent(id);
  d.outcome("a", "filled");
  d.outcome("b", "unfilled");
  d.outcome("c", "partly");
  assert.deepEqual(d.take("P1"), ["**P1**\n- 4 entries sent: 1 filled, 1 unfilled and cancelled, 1 partly filled, rest cancelled, 1 still working"]);
  d.outcome("d", "filled");
  d.outcome("d", "filled"); // the same update again
  d.outcome("a", "unfilled"); // an entry already told
  d.sent("e");
  assert.deepEqual(d.take("P2"), ["**P2**\n- 1 entry sent: 1 still working\n- Sent earlier: 1 filled"]);
  assert.deepEqual(d.take("P3"), [], "nothing new: nothing posted");
});

test("the 5-minute count: an update that comes before the answer counts once; one of an entry sent before a restart is not counted as sent now", () => {
  const d = new TradeDigest();
  d.outcome("a", "filled"); // Alpaca's live update first
  d.sent("a");
  assert.deepEqual(d.take(), ["- 1 entry sent: 1 filled"]);
  d.outcome("old", "filled", true); // created before the worker started, unknown since the restart
  assert.deepEqual(d.take(), ["- Sent earlier: 1 filled"]);
  d.sent("a");
  assert.deepEqual(d.take(), [], "never counted twice");
});

test("the morning messages: every fact on its own line, footers as Michael set them, well under 2,000 characters at their longest", () => {
  const checklist = ["- Stop flag is ON (owner command (stop)). Type `resume` or there will be no entries.", `- Positions held: ${Array.from({ length: 30 }, (_, i) => `ABC${i}`).join(", ")}.`];
  const calendar = "**Calendar:** Thursday 2026-12-24 closes early at 12:00 PM CT; Friday 2026-12-25 has no session (the market is closed).";
  const phases = { bracket: "stop 1.00 take 2.00", trail: "on uncapped distance day start 0.50 step 0.25" };
  const evening = formatLimitsRequest(day({ status: "pending", decided: {}, phases, carried: { position: "2026-10-30", loss: "2026-10-30", trades: "2026-10-30" } }), "evening", checklist, calendar);
  assert.ok(evening.length < 1600 && evening.endsWith(NOT_ADVICE), String(evening.length));
  assert.ok(evening.includes("\n- Suggested: position, loss, trades from your approval for 2026-10-30; cap new suggestion (no earlier approved value)\n"), evening);
  for (const c of checklist) assert.ok(evening.includes(`\n${c}\n`));
  assert.ok(evening.includes(`\n- ${calendar}\n`));
  for (const kind of ["morning", "reminder"] as const) assert.ok(formatLimitsRequest(day({ status: "pending", decided: {} }), kind).endsWith(`\n${PAPER_ONLY}`), kind);
  const morning = formatMorningLine(day({ phases }), checklist, 10);
  const armed = armedLine(day({ phases: { load: "on" } }), 1, 19067.76);
  for (const t of [morning, armed]) assert.ok(t.length < 1200 && !t.includes(PAPER_ONLY) && !t.includes("undefined"), t);
});

test("`help` names each new topic, and every topic but the old words of `help capped` fits one message", () => {
  const shown = /`help <topic>` explains one: (.*)\.$/.exec(helpText())![1]!.split(", ");
  for (const t of shown) assert.ok((HELP_TOPICS as readonly string[]).includes(t), t);
  for (const t of ["approve", "limits", "pause", "list", "summary", "afternoon"]) assert.ok(shown.includes(t), t);
  for (const t of HELP_TOPICS) if (t !== "capped") assert.ok(helpTopic(t, { loadAfternoon: true, pauseLists: true }).length < 2000, t);
  assert.ok(helpText().length < 1300, String(helpText().length));
});
