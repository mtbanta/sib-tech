// A small fake Alpaca for the two paper tests (tools/paper-tests-core.mjs), on the trail trials' virtual clock. No network, no real time.
// What it copies was measured on paper: a replace answers with a new order naming the old one; an exit's sale cancels its sibling about 2 ms later;
// a sell larger than what is free is refused with 403, code 40310000. What it can be told to do otherwise (take such a sell) is made up.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { PaperTestRunner } from "../tools/paper-tests-core.mjs";
import { VirtualClock } from "./trail-trials-fake.ts";

const FINAL = new Set(["filled", "canceled", "expired", "rejected", "replaced"]);
const START = Date.parse("2026-12-28T18:35:00Z"); // Monday, 12:35 PM Central
const CLOSE = Date.parse("2026-12-28T21:00:00Z");
export const yesFor = (test: string, market = false) => `Discord commands, 12:20 PM CT on 2026-12-27: Yes, run ${test} once on 2026-12-28${market ? " and include the market sell for 2" : ""}.`;

export interface Fault {
  when: (r: any) => boolean;
  // "lost": it reaches Alpaca, the answer does not come back; "dropped": it never reaches Alpaca.
  what: "lost" | "dropped" | "refuse" | "500" | "429" | "404" | "408";
  times?: number;
}

export class Fake {
  clock = new VirtualClock(START);
  orders = new Map<string, any>();
  pos = 0;
  extraPositions: any[] = [];
  log: Array<{ t: number; method: string; path: string; body: any }> = [];
  faults: Fault[] = [];
  flyStates: any = [{ state: "stopped" }];
  flyReads = 0;
  open = true;
  closeAt = CLOSE;
  noShorting: any = true;
  bid = 49.5;
  quoteAgeMs = 500;
  linked = true;
  linkDelayMs = 2;
  clockOffMs = 0;
  buyFills = true;
  exitFills = true;
  oversize: "refuse" | "price" | "other-403" | "short-422" | "take" | "take-and-reject" = "refuse";
  takeFrom = 1; // the oversize sell from which `oversize` applies; earlier ones are refused as measured
  takenFills = 2; // how many of a taken market sell for 2 fill
  cancelWorks = true;
  posUnread = false;
  posShort = false; // positions give a short as side "short" with a plain number
  private seen = 0;
  private n = 0;
  private due: Array<{ at: number; go: () => void }> = [];

