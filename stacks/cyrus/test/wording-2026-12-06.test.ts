// The wording commit of 2026-12-06 (Michael's item C of 2026-12-06, about 12:30 PM CT: "the "not finite" wording in briefs and comments, the
// two capped-entry wording items, and other wording-only items on next week's list"). Message texts only; nothing a sale does changes.
//   - "Not a valid number" means not finite, NaN or infinity (Michael, 2026-12-04, about 3:35 PM CT: "Your reading is right: "not a valid
//     number" means not finite (NaN or infinity)."); the alerts now say what the value is and means, Infinity included (a group 2 note of
//     2026-12-04: "Infinity is still unexplained in the alert").
//   - A sale's reason with its own brackets, such as "daily loss stop (retry)", is shown in the sell gate's messages as "daily loss stop,
//     retry", so a message has no brackets inside brackets (a group 2 note of 2026-12-04); the rows keep the reason as given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SellGate } from "../src/sells.ts";
import type { Position } from "../src/alpaca-trading.ts";
import { clientOrderIdFor } from "../src/gate.ts";
import { SimBroker } from "./sim-broker.ts";
import { D } from "./rig.ts";

const START = Date.UTC(2026, 11, 7, 17, 0);

function world() {
  const sim = new SimBroker(START);
  sim.cancelMs = 200;
  const events: Array<{ event: string; data: any }> = [];
  const posts: string[] = [];
  const gate = new SellGate({ broker: sim, say: async (_channel: string, text: string) => (posts.push(text), true), nowMs: () => sim.simMs, log: (event, data) => void events.push({ event, data }) });
  return { sim, events, posts, gate };
}

// 10 shares of `symbol` held with both exits cancelled, so all 10 are free to sell.
async function holdFree(w: ReturnType<typeof world>, symbol: string, qty: number) {
  const id = clientOrderIdFor(D, symbol, 1);
  await w.sim.submitEntry({ symbol, qty, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  for (const o of w.sim.orders.filter((x) => x.symbol === symbol && x.side === "buy")) for (const l of o.legs) await w.sim.cancelOrder(l.id);
  w.sim.advance(300);
  w.gate.invalidate();
}

const RETRY = "daily loss stop (retry)";
const SHOWN = {
  NaN: "it is NaN, meaning not a number; only a finite number is valid",
  Infinity: "it is Infinity, meaning endlessly large; only a finite number is valid",
  "-Infinity": "it is minus Infinity, meaning endlessly far below zero; only a finite number is valid",
} as const;

for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
  test(`the loss stop retry's sell quantity of ${String(bad)}: the refusal and the alert explain the value and show the reason without nested brackets; the row keeps the reason`, async () => {
    const w = world();
    await holdFree(w, "AAA", 10);
    const r = await w.gate.sell({ symbol: "AAA", qty: bad, clientOrderId: "cyrus-x-w-1", reason: RETRY });
    assert.equal(r.status, "refused");
    const shown = SHOWN[String(bad) as keyof typeof SHOWN];
    assert.equal((r as any).reason, `refused a sell of AAA (daily loss stop, retry): the sell quantity is not a valid number (${shown}), so it cannot be checked`);
    assert.deepEqual(w.posts, [`**Michael: refused a sell of AAA (daily loss stop, retry): the sell quantity is not a valid number (${shown}), so it cannot be checked.** Nothing was sent. This points to a fault in how the sale was sized; check the position at Alpaca.`]);
    assert.ok(!w.posts[0]!.includes("(retry))"), "no brackets inside brackets");
    const row = w.events.find((e) => e.event === "sell_refused")!.data;
    assert.equal(row.reason, RETRY, "the row keeps the reason as given");
    assert.equal(row.invalidQty, String(bad), "the row keeps the value alone");
    assert.equal(w.sim.sellLog.length, 0, "nothing reached Alpaca");
  });

  test(`the loss stop retry stops on a free count of ${String(bad)}: its alert explains the value and shows the reason without nested brackets`, () => {
    const w = world();
    w.gate.noteInvalidFreeCount("loss stop retry", "AAA", bad, RETRY);
    const shown = SHOWN[String(bad) as keyof typeof SHOWN];
    assert.deepEqual(w.posts, [`**Michael: Alpaca's free count for AAA is not a valid number (${shown}), so I did not sell AAA (daily loss stop, retry).** No sell of AAA goes out until Alpaca reports a valid free count. Check the position at Alpaca.`]);
    const row = w.events.find((e) => e.event === "invalid_free_count")!.data;
    assert.deepEqual([row.reason, row.invalidFreeCount, row.where], [RETRY, String(bad), "loss stop retry"]);
  });
}

test("the gate refuses a sell when Alpaca's free count is Infinity: the refusal and the alert say what Infinity means", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  const read = w.sim.listPositions.bind(w.sim);
  w.sim.listPositions = async () => (await read()).map((p: Position) => (p.symbol === "AAA" ? { ...p, qtyAvailable: Number.POSITIVE_INFINITY } : p));
  w.gate.invalidate();
  const r = await w.gate.sell({ symbol: "AAA", qty: 2, clientOrderId: "cyrus-x-w-2", reason: RETRY });
  assert.equal(r.status, "refused");
  assert.equal((r as any).reason, `refused a sell of 2 AAA (daily loss stop, retry): Alpaca's free count for AAA is not a valid number (${SHOWN.Infinity}), so no sell of it can be checked`);
  assert.deepEqual(w.posts, [`**Michael: ${(r as any).reason}.** Every sell of AAA is refused until Alpaca reports a valid free count. Nothing was sent.`]);
  assert.equal(w.events.find((e) => e.event === "sell_refused")!.data.reason, RETRY);
});

