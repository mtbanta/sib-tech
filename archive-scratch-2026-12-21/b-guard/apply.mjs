import { readFileSync, writeFileSync } from "node:fs";
const SRC = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus/src/";
const edits = {
  "alpaca-trading.ts": [
    [
      `export interface TradingClientOptions {\n`,
      `// THE OPEN-ORDERS PAGE GUARD (Michael's decision of 2026-12-21, night; records and an alert only; open-orders-guard.ts). His words: "The guard
// alerts at 400 counted legs (parents plus the exits returned with them), not 500, to leave room for exits Alpaca may count but not return.
// Store the count on every alert." Every page of an open-orders read ("open") is counted here, where it comes back, so no such read is
// missed; a page of OPEN_ORDERS_ALERT_LEGS or more is told to \`onLargeOpenPage\`. The request itself still asks for at most
// ALPACA_ORDERS_PAGE_LIMIT (500) orders.
// What the count is: the parent orders returned plus the exit legs nested under them. Alpaca was measured (2026-12-15) to apply its limit to
// orders counting their legs, for status "all"; for status "open" what it counts is NOT measured, and exit legs it holds back may be counted
// without being returned. So a page can have been cut short below 400 here, and this guard would not see it.
export const ALPACA_ORDERS_PAGE_LIMIT = 500;
export const OPEN_ORDERS_ALERT_LEGS = 400;
export const UNNAMED_OPEN_READ = "an open-orders read with no name";
export interface LargeOpenPage {
  read: string; // which read it was, in plain words
  parents: number;
  legs: number;
  total: number; // parents plus legs
  page: number; // 1 for the first page of the read
}

export interface TradingClientOptions {\n`,
    ],
    [
      `  // The clock RiddenStall's times are read from`,
      `  // The open-orders page guard (see LargeOpenPage): told, synchronously and never awaited, just before such a read's page is returned. An error
  // in it (or a promise it returns that rejects) is caught and ignored; the read is the same with it or without it.
  onLargeOpenPage?: (info: LargeOpenPage) => void;
  // The clock RiddenStall's times are read from`,
    ],
    [
      `  private readonly nowMs: () => number;\n\n  constructor`,
      `  private readonly onLargeOpenPage: ((info: LargeOpenPage) => void) | undefined;\n  private readonly nowMs: () => number;\n\n  constructor`,
    ],
    [`    this.nowMs = options.nowMs ?? Date.now;\n`, `    this.onLargeOpenPage = options.onLargeOpenPage;\n    this.nowMs = options.nowMs ?? Date.now;\n`],
    [
      `  async listOrders(status: "open" | "closed" | "all", afterIso?: string): Promise<Order[]> {`,
      `  // \`readName\` and \`page\` are for the open-orders page guard only (its row and alert); they change nothing in the request or the answer.
  async listOrders(status: "open" | "closed" | "all", afterIso?: string, readName?: string, page = 1): Promise<Order[]> {`,
    ],
    [
      `    return ((await this.read("/v2/orders", query)) as Json[]).map(parseOrder);
  }
`,
      `    const orders = ((await this.read("/v2/orders", query)) as Json[]).map(parseOrder);
    if (status === "open") this.tellLargeOpenPage(orders, readName, page);
    return orders;
  }

  // Records only, never throws, never awaited, changes nothing in \`orders\`: see LargeOpenPage.
  private tellLargeOpenPage(orders: readonly Order[], readName: string | undefined, page: number): void {
    try {
      let legs = 0;
      for (const o of orders) legs += o.legs.length;
      const total = orders.length + legs;
      if (total < OPEN_ORDERS_ALERT_LEGS) return;
      const r: unknown = this.onLargeOpenPage?.({ read: readName ?? UNNAMED_OPEN_READ, parents: orders.length, legs, total, page });
      if (r && typeof (r as { then?: unknown }).then === "function") (r as Promise<unknown>).then(undefined, () => undefined);
    } catch {
      /* records only: an observer must never break a read */
    }
  }
`,
    ],
    [
      `  async listOrdersPaged(status: "open" | "closed" | "all", afterIso: string, maxPages = 20): Promise`,
      `  async listOrdersPaged(status: "open" | "closed" | "all", afterIso: string, maxPages = 20, readName?: string): Promise`,
    ],
    [`      const page = await this.listOrders(status, cursor);`, `      const page = await this.listOrders(status, cursor, readName, pages + 1);`],
  ],
  "sells.ts": [
    [`this.d.broker.listOrdersPaged("open", FAR_PAST, 1);`, `this.d.broker.listOrdersPaged("open", FAR_PAST, 1, "the check before a stop raise");`],
    [`const readOpen = () => this.d.broker.listOrdersPaged("open", FAR_PAST, 5);`, `const readOpen = () => this.d.broker.listOrdersPaged("open", FAR_PAST, 5, "the sale gate's check");`],
    [`const read = () => this.d.broker.listOrdersPaged("open", FAR_PAST, 5);`, `const read = () => this.d.broker.listOrdersPaged("open", FAR_PAST, 5, "a sale's own look (close-out, flatten, loss stop or missing-exit sale)");`],
  ],
  "closeout.ts": [[`listOrdersPaged("open", "2000-01-01T00:00:00Z", 5)`, `listOrdersPaged("open", "2000-01-01T00:00:00Z", 5, "the close-out's wait for its own sales")`]],
  "risk.ts": [
    [`listOrdersPaged("open", FAR_PAST_ISO, 5)`, `listOrdersPaged("open", FAR_PAST_ISO, 5, "the start-up protection check")`],
    [`(await d.broker.listOrders("open")).find((y) => y.clientOrderId === stop)`, `(await d.broker.listOrders("open", undefined, "the status check of a timed-out stop")).find((y) => y.clientOrderId === stop)`],
    [`(await d.broker.listOrders("open")).find((y) => y.clientOrderId === f.stopClientOrderId)`, `(await d.broker.listOrders("open", undefined, "the look for a fresh stop at its time limit")).find((y) => y.clientOrderId === f.stopClientOrderId)`],
    [`const open = await d.broker.listOrders("open");`, `const open = await d.broker.listOrders("open", undefined, "the check for unfilled entries while stopped");`],
  ],
  "commands.ts": [
    [`const open = await this.d.broker.listOrders("open");`, `const open = await this.d.broker.listOrders("open", undefined, "a command's cancel of unfilled entries");`],
    [`(await this.d.broker.listOrders("open")).length`, `(await this.d.broker.listOrders("open", undefined, "the load afternoon check")).length`],
  ],
  "worker.ts": [[`(await this.d.broker.listOrders("open")).length`, `(await this.d.broker.listOrders("open", undefined, "the mid-day re-screen's check that the account is flat")).length`]],
  "main.ts": [
    [`import { OrderStream } from "./order-stream.ts";\n`, `import { OrderStream } from "./order-stream.ts";\nimport { OpenOrdersGuard } from "./open-orders-guard.ts";\n`],
    [`onRiddenStall: (info) => onRidden(info) });`, `onRiddenStall: (info) => onRidden(info), onLargeOpenPage: (info) => openOrdersGuard.seen(info) });`],
    [
      `// \`priceCeilingUsd\` (Michael's request of 2026-12-02)`,
      `// The open-orders page guard (Michael's decision of 2026-12-21, night; records and one alert a day only): it writes its own rows, one at a time,
// redacted like every stored row, so they never take more than one of the pool's connections (open-orders-guard.ts).
const openOrdersGuard = new OpenOrdersGuard({
  log,
  storeRow: (event, fields) => store.addEvent("warn", event, JSON.parse(redact(JSON.stringify(fields)))),
  store,
  post: (text) => bot.post("alerts", text),
  now: () => new Date(),
});

// \`priceCeilingUsd\` (Michael's request of 2026-12-02)`,
    ],
  ],
};
for (const [file, list] of Object.entries(edits)) {
  let t = readFileSync(SRC + file, "utf8");
  for (const [a, b] of list) {
    if (t.split(a).length !== 2) throw new Error(`${file}: ${t.split(a).length - 1} matches for ${a.slice(0, 80)}`);
    t = t.replace(a, () => b);
  }
  writeFileSync(SRC + file, t);
  console.log("ok", file);
}
