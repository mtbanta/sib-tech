// Michael's request of 2026-12-21, about 9:30 PM CT (entry 222 of builds/c2-decisions-in-force.md), word for word: "Test only, no new behavior:
// confirm that when Alpaca refuses a sale as too large, the stack's existing path recovers correctly (re-reads the holding and sells what is
// actually held, or leaves it protected). If it doesn't, report it as a proposal; don't build."
//
// Every path that sends a sell, through the whole worker on the simulated Alpaca (oversize-refusal-rig.ts says what is simulated and what is a guess
// about Alpaca). Times are simulated seconds after the refusal, with 100 ms a request and 1.5 s for a market sell to fill; the limits below are what was
// measured plus a small margin, not requirements of Michael's. Paper trading only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, scenario, type Fault, type Kind, type Outcome } from "./oversize-refusal-rig.ts";

// Seconds after the refusal by which the next order that Alpaca takes is sent: the positions answer true at once (or 0.5 s later), 2 s old, 10 s old.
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
  assert.ok(o.rereadS !== null, `${label}: the holding is read again after the refusal`);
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

// The quick sale has one round and its own 2 s retry time wakes nothing (worker.ts fastLostExit), so the next try is the order sync's (every 10 s).
test("the quick sale: whatever moment of the 10 s order sync it is refused at, that sync sells what is left (up to about 8.4 s later)", async () => {
  const waits: number[] = [];
  for (let beforeMs = 21_000; beforeMs < 30_000; beforeMs += 2_000) {
    const f: Fault = { held: 5, left: 2, beforeMs };
    const o = await scenario("quick", f);
    recovered(o, `${name("quick", f)}, ${beforeMs} ms in`);
    within(o, `${name("quick", f)}, ${beforeMs} ms in`, 11);
    waits.push(o.nextOrderS!);
  }
  assert.ok(Math.min(...waits) >= 2, `never sooner than its 2 s gap: ${waits.join(", ")}`);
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
