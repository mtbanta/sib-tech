// The release of 2026-12-03 without piece b (pieces a, d, e and f of the night build of 2026-12-02). Piece b (`pair on` after the close
// stored for the next trading day) is out after release round 3 of the merged release stopped on it; it waits for Michael. So help keeps
// v48's pair line ("today only") with piece d's bracket and load lines; this pins the help as sent, on its own and inside a multi-line
// message, with the afternoon window on and off. It also pins that every row the review briefs tell reviewers to find from pieces a and d
// is one the run log stores (the class of gap that stopped piece b), and that both briefs name archive 4.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig } from "./rig.ts";
import { shouldStoreEvent } from "../src/run-log.ts";

const PAIR_LINE = "`pair on`/`pair off` exit pairs, `trail on uncapped`/`trail off`: today only.";
const BRACKET_LINE = "`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`.";
const LOAD_LINE_START = "`load on` / `load off` make the next trading day a load day or a normal day; `load on` until the morning screen";

test("help carries v48's pair line and piece d's bracket and load lines, once each, under 2000 characters", async () => {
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
      assert.ok(!h.includes("(see line 5 of the limits)"));
      assert.ok(!/[\u2013\u2014]/.test(h), "no dashes");
    }
  }
});

test("the info-level rows pieces a and d tell reviewers to read are stored in the run log, not only in Fly's log", () => {
  for (const event of ["bracket_default", "bracket_set", "trail_stop_cancelled_at_partial_take_profit", "exit_pair_switch"]) {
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