  mk(x: any): any {
    const o = { id: `00000000-0000-4000-8000-${String(++this.n).padStart(12, "0")}`, symbol: "BAC", filled_qty: "0", status: "new", order_class: "", parent: null, created_at: new Date(this.clock.t).toISOString(), submitted_at: new Date(this.clock.t).toISOString(), ...x };
    this.orders.set(o.id, o);
    return o;
  }
  live = (o: any): boolean => !FINAL.has(o.status);
  private later(ms: number, go: () => void): void {
    this.due.push({ at: this.clock.t + ms, go });
  }
  private work(): void {
    for (const x of this.due.filter((d) => d.at <= this.clock.t).sort((a, b) => a.at - b.at)) {
      this.due.splice(this.due.indexOf(x), 1);
      x.go();
    }
  }
  private fill(o: any, qty: number): void {
    if (!this.live(o)) return;
    this.pos += o.side === "buy" ? qty : -qty;
    const done = Number(o.filled_qty) + qty;
    Object.assign(o, { filled_qty: String(done), filled_avg_price: String(this.bid), status: done >= Number(o.qty) ? "filled" : "partially_filled", filled_at: new Date(this.clock.t).toISOString() });
    if (o.side === "sell" && o.parent && this.linked) this.sibling(o);
  }
  private sibling(o: any): void {
    for (const s of this.orders.values()) if (s.parent === o.parent && s.id !== o.id && this.live(s)) Object.assign(s, { status: "canceled", canceled_at: new Date(this.clock.t + this.linkDelayMs).toISOString() });
  }
  out(o: any): any {
    const { parent: _p, ...rest } = o;
    const legs = [...this.orders.values()].filter((x) => x.parent === o.id && x.status !== "replaced").map((x) => this.out(x));
    return structuredClone({ ...rest, legs: legs.length ? legs : null });
  }
  private cross(o: any): void {
    if (o.type === "limit" && o.side === "sell" && Number(o.limit_price) <= this.bid && this.exitFills) this.later(700, () => this.fill(o, Number(o.qty) - Number(o.filled_qty)));
  }
  private post(b: any): { status: number; json: any } {
    if ([...this.orders.values()].some((o) => o.client_order_id === b.client_order_id)) return { status: 422, json: { message: "client_order_id must be unique" } };
    if (b.side === "buy") {
      const o = this.mk({ ...b, take_profit: undefined, stop_loss: undefined, status: "accepted" });
      if (b.take_profit) this.mk({ side: "sell", qty: b.qty, type: "limit", order_class: "bracket", limit_price: b.take_profit.limit_price, status: "held", parent: o.id, client_order_id: `leg-${this.n}` });
      if (b.stop_loss) this.mk({ side: "sell", qty: b.qty, type: "stop", order_class: "bracket", stop_price: b.stop_loss.stop_price, status: "held", parent: o.id, client_order_id: `leg-${this.n}` });
      if (this.buyFills)
        this.later(400, () => {
          this.fill(o, 1);
          for (const l of this.orders.values()) if (l.parent === o.id && l.type === "limit") l.status = "new";
        });
      return { status: 200, json: this.out(o) };
    }
    const reserved = Math.max(0, ...[...this.orders.values()].filter((o) => o.side === "sell" && this.live(o)).map((o) => Number(o.qty) - Number(o.filled_qty)));
    const free = this.pos - reserved;
    if (Number(b.qty) > free) {
      this.seen++;
      const how = this.seen >= this.takeFrom ? this.oversize : "refuse";
      if (how === "refuse") return { status: 403, json: { code: 40310000, message: `insufficient qty available for order (requested: ${b.qty}, available: ${free})`, symbol: b.symbol, available: String(free), existing_qty: String(this.pos), related_orders: ["x"], account_id: "SECRETACCT99" } };
      if (how === "other-403") return { status: 403, json: { code: 40310000, message: "insufficient buying power" } };
      if (how === "short-422") return { status: 422, json: { code: 42210000, message: "short selling is not allowed for this account" } };
      if (how === "price") return { status: 422, json: { message: "limit price is too far from the market, account 99SECRET" } };
      const o = this.mk({ ...b, status: "accepted" });
      if (how === "take-and-reject") o.status = "rejected";
      else if (b.type === "market" && this.takenFills) this.fill(o, this.takenFills);
      return { status: 200, json: { ...this.out(o), status: "accepted" } };
    }
    const o = this.mk({ ...b, status: "new" });
    if (b.type === "market") this.later(300, () => this.fill(o, Number(b.qty)));
    return { status: 200, json: this.out(o) };
  }
  private patch(id: string, b: any): { status: number; json: any } {
    const o = this.orders.get(id);
    if (!o || !this.live(o)) return { status: 422, json: { message: "order is not open" } };
    const nu = this.mk({ ...o, id: undefined, ...b, replaces: id });
    nu.id = `00000000-0000-4000-9000-${String(this.n).padStart(12, "0")}`;
    this.orders.set(nu.id, nu);
    this.orders.delete(undefined as any);
    Object.assign(o, { status: "replaced", replaced_by: nu.id, replaced_at: new Date(this.clock.t).toISOString() });
    this.cross(nu);
    return { status: 200, json: this.out(nu) };
  }
  private del(id: string): { status: number; json: any } {
    const o = this.orders.get(id);
    if (!o || !this.live(o)) return { status: 422, json: { message: "order is not cancelable" } };
    o.status = "pending_cancel";
    if (this.cancelWorks)
      this.later(200, () => {
        if (!this.live(o)) return;
        Object.assign(o, { status: "canceled", canceled_at: new Date(this.clock.t).toISOString() });
        if (o.parent) this.sibling(o);
        for (const l of this.orders.values()) if (l.parent === o.id && this.live(l)) l.status = "canceled";
      });
    return { status: 204, json: null };
  }
  private get(path: string): { status: number; json: any } {
    const u = new URL(path, "https://x");
    const all = [...this.orders.values()];
    if (u.pathname === "/v2/clock") return { status: 200, json: { is_open: this.open, timestamp: new Date(this.clock.t + this.clockOffMs).toISOString(), next_close: new Date(this.closeAt).toISOString() } };
    if (u.pathname === "/v2/account/configurations") return { status: 200, json: { no_shorting: this.noShorting } };
    const row = { symbol: "BAC", qty: String(this.posShort ? Math.abs(this.pos) : this.pos), side: this.pos < 0 ? "short" : "long" };
    if (u.pathname === "/v2/positions") return this.posUnread ? { status: 500, json: null } : { status: 200, json: [...(this.pos ? [row] : []), ...this.extraPositions] };
    if (u.pathname === "/v2/positions/BAC") {
      if (this.posUnread) return { status: 500, json: null };
      if (!this.pos) return { status: 404, json: { code: 40410000, message: "position does not exist" } };
      const reserved = Math.max(0, ...all.filter((o) => o.side === "sell" && this.live(o)).map((o) => Number(o.qty) - Number(o.filled_qty)));
      return { status: 200, json: { ...row, qty_available: String(this.pos - reserved) } };
    }
    if (u.pathname === "/v2/orders:by_client_order_id") {
      const o = all.find((x) => x.client_order_id === u.searchParams.get("client_order_id"));
      return o ? { status: 200, json: this.out(o) } : { status: 404, json: { message: "order not found" } };
    }
    if (u.pathname === "/v2/orders") return { status: 200, json: all.filter((o) => this.live(o) && Date.parse(o.submitted_at) > Date.parse(u.searchParams.get("after")!)).map((o) => this.out(o)) };
    const o = this.orders.get(u.pathname.split("/").pop()!);
    return o ? { status: 200, json: this.out(o) } : { status: 404, json: { message: "order not found" } };
  }
  http = async (r: any): Promise<{ status: number; json: any }> => {
    this.log.push({ t: this.clock.t, method: r.method, path: r.path, body: r.body });
    await this.clock.sleep(60);
    this.work();
    if (r.host === "data") return { status: 200, json: { BAC: { latestQuote: { bp: this.bid, ap: this.bid + 0.01, t: new Date(this.clock.t - this.quoteAgeMs).toISOString() } } } };
    const f = this.faults.find((x) => (x.times ?? Infinity) > 0 && x.when(r));
    if (f?.times !== undefined) f.times--;
    if (f?.what === "refuse") return { status: 422, json: { message: "refused by the test" } };
    if (f?.what === "408") return { status: 408, json: { message: "request timeout" } };
    if (f?.what === "404") return { status: 404, json: { message: "not found" } };
    if (f?.what === "500") return { status: 500, json: { message: "error" } };
    if (f?.what === "429") return { status: 429, json: { message: "too many requests" } };
    if (f?.what === "dropped") {
      await this.clock.sleep(5_000);
      throw new Error("timeout");
    }
    const id = r.path.split("?")[0].split("/").pop();
    const a = r.method === "POST" ? this.post(r.body) : r.method === "PATCH" ? this.patch(id, r.body) : r.method === "DELETE" ? this.del(id) : this.get(r.path);
    if (f?.what === "lost") {
      await this.clock.sleep(5_000);
      throw new Error("timeout");
    }
    return a;
  };
}

export function rig(test: string, set: (f: Fake) => void = () => undefined, more: any = {}) {
  const f = new Fake();
  set(f);
  const rows: any[] = [];
  const said: string[] = [];
  const runner = new PaperTestRunner({
    http: f.http,
    fly: async () => {
      f.flyReads++;
      return typeof f.flyStates === "function" ? f.flyStates(f.flyReads) : f.flyStates;
    },
    clock: f.clock,
    nyDate: (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)),
    record: (x: any) => rows.push(structuredClone(x)),
    say: (m: string) => said.push(m),
    scrub: (s: unknown) => String(s ?? ""),
    date: "2026-12-28",
    test,
    symbol: "BAC",
    yes: yesFor(test, more.market),
    ...more,
  });
  const sent = (method: string) => f.log.filter((x) => x.method === method);
  return { f, rows, said, runner, sent, buys: () => sent("POST").filter((x) => x.body.side === "buy"), sells: () => sent("POST").filter((x) => x.body.side === "sell") };
}
export type Rig = ReturnType<typeof rig>;
