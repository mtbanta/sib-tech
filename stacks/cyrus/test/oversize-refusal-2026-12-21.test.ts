// Michael's request of 2026-12-21, about 9:30 PM CT (entry 222 of builds/c2-decisions-in-force.md), word for word: "Test only, no new behavior:
// confirm that when Alpaca refuses a sale as too large, the stack's existing path recovers correctly (re-reads the holding and sells what is
// actually held, or leaves it protected). If it doesn't, report it as a proposal; don't build."
//
// Every path that sends a sell, through the whole worker on the simulated Alpaca (oversize-refusal-rig.ts says what is simulated and what is a guess
// about Alpaca). Times are simulated seconds after the refusal, with 100 ms a request to Alpaca or Discord, 25 ms a database call and 1.5 s for a market sell to fill; the limits below are what was
// measured plus a small margin, not requirements of Michael's. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SellGate } from "../src/sells.ts";
import { SimBroker } from "./sim-broker.ts";
import { KINDS, scenario, type Fault, type Kind, type Outcome } from "./oversize-refusal-rig.ts";

// Seconds after the refusal by which the next order that Alpaca takes is sent: the positions answer true at once (or 0.5 s later), 2 s old, 10 s old.
// Each is for the one moment these scenarios start at. Swept over the worker's 15 s cycle, six paths do not depend on the moment (0.03 s at most); the
// quick sale, and with a 10 s old answer flatten and the two close-outs, do: they have their own tests over the cycle below.
const NEXT_S: Record<Kind, readonly [number, number, number]> = {
  "missing exit": [2.5, 4.5, 11.5],
  quick: [5.5, 5.5, 12.5],
  "stuck retry": [4, 4, 11.5],
  "fresh stop": [2.5, 6, 15.5],
  "exit pair": [4, 3, 16],
  "loss stop": [4, 4, 14],
  "loss stop re-sell": [10.5, 10.5, 25.5],
  flatten: [2.5, 4.5, 15],
  "mid-day close-out": [2.5, 4.5, 20.5],
  "regular close-out": [2.5, 4.5, 20.5],
};
const FILL_S = 1.6; // a market sell's fill in the simulator, and one 50 ms step
const REMAINDER: ReadonlySet<Kind> = new Set<Kind>(["fresh stop", "exit pair"]);
const name = (kind: Kind, f: Fault) => `${kind}, held ${f.held}, ${f.left} left (${f.cause === "exit" ? "a late exit fill" : "sold by hand"})${f.staleMs ? `, positions answer old for ${f.staleMs / 1000} s` : ""}${f.status ? `, refused with ${f.status}` : ""}${f.others ? `, ${f.others} other positions` : ""}`;

