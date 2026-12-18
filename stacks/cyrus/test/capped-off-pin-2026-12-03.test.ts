// Capped entries (Michael's answers of 2026-12-03, about 11:05 AM CT): "Build tonight ..., behind the switch, off by default." This file
// pins that with the switch off, and wherever the switch does not apply (a load day, an afternoon load window, a day with no bracket set),
// every entry is sent exactly as before: the same requests in the same order, the same entry, the same order body. It was written and run
// green on e88826c (before any capped code), then kept unchanged through the build. The stored phase is written by hand here ("capped" =
// "on 0.20" is how `capped on` stores it), so the same test runs on the code before and after the build.
// Every test ends on its own (the rig's own clock, bounded loops).
import { test } from "node:test";
import assert from "node:assert/strict";
import { AlpacaTrading } from "../src/alpaca-trading.ts";
import { loadSettings } from "../src/config.ts";
import { OrderGate } from "../src/gate.ts";
import { ensureDay } from "../src/morning.ts";
import { MemoryStore, setPhase } from "../src/store.ts";
import { BrokerView } from "../src/broker-view.ts";
import { Governor } from "../src/governor.ts";
import { LOAD_AFTERNOON_PHASE } from "../src/load-mode.ts";
import type { Signal } from "../src/strategy.ts";
import { FAKE_ENV } from "./fakes.ts";
import { FakeBroker } from "./helpers.ts";
import { rig, D, settle } from "./rig.ts";

const CAPPED = "capped";
const ON = "on 0.20";
const RAMP = [...Array(12).fill(50), 50.4];

// The broker calls a worker makes from the evening before until a ramp of prints has made (or not made) its entry.
async function worker(evening: string, extraPhases: Record<string, string>, ramp: { at: string; prices: number[] }) {
  const r = rig<FakeBroker, MemoryStore>();
  await r.at("2026-11-01T22:10:00Z");
  r.ownerSays(evening, "2026-11-01T22:20:00Z");
  await r.at("2026-11-01T22:20:10Z");
  for (const [k, v] of Object.entries(extraPhases)) await setPhase(r.store, D, k, v);
  r.broker.clock = { isOpen: true, timestamp: "", nextOpen: "", nextClose: "2026-11-02T21:00:00Z" };
  await r.at("13:30:00");
  await r.at("14:15:00");
  await r.at("14:25:00");
  await r.at(ramp.at);
  const from = r.broker.calls.length;
  const start = new Date(new Date(`${D}T${ramp.at}Z`).getTime() + 1000).toISOString().slice(11, 19);
  await r.ramp("AAA", ramp.prices, start);
  for (let i = 0; i < 5; i++) await settle();
  const calls = r.broker.calls.slice(from).map((c) => c.fn);
  const entries = r.broker.calls.filter((c) => c.fn === "submitEntry").map((c) => c.args[0]);
  return { calls, entries, said: r.said("commands") };
}

test("off by default: a normal day with a bracket and no switch sends the same market bracket as before, field for field", async () => {
  const a = await worker("position 500\napprove\nbracket stop 1% take 2%", {}, { at: "14:40:00", prices: RAMP });
  assert.equal(a.entries.length, 1);
  assert.deepEqual(a.entries[0], { symbol: "AAA", qty: 9, stopPrice: 49.9, takeProfitPrice: 51.41, referencePrice: 50.4, clientOrderId: "cyrus-20261102-AAA-1" });
  // (Michael's messaging fix of 2026-12-17: the day's summary now lists the switch, "- Capped entries: off"; nothing else about capped entries.)
  assert.ok(a.said.some((t) => t.includes("\n- Capped entries: off\n")), "the summary shows the switch off");
  assert.ok(!a.said.some((t) => /capped/i.test(t.split("\n").filter((l) => l !== "- Capped entries: off").join("\n"))), "nothing about capped entries is said while the switch is off");
});

