// The review analysts' order-list script (builds/session-tools/alpaca-orders.mjs), its windows and counts, against a fake order list
// with no network (Michael's paging fix of 2026-12-15, part 1; group 2 round 2's finding: the open-orders read must be bounded).
import { test } from "node:test";
import assert from "node:assert/strict";
import { argsProblem, readOrders, windowsFor, HOUR_MS, type Row } from "../../../builds/session-tools/alpaca-orders-core.mjs";

const T0 = Date.parse("2026-12-15T14:30:00.000Z");
const at = (ms: number) => new Date(T0 + ms).toISOString().replace("Z", "123Z"); // microseconds, as Alpaca writes them

// A fake list: orders after `after` (strictly) and at or before `until`, oldest first, at most `size` a page; counts its requests.
function fake(rows: Row[], size = 500) {
  const asked: { after: string; until: string }[] = [];
  const key = (t: string) => t.replace(/Z$/, "").padEnd(29, "0");
  const getPage = async (after: string, until: string) => {
    asked.push({ after, until });
    if (asked.length > 1000) throw new Error("too many requests");
    return rows
      .filter((o) => key(o.submitted_at!) > key(after) && Date.parse(o.submitted_at!) <= Date.parse(until))
      .sort((a, b) => (key(a.submitted_at!) < key(b.submitted_at!) ? -1 : 1))
      .slice(0, size);
  };
  return { getPage, asked };
}
const read = (o: { from: string; to: string; status?: string; flat?: boolean }, f: ReturnType<typeof fake>) =>
  readOrders({ from: o.from, to: o.to, flat: o.flat ?? false, status: o.status ?? "all", getPage: f.getPage, now: () => 0, sleep: async () => {} });

test("open orders: from 2000 to now is one window and a handful of requests, never a walk of hours (group 2 round 2's finding)", async () => {
  const from = "2000-01-01T00:00:00Z";
  const to = "2026-12-15T18:00:00Z";
  assert.equal(windowsFor(from, to, "open").length, 1);
  assert.equal(argsProblem({ from, to, out: "/private/tmp/claude-501/s/1/scratchpad/x.json", status: "open" }), null, "no 10-day cap for open orders");
  const rows = [0, 1, 2].map((i) => ({ id: `o${i}`, side: "buy", status: "new", submitted_at: at(i * 1000) }));
  const f = fake(rows);
  const r = await read({ from, to, status: "open" }, f);
  assert.deepEqual([r.orders.length, r.complete, r.windows.length], [3, true, 1]);
  assert.ok(f.asked.length <= 2, `${f.asked.length} requests`);
  // An old open order, sent years before today, is in it.
  const g = fake([{ id: "old", side: "buy", status: "new", submitted_at: "2003-05-01T10:00:00.5Z" }, ...rows]);
  assert.equal((await read({ from, to, status: "open" }, g)).orders.length, 4);
});

test("every other status: one-hour windows, each from 1 ms before its start, an order on the edge read once", async () => {
  const from = new Date(T0).toISOString();
  const to = new Date(T0 + 3 * HOUR_MS).toISOString();
  const w = windowsFor(from, to, "all");
  assert.equal(w.length, 3);
  assert.equal(w[0]!.after, from);
  assert.equal(w[1]!.after, new Date(T0 + HOUR_MS - 1).toISOString());
  assert.equal(w[2]!.until, to);
  const edge = { id: "edge", side: "buy", status: "filled", submitted_at: new Date(T0 + HOUR_MS).toISOString() };
  const rows = [edge, { id: "a", side: "buy", status: "filled", submitted_at: at(60_000) }, { id: "b", side: "buy", status: "filled", submitted_at: at(2 * HOUR_MS + 5) }];
  const r = await read({ from, to }, fake(rows));
  assert.deepEqual(r.orders.map((o) => o.id).sort(), ["a", "b", "edge"]);
  assert.equal(r.buys, 3);
});

