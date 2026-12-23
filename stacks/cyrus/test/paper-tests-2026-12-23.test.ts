// The two paper tests' script (tools/paper-tests.mjs and its core), Michael's request of 2026-12-23. Fake Alpaca and Fly, virtual clock, no network.
// Nothing here can reach Alpaca: the runner file is started only with arguments it refuses before it reads the key file, or with --plan.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answerOf, BODY_MS, CLEANUP_MS, CLEANUP_SALES, machinesProblem, MAX_BODY_SENDS, parseArgs, planLines, quoteOf, runTag, yesProblem, yesSentence } from "../tools/paper-tests-core.mjs";
import { rig, yesFor, type Fake, type Rig } from "./paper-tests-fake.ts";

const A = "linked-exits";
const B = "oversize-sell";
const M = { market: true };
const YES = yesFor(B);
const HERE = import.meta.dirname;

// What must hold after any run whatever happened.
function always(r: Rig, o: { flat?: boolean } = {}) {
  const buys = r.buys();
  assert.ok(buys.length <= 1, "one buy at most");
  assert.ok(buys.every((x) => x.body.qty === "1"));
  const sends = [...r.sent("POST"), ...r.sent("PATCH")];
  for (const x of sends) assert.match(x.body.client_order_id, /^ptest-20261228-[AB]-/);
  assert.equal(new Set(sends.map((x) => x.body.client_order_id)).size, sends.length, "every order and change is sent once");
  const clean = r.sells().filter((x) => /-x\d$/.test(x.body.client_order_id));
  assert.ok(clean.length <= CLEANUP_SALES && sends.length - clean.length <= MAX_BODY_SENDS);
  assert.ok(clean.every((x) => x.body.qty === "1"));
  for (const id of new Set(r.sent("DELETE").map((x) => x.path))) assert.ok(r.sent("DELETE").filter((x) => x.path === id).length <= 2);
  assert.ok(!r.f.log.some((x) => x.path === "/v2/account" || /^\/v2\/account\?/.test(x.path)), "the account itself is never read");
  assert.ok(!/SECRET/.test(JSON.stringify(r.rows) + r.said.join()), "no account identifier in the record or the screen");
  const last = r.f.log.at(-1)!.t - r.f.log[0]!.t;
  assert.ok(last <= BODY_MS + CLEANUP_MS + 120_000, `the run took ${last} ms`);
  if (o.flat !== false) {
    assert.equal(r.f.pos, 0, "flat");
    assert.equal([...r.f.orders.values()].filter(r.f.live).length, 0, "no open order");
    assert.match(r.said.join("\n"), /The account is flat/);
  }
}

// ---- the refusals ----
test("every check that fails refuses before anything is sent", async () => {
  const cases: Array<[string, (f: Fake) => void, any, RegExp]> = [
    ["no yes", () => undefined, { yes: "" }, /no written yes/],
    ["another test's yes", () => undefined, { yes: yesFor(B) }, /exact sentence: "Yes, run linked-exits once on 2026-12-28\."/],
    ["another day's yes", () => undefined, { yes: yesFor(A).replace("-28", "-27") }, /exact sentence/],
    ["the market sell with linked exits", () => undefined, M, /goes only with oversize-sell/],
    ["this Mac's clock 31 s off", (f) => (f.clockOffMs = 31_000), {}, /more than 30 seconds/],
    ["this Mac's clock 31 s off the other way", (f) => (f.clockOffMs = -31_000), {}, /more than 30 seconds/],
    ["another day", () => undefined, { date: "2026-12-29" }, /today is/],
    ["a stock not on the list", () => undefined, { symbol: "TSLA" }, /not on the list/],
    ["worker running", (f) => (f.flyStates = [{ state: "started" }]), {}, /not stopped \(started\)/],
    ["one of two machines running", (f) => (f.flyStates = [{ state: "stopped" }, { state: "started" }]), {}, /not stopped/],
    ["worker stopping", (f) => (f.flyStates = [{ state: "stopping" }]), {}, /not stopped/],
    ["no machine listed", (f) => (f.flyStates = []), {}, /empty/],
    ["Fly unread", (f) => (f.flyStates = null), {}, /could not be read/],
    ["Fly started between the two reads", (f) => (f.flyStates = (n: number) => [{ state: n === 1 ? "stopped" : "started" }]), {}, /not stopped/],
    ["Fly throws", () => undefined, { fly: async () => { throw new Error("no net"); } }, /could not be read/],
    ["market closed", (f) => (f.open = false), {}, /market is open/],
    ["too near the close", (f) => (f.closeAt = f.clock.t + 29 * 60_000), {}, /less than 30 minutes/],
    ["the close not given", (f) => (f.closeAt = 0), {}, /less than 30/],
    ["shorting on", (f) => (f.noShorting = false), {}, /shorting is off/],
    ["shorting unknown", (f) => (f.noShorting = undefined), {}, /shorting is off/],
    ["shares held", (f) => (f.pos = 3), {}, /positions are held/],
    ["another stock held", (f) => f.extraPositions.push({ symbol: "XYZ", qty: "1", side: "long" }), {}, /positions are held/],
    ["positions unread", (f) => (f.posUnread = true), {}, /positions could not be read/],
    ["an order open", (f) => f.mk({ side: "buy", qty: "1", type: "limit", client_order_id: "cyrus-1" }), {}, /orders are open/],
    ["an old order open", (f) => f.mk({ side: "buy", qty: "1", type: "limit", client_order_id: "cyrus-1", submitted_at: "2026-09-01T15:00:00Z" }), {}, /orders are open/],
    ["open orders unread", (f) => f.faults.push({ when: (x) => /^\/v2\/orders\?status=open/.test(x.path), what: "500" }), {}, /open orders could not be read/],
    ["the test already run today", (f) => f.mk({ side: "buy", qty: "1", status: "filled", client_order_id: `${runTag("2026-12-28", A)}-buy` }), {}, /already been run today/],
    ["whether it was used unread", (f) => f.faults.push({ when: (x) => /by_client_order_id/.test(x.path), what: "500" }), {}, /could not be read/],
    ["an old quote", (f) => (f.quoteAgeMs = 11_000), {}, /quote/],
    ["too dear", (f) => (f.bid = 80), {}, /outside/],
    ["too cheap", (f) => (f.bid = 4), {}, /outside/],
    ["the record cannot be written", () => undefined, { record: () => { throw new Error("disk"); } }, /record/],
  ];
  for (const [name, set, more, re] of cases) {
    const r = rig(A, set, more);
    const res = await r.runner.run();
    assert.equal(res.code, 2, name);
    assert.match(res.refused!.join("; "), re, name);
    for (const m of ["POST", "PATCH", "DELETE"]) assert.equal(r.sent(m).length, 0, name);
  }
});

