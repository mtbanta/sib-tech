// Test helper for oversize-refusal-2026-12-21.test.ts (Michael's request of 2026-12-21, about 9:30 PM CT, entry 222 of
// builds/c2-decisions-in-force.md: "confirm that when Alpaca refuses a sale as too large, the stack's existing path recovers correctly").
// The WHOLE worker (order sync, protection loop, loss stop, close-outs and their retries) against the simulated Alpaca, on a clock moved 25 ms at a
// time. Every pause of the worker takes its simulated time, and so does all it waits for: 100 ms a request to Alpaca (a guess near the 50 to 244 ms
// measured on paper), 100 ms a read or post at Discord (a guess), 25 ms a database call that the worker's own copy (caching-store.ts, as main.ts
// uses it) does not answer (a write took a median 25 ms on paper). So the times read here are the code's own, plus those. The time before a pass
// reaches its order sync matters: the pass compares the time it STARTED with the time the last sync started, so any time spent before it (the
// command read, the day's record, the account view) makes a sync due after 10 s wait for the next pass: 15 s. Not a test file. Paper trading only.
//
// The fault: at the moment a sell of the stock reaches Alpaca, after every check of ours, some of its shares leave ("exit": its own take-profit
// fills late and says so; "hand": sold by hand, only the holding falls). The simulator itself then refuses the sell for its size. The words and
// the 403 are Alpaca's own measured on 2026-11-17 (code 40310000, build-c2-log-archive-1.md, "Test A, close-position with the bracket legs
// open"), but for a close whose shares an open order held; that a plain sell larger than the holding is answered the same way is a GUESS (live
// test checklist, item 4).
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { AlpacaError } from "../wt-refuse/stacks/cyrus/src/alpaca-trading.ts";
import { CachingStore } from "../wt-refuse/stacks/cyrus/src/caching-store.ts";
import { EXIT_PAIR_PHASE } from "../wt-refuse/stacks/cyrus/src/exit-pair.ts";
import { clientOrderIdFor } from "../wt-refuse/stacks/cyrus/src/gate.ts";
import { MemoryStore, setPhase } from "../wt-refuse/stacks/cyrus/src/store.ts";
import { SimBroker } from "../wt-refuse/stacks/cyrus/test/sim-broker.ts";
import { D, rig } from "../wt-refuse/stacks/cyrus/test/rig.ts";

export const KINDS = ["missing exit", "quick", "stuck retry", "fresh stop", "exit pair", "loss stop", "loss stop re-sell", "flatten", "mid-day close-out", "regular close-out"] as const;
export type Kind = (typeof KINDS)[number];
export interface Fault { held: number; left: number; cause?: "exit" | "hand"; staleMs?: number; status?: 403 | 422; others?: number; lagMs?: number; beforeMs?: number; passMs?: number; trouble?: Trouble; troubleMs?: number }
// Trouble near the close (with the regular close-out), so that the broker-only emergency close-out is asked: the pass hangs on a command read from
// 3 minutes before the close-out's time; the database stops answering then; or that and a worker that holds no copy of today's record.
// `troubleMs`: it ends this long after the refusal (absent: never).
export type Trouble = "pass stuck" | "database down" | "database down, no copy of the day";

const STEP = 25;
const DISCORD_MS = 100;
const DATABASE_MS = 25;
const SYM = "AAA";
const WORKING = new Set(["new", "accepted", "held", "partially_filled"]);
// Every request the worker makes in these runs (listOrdersPaged asks listOrders once a page).
const REQUESTS = ["getClock", "getAccount", "getAccountConfig", "setAccountConfig", "listPositions", "listOrders", "listOrdersWindow", "findOrderByClientId", "getOrderById", "submitSell", "cancelOrder", "cancelAllOrders"] as const;
const DATABASE = ["getControl", "setControl", "getDay", "createDay", "updateDay", "insertOrder", "updateOrder", "getOrder", "listOrders", "recentDays", "daysFrom", "addRefusal", "listRefusals", "addEvent"] as const;
const settle = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

