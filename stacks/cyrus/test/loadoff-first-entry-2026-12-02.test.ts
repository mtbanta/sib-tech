// Group 1's suggested follow-up from round 5 of the first entry time (on `7f645ec`), asked for by Michael on 2026-12-02 (night): "Group 1's
// suggested behaviour test: a load day with its window off, entering at 8:36. Test only."
//
// The worker and the real gate, with FIRST_ENTRY_MINUTES_AFTER_OPEN at 10 (the fly.toml value). A load day whose window Michael switched
// off after Armed (`load off`, the day's load phase "ended") keeps the gate's own floor of 5 minutes (first-entry.ts), so an 8:36 signal is
// entered. Break M8 (the gate passing the raw setting instead of firstEntryMinutes(day, setting)) would refuse it as "first minutes of the
// session" until 8:40; before this test only a source-text test caught that. The normal-day twin, with the same setting, refuses at 8:36
// and enters from 8:40.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FakeBroker } from "./helpers.ts";
import { helpTopic } from "../src/commands.ts";
import { D, rig, settle } from "./rig.ts";

const FLY_TOML_SETTING = 10;
const entries = (r: { broker: FakeBroker }) => r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => c.args[0] as { symbol: string; qty: number });
const ramp = (low: number) => [...Array(12).fill(low), low + 0.4];

// Approved the evening before, the morning screen at 8:15, Armed at 8:25, the market open from 8:30 (14:30 UTC on 2026-11-02).
async function approvedDay(loadDay: boolean) {
  const r = rig({ midday: false, firstEntryMinutes: FLY_TOML_SETTING, liveList: ["AAA", "BBB", "CCC"] });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(loadDay ? "position 500\nload on\napprove" : "position 500\napprove", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:20Z");
  await r.at("13:30:00");
  await r.at("14:15:00");
  await r.at("14:25:00");
  assert.ok(r.said("commands").some((t) => t.startsWith("**Armed for Monday 2026-11-02")), r.said("commands").join(" | "));
  r.broker.clock = { ...r.broker.clock, isOpen: true };
  return r;
}

test("an ended load day (load off after Armed), setting 10: refused at 8:34 by the gate's floor of 5, entered at 8:36, before the 8:40 first entry time", async () => {
  const r = await approvedDay(true);
  r.ownerSays("load off", "14:26:00");
  await r.at("14:26:10");
  // Messaging fix of 2026-12-17: the reply is the day's summary (its Mode line); the old words are in `help load`.
  assert.ok(r.said("commands").some((t) => t.includes("\n- Mode: load window switched off (still at most $75 a position until the mid-day pause, then a normal day)")), r.said("commands").join(" | "));
  assert.ok(helpTopic("load").includes("Load window switched off"));
  assert.equal((await r.store.getDay(D))!.phases.load, "ended", "the window is off; the day is still a load day");

  // 8:34: inside the gate's own 5 minutes, refused.
  await r.at("14:33:40");
  await r.ramp("AAA", ramp(20), "14:33:45");
  await settle();
  assert.equal(entries(r).length, 0, "no entry before 8:35");
  const early = await r.store.listRefusals(D);
  assert.ok(early.some((x) => x.symbol === "AAA" && x.reason === "first minutes of the session"), JSON.stringify(early.map((x) => [x.symbol, x.reason])));

  // 8:36: past the floor of 5, before the setting's 10. Entered.
  await r.at("14:35:55");
  await r.ramp("BBB", ramp(50), "14:36:00");
  await settle();
  const sent = entries(r);
  assert.equal(sent.length, 1, "the 8:36 signal is entered on an ended load day");
  assert.equal(sent[0]!.symbol, "BBB");
  assert.equal(sent[0]!.qty, 1, "the 75 dollar cap still holds until the mid-day pause (75 at 50.40 is 1 share)");
  const refusals = await r.store.listRefusals(D);
  assert.ok(!refusals.some((x) => x.symbol === "BBB"), JSON.stringify(refusals.map((x) => [x.symbol, x.reason])));
});

test("the normal-day twin, setting 10: refused at 8:36 (first minutes of the session), entered at 8:40", async () => {
  const r = await approvedDay(false);
  assert.equal((await r.store.getDay(D))!.phases.load ?? "off", "off");

  await r.at("14:35:55");
  await r.ramp("BBB", ramp(50), "14:36:00");
  await settle();
  assert.equal(entries(r).length, 0, "no entry at 8:36 on a normal day");
  const refusals = await r.store.listRefusals(D);
  assert.ok(refusals.some((x) => x.symbol === "BBB" && x.reason === "first minutes of the session"), JSON.stringify(refusals.map((x) => [x.symbol, x.reason])));

  // 8:39:50 (the ramp's last print): still inside the setting's 10 minutes, refused (group 1 round 2: catches minutes since the open read early).
  await r.at("14:39:30");
  await r.ramp("AAA", ramp(40), "14:39:38");
  await settle();
  assert.equal(entries(r).length, 0, "no entry at 8:39:50 on a normal day");
  const late = await r.store.listRefusals(D);
  assert.ok(late.some((x) => x.symbol === "AAA" && x.reason === "first minutes of the session"), JSON.stringify(late.map((x) => [x.symbol, x.reason])));

  // 8:40: the signal comes at 14:40:00 exactly (the ramp's last print), the first entry minute itself.
  await r.at("14:39:45");
  await r.ramp("CCC", ramp(30), "14:39:48");
  await settle();
  const sent = entries(r);
  assert.equal(sent.length, 1, "entered from 8:40");
  assert.equal(sent[0]!.symbol, "CCC");
});
