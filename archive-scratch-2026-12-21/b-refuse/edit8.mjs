import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-2026-12-21.test.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 80)); s = s.replace(a, () => b); };
rep(`import { KINDS, scenario, type Fault, type Kind, type Outcome } from "./oversize-refusal-rig.ts";
`, `import { SellGate } from "../src/sells.ts";
import { SimBroker } from "./sim-broker.ts";
import { KINDS, scenario, type Fault, type Kind, type Outcome } from "./oversize-refusal-rig.ts";
`);
rep("the holding is read again after the refusal`", "the sale itself reads the holding again after the refusal`");
s += `
// ---- What is posted, where, word for word (group 2, round 1: the trading channel was not collected before) ----
const FOOTER = "\\nPaper trading only.";
const TOO_LARGE = "insufficient qty available for order (requested: 5, available: 2)";

test("NOT FLAT, then flat at the retry: the all-clear of the regular and the mid-day close-out goes to the trading channel, not where NOT FLAT was posted", async () => {
  const f: Fault = { held: 5, left: 2, staleMs: 10_000 };
  const regular = await scenario("regular close-out", f, 90_000);
  assert.equal(regular.account, 0);
  assert.deepEqual(regular.posts, [
    \`alerts: **Michael: NOT FLAT after the close-out: AAA.** Please check Alpaca now and close by hand. Last problem: round 4: AAA: \${TOO_LARGE}\${FOOTER}\`,
    "commands: **Michael: NOT FLAT after the close-out: AAA.**",
    "trading: Close-out done: the account is flat.",
  ]);
  const midday = await scenario("mid-day close-out", f, 90_000);
  assert.equal(midday.account, 0);
  assert.deepEqual(midday.posts.slice(0, 2), [
    \`alerts: **Michael: the mid-day close-out is NOT FLAT yet: AAA.** New entries stay paused. I keep trying (20 seconds apart, longer while nothing sells, at most a minute) within 60 Alpaca requests a minute. No deploy until the account is flat.\${FOOTER}\`,
    "trading: Mid-day close-out done: the account is flat. Paused for the mid-day cycle.",
  ]);
  assert.match(midday.posts[2]!, /^commands: Morning \\(open to 10:30 AM CT\\)/);
  assert.match(midday.posts[3]!, /^trading: Live list for session 2/);
  assert.equal(midday.posts.length, 4);
});

// KNOWN GAP, awaiting Michael (not intended behaviour): \`flatten\` says "I will say when the account is flat"; when its own rounds leave a position that
// is sold later, only that position's sale is alerted, and nothing says the account is flat. If this fails because an all-clear is posted, the gap is closed.
test("known gap, awaiting Michael: flatten that was not flat at first posts the later sale, never that the account is flat", async () => {
  const o = await scenario("flatten", { held: 5, left: 2, staleMs: 10_000 }, 180_000);
  assert.equal(o.account, 0);
  assert.deepEqual(o.posts, [
    "commands: Stopped. Selling every position and cancelling every open order now; I will say when the account is flat.",
    "commands: Stop flag is set, but **the account is not flat yet (AAA)**. I keep the stop on; check Alpaca's dashboard and close positions by hand if it stays that way.",
    \`alerts: **AAA: I could not confirm a live protective stop, so I sold it.**\${FOOTER}\`,
  ]);
});

test("after a refused fresh stop or exit pair, our own check's refusal of the same 5 shares is alerted too, truthfully, though the 2 left are then protected or sold", async () => {
  const words = (what: string) => \`alerts: **Michael: refused a sell of 5 AAA (stop cancelled after a partial take-profit\${what}): 2 held, 0 already being sold, so 2 can be sold.** A sell larger than the position would be a short sale, and this stack is long only. Nothing was sent.\${FOOTER}\`;
  const stop = await scenario("fresh stop", { held: 5, left: 2 });
  recovered(stop, "fresh stop");
  assert.deepEqual(stop.posts, [words("")]);
  const pair = await scenario("exit pair", { held: 5, left: 2 });
  recovered(pair, "exit pair");
  assert.deepEqual(pair.posts, [words(", as a fresh stop"), \`alerts: **AAA: I could not confirm a live protective stop, so I sold it.**\${FOOTER}\`]);
});

// ---- The sell gate alone ----
// The gate keeps its read of Alpaca for under a second for the next sells of a burst, and drops it when Alpaca refuses one. The whole-worker tests above
// cannot see that: their next sell comes over a second later, or the liquidator drops the read itself (a refused fresh stop or pair).
test("the sell gate: after Alpaca refuses a sell as too large, the next sell inside the same second is judged by a new read, not the kept one", async () => {
  const sim = new SimBroker(Date.parse("2026-11-02T15:00:00Z"));
  const posts: string[] = [];
  const gate = new SellGate({ broker: sim, say: async (_channel, text) => (posts.push(text), true), nowMs: () => sim.simMs });
  sim.positionsMap.set("AAA", { qty: 5, avg: 50 });
  sim.positionsMap.set("BBB", { qty: 5, avg: 50 });
  const ask = (symbol: string, qty: number, n: number) => gate.sell({ symbol, qty, clientOrderId: \`cyrus-x-\${symbol}-\${n}\`, reason: "test" });
  assert.equal((await ask("BBB", 1, 1)).status, "sent"); // the gate now keeps a read that shows 5 AAA
  sim.positionsMap.get("AAA")!.qty = 2; // three leave: Alpaca knows, the kept read does not
  const t = sim.simMs;
  assert.equal((await ask("AAA", 5, 1)).status, "error", "the kept read lets it through, Alpaca refuses it");
  assert.equal(sim.oversellAttempts, 1);
  const again = await ask("AAA", 5, 2);
  assert.ok(sim.simMs - t < 1_000, "inside the kept read's second");
  assert.equal(again.status, "refused", "our own check refuses it: the holding was read again");
  assert.equal(sim.oversellAttempts, 1, "Alpaca is not asked twice for more than is held");
  assert.match(posts.at(-1)!, /refused a sell of 5 AAA \\(test\\): 2 held/);
  assert.equal((await ask("AAA", 2, 3)).status, "sent", "and what is held can be sold");
});

// ---- The emergency close-out ----
// KNOWN GAP, awaiting Michael (this is what happens, not what is wanted): the emergency close-out (worker.ts emergencyCloseoutIfNeeded) runs once a day. Its
// four rounds end about 8 s after the first refusal; a positions answer that is old for longer leaves the shares without their stops, and nothing tries
// again until the pass works. After the simulated close no sale is judged here (the simulator, unlike Alpaca, would still fill one).
test("known gap, awaiting Michael: the emergency close-out has no second try the same day; the shares left stay unsold and without a stop until the worker's pass works again", async () => {
  for (const trouble of ["pass stuck", "database down, no copy of the day"] as const) {
    // The positions true at once: its rounds recover.
    const good = await scenario("regular close-out", { held: 5, left: 2, trouble });
    recovered(good, trouble);
    assert.ok(good.bareS <= 4, \`\${trouble}: \${good.bareS} s without a stop\`);

    // Old for 10 s, and the trouble lasts: true again 2 s after the last round, yet nothing sells, from 5 minutes before the close to 15 after it.
    const f: Fault = { held: 5, left: 2, trouble, staleMs: 10_000 };
    const o = await scenario("regular close-out", f, 1_200_000);
    safe(o, trouble);
    assert.equal(o.asks.length, 4, \`\${trouble}: four rounds, then no try\`);
    assert.ok((o.asks[3]!.at - o.asks[0]!.at) / 1_000 < 8, "all inside 8 s");
    assert.equal(o.held, 2, \`\${trouble}: still held\`);
    assert.equal(o.stopS, null, \`\${trouble}: without a stop all that time\`);
    assert.ok(o.bareS >= 1_200);
    const cause = trouble === "pass stuck" ? "My main loop is stuck near the close" : "The database is unreachable near the close";
    assert.deepEqual(o.posts.slice(-3), [
      \`alerts: \${cause}, so I am closing everything from the broker's clock alone.\${FOOTER}\`,
      \`alerts: **Michael: NOT FLAT after the close-out: AAA.** Please check Alpaca now and close by hand. Last problem: round 4: AAA: \${TOO_LARGE}\${FOOTER}\`,
      "commands: **Michael: NOT FLAT after the close-out: AAA.**",
    ], \`\${trouble}: told once, word for word, and nothing after it\`);
    assert.deepEqual([...new Set(o.pings.slice(-10))], ["fail"], \`\${trouble}: the heartbeat keeps saying fail\`);

    // The trouble ends a minute later: the regular close-out's own try sells them.
    const back = await scenario("regular close-out", { ...f, troubleMs: 60_000 }, 120_000);
    recovered(back, \`\${trouble}, over after a minute\`);
    assert.ok(back.nextOrderS! <= 60 + 6, \`\${trouble}: sold \${back.nextOrderS} s after the refusal\`);
  }
  // The database down but today's record still in memory: the regular close-out goes on by itself, so there are more tries.
  const kept = await scenario("regular close-out", { held: 5, left: 2, trouble: "database down", staleMs: 10_000 });
  recovered(kept, "database down");
  assert.ok(kept.nextOrderS! <= 11, \`\${kept.nextOrderS} s\`);
});
`;
writeFileSync(p, s);