export async function scenario(kind: Kind, f: Fault, runMs = 40_000) {
  const sim = new SimBroker(Date.UTC(2026, 10, 1, 22, 0));
  const logs: Array<{ level: string; event: string; data: any; at: number }> = [];
  const sleepers: Array<{ at: number; go: () => void }> = [];
  let timed = false; // the set-up runs at once; from the scenario on, every pause and request takes its time
  const after = (ms: number) => new Promise<void>((go) => void sleepers.push({ at: sim.simMs + ms, go }));
  const db = new MemoryStore();
  const store = new CachingStore(db, () => sim.simMs);
  const r = rig<SimBroker, CachingStore>({ store, broker: sim, simClock: sim, orderStream: true, sleep: (ms) => (timed ? after(ms) : sim.sleep(ms)), log: (level, event, data) => void logs.push({ level, event, data, at: sim.simMs }) });
  const w = r.worker as any;
  (globalThis as any).peek = () => ({ early: true, now: new Date(sim.simMs).toISOString(), inflight: [...w.inflight], ticking: w.ticking, last: logs.slice(-5) });
(globalThis as any).mark = 1; /* 1 */   await r.at("2026-11-01T22:10:00Z");
  r.ownerSays("trades 20\nposition 300\napprove", "2026-11-01T22:20:00Z");
(globalThis as any).mark = 2; /* 2 */   await r.at("2026-11-01T22:20:10Z");
(globalThis as any).mark = 3; /* 3 */   for (const t of ["14:15:00", "14:25:00", "14:30:05"]) await r.at(t);

  const at = kind === "mid-day close-out" ? "16:29:50" : f.trouble ? "20:52:00" : kind === "regular close-out" ? "20:54:50" : "15:00:00";
  if (kind === "regular close-out") {
(globalThis as any).mark = 4; /* 4 */     await r.at("16:30:00"); // the mid-day close-out, flat
(globalThis as any).mark = 5; /* 5 */     await settle(200);
  }
  sim.advanceTo(Date.parse(`${D}T${at}Z`) - 6_000);
  const remainder = kind === "fresh stop" || kind === "exit pair";
(globalThis as any).mark = 6; /* 6 */   if (kind === "exit pair") await setPhase(r.store, D, EXIT_PAIR_PHASE, "on");
  const buy = async (symbol: string, qty: number) => {
    const id = clientOrderIdFor(D, symbol, 1);
(globalThis as any).mark = 7; /* 7 */     await sim.submitEntry({ symbol, qty, stopPrice: 45, takeProfitPrice: 55, referencePrice: 50, clientOrderId: id });
    sim.fillEntry(id, 50);
(globalThis as any).mark = 8; /* 8 */     await r.store.insertOrder({ clientOrderId: id, tradeDate: D, symbol, qty, referencePrice: 50, stopPrice: 45, takeProfitPrice: 55, status: "filled", alpacaOrderId: null, filledQty: qty, filledAvgPrice: 50, note: null, createdAt: new Date(sim.simMs - 1_000).toISOString() });
    return id;
  };
  const id = await buy(SYM, remainder ? f.held + 1 : f.held);
(globalThis as any).mark = 9; /* 9 */   for (let i = 0; i < (f.others ?? 0); i++) await buy(`B${"BCDEFGHIJKLMNOPQRSTUVWXYZ"[i]}`, 5);
  sim.advance(6_000);
  const entry = sim.orders.find((o) => o.clientOrderId === id)!;

  // ---- time ----
  const lag = f.lagMs ?? 100;
  const real: Record<string, (...a: any[]) => Promise<any>> = {};
  for (const m of REQUESTS) {
    real[m] = (sim as any)[m].bind(sim);
    (sim as any)[m] = async (...a: any[]) => {
(globalThis as any).mark = 10; /* 10 */       if (timed) await after(lag / 2); // it reaches Alpaca halfway
      const x = await Promise.resolve(real[m]!(...a)).then((v) => ({ v }), (err) => ({ err }));
(globalThis as any).mark = 11; /* 11 */       if (timed) await after(lag / 2);
      if ("err" in x) throw x.err;
      return x.v;
    };
  }

  let down = false;
  for (const m of DATABASE) {
    const call = (db as any)[m].bind(db);
    (db as any)[m] = async (...a: any[]) => {
(globalThis as any).mark = 12; /* 12 */       if (timed) await after(DATABASE_MS);
      if (down) throw new Error("the database is unreachable (test)");
      return call(...a);
    };
  }
  let hung = false;
  let answers: () => void = () => undefined;
  const answered = new Promise<void>((go) => (answers = go));
  for (const m of ["post", "commandMessagesAfter", "latestCommandMessageId"] as const) {
    const call = (r.bot as any)[m].bind(r.bot);
    (r.bot as any)[m] = async (...a: any[]) => {
(globalThis as any).mark = 13; /* 13 */       if (timed) await after(DISCORD_MS / 2);
(globalThis as any).mark = 14; /* 14 */       if (hung && m !== "post") await answered; // no answer until the trouble ends
      const x = await call(...a);
(globalThis as any).mark = 15; /* 15 */       if (timed) await after(DISCORD_MS / 2);
      return x;
    };
  }
  // What a positions read is made for: a sale's own (inside a sale, or the sell gate's check of a sell), or anything else of the worker's.
  const within = new AsyncLocalStorage<"sale">();
  for (const [o, m] of [[w.liquidator, "flatten"], [w.sellGate, "read"]] as const) {
    const call = o[m].bind(o);
    o[m] = (...a: any[]) => within.run("sale", () => call(...a));
  }

  // ---- the fault ----
  const asks: Array<{ at: number; qty: number; type: "market" | "stop" | "pair"; ok: boolean; status?: number }> = [];
  const saleReads: number[] = [];
  const anyReads: number[] = [];
  let armed = false;
  let heldBack = false; // an earlier refusal of another kind, so the fault hits the retry
  let goneAt = Infinity;
  let old: any = null;
  const leave = async () => {
    armed = false;
    goneAt = sim.simMs;
    const on = sim.bucketOn;
    sim.bucketOn = false;
    old = (await positions()).find((p: any) => p.symbol === SYM);
    sim.bucketOn = on;
    const n = sim.heldQty(SYM) - f.left;
    (sim as any).removeShares(SYM, n, 55);
    if ((f.cause ?? "hand") === "exit") {
      const tp = entry.legs.find((l) => l.type === "limit")!;
      tp.filledQty += n;
      tp.filledAvgPrice = 55;
      if (tp.filledQty >= tp.qty) tp.status = "filled";
    }
  };
  const submit = real.submitSell!;
  real.submitSell = async (s: any) => {
    if (s.symbol !== SYM) return submit(s);
    const type = s.takeProfitPrice !== undefined ? "pair" : s.stopPrice !== undefined ? "stop" : "market";
    if (heldBack) throw new AlpacaError("refused for another reason (test)", 403);
(globalThis as any).mark = 16; /* 16 */     if (armed) await leave();
    const ask = { at: sim.simMs, qty: s.qty, type: type as "market", ok: true };
    asks.push(ask);
    try {
      return await submit(s);
    } catch (err) {
      const status = f.status ?? 403;
      Object.assign(ask, { ok: false, status });
      const e = new AlpacaError((err as Error).message, status);
      (e as any).body = JSON.stringify({ code: 40310000, message: (err as Error).message });
      throw e;
    }
  };
  const positions = real.listPositions!;
  real.listPositions = async () => {
    const ps: any[] = await positions();
    if (sim.simMs >= goneAt) (within.getStore() === "sale" ? [saleReads, anyReads] : [anyReads]).forEach((x) => x.push(sim.simMs));
    // Alpaca's positions answer itself still shows the old count for a while (the sells are judged by the real one).
    return sim.simMs >= goneAt && sim.simMs < goneAt + (f.staleMs ?? 0) ? [...ps.filter((p) => p.symbol !== SYM), structuredClone(old)] : ps;
  };

  // ---- what covers the shares, looked at every step ----
  const spans = { none: 0, longest: 0, run: 0, selling: 0 };
  let endedAt: number | null = null;
  let stopAt: number | null = null;
  const look = () => {
    if (goneAt === Infinity) return;
    const held = sim.heldQty(SYM);
    const live = (o: any) => WORKING.has(o.status);
    const stop = sim.orders.flatMap((o) => [o, ...o.legs]).some((o) => o.symbol === SYM && o.side === "sell" && o.type === "stop" && live(o) && o.qty - o.filledQty >= held);
    const sale = sim.orders.some((o) => o.symbol === SYM && o.side === "sell" && o.type === "market" && live(o));
    if (stop) stopAt ??= sim.simMs;
    if (held <= 0) endedAt ??= sim.simMs;
    if (held > 0 && !stop) {
      spans.none += STEP;
      spans.run += STEP;
      spans.longest = Math.max(spans.longest, spans.run);
      if (sale) spans.selling += STEP;
    } else spans.run = 0;
  };
  let lastPass = sim.simMs - (f.passMs ?? 0); // `passMs`: how long before this the last pass started
  // The worker's own work is let through (8 turns of Node's loop) on a step where a wait, a timer or a pass came due, at the start of a run, and
  // on the two steps after it; on any other step nothing is under way. (Letting it through on every step gave the same outcomes, about twice as slow.)
  let busy = 3;
  const step = async () => {
    if (r.timers().some((due) => due <= sim.simMs + STEP)) busy = 3;
    r.setNow(new Date(sim.simMs + STEP).toISOString());
    for (const s of sleepers.filter((x) => x.at <= sim.simMs)) {
      sleepers.splice(sleepers.indexOf(s), 1);
      s.go();
      busy = 3;
    }
    if (sim.simMs - lastPass >= 5_000) {
      lastPass = sim.simMs;
      void r.worker.tick(); // the worker's pass every 5 s, never waited for
      busy = 3;
    }
(globalThis as any).mark = 17; /* 17 */     if (busy > 0) await settle();
    busy--;
    look();
  };
  (globalThis as any).peek = () => ({ now: new Date(sim.simMs).toISOString(), timed, sleepers: sleepers.length, inflight: [...w.inflight], ticking: w.ticking });
  const run = async (ms: number, done: () => boolean = () => false) => {
    busy = 3; // what was started since the last run
(globalThis as any).mark = 18; /* 18 */     for (const end = sim.simMs + ms; sim.simMs < end && !done(); ) await step();
  };

  // ---- start the path ----
  timed = true;
  const from = { posts: r.bot.posts.length, events: db.events.length, logs: logs.length };
  const loseExits = () => {
    for (const l of entry.legs) Object.assign(l, { status: "canceled", canceledAt: new Date(sim.simMs).toISOString() });
  };
  // `beforeMs`: the worker runs this long first, so the loss falls at another moment of its 5 s pass and 10 s order sync.
(globalThis as any).mark = 19; /* 19 */   if (f.beforeMs) await run(f.beforeMs);
  const lossLine = () => void r.store.updateDay(D, { dayStartEquity: 1_000_000 });
  if (f.trouble === "pass stuck") hung = true;
  else if (f.trouble) down = true;
  if (f.trouble === "database down, no copy of the day") Object.assign(w, { lastDay: null, sessionForSync: null }); // as after a restart
  if (kind === "missing exit" || kind === "quick" || kind === "stuck retry") loseExits();
  if (remainder) sim.partialTakeProfit(id, 1, 55);
  if (kind === "stuck retry" || kind === "loss stop re-sell") {
    heldBack = true;
    if (kind === "loss stop re-sell") lossLine();
    const tried = () => logs.slice(from.logs).filter((x) => x.event === "sell_failed").length;
(globalThis as any).mark = 20; /* 20 */     await run(60_000, () => tried() >= (kind === "stuck retry" ? 4 : 1)); // the missing-exit sale's 3 rounds, then a one-round retry
    assert.ok(tried() >= 1, "refused for another reason first");
(globalThis as any).mark = 21; /* 21 */     await run(300);
    heldBack = false;
  }
  armed = true;
  if (kind === "quick") void w.fastLostExit(id, SYM, sim.simMs);
  if (kind === "loss stop") lossLine();
  if (kind === "flatten") r.ownerSays("flatten", new Date(sim.simMs).toISOString());
(globalThis as any).mark = 22; /* 22 */   await run(f.trouble ? 240_000 : 60_000, () => goneAt < Infinity);
  assert.ok(goneAt < Infinity, `${kind}: its sell reached Alpaca`);
  if (f.troubleMs !== undefined) {
(globalThis as any).mark = 23; /* 23 */     await run(f.troubleMs);
    down = hung = false;
    answers();
  }
(globalThis as any).mark = 24; /* 24 */   await run(runMs - (f.troubleMs ?? 0));

  const s = (ms: number | null | undefined) => (ms === null || ms === undefined ? null : Math.round((ms - goneAt) / 10) / 100);
  const sold = asks.filter((x) => x.ok && x.type === "market");
  const refused = asks.filter((x) => !x.ok);
  const good = asks.find((x) => x.ok);
  return {
    sim, r, w, kind, f, id, asks, sold, refused,
    held: sim.heldQty(SYM),
    account: sim.positionsCount(),
    refusedAt: new Date(goneAt).toISOString(),
    endedAt: new Date(sim.simMs).toISOString(),
    // Seconds after the refusal.
    rereadS: s(saleReads.find((x) => x > goneAt)), // the first positions read a sale made for itself after it
    accountReadS: s(anyReads.find((x) => x > goneAt)), // the first by any part of the worker (the account view's routine refresh too)
    nextOrderS: s(good?.at),
    goneS: s(endedAt),
    stopS: s(stopAt),
    bareS: spans.longest / 1_000,
    sellingS: spans.selling / 1_000,
    rows: logs.slice(from.logs),
    events: db.events.slice(from.events) as Array<{ level: string; event: string; data?: any }>,
    posts: r.bot.posts.slice(from.posts).map((p) => `${p.channel}: ${p.text}`), // every channel, in order
    pings: r.pings,
    alerts: r.bot.posts.slice(from.posts).filter((p) => p.channel === "alerts").map((p) => p.text),
    commands: r.bot.posts.slice(from.posts).filter((p) => p.channel === "commands").map((p) => p.text),
    trying: () => ({ stuck: w.syncMemory.stuck.size, wakes: w.loop.pendingWakes().size, liquidating: w.liquidator.isLiquidating() }),
  };
}
export type Outcome = Awaited<ReturnType<typeof scenario>>;