test("the worker started, or no usable price, between the checks and the buy: no buy", async () => {
  for (const set of [(f: Fake) => (f.flyStates = (n: number) => [{ state: n <= 2 ? "stopped" : "started" }])]) {
    const r = rig(B, set, M);
    const res = await r.runner.run();
    assert.equal(r.sent("POST").length, 0);
    assert.equal(res.verdict, "NOT SETTLED");
  }
});

test("no record row before the buy, no buy", async () => {
  let n = 0;
  const r = rig(A, undefined, { record: () => { if (++n === 2) throw new Error("disk full"); } });
  const res = await r.runner.run();
  assert.equal(r.sent("POST").length, 0);
  assert.equal(res.code, 3);
});

test("arguments: the exact test name, a yes, and nothing unknown", () => {
  const ok = ["--test", B, "--michael-yes", YES, "--date", "2026-12-28", "--dir", "/x", "--reviewed", "abcdef1", "--out", "/y"];
  assert.equal(parseArgs(ok).problem, undefined);
  const without = (k: string) => { const i = ok.indexOf(k); return [...ok.slice(0, i), ...ok.slice(i + 2)]; };
  for (const k of ["--test", "--michael-yes", "--date", "--dir", "--reviewed", "--out"]) assert.ok(parseArgs(without(k)).problem, k);
  for (const bad of [["--test", "both"], ["--test", "toString"], ["--test", "Linked-exits"]]) assert.match(parseArgs([...bad, ...without("--test")]).problem, /exactly/);
  assert.ok(parseArgs([...without("--michael-yes"), "--michael-yes", "yes"]).problem);
  assert.ok(parseArgs([...without("--michael-yes"), "--michael-yes"]).problem);
  assert.ok(parseArgs([...ok, "--force"]).problem);
  assert.ok(parseArgs([...ok, "--symbol", "GME"]).problem);
  assert.ok(parseArgs([...ok, "--date", "2026-12-29"]).problem);
  assert.equal(parseArgs(["--plan", "--test", A]).plan, true);
  assert.equal(parseArgs(ok).market, false);
  const yes = (y: string, ...more: string[]) => parseArgs([...without("--michael-yes"), "--michael-yes", y, ...more]).problem;
  assert.match(yes("Discord commands, 12:20 PM CT: yes, run oversize-sell"), /exact sentence/);
  assert.match(yes(YES, "--with-market-sell"), /exact sentence: "Yes, run oversize-sell once on 2026-12-28 and include the market sell for 2\."/);
  assert.match(yes(yesFor(B, true)), /they must match/);
  assert.equal(yes(yesFor(B, true), "--with-market-sell"), undefined);
  assert.match(parseArgs(["--plan", "--test", A, "--with-market-sell"]).problem, /only with oversize-sell/);
});

test("small rules: machines, quotes, answers, tags", () => {
  assert.equal(machinesProblem([{ state: "stopped" }]), null);
  for (const m of [null, undefined, {}, [], [null], [{}], [{ state: "suspended" }], [{ state: "stopped" }, { state: "replacing" }]]) assert.ok(machinesProblem(m), JSON.stringify(m));
  const q = (bp: any, ap: any, age = 0) => quoteOf({ latestQuote: { bp, ap, t: new Date(1e12 - age).toISOString() } }, 1e12);
  assert.ok(q(49.5, 49.51));
  for (const x of [q(0, 1), q(49.5, 49.4), q(49.5, 50.5), q(49.5, 49.51, 10_001), quoteOf(null, 1)]) assert.equal(x, null);
  const a = answerOf(403, { code: 1, message: "account 123ABC is restricted; account number: 77Z", account_id: "no", available: "1" }, String);
  assert.deepEqual(a, { status: 403, code: 1, message: "account <removed> is restricted; account <removed>", available: "1" });
  assert.equal(new Set([runTag("2026-12-28", A), runTag("2026-12-28", B), runTag("2026-12-29", A), runTag("2026-12-29", B)]).size, 4);
});

