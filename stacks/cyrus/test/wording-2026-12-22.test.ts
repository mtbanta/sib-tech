// Michael's answer to the evening list of 2026-12-22 (entry 234, items 1 to 3), wording only: the `stop` line of `help`, the evening limits
// post's "for" (it said "on" a date that is the day the limits were for), and the seconds in the `trading` count's label.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOAD_AFTERNOON_HELP, helpText } from "../src/commands.ts";
import type { MemoryStore } from "../src/store.ts";
import { order, type FakeBroker } from "./helpers.ts";
import { rig, z } from "./rig.ts";

test("help: the `stop` line is true once the daily loss stop has fired, and help with the afternoon window's line fits one message, alone and in a several-line message", () => {
  assert.ok(helpText().split("\n").includes("`stop` no new entries, unfilled ones cancelled; positions keep their stops to the close-out, unless the daily loss stop fired"));
  // Since 2026-12-23 the afternoon window's line is in `help afternoon`; even together they fit.
  const together = "**help**: ".length + [helpText(), LOAD_AFTERNOON_HELP].join("\n").length;
  assert.ok(together < 1800, String(together));
});

test("the `trading` count names its times to the second: entries of 9:00:00 to 9:00:48 no longer stand under a line that ends at 9:00", async () => {
  const r = rig<FakeBroker, MemoryStore>({ orderStream: true });
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("approve", "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  await r.at("14:25:00");
  await r.at("14:55:48");
  const fill = (n: number, at: string) => r.orderUpdate({ event: "fill", order: order({ id: `o${n}`, clientOrderId: `cyrus-20261102-AAA-${n}`, symbol: "AAA", side: "buy", status: "filled", qty: 2, filledQty: 2, filledAvgPrice: 10, groupId: `g${n}` }), positionQty: 2, atMs: z(at).getTime() });
  await fill(1, "15:00:00");
  await fill(2, "15:00:40");
  await r.at("15:00:48");
  await fill(3, "15:00:50");
  await r.at("15:05:48");
  const lines = r.said("trading").filter((t) => t.includes(" filled"));
  assert.deepEqual(lines, ["**8:55:48 AM CT to 9:00:48 AM CT**\n- 2 entries sent: 2 filled", "**9:00:48 AM CT to 9:05:48 AM CT**\n- 1 entry sent: 1 filled"]);
});
