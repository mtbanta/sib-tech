// A worker wired to fakes with a movable clock, shared by the day and limits-flow tests.
import { Worker, type StreamLike } from "../src/worker.ts";
import { Governor } from "../src/governor.ts";
import { MemoryStore, type Store } from "../src/store.ts";
import type { Trade } from "../src/stream.ts";
import type { TradeUpdate } from "../src/order-stream.ts";
import type { FullBroker } from "../src/broker.ts";
import { FakeBroker, FakeBot, settings } from "./helpers.ts";

export const D = "2026-11-02";
// "HH:MM:SS" means that time (UTC) on D; a full ISO string is taken as it is.
export const z = (t: string) => new Date(t.includes("T") ? t : `${D}T${t}Z`);
export const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

export function rig<B extends FullBroker = FakeBroker, S extends Store = MemoryStore>(opts: { store?: S; bot?: FakeBot; broker?: B; sleep?: (ms: number) => Promise<void>; governor?: Governor; liveList?: string[]; log?: (level: string, event: string, data?: Record<string, unknown>) => void; simClock?: { simMs: number; advanceTo(ms: number): void }; orderStream?: boolean; midday?: boolean; loadAfternoon?: boolean; closeoutMinutes?: number; firstEntryMinutes?: number; latestQuotes?: (symbols: string[]) => Promise<ReadonlyMap<string, { bid: number; ask: number; atMs: number }>>; screenSkips?: Array<{ symbol: string; lastClose: number }>; middayPause1?: number; middayPause2?: number | null; liveListSize?: number; liveListTime?: number; trendPreset?: "conservative" | "aggressive"; watchSet?: (o?: { priceCeilingUsd?: number }) => Promise<{ symbols: string[]; names: Record<string, string>; passFloor: number }>; openWatch?: any; pauseWatch?: any; streamSetSymbols?: boolean; screen?: (o?: { load?: boolean; priceCeilingUsd?: number }) => Promise<{ symbols: string[]; names: Record<string, string>; skippedForPrice?: Array<{ symbol: string; lastClose: number }>; newestBarDate?: string | null }> } = {}) {
  const store = (opts.store ?? new MemoryStore()) as S;
  const broker = (opts.broker ?? new FakeBroker()) as B;
  const bot = opts.bot ?? new FakeBot();
  let fixed = z("12:00:00");
  // With `simClock` the worker's clock is the simulated broker's own (it moves during the broker's simulated pauses too).
  const sim = opts.simClock;
  const getNow = () => (sim ? new Date(sim.simMs) : fixed);
  // Timers (the entry wait, the sync brought forward by a stop's cancel) run on the rig's clock: each fires when the clock passes it.
  const timers: Array<{ due: number; fn: () => void }> = [];
  const runTimers = () => {
    for (;;) {
      timers.sort((a, b) => a.due - b.due);
      const t = timers[0];
      if (!t || t.due > getNow().getTime()) return;
      timers.shift();
      t.fn();
    }
  };
  const setNow = (d: Date) => { if (sim) sim.advanceTo(d.getTime()); else fixed = d; runTimers(); };
  const governor = opts.governor ?? new Governor(() => getNow().getTime());
  const pings: string[] = [];
  let onTrade: (t: Trade) => void = () => undefined;
  // Release B: a fake of Alpaca's live order updates (only when `orderStream` is set, as main.ts always provides one).
  let onUpdate: ((u: TradeUpdate) => void) | null = null;
  // Michael's mid-day build of 2026-11-16 (item 1): the stream's status, and the worker's status listener.
  let orderStatus = "live";
  let onOrderStatus: ((status: string) => void) | null = null;
  let orderStreamStarts = 0;
  let orderStreamStops = 0;
  let streamStarts = 0;
  let streamStops = 0;
  let screens = 0;
  const streamSymbols: string[][] = [];
  const setSymbolsCalls: string[][] = [];
  const screenOpts: Array<{ load?: boolean; priceCeilingUsd?: number } | undefined> = [];
  const worker = new Worker({
    // Michael's night build request of 2026-11-16, item 4: `closeoutMinutes` sets the close-out setting (default 5).
    settings: { ...settings, ...(opts.closeoutMinutes === undefined ? {} : { closeoutMinutesBeforeClose: opts.closeoutMinutes }), ...(opts.firstEntryMinutes === undefined ? {} : { firstEntryMinutesAfterOpen: opts.firstEntryMinutes }), ...(opts.middayPause1 === undefined ? {} : { middayPause1Minutes: opts.middayPause1 }), ...(opts.middayPause2 === undefined ? {} : { middayPause2Minutes: opts.middayPause2 }), ...(opts.liveListSize === undefined ? {} : { liveListSize: opts.liveListSize }), ...(opts.liveListTime === undefined ? {} : { liveListTime: opts.liveListTime }), ...(opts.trendPreset === undefined ? {} : { trendPreset: opts.trendPreset }) }, broker, store, bot, governor,
    now: getNow,
    ping: async (k) => (pings.push(k), true),
    // Request A of 2026-12-06: `screen` replaces the fixed answer (the re-screen tests give each screen its own list).
    buildLiveList: async (o?: { load?: boolean; priceCeilingUsd?: number }) => opts.screen ? (screens++, screenOpts.push(o), opts.screen(o)) : (screens++, screenOpts.push(o), { ...(opts.liveList ? { symbols: opts.liveList, names: {} as Record<string, string> } : { symbols: ["AAA", "BBB"], names: { AAA: "Alpha Corp", BBB: "Beta" } as Record<string, string> }), ...(opts.screenSkips ? { skippedForPrice: opts.screenSkips } : {}) }),
    makeStream: (symbols, cb): StreamLike => {
      onTrade = cb;
      streamSymbols.push([...symbols]);
      // Piece 3: with `streamSetSymbols`, the fake stream switches its names in place (as TradeStream does).
      return { start: () => void streamStarts++, stop: () => void streamStops++, status: () => "live", ...(opts.streamSetSymbols ? { setSymbols: (s: readonly string[]) => void setSymbolsCalls.push([...s]) } : {}) };
    },
    ...(opts.watchSet ? { buildWatchSet: opts.watchSet } : {}),
    ...(opts.openWatch ? { openWatch: opts.openWatch } : {}),
    ...(opts.pauseWatch ? { pauseWatch: opts.pauseWatch } : {}),
    sleep: opts.sleep ?? (async () => undefined),
    setTimer: (fn: () => void, ms: number) => { const h = { due: getNow().getTime() + ms, fn }; timers.push(h); return h; },
    clearTimer: (h: unknown) => { const i = timers.indexOf(h as { due: number; fn: () => void }); if (i >= 0) timers.splice(i, 1); },
    log: opts.log as any,
    ...(opts.midday === false ? { middayCycle: false } : {}),
    ...(opts.loadAfternoon ? { loadAfternoon: true } : {}),
    // The moved take-profit (2026-11-18): market-data quotes for the moves (unset: no moves, as before).
    ...(opts.latestQuotes ? { latestQuotes: opts.latestQuotes } : {}),
    ...(opts.orderStream ? { makeOrderStream: (cb: (u: TradeUpdate) => void, st?: (status: string) => void): StreamLike => { onUpdate = cb; onOrderStatus = st ?? null; return { start: () => void orderStreamStarts++, stop: () => void orderStreamStops++, status: () => orderStatus }; } } : {}),
  });
  return {
    store, broker, bot, worker, pings, governor,
    at: async (t: string) => { setNow(z(t)); await worker.tick(); await settle(); },
    // Moves the clock without running a pass (to start a pass that never finishes with `void worker.tick()`).
    setNow: (t: string) => { setNow(z(t)); },
    trade: async (symbol: string, price: number, t: string) => { setNow(z(t)); onTrade({ symbol, price, size: 100, time: z(t).toISOString() }); await settle(); },
    // Feeds a run of trades for one symbol, one per second from a start time: enough for the busy placeholder to signal.
    ramp: async (symbol: string, prices: number[], startT: string) => { for (let i = 0; i < prices.length; i++) { setNow(new Date(z(startT).getTime() + i * 1000)); onTrade({ symbol, price: prices[i]!, size: 100, time: getNow().toISOString() }); await settle(); } },
    counts: () => ({ streamStarts, streamStops, screens, orderStreamStarts, orderStreamStops }),
    streamSymbols,
    setSymbolsCalls,
    timers: () => timers.map((t) => t.due),
    // Sets the fake order stream's status and tells the worker (a drop is "reconnecting", then "live" again).
    orderStreamStatus: async (status: string) => { orderStatus = status; onOrderStatus?.(status); await settle(); },
    // Delivers one live order update to the worker (release B), then lets it finish.
    orderUpdate: async (u: TradeUpdate) => { if (!onUpdate) throw new Error("no order stream connected"); onUpdate(u); await settle(); },
    screenOpts,
    said: (ch: string) => bot.posts.filter((p) => p.channel === ch).map((p) => p.text),
    ownerSays: (text: string, t: string) => bot.say(text, z(t)),
  };
}

