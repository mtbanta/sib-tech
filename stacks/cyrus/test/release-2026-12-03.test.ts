// The release of 2026-12-03 with piece b: v49 (pieces a, d, e and f of the night build of 2026-12-02) plus piece b (`pair on` after the
// close stored for the next trading day), which stopped the first merged release at round 3 because its briefs promise an
// `exit_pair_not_stored` row the run log did not store; Michael said yes to storing it (2026-12-03, about 5:00 AM, item 1). This pins the
// help as sent (piece b's pair line with piece d's bracket and load lines), on its own and inside a multi-line message, with the afternoon
// window on and off; that every row the review briefs tell reviewers to find from pieces a, b and d is one the run log stores; and that
// both briefs name archive 4.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig, settle } from "./rig.ts";
import { makeLogAndStore, shouldStoreEvent } from "../src/run-log.ts";
import { MemoryStore } from "../src/store.ts";

// Capped entries (Michael's answers of 2026-12-03) are named on the same line of day switches (capped-entries build); R1 (Michael's item b
// of 2026-12-07, night) too.
const PAIR_LINE = "`pair on`/`pair off` exit pairs, `trail on uncapped`/`trail off`, `capped on`/`capped off` entries, `r1 on`/`r1 off`: one day.";
const BRACKET_LINE = "`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`.";
const LOAD_LINE_START = "`load on` / `load off` make the next trading day a load day or a normal day; `load on` until the morning screen";

test("help carries piece b's pair line and piece d's bracket and load lines, once each, under 2000 characters, never the old \"today only\"", async () => {
  for (const loadAfternoon of [true, false]) {
    for (const message of ["help", "help\nstatus"]) {
      const r = rig({ loadAfternoon });
      await r.at("2026-11-01T22:10:00Z");
      r.ownerSays(message, "2026-11-01T22:20:00Z");
      await r.at("2026-11-01T22:20:10Z");
      const help = r.said("commands").filter((t) => t.includes("**Commands**"));
      assert.equal(help.length, 1, `${message} / ${loadAfternoon}`);
      const h = help[0]!;
      assert.ok(h.length < 2000, String(h.length));
      // A help over the limit is split by the sender, and its second part need not carry "**Commands**": so also require that nothing said
      // was a continuation (group 2, round 1 of this release).
      assert.ok(!r.said("commands").some((t) => t.includes("(continued in the next message)") || t.includes("(cut short)")), "help was not split");
      for (const line of [PAIR_LINE, BRACKET_LINE, LOAD_LINE_START]) assert.equal(h.split(line).length - 1, 1, line);
      assert.ok(!h.includes("today only"), "the pair line no longer says today only");
      assert.ok(!h.includes("(see line 5 of the limits)"));
      assert.ok(!/[\u2013\u2014]/.test(h), "no dashes");
    }
  }
});

test("the info-level rows pieces a, b and d tell reviewers to read are stored in the run log, not only in Fly's log", () => {
  // exit_pair_not_stored: piece b's briefs promise \"one `exit_pair_not_stored` row with the reason\"; its absence stopped the first merged
  // release at round 3 (Michael's yes to store it, 2026-12-03, about 5:00 AM).
  for (const event of ["bracket_default", "bracket_set", "trail_stop_cancelled_at_partial_take_profit", "exit_pair_switch", "exit_pair_not_stored"]) {
    assert.equal(shouldStoreEvent("info", event), true, event);
  }
});

test("both review briefs name every archive of the C2 log where they say never to write in one", () => {
  for (const f of ["daily-review-brief.md", "midday-review-brief.md"]) {
    const text = readFileSync(new URL(`../../../builds/${f}`, import.meta.url), "utf8");
    const line = text.split("\n").find((l) => l.startsWith("Write it to `builds/build-c2-log.md` (never in an archive:"));
    assert.ok(line, f);
    for (const n of [1, 2, 3, 4]) assert.ok(line!.includes(`builds/build-c2-log-archive-${n}.md`), `${f} archive ${n}`);
  }
});

test("exit_pair_not_stored reaches the run log through the worker's own storing logger, redacted, with its reason", async () => {
  const store = new MemoryStore();
  const fly: string[] = [];
  const out = makeLogAndStore((_level, event) => void fly.push(event), store, (t) => t.replace("SECRETVALUE", "[redacted]"));
  out("info", "exit_pair_not_stored", { sentOn: "2026-12-02", on: true, reason: "calendar", error: "SECRETVALUE" });
  out("info", "exit_pair_not_stored_unknown", { sentOn: "2026-12-02" });
  await settle();
  assert.deepEqual(fly, ["exit_pair_not_stored", "exit_pair_not_stored_unknown"]);
  assert.deepEqual(store.events.map((e) => e.event), ["exit_pair_not_stored"]);
  assert.deepEqual(store.events[0]!.data, { sentOn: "2026-12-02", on: true, reason: "calendar", error: "[redacted]" });
});