test("the count's refusal shows the loss stop retry's reason without nested brackets; the row keeps it", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  const r = await w.gate.sell({ symbol: "AAA", qty: 20, clientOrderId: "cyrus-x-w-3", reason: RETRY });
  assert.equal(r.status, "refused");
  assert.ok((r as any).reason.startsWith("refused a sell of 20 AAA (daily loss stop, retry): 10 held, "), (r as any).reason);
  assert.equal(w.events.find((e) => e.event === "sell_refused")!.data.reason, RETRY);
  assert.ok(!w.posts.some((p) => p.includes("(retry))")), w.posts.join(" | "));
});

// Group 2's round 1 note 2 of 2026-12-06: the reason shown never throws on a reason that is not text, so the row and the alert are kept, as
// with main's plain interpolation.
for (const odd of [undefined, null, 42] as unknown as string[]) {
  test(`a reason that is not text (${String(odd)}) never throws: the free-count row and alert are kept, and the sell gate's refusal shows it as text`, async () => {
    const w = world();
    assert.doesNotThrow(() => w.gate.noteInvalidFreeCount("selling step", "AAA", Number.NaN, odd, 1));
    assert.deepEqual(w.posts, [`**Michael: Alpaca's free count for AAA is not a valid number (${SHOWN.NaN}), so I did not sell AAA (${String(odd)}).** No sell of AAA goes out until Alpaca reports a valid free count. Check the position at Alpaca.`]);
    const row = w.events.find((e) => e.event === "invalid_free_count")!.data;
    assert.deepEqual([row.symbol, row.invalidFreeCount, row.alerted, row.round], ["AAA", "NaN", true, 1]);
    assert.equal(row.reason, odd);
    await holdFree(w, "BBB", 10);
    const r = await w.gate.sell({ symbol: "BBB", qty: Number.NaN, clientOrderId: "cyrus-x-w-5", reason: odd });
    assert.equal(r.status, "refused");
    assert.ok((r as any).reason.startsWith(`refused a sell of BBB (${String(odd)}): `), (r as any).reason);
  });
}

test("a reason without brackets is shown as it is; a replace refused for a quantity of NaN explains it too", async () => {
  const w = world();
  await holdFree(w, "AAA", 10);
  const r = await w.gate.sell({ symbol: "AAA", qty: Number.NaN, clientOrderId: "cyrus-x-w-4", reason: "close-out" });
  assert.ok((r as any).reason.startsWith("refused a sell of AAA (close-out): "), (r as any).reason);
  const id = clientOrderIdFor(D, "BBB", 2);
  await w.sim.submitEntry({ symbol: "BBB", qty: 10, stopPrice: 19.87, takeProfitPrice: 20.08, referencePrice: 20, clientOrderId: id });
  w.sim.fillEntry(id, 20);
  const tp = w.sim.orders.find((o) => o.symbol === "BBB")!.legs.find((l) => l.type === "limit")!.id;
  const rr = await w.gate.replace({ orderId: tp, symbol: "BBB", qty: Number.NaN, limitPrice: 19.99, reason: "close-out (move)" });
  assert.equal(rr.status, "refused");
  assert.equal((rr as any).reason, `refused a replace for BBB (close-out, move): the quantity is not a valid number (${SHOWN.NaN}), so it cannot be checked`);
  assert.equal(w.events.filter((e) => e.event === "replace_refused").at(-1)!.data.reason, "close-out (move)");
});