test("a short page is not the end: a window of 7 orders read 2 at a time is read whole", async () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({ id: `x${i}`, side: "buy", status: "filled", submitted_at: at(i * 1000) }));
  const f = fake(rows, 2);
  const r = await read({ from: new Date(T0).toISOString(), to: new Date(T0 + HOUR_MS).toISOString() }, f);
  assert.deepEqual([r.orders.length, r.complete], [7, true]);
  assert.equal(f.asked.length, 5, "4 pages with new orders, then one with none");
});

test("nested: a leg read as its own row is dropped, a leg whose parent came earlier is marked, replaced rows are counted apart", async () => {
  const rows: Row[] = [
    { id: "p", side: "buy", status: "filled", order_class: "bracket", submitted_at: at(1000), legs: [{ id: "l1" }, { id: "l2" }] },
    { id: "l1", side: "sell", status: "new", order_class: "bracket", submitted_at: at(2000) },
    { id: "orphan", side: "sell", status: "new", order_class: "bracket", submitted_at: at(3000) },
    { id: "pairstop", side: "sell", status: "new", order_class: "oco", submitted_at: at(4000), legs: [] },
    { id: "hist", side: "sell", status: "replaced", order_class: "bracket", submitted_at: at(5000) },
  ];
  const r = await read({ from: new Date(T0).toISOString(), to: new Date(T0 + HOUR_MS).toISOString() }, fake(rows));
  assert.deepEqual(r.orders.map((o) => o.id), ["p", "orphan", "pairstop", "hist"]);
  assert.deepEqual([r.legRowsDropped, r.legRowsUnmatched, r.replacedRows, r.buys], [1, 2, 1, 1]);
  assert.deepEqual(r.orders.filter((o) => o.legWithoutParent).map((o) => o.id), ["orphan", "pairstop"]);
  // Flat: every row kept, nothing marked.
  const f = await read({ from: new Date(T0).toISOString(), to: new Date(T0 + HOUR_MS).toISOString(), flat: true }, fake(rows.map((o) => ({ ...o }))));
  assert.deepEqual([f.orders.length, f.legRowsDropped, f.legRowsUnmatched], [5, 0, 0]);
});

test("a page that cannot be read stops the whole read with an error (no file: \"not read\", never zero)", async () => {
  const getPage = async () => {
    throw new Error("Alpaca GET /v2/orders answered 500");
  };
  await assert.rejects(() => readOrders({ from: new Date(T0).toISOString(), to: new Date(T0 + HOUR_MS).toISOString(), flat: false, status: "all", getPage, now: () => 0, sleep: async () => {} }), /answered 500/);
});

test("the arguments: a range over 10 days, a bad status, and an output outside the analyst's scratch folder are refused", () => {
  const out = "/private/tmp/claude-501/s/160513502140/scratchpad/a/x.json";
  assert.equal(argsProblem({ from: "2026-12-01T00:00:00Z", to: "2026-12-11T00:00:00Z", out, status: "all" }), null, "10 days exactly");
  assert.match(argsProblem({ from: "2026-12-01T00:00:00Z", to: "2026-12-11T00:00:01Z", out, status: "all" })!, /10 days/);
  assert.match(argsProblem({ from: "2026-12-01T00:00:00Z", to: "2026-12-02T00:00:00Z", out, status: "held" })!, /status/);
  assert.match(argsProblem({ from: "2026-12-02T00:00:00Z", to: "2026-12-01T00:00:00Z", out, status: "all" })!, /FROM before TO/);
  for (const bad of ["/private/tmp/claude-501/x.json", "/private/tmp/claude-501/s/1/scratchpad/../../x.json", "/Users/mtbanta/Projects/sib-tech/x.json", undefined]) {
    assert.match(argsProblem({ from: "2026-12-01T00:00:00Z", to: "2026-12-02T00:00:00Z", out: bad, status: "all" })!, /scratch folder/, String(bad));
  }
});
