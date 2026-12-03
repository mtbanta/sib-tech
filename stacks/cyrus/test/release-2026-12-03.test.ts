// The release of 2026-12-03 (pieces a, b, d, e and f of the night build of 2026-12-02). The help text was merged by hand: piece b's pair
// line and piece d's bracket and load lines. Group 2's release round 1 found no test pinned the pair line ("today only" put back passed
// every test), so this pins the merged help as sent, on its own and inside a multi-line message, with the afternoon window on and off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rig } from "./rig.ts";

const PAIR_LINE = "`pair on`/`pair off` exit pairs, `trail on uncapped`/`trail off`: one day.";
const BRACKET_LINE = "`bracket stop 1% take 2%`/`bracket default` exits, before `Armed`.";
const LOAD_LINE_START = "`load on` / `load off` make the next trading day a load day or a normal day; `load on` until the morning screen";

test("the merged help carries piece b's pair line and piece d's bracket and load lines, once each, and no older wording", async () => {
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
      for (const line of [PAIR_LINE, BRACKET_LINE, LOAD_LINE_START]) assert.equal(h.split(line).length - 1, 1, line);
      assert.ok(!h.includes("today only"), "the pair line no longer says today only");
      assert.ok(!h.includes("(see line 5 of the limits)"));
      assert.ok(!/[–—]/.test(h), "no dashes");
    }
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