// What must hold however the shares left.
function safe(o: Outcome, label: string): void {
  const { f } = o;
  assert.ok(o.sim.oversellAttempts >= 1, `${label}: Alpaca itself refused a sell as too large (our own check had passed it)`);
  assert.equal(o.asks[0]!.ok, false, `${label}: the first sell was the refused one`);
  assert.equal(o.asks[0]!.qty, f.held, `${label}: it asked for the old holding`);
  // With shares left, the sale's own new read. With none left there may be no further sale: another read of the account (the order sync's, the loss
  // stop's) sees it first, and nothing is sold.
  if (f.left > 0) assert.ok(o.rereadS !== null, `${label}: the sale itself reads the holding again after the refusal`);
  else assert.ok(o.accountReadS !== null, `${label}: the holding is read again after the refusal`);
  assert.ok(o.held >= 0, `${label}: never short`);
  const sold = o.sold.reduce((n, x) => n + x.qty, 0);
  assert.ok(sold <= f.left, `${label}: sales Alpaca took (${sold}) are never more than the ${f.left} left`);
  // Every refused market sell leaves a row with the size, Alpaca's words and its status; a refused stop or pair has its own row.
  const status = f.status ?? 403;
  for (const type of ["market", "stop", "pair"] as const) {
    const event = type === "market" ? "sell_failed" : type === "stop" ? "fresh_stop_refused" : "exit_pair_refused";
    const rows = o.rows.filter((x) => x.event === event && String(x.data.error ?? x.data.reason).startsWith("insufficient qty"));
    assert.equal(rows.length, o.refused.filter((x) => x.type === type).length, `${label}: one ${event} row a refusal`);
    for (const x of rows) {
      assert.equal(x.data.status ?? x.data.httpStatus, status, `${label}: ${event} has Alpaca's status`);
      assert.match(String(x.data.error ?? x.data.reason), new RegExp(`requested: ${x.data.qty}, available: ${f.left}`), `${label}: ${event} is truthful`);
    }
  }
}
// The right end: sold, or (a remainder) resting under a stop of exactly what is held; nothing left trying.
function recovered(o: Outcome, label: string): void {
  safe(o, label);
  const t = o.trying();
  assert.equal(t.stuck, 0, `${label}: no stuck record is left`);
  assert.equal(t.liquidating, false, `${label}: no sale is still running`);
  if (o.f.left === 0) {
    assert.equal(o.asks.filter((x) => x.ok).length, 0, `${label}: nothing more is sold`);
    assert.equal(o.held, 0, `${label}: flat`);
    return;
  }
  if (o.held > 0) {
    assert.ok(REMAINDER.has(o.kind), `${label}: only a take-profit's remainder is kept`);
    assert.equal(o.held, o.f.left);
    assert.ok(o.stopS !== null, `${label}: what is left has a stop`);
    const stops = o.sim.orders.filter((x) => x.symbol === "AAA" && x.type === "stop" && x.clientOrderId.startsWith("cyrus-p") && x.status === "accepted"); // resting, as the simulator lists it
    assert.deepEqual(stops.map((x) => x.qty), [o.f.left], `${label}: one working stop, for exactly what is held`);
  } else {
    assert.equal(o.sold.reduce((n, x) => n + x.qty, 0), o.f.left, `${label}: exactly what was left is sold`);
    assert.equal(o.sold.length, 1, `${label}: in one sale`);
  }
}
function within(o: Outcome, label: string, limitS: number): void {
  if (o.f.left === 0) return;
  assert.ok(o.nextOrderS !== null && o.nextOrderS <= limitS, `${label}: the next order Alpaca takes is sent ${o.nextOrderS} s after the refusal, at most ${limitS}`);
  assert.ok(o.bareS <= limitS + FILL_S, `${label}: without a stop for ${o.bareS} s`);
}

for (const kind of KINDS)
  test(`${kind}: a sell Alpaca refuses as too large is followed by a new read and exactly what is held is sold or protected (5 to 2, 5 to 0, 50 to 49)`, async () => {
    for (const cause of ["hand", "exit"] as const)
      for (const [held, left] of [[5, 2], [5, 0], [50, 49]] as const) {
        const f: Fault = { held, left, cause };
        const o = await scenario(kind, f);
        recovered(o, name(kind, f));
        within(o, name(kind, f), NEXT_S[kind][0]);
        assert.equal(o.refused.length, 1, `${name(kind, f)}: one refusal, then the true count`);
      }
  });

for (const kind of KINDS)
  test(`${kind}: the positions answer still shows the old count for 0.5, 2 and 10 s after the refusal: tried again until it is true, never oversold`, async () => {
    for (const cause of ["hand", "exit"] as const)
      for (const [i, staleMs] of [500, 2_000, 10_000].entries())
        for (const left of staleMs === 10_000 ? [2, 0] : [2]) {
          const f: Fault = { held: 5, left, cause, staleMs };
          const o = await scenario(kind, f);
          recovered(o, name(kind, f));
          within(o, name(kind, f), NEXT_S[kind][i]!);
          assert.ok(o.refused.length <= 9, `${name(kind, f)}: ${o.refused.length} refusals`);
        }
  });

test("refused with 422 instead of 403: every path does the same", async () => {
  for (const kind of KINDS) {
    const a = await scenario(kind, { held: 5, left: 2 });
    const b = await scenario(kind, { held: 5, left: 2, status: 422 });
    recovered(b, name(kind, b.f));
    const line = (o: Outcome) => o.asks.map((x) => [x.type, x.qty, x.ok, x.at - o.asks[0]!.at]);
    assert.deepEqual(line(b), line(a), kind);
  }
});