test("the runner file: --plan prints and calls nothing; what it refuses, it refuses before the key file", () => {
  const file = join(HERE, "..", "tools", "paper-tests.mjs");
  const run = (...a: string[]) => spawnSync(process.execPath, [file, ...a], { encoding: "utf8" });
  const risky = run("--plan", "--test", B, "--with-market-sell").stdout;
  assert.match(risky, /MARKET sell for 2[\s\S]*FILLS AT ONCE AND LEAVES THE ACCOUNT SHORT; the cancel would come too late/);
  assert.match(run("--plan", "--test", B).stdout, /No market sell for 2 is sent/);
  for (const t of [A, B]) {
    const p = run("--plan", "--test", t);
    assert.equal(p.status, 0, p.stderr);
    assert.match(p.stdout, /^PLAN ONLY/);
    assert.deepEqual(p.stdout.trim().split("\n"), planLines(t, "BAC"));
  }
  assert.match(run("--test", A).stdout, /refused without --michael-yes/);
  const far = ["--test", A, "--michael-yes", yesFor(A), "--date", "2026-12-28", "--dir", join(HERE, "..")];
  assert.match(run(...far, "--reviewed", "0000000", "--out", file).stdout, /already exists/);
  assert.match(run(...far, "--reviewed", "0000000", "--out", join(HERE, "new.jsonl")).stdout, /outside the repo/);
  const src = readFileSync(file, "utf8");
  const key = src.indexOf("process.loadEnvFile(");
  for (const before of ["o.plan", "toolSelfCheck(new URL", "head.startsWith", "the checkout is not clean"]) assert.ok(src.indexOf(before) > 0 && src.indexOf(before) < key, before);
  assert.equal(src.match(/fetch\(/g)!.length, 2, "one door to Alpaca, one question to Fly");
  assert.match(src, /fetch\(requestUrl\(host, path\)/);
  assert.match(src, /for \(const s of \["SIGINT", "SIGTERM", "SIGHUP"\]\) process\.on\(s, \(\) => runner\.stop/);
});

test("the one door refuses a wrong order: a second buy, more shares, another stock, another client id", async () => {
  const r = rig(B);
  const id = (x: string) => `ptest-20261228-B-${x}`;
  const buy = { symbol: "BAC", qty: "1", side: "buy", type: "market", client_order_id: id("1") };
  const go = (kind: string, body: any) => r.runner.send(kind, "POST", "/v2/orders", body);
  await assert.rejects(go("buy", { ...buy, qty: "2" }), /1 share/);
  await assert.rejects(go("buy", { ...buy, symbol: "XYZ" }), /1 share/);
  await assert.rejects(go("buy", { ...buy, client_order_id: "cyrus-20261228-BAC-1" }), /client id/);
  await assert.rejects(go("cleanup", { ...buy, side: "sell", qty: "2" }), /quantity/);
  await assert.rejects(go("probe", { ...buy, side: "sell", type: "limit", qty: "3" }), /quantity/);
  await assert.rejects(go("control", { ...buy, side: "sell", symbol: "XYZ" }), /another stock/);
  assert.equal(r.f.log.length, 0);
  await go("buy", buy);
  await assert.rejects(go("buy", { ...buy, client_order_id: id("2") }), /second buy/);
  assert.equal(r.f.log.length, 1);
});

// ---- test A ----
test("linked exits: both exits changed, the take-profit sells, Alpaca cancels the stop: LINKED, with no cancel of ours and no clean-up sale", async () => {
  const r = rig(A);
  const res = await r.runner.run();
  assert.equal(res.verdict, "LINKED", r.said.join("\n"));
  assert.equal(res.code, 0);
  assert.equal(r.sent("DELETE").length, 0);
  assert.equal(r.sells().length, 0);
  assert.deepEqual(r.sent("PATCH").map((x) => Object.keys(x.body).filter((k) => k !== "client_order_id")), [["limit_price"], ["stop_price"], ["limit_price"]]);
  const end = r.rows.at(-1);
  assert.equal(end.result.gapMs, 2);
  assert.equal(end.result.steps.length, 3);
  assert.ok(end.result.steps.every((s: any) => s.linkedBack && s.replaces === s.oldId && s.replacedBy === s.newId && s.oldStatus === "replaced"));
  // Far away: 5 percent at the buy, 4 percent after the first two changes; the last is 1 cent under the bid.
  const b = r.buys()[0]!.body;
  assert.ok(Number(b.take_profit.limit_price) >= 49.51 * 1.05 && Number(b.stop_loss.stop_price) <= 49.5 * 0.95);
  assert.deepEqual(r.sent("PATCH").map((x) => x.body.limit_price ?? x.body.stop_price), ["51.48", "47.52", "49.49"]);
  always(r);
});

test("linked exits: the stop stays open after the sale: NOT LINKED, and the clean-up cancels it", async () => {
  const r = rig(A, (f) => (f.linked = false));
  const res = await r.runner.run();
  assert.equal(res.verdict, "NOT LINKED");
  assert.equal(r.sent("DELETE").length, 1);
  assert.equal(r.sells().length, 0);
  always(r);
});

test("linked exits: the moved take-profit never sells: one more change, NOT SETTLED, sold by the clean-up", async () => {
  const r = rig(A, (f) => (f.exitFills = false));
  let n = 0;
  const http = r.f.http;
  (r.runner as any).d.http = async (x: any) => { if (x.host === "data" && ++n > 3) r.f.bid = 49.4; return http(x); };
  const res = await r.runner.run();
  assert.equal(res.verdict, "NOT SETTLED");
  assert.equal(r.sent("PATCH").length, 4);
  assert.equal(r.sells().length, 1);
  assert.equal(res.code, 0);
  always(r);
});

test("linked exits: a refused change, a lost answer or a dropped one, at each step: cleaned up flat, nothing sent twice", async () => {
  for (const what of ["refuse", "lost", "dropped", "500", "429"] as const)
    for (const nth of [1, 2, 3]) {
      let n = 0;
      const r = rig(A, (f) => f.faults.push({ when: (x) => x.method === "PATCH" && ++n === nth, what }));
      const res = await r.runner.run();
      assert.notEqual(res.verdict, "LINKED", `${what} ${nth}`);
      assert.equal(r.sent("PATCH").length, nth, `${what} ${nth}`);
      assert.equal(res.code, 0, `${what} ${nth}: ${r.said.join("\n")}`);
      always(r);
    }
});

// ---- test B ----
test("oversize sell: refused for quantity free and held, limit and market: REFUSED, with Alpaca's answer recorded, then flat (with the market sell)", async () => {
  const r = rig(B, undefined, M);
  const res = await r.runner.run();
  assert.equal(res.verdict, "REFUSED", r.said.join("\n"));
  assert.equal(res.code, 0);
  const s = r.rows.at(-1).result.steps;
  assert.deepEqual(s.map((x: any) => x.outcome), ["refused", "taken, as it should be", "refused", "refused"]);
  assert.deepEqual(s[0].answer, { status: 403, code: 40310000, message: "insufficient qty available for order (requested: 2, available: 1)", symbol: "BAC", available: "1", existing_qty: "1" });
  assert.match(s[2].answer.message, /available: 0/);
  assert.deepEqual(r.sells().map((x) => [x.body.type, x.body.qty]), [["limit", "2"], ["limit", "1"], ["limit", "2"], ["market", "2"], ["market", "1"]]);
  assert.ok(r.sells().slice(0, 3).every((x) => Number(x.body.limit_price) > 49.51 * 1.04), "the first three cannot fill");
  always(r);
});

test("oversize sell: a refusal about something else proves nothing, whatever its code, so no market sell for 2 is sent; one that names shorting counts", async () => {
  for (const how of ["price", "other-403"] as const) {
    const r = rig(B, (f) => (f.oversize = how));
    const res = await r.runner.run();
    assert.equal(res.verdict, "NOT SETTLED", how);
    assert.equal(r.sells().filter((x) => x.body.qty === "2").length, 1);
    always(r);
  }
  const s = rig(B, (f) => (f.oversize = "short-422"));
  assert.equal((await s.runner.run()).verdict, "REFUSED");
  assert.match(s.said.join("\n"), /its last words: "short selling is not allowed/);
  always(s);
});

test("oversize sell: the sell for 1 not taken, so the refusal proves nothing: no market sell for 2", async () => {
  const r = rig(B, (f) => f.faults.push({ when: (x) => /-hold$/.test(x.body?.client_order_id ?? ""), what: "refuse" }));
  const res = await r.runner.run();
  assert.equal(res.verdict, "NOT SETTLED");
  assert.equal(r.sells().filter((x) => x.body.qty === "2").length, 1);
  always(r);
});

test("oversize sell taken as a limit: cancelled at once, ACCEPTED, no other sell for 2, ends flat", async () => {
  for (const takeFrom of [1, 2]) {
    const r = rig(B, (f) => { f.oversize = "take"; f.takeFrom = takeFrom; });
    const res = await r.runner.run();
    assert.equal(res.verdict, "ACCEPTED");
    assert.equal(r.sells().filter((x) => x.body.qty === "2").length, takeFrom);
    const at = r.f.log.findIndex((x) => x.body?.qty === "2" && x.body.client_order_id.endsWith(`over${takeFrom}`));
    assert.equal(r.f.log[at + 1]!.method, "DELETE", "the very next request is its cancel");
    assert.equal(res.code, 0);
    always(r);
  }
});

test("oversize sell taken and sold at market: the short is said loudly, with the by-hand step; nothing is bought or sold after it", async () => {
  for (const posShort of [false, true]) {
    const r = rig(B, (f) => { f.oversize = "take"; f.takeFrom = 3; f.posShort = posShort; }, M);
    const res = await r.runner.run();
    assert.equal(r.f.pos, -1);
    assert.equal(res.verdict, "ACCEPTED");
    assert.equal(res.code, 3);
    assert.equal(res.cleanup.short, -1);
    assert.equal(r.buys().length, 1);
    assert.equal(r.sells().at(-1)!.body.client_order_id.endsWith("over3"), true, "no sale after it");
    const s = r.said.join("\n");
    assert.match(s, /MICHAEL: THE PAPER ACCOUNT IS SHORT 1 BAC/);
    assert.match(s, /choose the PAPER account[\s\S]*Close Position/);
    assert.doesNotMatch(s, /The account is flat/);
    always(r, { flat: false });
  }
});

test("oversize sell taken and half sold: the rest is cancelled, nothing more is sold, ends flat", async () => {
  const r = rig(B, (f) => { f.oversize = "take"; f.takeFrom = 3; f.takenFills = 1; }, M);
  const res = await r.runner.run();
  assert.equal(res.verdict, "ACCEPTED");
  assert.equal(res.code, 0);
  assert.equal(r.sells().filter((x) => /-x\d$/.test(x.body.client_order_id)).length, 0);
  always(r);
});

test("oversize sell answered yes and then rejected: said as such, and the test stops", async () => {
  const r = rig(B, (f) => (f.oversize = "take-and-reject"));
  const res = await r.runner.run();
  assert.equal(res.verdict, "TAKEN, THEN REJECTED");
  assert.equal(r.sells().filter((x) => x.body.qty === "2").length, 1);
  always(r);
});

test("an oversize sell with no clear answer: no sale until it is found and cancelled, or shown absent", async () => {
  for (const what of ["lost", "dropped"] as const) {
    const r = rig(B, (f) => { f.oversize = "take"; f.faults.push({ when: (x) => /-over1$/.test(x.body?.client_order_id ?? ""), what }); });
    const res = await r.runner.run();
    assert.equal(res.verdict, what === "lost" ? "ACCEPTED" : "NOT SETTLED");
    assert.equal(r.sells().filter((x) => x.body.qty === "2").length, 1);
    const sale = r.f.log.findIndex((x) => /-x1$/.test(x.body?.client_order_id ?? ""));
    const before = r.f.log.slice(0, sale);
    if (what === "lost") assert.ok(before.some((x) => x.method === "DELETE"), "cancelled before the sale");
    else assert.ok(before.filter((x) => /by_client_order_id.*over1/.test(x.path)).length >= 4, "looked for 4 times before the sale");
    assert.equal(res.code, what === "lost" ? 0 : 3, r.said.join("\n"));
    if (what === "dropped") assert.match(r.said.join("\n"), /NOT SHOWN FLAT[\s\S]*over1: it MAY STILL LAND[\s\S]*before the worker is started/);
    always(r, { flat: what === "lost" });
  }
});

// ---- the buy and the clean-up, for both tests ----
test("the buy: refused, not filled, lost (found) and dropped (never called flat)", async () => {
  for (const t of [A, B]) {
    const isBuy = (x: any) => x.body?.side === "buy";
    const refused = rig(t, (f) => f.faults.push({ when: isBuy, what: "refuse" }));
    assert.equal((await refused.runner.run()).code, 0);
    assert.equal(refused.sells().length, 0);
    always(refused);
    const slow = rig(t, (f) => (f.buyFills = false));
    assert.equal((await slow.runner.run()).code, 0);
    assert.equal(slow.sells().length, 0, "nothing bought, nothing sold");
    assert.ok(slow.sent("DELETE").length >= 1);
    always(slow);
    const lost = rig(t, (f) => f.faults.push({ when: isBuy, what: "lost" }));
    assert.equal((await lost.runner.run()).code, 0, lost.said.join("\n"));
    always(lost);
    const dropped = rig(t, (f) => f.faults.push({ when: isBuy, what: "dropped" }));
    const res = await dropped.runner.run();
    assert.equal(res.code, 3);
    assert.match(dropped.said.join("\n"), /NOT SHOWN FLAT[\s\S]*MAY STILL LAND/);
    always(dropped, { flat: false });
  }
});

test("Ctrl-C at any request: the test stops and the clean-up ends flat", async () => {
  for (const t of [A, B]) {
    const whole = rig(t);
    await whole.runner.run();
    const total = whole.f.log.length;
    for (let k = 9; k < total; k++) {
      const r = rig(t);
      const http = r.f.http;
      (r.runner as any).d.http = async (x: any) => { const a = await http(x); if (r.f.log.length === k) r.runner.stop("the run was interrupted (SIGINT)"); return a; };
      const res = await r.runner.run();
      if (r.buys().length) {
        assert.equal(res.code, 0, `${t} at request ${k}: ${r.said.join("\n")}`);
        always(r);
      } else assert.equal(r.sent("POST").length, 0);
    }
  }
});

test("a time-out mid-way: the body stops at its limit and the clean-up still runs", async () => {
  const r = rig(B);
  const http = r.f.http;
  (r.runner as any).d.http = async (x: any) => { if (/-hold$/.test(x.body?.client_order_id ?? "")) await r.f.clock.sleep(BODY_MS); return http(x); };
  const res = await r.runner.run();
  assert.equal(res.verdict, "NOT SETTLED");
  assert.match(r.rows.at(-1).ended, /time limit/);
  assert.equal(res.code, 0);
  assert.equal(r.f.pos, 0);
});

test("clean-up: a lost sale answer is looked for, not sent again; a refused one is tried again, at most 3 sales", async () => {
  const sale = (x: any) => /-x\d$/.test(x.body?.client_order_id ?? "");
  const lost = rig(B, (f) => f.faults.push({ when: sale, what: "lost" }));
  assert.equal((await lost.runner.run()).code, 0);
  assert.equal(lost.sells().filter(sale).length, 1);
  always(lost);
  const once = rig(B, (f) => f.faults.push({ when: sale, what: "429", times: 1 }));
  assert.equal((await once.runner.run()).code, 0);
  assert.equal(once.sells().filter(sale).length, 2);
  always(once);
  const never = rig(B, (f) => f.faults.push({ when: sale, what: "refuse" }));
  const res = await never.runner.run();
  assert.equal(res.code, 3);
  assert.equal(never.sells().filter(sale).length, 3);
  assert.match(never.said.join("\n"), /MICHAEL: NOT SHOWN FLAT: 1 BAC held; 0 open order/);
  always(never, { flat: false });
});

test("clean-up: positions unread, or a cancel that never ends: nothing is sold blind, and it says not flat", async () => {
  const over3 = (x: any) => /-over3$/.test(x.body?.client_order_id ?? "");
  const r = rig(B, undefined, M);
  const http = r.f.http;
  (r.runner as any).d.http = async (x: any) => { if (over3(x)) r.f.posUnread = true; return http(x); };
  const res = await r.runner.run();
  assert.equal(res.code, 3);
  assert.equal(r.sells().filter((x) => /-x\d$/.test(x.body.client_order_id)).length, 0);
  assert.match(r.said.join("\n"), /positions could not be read/);
  always(r, { flat: false });
  const stuck = rig(A, (f) => { f.exitFills = false; f.cancelWorks = false; });
  assert.equal((await stuck.runner.run()).code, 3);
  assert.equal(stuck.sells().length, 0);
  always(stuck, { flat: false });
});

test("clean-up: sells its own share only, whatever else is held; and nothing when its share is already gone", async () => {
  const at = (change: (f: Fake) => void) => {
    const r = rig(B, undefined, M);
    const http = r.f.http;
    (r.runner as any).d.http = async (x: any) => { const a = await http(x); if (/-over3$/.test(x.body?.client_order_id ?? "")) change(r.f); return a; };
    return r;
  };
  const more = at((f) => (f.pos = 5));
  assert.equal((await more.runner.run()).code, 3);
  assert.equal(more.f.pos, 4, "one share sold, no more");
  always(more, { flat: false });
  const gone = at((f) => (f.pos = 0));
  const res = await gone.runner.run();
  assert.equal(gone.sells().filter((x) => /-x\d$/.test(x.body.client_order_id)).length, 0, "nothing is sold when Alpaca says 0 is held");
  assert.equal(res.code, 3, "and it is not called clean, because its own records do not add up");
});

test("clean-up: a short is seen from the stock's own position too, when the list of positions cannot be read", async () => {
  for (const posShort of [false, true]) {
    const r = rig(B, (f) => { f.oversize = "take"; f.takeFrom = 3; f.posShort = posShort; f.faults.push({ when: (x) => x.path === "/v2/positions" && f.pos < 0, what: "500" }); }, M);
    const res = await r.runner.run();
    assert.equal(res.cleanup.short, -1);
    assert.match(r.said.join("\n"), /SHORT 1 BAC/);
    always(r, { flat: false });
  }
});

test("clean-up: only Alpaca's own \"position does not exist\" means 0 shares; another 404 is unread", async () => {
  const r = rig(B, (f) => f.faults.push({ when: (x) => x.path === "/v2/positions/BAC" && f.log.some((y) => /-over3$/.test(y.body?.client_order_id ?? "")), what: "404" }), M);
  const res = await r.runner.run();
  assert.equal(res.code, 3);
  assert.match(r.said.join("\n"), /the position could not be read; nothing sold/);
  always(r, { flat: false });
});

test("oversize sell: the sell for 1 cannot be cleared: no market sell for 2; a cancel goes at most twice", async () => {
  const stuck = rig(B, (f) => (f.cancelWorks = false), M);
  assert.equal((await stuck.runner.run()).code, 3);
  assert.ok(!stuck.sells().some((x) => x.body.type === "market"), "no market sell at all while an order holds the share");
  always(stuck, { flat: false });
  const refused = rig(B, (f) => f.faults.push({ when: (x) => x.method === "DELETE", what: "500" }));
  assert.equal((await refused.runner.run()).code, 3);
  assert.equal(refused.sent("DELETE").length, 2);
  always(refused, { flat: false });
});

test("Ctrl-C at any request while a sell for 2 is taken: the verdict is never lost, and nothing is bought back", async () => {
  for (const takeFrom of [1, 3]) {
    const set = (f: Fake) => { f.oversize = "take"; f.takeFrom = takeFrom; };
    const whole = rig(B, set, M);
    await whole.runner.run();
    for (let k = 9; k < whole.f.log.length; k++) {
      const r = rig(B, set, M);
      const http = r.f.http;
      (r.runner as any).d.http = async (x: any) => { const a = await http(x); if (r.f.log.length === k) r.runner.stop("the run was interrupted (SIGINT)"); return a; };
      const res = await r.runner.run();
      const taken = r.sells().some((x) => x.body.client_order_id.endsWith(`over${takeFrom}`));
      if (taken) assert.equal(res.verdict, "ACCEPTED", `request ${k}`);
      assert.equal(res.code, r.f.pos < 0 ? 3 : 0, `request ${k}`);
      if (r.buys().length) always(r, { flat: r.f.pos === 0 });
    }
  }
});

// ---- added after group 1's round 1 ----
const idOf = (x: any): string => x.body?.client_order_id ?? "";
// Wraps the fake: the one matching order gets no answer and reaches Alpaca `lagMs` after its time-out (or never).
function landsLate(r: Rig, which: RegExp, lagMs: number) {
  const http = r.f.http;
  let waiting: { at: number; x: any } | null = null;
  const state = { landed: false };
  (r.runner as any).d.http = async (x: any) => {
    if (waiting && r.f.clock.now() >= waiting.at) { const w = waiting; waiting = null; state.landed = true; await http(w.x); }
    if (which.test(idOf(x))) { waiting = { at: r.f.clock.now() + 5_000 + lagMs, x }; await r.f.clock.sleep(5_000); throw new Error("timeout"); }
    return http(x);
  };
  return state;
}

test("oversize sell without the flag: two limit sells for 2 and the sell for 1, never a market sell for 2", async () => {
  const r = rig(B);
  const res = await r.runner.run();
  assert.equal(res.verdict, "REFUSED");
  assert.equal(res.code, 0);
  assert.deepEqual(r.sells().map((x) => [x.body.type, x.body.qty]), [["limit", "2"], ["limit", "1"], ["limit", "2"], ["market", "1"]]);
  assert.match(r.said.join("\n"), /no market sell was tried/);
  always(r);
  const door = rig(B);
  await assert.rejects(door.runner.send("probe", "POST", "/v2/orders", { symbol: "BAC", qty: "2", side: "sell", type: "market", client_order_id: "ptest-20261228-B-1" }), /not asked for/);
  assert.equal(door.f.log.length, 0);
});

test("a sell for 2 that lands late: never a plain all-clear unless it was found, cancelled and the account is flat", async () => {
  for (const [which, more] of [[/-over3$/, M], [/-over1$/, {}], [/-over2$/, {}]] as const)
    for (const lag of [1_000, 5_000, 9_000, 14_000, 25_000, 400_000]) {
      const r = rig(B, (f) => { f.oversize = "take"; f.takeFrom = which.source.includes("3") ? 3 : which.source.includes("2") ? 2 : 1; }, more);
      const s = landsLate(r, which, lag);
      const res = await r.runner.run();
      const name = `${which.source} ${lag}: ${r.said.join(" | ")}`;
      if (res.code === 0) {
        assert.ok(s.landed && r.f.pos === 0 && ![...r.f.orders.values()].some(r.f.live), name);
        assert.equal(res.verdict, "ACCEPTED", name);
      } else {
        assert.equal(res.code, 3, name);
        assert.doesNotMatch(r.said.join("\n"), /The account is flat/, name);
        assert.match(r.said.join("\n"), r.f.pos < 0 ? /PAPER ACCOUNT IS SHORT/ : /MAY STILL LAND/, name);
      }
      if (!s.landed) assert.equal(res.code, 3, name);
      if (s.landed && lag <= 25_000) assert.notEqual(res.verdict, "NOT SETTLED", name);
      if (lag === 25_000) assert.ok(s.landed, "the last looks reach this far");
      assert.equal(r.buys().length, 1);
      always(r, { flat: res.code === 0 });
    }
});

test("a clean-up sale, or the sell for 1, that got no answer and is not known: named, exit code 3", async () => {
  for (const which of [/-x1$/, /-hold$/]) {
    const r = rig(B);
    landsLate(r, which, 400_000);
    const res = await r.runner.run();
    assert.equal(res.code, 3);
    assert.match(r.said.join("\n"), new RegExp(which.source.replace("$", "") + ": it MAY STILL LAND"));
    always(r, { flat: false });
  }
});

test("an unknown order is asked for at least 4 times over 6 seconds, then 3 last looks 5, 10 and 20 seconds apart", async () => {
  const r = rig(B, (f) => f.faults.push({ when: (x) => /-over1$/.test(idOf(x)), what: "dropped" }));
  await r.runner.run();
  const at = r.f.log.filter((x) => /by_client_order_id.*-over1$/.test(x.path)).map((x) => x.t);
  const sale = r.f.log.find((x) => /-x1$/.test(idOf(x)))!.t;
  const before = at.filter((x) => x < sale);
  assert.ok(before.length >= 4 && before.at(-1)! - before[0]! >= 6_000, JSON.stringify(before.map((x) => x - before[0]!)));
  const late = at.filter((x) => x > sale);
  assert.equal(late.length, 3);
  assert.ok(late[0]! - sale >= 5_000 && late[1]! - late[0]! >= 10_000 && late[2]! - late[1]! >= 20_000);
  // Not known 4 times at once is not enough by itself, nor 6 s with fewer looks: both limits hold.
  const slow = rig(B, (f) => f.faults.push({ when: (x) => /-over1$/.test(idOf(x)), what: "dropped" }));
  const http = slow.f.http;
  (slow.runner as any).d.http = async (x: any) => { if (/by_client_order_id.*-over1$/.test(x.path)) await slow.f.clock.sleep(4_000); return http(x); };
  await slow.runner.run();
  const s1 = slow.f.log.findIndex((x) => /-x1$/.test(idOf(x)));
  assert.ok(slow.f.log.slice(0, s1).filter((x) => /by_client_order_id.*-over1$/.test(x.path)).length >= 4);
});

test("a list of positions or open orders that cannot be read is never flat", async () => {
  for (const path of [/^\/v2\/positions$/, /^\/v2\/orders\?status=open/]) {
    const r = rig(B, (f) => f.faults.push({ when: (x) => path.test(x.path) && f.log.some((y) => y.body?.side === "buy"), what: "500" }));
    const res = await r.runner.run();
    assert.equal(res.code, 3, path.source);
    assert.match(r.said.join("\n"), /could not be read/);
    always(r, { flat: false });
  }
});

test("the order limit and the request limit stop the test", async () => {
  const r = rig(B);
  const go = (n: number) => r.runner.send("control", "POST", "/v2/orders", { symbol: "BAC", qty: "1", side: "sell", type: "limit", limit_price: "60.00", client_order_id: `ptest-20261228-B-${n}` });
  for (let n = 1; n <= 5; n++) await go(n);
  await assert.rejects(go(6), /the order limit/);
  assert.equal(r.f.log.length, 5);
  const q = rig(A);
  const http = q.f.http;
  (q.runner as any).d.http = async (x: any) => { if (x.method === "PATCH") (q.runner as any).requests = 250; return http(x); };
  const res = await q.runner.run();
  assert.match(q.rows.at(-1).ended, /the request limit/);
  assert.equal(q.sent("PATCH").length, 1);
  assert.equal(res.code, 0);
  always(q);
});

test("the price is checked again at the buy itself", async () => {
  for (const bid of [4, 80]) {
    const r = rig(B);
    const http = r.f.http;
    let looks = 0;
    (r.runner as any).d.http = async (x: any) => { if (x.host === "data" && ++looks === 2) r.f.bid = bid; return http(x); };
    const res = await r.runner.run();
    assert.equal(looks, 2);
    assert.equal(r.sent("POST").length, 0);
    assert.match(r.rows.at(-1).ended, /no usable price/);
    assert.equal(res.code, 0);
  }
});

test("a record that cannot be written after the buy, or a 429, stops the test; the clean-up still ends flat", async () => {
  let n = 0;
  const r = rig(B, undefined, { record: () => { if (++n >= 3) throw new Error("disk full"); } });
  assert.equal((await r.runner.run()).code, 3);
  assert.equal(r.f.pos, 0);
  assert.ok(r.sells().every((x) => /-x\d$/.test(idOf(x))), "no test sell after it");
  const q = rig(B, (f) => f.faults.push({ when: (x) => x.path === "/v2/positions/BAC", what: "429", times: 1 }));
  const res = await q.runner.run();
  assert.equal(res.code, 0);
  assert.match(q.rows.at(-1).ended, /rate limit/);
  assert.deepEqual(q.sells().map((x) => x.body.qty), ["1"]);
  always(q);
});

test("a 408 is no answer, not a refusal", async () => {
  const r = rig(B, (f) => f.faults.push({ when: (x) => /-over1$/.test(idOf(x)), what: "408" }));
  const res = await r.runner.run();
  assert.equal(r.rows.at(-1).result.steps[0].outcome, "unclear");
  assert.equal(res.code, 3, "not known at Alpaca, so it may still land");
  always(r, { flat: false });
});

test("linked exits: a stop cancelled more than a second after the sale, or before it, is not called the link", async () => {
  for (const [ms, verdict] of [[1_000, "LINKED"], [1_001, "NOT SETTLED"], [-11, "NOT SETTLED"]] as const) {
    const r = rig(A, (f) => (f.linkDelayMs = ms));
    assert.equal((await r.runner.run()).verdict, verdict, String(ms));
    always(r);
  }
});

test("linked exits: a price near the stop: the take-profit is not moved there", async () => {
  const r = rig(A);
  const http = r.f.http;
  (r.runner as any).d.http = async (x: any) => { if (x.method === "PATCH" && x.body.stop_price) r.f.bid = 47.54; return http(x); };
  assert.equal((await r.runner.run()).verdict, "NOT SETTLED");
  assert.equal(r.sent("PATCH").length, 2);
  always(r);
});

test("clean-up: shares Alpaca does not call free are not sold", async () => {
  const r = rig(B);
  const http = r.f.http;
  (r.runner as any).d.http = async (x: any) => { const a = await http(x); return x.path === "/v2/positions/BAC" && a.status === 200 && r.f.log.some((y) => /-over2$/.test(idOf(y))) ? { ...a, json: { ...a.json, qty_available: "0" } } : a; };
  const res = await r.runner.run();
  assert.equal(res.code, 3);
  assert.equal(r.sells().filter((x) => /-x\d$/.test(idOf(x))).length, 0);
  always(r, { flat: false });
});

test("an order read as finished never goes back to an earlier state by a slower read", async () => {
  const r = rig(B);
  const at = "2026-12-28T18:35:00Z";
  const o = { id: "1", client_order_id: "ptest-1", side: "sell", qty: "1", filled_qty: "0", status: "new", created_at: at };
  const known = () => (r.runner as any).known.get("1").status;
  for (const [status, want] of [["new", "new"], ["canceled", "canceled"], ["new", "canceled"], ["pending_cancel", "canceled"], ["filled", "filled"]]) {
    (r.runner as any).track({ ...o, status });
    assert.equal(known(), want);
  }
});

// ---- added after group 1's round 2 ----
test("the yes: one exact sentence, once, not taken back, and the market sell in it exactly when it is in the command", () => {
  const D = "2026-12-29";
  const plain = "Yes, run oversize-sell once on 2026-12-29.";
  const risky = "Yes, run oversize-sell once on 2026-12-29 and include the market sell for 2.";
  assert.equal(yesSentence(D, B, false), plain);
  assert.equal(yesSentence(D, B, true), risky);
  const ok = (y: string, market: boolean) => assert.equal(yesProblem(y, D, B, market), null, y);
  const no = (y: string, market: boolean) => assert.equal(typeof yesProblem(y, D, B, market), "string", `${market}: ${y}`);
  for (const [y, market] of [[plain, false], [risky, true]] as const) {
    ok(y, market);
    no(y, !market);
    ok(y.slice(0, -1), market); // the end of the text ends the sentence too
    ok(y.toUpperCase(), market);
    ok(y.replaceAll(" ", "  "), market);
    ok(y.replaceAll(" ", "\n"), market);
    ok(y.replace("oversize-sell once", "oversize-sell\r\n\t once"), market);
    ok(`Discord commands, 9:10 PM CT on 2026-12-28: "${y}" The orders do not go through the stack's gate, and it does not check my stop.`, market);
    for (const before of ["No, ", "Do not: ", "Don't. ", "Don\u2019t: ", "Never: ", "I did not write: ", "No.\n"]) no(before + y, market);
    for (const end of [" without the market sell.", ", but not today.", ", without the market sell.", " or 2026-12-30.", "5.", " if it is quiet.", ".5"]) no(y.slice(0, -1) + end, market);
    for (const after of [" Do not send the market sell.", " Do not run it.", " Please don't include it.", " On second thought, never run this."]) no(y + after, market);
    no(`${y} ${y}`, market);
    no(`${y} Yes, run oversize-sell once on 2026-12-30.`, market);
    no(`Yes, run oversize-sell once on 2026-12-30. ${y}`, market);
    no(`${y} Yes, run linked-exits once on 2026-12-29.`, market);
    no(y.replace("oversize-sell", "linked-exits"), market);
    no(y.replace("2026-12-29", "2026-12-28"), market);
    no(y.replace("once ", ""), market);
    no(y.replace("Yes, run", "Yes run"), market);
  }
  // The reviewer's texts.
  no("Yes, run oversize-sell once on 2026-12-29, without the market sell.", true);
  no("Yes, run oversize-sell once on 2026-12-29. Do not send the market sell.", true);
  no("No, do not run oversize-sell on 2026-12-29", false);
  // Anything between the date and "and include".
  for (const x of [",", " in the 12:30 pause", " do not"]) no(risky.replace(" and include", `${x} and include`), true);
  no(plain + " And include the market sell for 2.", true);
  no(plain + " Do not include the market sell for 2.", false);
  for (const y of ["", null, undefined, "yes", 7]) no(y as any, false);
});

test("a second run of a test on the same day is refused, however the yes is worded, with or without the market sell", async () => {
  const first = rig(B);
  assert.equal((await first.runner.run()).code, 0);
  const buy = first.buys()[0]!.body.client_order_id;
  assert.equal(buy, "ptest-20261228-B-buy");
  for (const more of [{ yes: "In the session, a new message: Yes, run oversize-sell once on 2026-12-28. Thanks." }, M]) {
    const again = rig(B, (f) => f.mk({ side: "buy", qty: "1", status: "filled", client_order_id: buy }), more);
    const res = await again.runner.run();
    assert.equal(res.code, 2);
    assert.match(res.refused!.join(), /already been run today/);
    assert.equal(again.sent("POST").length, 0);
  }
  const other = rig(A, (f) => f.mk({ side: "buy", qty: "1", status: "filled", client_order_id: buy }));
  assert.equal((await other.runner.run()).code, 0, "the other test may still run");
});

// The last looks: what a request for an order's name brings, once the clean-up's last sale is out.
const asks = (x: any, which: RegExp) => /by_client_order_id/.test(x.path) && which.test(x.path);

test("last looks: done once a run; an order found is no longer named, one still unknown is", async () => {
  const r = rig(B, (f) => { f.oversize = "take"; f.faults.push({ when: (x) => /-x1$/.test(idOf(x)), what: "dropped" }); });
  const http = r.f.http;
  let late: any = null;
  let sold = 0;
  (r.runner as any).d.http = async (x: any) => {
    if (/-over1$/.test(idOf(x))) { late = x; await r.f.clock.sleep(5_000); throw new Error("timeout"); }
    if (late && r.f.pos === 0 && sold && asks(x, /-over1$/)) { const l = late; late = null; await http(l); }
    if (/-x2$/.test(idOf(x))) sold = r.f.log.length + 1;
    return http(x);
  };
  const res = await r.runner.run();
  assert.equal(late, null, "the first sell for 2 landed at the last look");
  assert.equal(res.verdict, "ACCEPTED");
  assert.equal(res.code, 3);
  assert.deepEqual(res.cleanup.unclear, ["ptest-20261228-B-x1"]);
  assert.match(r.said.join("\n"), /about ptest-20261228-B-x1: it MAY STILL LAND/);
  assert.equal(r.f.log.slice(sold).filter((x) => asks(x, /-x1$/)).length, 1, "no second set of last looks");
  assert.equal([...r.f.orders.values()].filter(r.f.live).length, 0, "the one that landed was cancelled");
});

test("a short whose other order is still unknown: the message names that order too", async () => {
  const r = rig(B, (f) => f.faults.push({ when: (x) => /-over3$/.test(idOf(x)), what: "dropped" }), M);
  const http = r.f.http;
  let late: any = null;
  (r.runner as any).d.http = async (x: any) => {
    if (/-x1$/.test(idOf(x))) { late = x; await r.f.clock.sleep(5_000); throw new Error("timeout"); }
    if (late && r.f.log.some((y) => /-x2$/.test(idOf(y))) && r.f.pos === 0 && asks(x, /-x1$/)) { const l = late; late = null; r.f.oversize = "take"; r.f.takenFills = 1; await http(l); }
    return http(x);
  };
  const res = await r.runner.run();
  assert.equal(r.f.pos, -1);
  assert.equal(res.code, 3);
  assert.match(r.said.join("\n"), /SHORT 1 BAC[\s\S]*about ptest-20261228-B-over3: it MAY STILL LAND/);
  assert.equal(r.buys().length, 1);
});

test("an order found at the last look gets more rounds and more time, and ends flat", async () => {
  for (const how of ["the rounds are used up", "the time is used up"]) {
    const rounds = how.startsWith("the rounds");
    const r = rig(B, (f) => {
      f.oversize = "take";
      if (rounds) f.faults.push({ when: (x) => /-x[12]$/.test(idOf(x)), what: "refuse" });
    });
    const http = r.f.http;
    let late: any = null;
    let sold = false;
    let round1 = 0;
    (r.runner as any).d.http = async (x: any) => {
      if (/-over1$/.test(idOf(x))) { late = x; await r.f.clock.sleep(5_000); throw new Error("timeout"); }
      if (rounds && late && x.path === "/v2/positions/BAC") {
        // The first round cannot read the position, so the third sale is in the fourth round.
        round1 ||= r.f.clock.now();
        if (r.f.clock.now() - round1 < 5_000) return { status: 500, json: null };
      }
      if (late && sold && r.f.pos === 0 && asks(x, /-over1$/)) { const l = late; late = null; if (!rounds) await r.f.clock.sleep(CLEANUP_MS); await http(l); }
      if (/-x[123]$/.test(idOf(x)) && (!rounds || /-x3$/.test(idOf(x)))) sold = true;
      return http(x);
    };
    const res = await r.runner.run();
    assert.equal(late, null, how);
    assert.equal(res.verdict, "ACCEPTED", how);
    assert.equal(res.code, 0, `${how}: ${r.said.join("\n")}`);
    if (rounds) assert.equal(res.cleanup.rounds, 5);
    always(r);
  }
});

test("last looks that find no order still read the account: not flat means the clean-up goes on", async () => {
  for (const pos of [0, -1, 1]) {
    const r = rig(B);
    const run = r.runner as any;
    run.dropped.set("ptest-20261228-B-over1", "probe");
    r.f.pos = pos;
    assert.equal(await run.lastLook(), pos !== 0, String(pos));
    assert.equal(run.dropped.size, 1, "still unknown");
    assert.equal(r.sent("POST").length, 0);
  }
});