const OFF_CASES: Array<{ name: string; evening: string; phases: Record<string, string>; at: string; prices: number[] }> = [
  { name: "a day with no bracket set", evening: "position 500\napprove", phases: {}, at: "14:40:00", prices: RAMP },
  { name: "a load day (bracket stored by hand, since the command refuses it on a load day)", evening: "load on\nposition 500\napprove", phases: { bracket: "stop 1.00 take 2.00" }, at: "14:50:00", prices: [50, 50.01, 50.02, 50.03, 50.04, 50.05] },
  { name: "a load day with no bracket", evening: "load on\nposition 500\napprove", phases: {}, at: "14:50:00", prices: [50, 50.01, 50.02, 50.03, 50.04, 50.05] },
];
for (const c of OFF_CASES) {
  test(`off where it does not apply, ${c.name}: a stored \`capped on\` changes no request and no entry`, async () => {
    const plain = await worker(c.evening, c.phases, { at: c.at, prices: c.prices });
    const capped = await worker(c.evening, { ...c.phases, [CAPPED]: ON }, { at: c.at, prices: c.prices });
    assert.ok(plain.entries.length >= 1, "the control run made an entry");
    assert.deepEqual(capped.calls, plain.calls, "the same requests in the same order");
    assert.deepEqual(capped.entries, plain.entries, "the same entries, field for field");
  });
}

test("off in an afternoon load window: a stored `capped on` and bracket change nothing about a 1-share load entry at the gate", async () => {
  const NOW = new Date("2026-11-02T18:10:00Z"); // 12:10 PM CT
  const run = async (phases: Record<string, string>) => {
    const store = new MemoryStore();
    const broker = new FakeBroker();
    const governor = new Governor(() => NOW.getTime());
    const view = new BrokerView(broker, () => NOW.getTime());
    await ensureDay({ store, broker, now: () => NOW } as any, D);
    await store.updateDay(D, { status: "approved", decided: { position: true, loss: true, trades: true, cap: true }, phases: { request: "2026-11-01T22:10:00.000Z", armed: "2026-11-02T14:25:00.000Z", [LOAD_AFTERNOON_PHASE]: "2026-11-02T18:00:00.000Z", ...phases } });
    const gate = new OrderGate({ broker, store, view, governor, now: () => NOW, say: async () => true, note: () => undefined });
    const signal: Signal = { symbol: "AAA", price: 50.004, tradeTime: new Date(NOW.getTime() - 1000), stopPrice: 49.99, takeProfitPrice: 50.02, load: true, limitPrice: 50.01 };
    const res = await gate.enter(signal);
    await gate.settled();
    return { res, calls: broker.calls.map((x) => x.fn), entries: broker.calls.filter((x) => x.fn === "submitEntry").map((x) => x.args[0]) };
  };
  const plain = await run({});
  const capped = await run({ bracket: "stop 1.00 take 2.00", [CAPPED]: ON });
  assert.equal(plain.res.status, "sent");
  assert.deepEqual(plain.entries, [{ symbol: "AAA", qty: 1, stopPrice: 49.99, takeProfitPrice: 50.02, referencePrice: 50.004, clientOrderId: "cyrus-20261102-AAA-1", limitPrice: 50.01 }]);
  assert.deepEqual(capped.calls, plain.calls);
  assert.deepEqual(capped.entries, plain.entries);
});

test("the order bodies sent to Alpaca for a market bracket and a load limit bracket are unchanged", async () => {
  const settings = loadSettings({ ...FAKE_ENV });
  const bodies: any[] = [];
  const impl = (async (_url: URL | string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ id: "o1", client_order_id: "x", symbol: "AAA", side: "buy", qty: "9", filled_qty: "0", status: "accepted", type: "market", legs: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  const client = new AlpacaTrading(settings, { fetchImpl: impl, retryDelayMs: 0 });
  await client.submitEntry({ symbol: "AAA", qty: 9, stopPrice: 49.9, takeProfitPrice: 51.41, referencePrice: 50.4, clientOrderId: "cyrus-20261102-AAA-1" });
  await client.submitEntry({ symbol: "AAA", qty: 1, stopPrice: 49.99, takeProfitPrice: 50.02, referencePrice: 50.004, clientOrderId: "cyrus-20261102-AAA-2", limitPrice: 50.01 });
  assert.deepEqual(bodies[0], { symbol: "AAA", qty: "9", side: "buy", type: "market", time_in_force: "day", order_class: "bracket", stop_loss: { stop_price: "49.90" }, client_order_id: "cyrus-20261102-AAA-1", take_profit: { limit_price: "51.41" } });
  assert.deepEqual(bodies[1], { symbol: "AAA", qty: "1", side: "buy", type: "limit", limit_price: "50.01", time_in_force: "day", order_class: "bracket", stop_loss: { stop_price: "49.99" }, client_order_id: "cyrus-20261102-AAA-2", take_profit: { limit_price: "50.02" } });
  assert.deepEqual(Object.keys(bodies[0]), ["symbol", "qty", "side", "type", "time_in_force", "order_class", "stop_loss", "client_order_id", "take_profit"], "the key order too");
});