test("a whole-account sale with three other positions: every position is sold, the refused one at its true size", async () => {
  for (const kind of ["loss stop", "flatten", "mid-day close-out", "regular close-out"] as const)
    for (const staleMs of [0, 10_000]) {
      const f: Fault = { held: 5, left: 2, others: 3, staleMs };
      const o = await scenario(kind, f);
      recovered(o, name(kind, f));
      assert.equal(o.account, 0, `${name(kind, f)}: the account is flat`);
      within(o, name(kind, f), staleMs ? NEXT_S[kind][2] : 4);
    }
});

// The quick sale has one round and its own 2 s retry time wakes nothing (worker.ts fastLostExit), so the next try is the order sync's. That sync is meant to
// run every 10 s, but in the settled state it runs every 15: a pass (every 5 s) compares its own START with the time the last sync started, which is
// later in its pass, so the pass 10 s on finds it a fraction of a second too young and leaves it to the next one. Measured over the whole 15 s cycle
// (every 25 ms around the worst): the worst is a refusal just after a sync has read the account, 14.5 s to the next order and 16.0 s without a stop.
test("the quick sale: refused at any moment of the order sync's real 15 s cycle, the next sync sells what is left (up to 14.5 s later, 16.0 s without a stop)", async () => {
  const waits: number[] = [];
  for (let beforeMs = 15_000; beforeMs < 30_000; beforeMs += 250) {
    const f: Fault = { held: 5, left: 2, beforeMs };
    const o = await scenario("quick", f);
    recovered(o, `${name("quick", f)}, ${beforeMs} ms in`);
    within(o, `${name("quick", f)}, ${beforeMs} ms in`, 14.7);
    waits.push(o.nextOrderS!);
  }
  assert.ok(Math.min(...waits) >= 2, `never sooner than its 2 s gap: ${waits.join(", ")}`);
});

// Their first four rounds end before a 10 s old answer comes true; what sells then is the order sync (flatten) or the close-out's retry, started by a pass.
test("positions 10 s old, refused at any moment of the pass and the order sync: flatten sells what is left within 19.6 s, the close-outs within 25.4 s", async () => {
  const f: Fault = { held: 5, left: 2, staleMs: 10_000 };
  const moments = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
  const check = async (kind: Kind, at: Partial<Fault>, limitS: number) => {
    const o = await scenario(kind, { ...f, ...at });
    recovered(o, `${name(kind, f)}, ${JSON.stringify(at)}`);
    within(o, `${name(kind, f)}, ${JSON.stringify(at)}`, limitS);
  };
  for (const beforeMs of moments(15_000, 30_000, 500)) await check("flatten", { beforeMs }, 19.8);
  for (const kind of ["mid-day close-out", "regular close-out"] as const) for (const passMs of moments(25, 5_000, 250)) await check(kind, { passMs }, 25.6);
});

// The positions answer never comes true (3 minutes): no path can sell, and each keeps trying inside its limit.
test("the positions answer stays wrong: the tries have a limit and a wait between them, the shares are reported unprotected, nothing is oversold", async () => {
  for (const kind of KINDS) {
    const o = await scenario(kind, { held: 5, left: 2, staleMs: 1_000_000 }, 180_000);
    const label = `${kind}, never true`;
    safe(o, label);
    assert.equal(o.held, 2, `${label}: honestly still held`);
    const t = o.trying();
    const gaps = o.asks.slice(1).map((x, i) => (x.at - o.asks[i]!.at) / 1_000);
    const perMinute = Math.max(...o.asks.map((a) => o.asks.filter((x) => x.at >= a.at && x.at < a.at + 60_000).length));
    const last = gaps.slice(-1)[0]!;
    if (kind === "loss stop" || kind === "loss stop re-sell") {
      assert.ok(o.asks.length <= 8, `${label}: ${o.asks.length} tries in 3 minutes`);
      assert.ok(last >= 30, `${label}: its waits grow to 30 s and more (${gaps.join(", ")})`);
    } else if (kind === "mid-day close-out") {
      assert.ok(o.asks.length <= 8, `${label}: ${o.asks.length} tries in 3 minutes`);
      assert.ok(last >= 55, `${label}: its waits grow to about a minute (${gaps.join(", ")})`);
    } else if (kind === "regular close-out") {
      assert.ok(o.asks.length <= 16, `${label}: ${o.asks.length} tries in 3 minutes`);
      assert.ok(Math.max(...gaps) >= 55, `${label}: its waits grow to about a minute (${gaps.join(", ")})`);
    } else {
      // The stuck retry: at least 2 s apart and inside the shared request budget (Michael's ruling of 2026-11-14, night), not a growing wait.
      assert.equal(t.stuck, 1, `${label}: still in its stuck list`);
      assert.ok(perMinute <= 20, `${label}: at most ${perMinute} sells a minute`);
    }
    const said = o.alerts.join("\n");
    assert.match(said + o.commands.join("\n"), /can't confirm a protective stop for AAA|could not sell AAA|NOT FLAT|not flat yet \(AAA\)/, `${label}: Michael is told`);
    assert.doesNotMatch(said, /so I sold it|: sold \(|recovered and the account is flat/, `${label}: nothing claims it was sold`);
  }
});

test("the alerts are truthful: a recovery is said once, and a count Alpaca still shows old is given with Alpaca's own refusal", async () => {
  const missing = await scenario("missing exit", { held: 5, left: 2 });
  assert.equal(missing.alerts.length, 1);
  assert.match(missing.alerts[0]!, /^\*\*AAA: I could not confirm a live protective stop, so I sold it\.\*\*/);
  const old = await scenario("missing exit", { held: 5, left: 2, staleMs: 10_000 });
  assert.equal(old.alerts.length, 2);
  assert.match(old.alerts[0]!, /AAA's 5 shares .*could not sell them yet.*requested: 5, available: 2/);
  assert.match(old.alerts[1]!, /^AAA: sold \(/);
  const quick = await scenario("quick", { held: 5, left: 2 });
  assert.match(quick.alerts[0]!, /AAA's 2 shares .*requested: 5, available: 2/);
  assert.match(quick.alerts.at(-1)!, /^AAA: sold \(/);
  const close = await scenario("regular close-out", { held: 5, left: 2 });
  assert.equal(close.alerts.length, 1);
  assert.match(close.alerts[0]!, /the close-out had trouble but recovered and the account is flat\. First problem: round 1: AAA: insufficient qty available for order \(requested: 5, available: 2\)/);
  const notYet = await scenario("regular close-out", { held: 5, left: 2, staleMs: 10_000 });
  assert.match(notYet.alerts[0]!, /NOT FLAT after the close-out: AAA/);
  assert.deepEqual(notYet.events.filter((e) => e.event === "closeout_result").map((e) => [e.data.path, e.data.flat]), [["close-out", false], ["retry", true]], "not flat, then flat at its retry");
});

// ---- What is posted, where, word for word (group 2, round 1: the trading channel was not collected before) ----
const FOOTER = "\nPaper trading only.";
const TOO_LARGE = "insufficient qty available for order (requested: 5, available: 2)";

test("NOT FLAT, then flat at the retry: the all-clear of the regular and the mid-day close-out goes to the trading channel, not where NOT FLAT was posted", async () => {
  const f: Fault = { held: 5, left: 2, staleMs: 10_000 };
  const regular = await scenario("regular close-out", f, 90_000);
  assert.equal(regular.account, 0);
  assert.deepEqual(regular.posts, [
    `alerts: **Michael: NOT FLAT after the close-out: AAA.** Please check Alpaca now and close by hand. Last problem: round 4: AAA: ${TOO_LARGE}${FOOTER}`,
    "commands: **Michael: NOT FLAT after the close-out: AAA.**",
    "trading: Close-out done: the account is flat.",
  ]);
  const midday = await scenario("mid-day close-out", f, 90_000);
  assert.equal(midday.account, 0);
  assert.deepEqual(midday.posts.slice(0, 2), [
    `alerts: **Michael: the mid-day close-out is NOT FLAT yet: AAA.** New entries stay paused. I keep trying (20 seconds apart, longer while nothing sells, at most a minute) within 60 Alpaca requests a minute. No deploy until the account is flat.${FOOTER}`,
    "trading: Mid-day close-out done: the account is flat. Paused for the mid-day cycle.",
  ]);
  assert.match(midday.posts[2]!, /^commands: \*\*Session 1 done \(8:30 AM to 10:30 AM CT\)\*\*\n/);
  assert.match(midday.posts[3]!, /^trading: \*\*Session 2 list/);
  assert.equal(midday.posts.length, 4);
});

// Michael's answer 3 of 2026-12-21, night (entry 225): `flatten` used to promise "I will say when the account is flat" and, when its own rounds left a
// position sold later, never did. It promises only its own result now, which it posts. (The words pinned here are the current wording, not a requirement.)
test("flatten promises its result and posts it; not flat at first, the later sale is alerted by itself", async () => {
  const o = await scenario("flatten", { held: 5, left: 2, staleMs: 10_000 }, 180_000);
  assert.equal(o.account, 0);
  assert.deepEqual(o.posts, [
    "commands: Stopped. Selling every position and cancelling every open order now; I will post the result here.",
    "commands: Stop flag is set, but **the account is not flat yet (AAA)**. I keep the stop on; check Alpaca's dashboard and close positions by hand if it stays that way.",
    `alerts: **AAA: I could not confirm a live protective stop, so I sold it.**${FOOTER}`,
  ]);
});

test("after a refused fresh stop or exit pair, our own check's refusal of the same 5 shares is alerted too, truthfully, though the 2 left are then protected or sold", async () => {
  const words = (what: string) => `alerts: **Michael: refused a sell of 5 AAA (stop cancelled after a partial take-profit${what}): 2 held, 0 already being sold, so 2 can be sold.** A sell larger than the position would be a short sale, and this stack is long only. Nothing was sent.${FOOTER}`;
  const stop = await scenario("fresh stop", { held: 5, left: 2 });
  recovered(stop, "fresh stop");
  assert.deepEqual(stop.posts, [words("")]);
  const pair = await scenario("exit pair", { held: 5, left: 2 });
  recovered(pair, "exit pair");
  assert.deepEqual(pair.posts, [words(", as a fresh stop"), `alerts: **AAA: I could not confirm a live protective stop, so I sold it.**${FOOTER}`]);
});

// Current wording, not a requirement; what matters is that no message names who sold the shares when the stack only saw them gone.
test("shares sold by hand while a fresh stop or an exit pair is refused are reported as no longer held, not as sold by the stock's own exits", async () => {
  for (const kind of ["fresh stop", "exit pair"] as const) {
    const o = await scenario(kind, { held: 5, left: 0, cause: "hand", staleMs: 10_000 }, 60_000);
    assert.equal(o.account, 0);
    assert.match(o.alerts.at(-1)!, /^AAA: no longer held \(\d+ seconds after I reported that I could not confirm its protective stop\)\./, kind);
    assert.ok(!o.posts.some((p) => p.includes("its own exit orders")), kind);
  }
});

// ---- The sell gate alone ----
// The gate keeps its read of Alpaca for under a second for the next sells of a burst, and drops it when Alpaca refuses one. The whole-worker tests above
// cannot see that: their next sell comes over a second later, or the liquidator drops the read itself (a refused fresh stop or pair).
test("the sell gate: after Alpaca refuses a sell as too large, the next sell inside the same second is judged by a new read, not the kept one", async () => {
  const sim = new SimBroker(Date.parse("2026-11-02T15:00:00Z"));
  const posts: string[] = [];
  const gate = new SellGate({ broker: sim, say: async (_channel, text) => (posts.push(text), true), nowMs: () => sim.simMs });
  const positions: Map<string, { qty: number; avg: number }> = (sim as any).positionsMap;
  for (const symbol of ["AAA", "BBB"]) positions.set(symbol, { qty: 5, avg: 50 });
  const ask = (symbol: string, qty: number, n: number) => gate.sell({ symbol, qty, clientOrderId: `cyrus-x-${symbol}-${n}`, reason: "test" });
  assert.equal((await ask("BBB", 1, 1)).status, "sent"); // the gate now keeps a read that shows 5 AAA
  positions.get("AAA")!.qty = 2; // three leave: Alpaca knows, the kept read does not
  const t = sim.simMs;
  assert.equal((await ask("AAA", 5, 1)).status, "error", "the kept read lets it through, Alpaca refuses it");
  assert.equal(sim.oversellAttempts, 1);
  const again = await ask("AAA", 5, 2);
  assert.ok(sim.simMs - t < 1_000, "inside the kept read's second");
  assert.equal(again.status, "refused", "our own check refuses it: the holding was read again");
  assert.equal(sim.oversellAttempts, 1, "Alpaca is not asked twice for more than is held");
  assert.match(posts.at(-1)!, /refused a sell of 5 AAA \(test\): 2 held/);
  assert.equal((await ask("AAA", 2, 3)).status, "sent", "and what is held can be sold");
});

// ---- The emergency close-out ----
// Closed by Michael's answer 1 of 2026-12-21, night (entry 225): the emergency close-out (worker.ts emergencyCloseoutIfNeeded) used to run once a day,
// and its four rounds end about 8 s after the first refusal. It is tried again now, 20 s after the last try ended, then 40 s, then 60 s, until the close
// (its rules one by one: emergency-closeout-tries-2026-12-22.test.ts).
test("the emergency close-out is tried again while the worker's trouble lasts, and sells what is held once Alpaca's positions are true", async () => {
  for (const trouble of ["pass stuck", "database down, no copy of the day"] as const) {
    // The positions true at once: its own rounds recover.
    const good = await scenario("regular close-out", { held: 5, left: 2, trouble });
    recovered(good, trouble);
    assert.ok(good.bareS <= 4, `${trouble}: ${good.bareS} s without a stop`);

    // Old for 10 s, and the trouble lasts: sold by the second try.
    const f: Fault = { held: 5, left: 2, trouble, staleMs: 10_000 };
    const o = await scenario("regular close-out", f, 180_000);
    recovered(o, trouble);
    assert.equal(o.asks.length, 5, `${trouble}: the first try's four rounds, then one`);
    assert.ok(o.nextOrderS! <= 31, `${trouble}: sold ${o.nextOrderS} s after the refusal`);
    const cause = trouble === "pass stuck" ? "My main loop is stuck near the close" : "The database is unreachable near the close";
    assert.deepEqual(o.posts.slice(-4), [
      `alerts: ${cause}, so I am closing everything from the broker's clock alone.${FOOTER}`,
      `alerts: **Michael: NOT FLAT after the close-out: AAA.** Please check Alpaca now and close by hand. Last problem: round 4: AAA: ${TOO_LARGE}${FOOTER}`,
      "commands: **Michael: NOT FLAT after the close-out: AAA.**",
      "trading: Close-out done: the account is flat.",
    ], `${trouble}: each told once`);

    // The trouble ends a minute later: whichever close-out comes first sells them, once.
    const back = await scenario("regular close-out", { ...f, troubleMs: 60_000 }, 120_000);
    recovered(back, `${trouble}, over after a minute`);
  }
  // Old for as long as it runs (to 15 minutes after the close): a try a minute until the close and none after it; the one alert is not repeated.
  const o = await scenario("regular close-out", { held: 5, left: 2, trouble: "database down, no copy of the day", staleMs: 10_000_000 }, 1_200_000);
  safe(o, "never true");
  assert.equal(o.held, 2);
  assert.equal(o.asks.length, 9, "four rounds, then five tries of one");
  assert.ok(new Date(o.asks.at(-1)!.at).toISOString() < "2026-11-02T21:00", "none from the close on");
  assert.equal(o.posts.filter((p) => p.startsWith("alerts: **Michael: NOT FLAT")).length, 1);
  assert.deepEqual([...new Set(o.pings.slice(-10))], ["fail"], "the heartbeat keeps saying fail");
  // The database down but today's record still in memory: the regular close-out goes on by itself, so there are more tries.
  const kept = await scenario("regular close-out", { held: 5, left: 2, trouble: "database down", staleMs: 10_000 });
  recovered(kept, "database down");
  // 12.15 s since the clock check before a late try's sells (entry 226; close-clock-check-2026-12-22.test.ts), 10.35 s before it: the check's 0.1 s puts
  // the refused sell that much later, so the retry's read falls just inside the 10 s and the round after it sells (old for 8 s: 10.35 s both ways).
  assert.ok(kept.nextOrderS! <= 13, `${kept.nextOrderS} s`);
});
