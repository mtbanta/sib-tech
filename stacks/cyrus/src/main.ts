// The worker's entry point. Wires the real pieces together and starts the day loop.
// Run from stacks/cyrus:  node src/main.ts     (on Fly.io the same command, with secrets as environment settings)
import { AlpacaData } from "./alpaca-data.ts";
import { AlpacaTrading, type RiddenStall } from "./alpaca-trading.ts";
import { clockWords, loadSettings, secretValues } from "./config.ts";
import { DiscordBot } from "./discord-bot.ts";
import { ping } from "./heartbeat.ts";
import { loadLocalEnv } from "./local-env.ts";
import { describeError, makeLogger } from "./log.ts";
import { makePool, PgStore } from "./pg-store.ts";
import { makeRedactor } from "./redact.ts";
import { DEFAULT_SCREEN, liveListSize, screenLiveList, newestBarDay } from "./screen.ts";
import { SelfMonitor } from "./self-monitor.ts";
import { LOAD_SCREEN } from "./load-mode.ts";
import { TradeStream } from "./stream.ts";
import { OrderStream } from "./order-stream.ts";
import { OpenOrdersGuard } from "./open-orders-guard.ts";
import { fetchUniverseWithNames } from "./universe.ts";
import { CachingStore } from "./caching-store.ts";
import { Governor } from "./governor.ts";
import { RequestBudget } from "./request-budget.ts";
import { makeLogAndStore, type LogAndStore } from "./run-log.ts";
import { makeShutdown } from "./shutdown.ts";
import { FeedAlerter } from "./feed-alert.ts";
import { Worker } from "./worker.ts";
import { ShadowWatch, WATCH_DEFAULT_MAX_PRICE, prefilter } from "./shadow-watch.ts";
import { OpenWatch } from "./after-open.ts";
import { logSettingWarnings, logWorkerStarted, recordStart, releaseLabel } from "./start-note.ts";

loadLocalEnv();
const settings = loadSettings(process.env, { requireDatabase: true });
const redact = makeRedactor(secretValues(settings, process.env));
const log = makeLogger(redact);
// A setting that was not valid fell back to its default (config.ts): its warnings wait in `settings.warnings` and are logged and stored
// once the database has answered (below; start-note.ts), or printed to Fly's log if the start fails before that.

const pool = makePool(settings.supabaseDbUrl!);
// The cache sits in front of the database so the order gate does not wait on it for every decision (see caching-store.ts).
const store = new CachingStore(new PgStore(pool));
const governor = new Governor();
// The redesign of 2026-11-14, part 1: the shared request budget. The client counts every request it sends into it by tag (`onSend`), and
// charges each one to the reservation of the scope it is made in (request-scope.ts).
const budget = new RequestBudget({ remaining: () => governor.budget(), log: (event, fields) => logAndStore?.("info", event, fields) });
// Michael's item 3 of 2026-12-14, evening (records only): a read the client's own tries rode through for 20 s or more is handed to the
// worker's record (set once the worker exists, below; until then such a read is not recorded).
let onRidden: (info: RiddenStall) => void = () => undefined;
const broker = new AlpacaTrading(settings, { onRate: (info) => governor.observe(info), onSend: (path) => budget.onSend(path), onRiddenStall: (info) => onRidden(info), onLargeOpenPage: (info) => openOrdersGuard.seen(info) });
const data = new AlpacaData(settings);
const bot = new DiscordBot(settings, redact);

// Which log lines also go into the database's run log (already redacted). See run-log.ts for why.
const logAndStore: LogAndStore = makeLogAndStore(log, store, redact);

// The open-orders page guard (Michael's decision of 2026-12-21, night; records and alerts only): it writes its own rows,
// redacted like every stored row. Everything it asks of the database (rows, day marks) goes one at a time, so it never takes more than one of the
// pool's connections (open-orders-guard.ts).
const openOrdersGuard = new OpenOrdersGuard({
  log,
  storeRow: (event, fields) => store.addEvent("warn", event, JSON.parse(redact(JSON.stringify(fields)))),
  store,
  post: (text) => bot.post("alerts", text),
  now: () => new Date(),
});

// `priceCeilingUsd` (Michael's request of 2026-12-02): the day's decided largest position, passed by the worker; names whose last
// close is above it are skipped and the list is filled from the remaining names in rank order (screen.ts). Unset: no ceiling.
// The re-screen at each mid-day pause (Michael's request A of 2026-12-06) calls this same function with the same options as the 8:15 screen
// on a normal day. `newestBarDate` (logging only): the newest daily bar it saw.
async function buildLiveList(opts: { load?: boolean; priceCeilingUsd?: number } = {}): Promise<{ symbols: string[]; names: Record<string, string>; skippedForPrice: Array<{ symbol: string; lastClose: number }>; newestBarDate: string | null }> {
  const { symbols: universe, names } = await fetchUniverseWithNames();
  const end = new Date(Date.now() - 16 * 60_000).toISOString(); // free history must be 15 minutes old
  const start = new Date(Date.now() - 12 * 86_400_000).toISOString();
  const bars = await data.dailyBars(universe, start, end, "sip"); // history older than 15 minutes is consolidated and free
  const base = opts.load ? LOAD_SCREEN : DEFAULT_SCREEN; // a load day: 30 cheap, heavily traded names (load-mode.ts)
  // Michael's request A of 2026-12-06: a normal day's list size is the setting LIVE_LIST_SIZE (default 25); a load day stays 30.
  const size = liveListSize(opts.load ? base.listSize : settings.liveListSize, data.feed);
  // Ranked names plus spares, then Alpaca's tradable check in rank order (Michael, 2026-11-12, afternoon), in screen.ts.
  const newestBarDate = newestBarDay(bars); // logging only (the re-screen's row)
  const { symbols, skippedForPrice } = await screenLiveList({ bars, base, size, load: Boolean(opts.load), ...(opts.priceCeilingUsd !== undefined ? { priceCeilingUsd: opts.priceCeilingUsd } : {}), tradable: (s) => broker.assetTradable(s), log: logAndStore });
  return { symbols, skippedForPrice, newestBarDate, names: Object.fromEntries(symbols.filter((s) => names.has(s)).map((s) => [s, names.get(s)!])) };
}

// The after-open list (piece 3; LIVE_LIST_TIME, shipped "off"): the 8:15 watch set (section 3.1 of the screen-after-open proposal), from the same
// universe and daily bars as today's screen, the bulk tradable list (one request) and the floor and size settings.
async function buildWatchSet(opts: { priceCeilingUsd?: number } = {}): Promise<{ symbols: string[]; names: Record<string, string>; passFloor: number }> {
  const { symbols: universe, names } = await fetchUniverseWithNames();
  const end = new Date(Date.now() - 16 * 60_000).toISOString();
  const start = new Date(Date.now() - 12 * 86_400_000).toISOString();
  const bars = await data.dailyBars(universe, start, end, "sip");
  const tradable = await broker.activeTradableSymbols();
  const r = prefilter(bars, tradable, { maxPrice: opts.priceCeilingUsd ?? WATCH_DEFAULT_MAX_PRICE, minDollarVolume: settings.watchMinDollarVolume, size: settings.watchSetSize });
  return { symbols: r.set, passFloor: r.passFloor, names: Object.fromEntries(r.set.filter((s) => names.has(s)).map((s) => [s, names.get(s)!])) };
}

try {
  await store.getControl("startup_check"); // the database must answer before anything else
  await bot.start();
} catch (err) {
  logSettingWarnings(log, settings.warnings); // Fly's log only: the database may be what failed
  log("error", "startup_failed", { error: describeError(err, redact) });
  await ping(settings.healthchecksPingUrl, "fail");
  process.exit(1);
}
// The database has answered: the held setting warnings are logged and stored, each once, before `worker_started`.
logSettingWarnings(logAndStore, settings.warnings);

// The shadow watch (piece 1; logging only; SHADOW_WATCH "off" as shipped: then it reads nothing). Its "not now" is the worker's own view.
let shadowBusy: () => boolean = () => true;
const shadow = new ShadowWatch({
  enabled: settings.shadowWatch,
  watchSetSize: settings.watchSetSize,
  minDollarVolume: settings.watchMinDollarVolume,
  now: () => new Date(),
  log: (level, event, fields) => logAndStore(level, event, fields),
  universe: async () => (await fetchUniverseWithNames()).symbols,
  dailyBars: (symbols, start, end) => data.dailyBars(symbols, start, end, "sip"),
  tradableSymbols: () => broker.activeTradableSymbols(),
  snapshots: (symbols, timeoutMs) => data.snapshotsRaw(symbols, timeoutMs),
  trades: (symbols, startIso, endIso, pageToken, timeoutMs) => data.tradesPageRaw(symbols, startIso, endIso, pageToken, timeoutMs),
  minuteBars: (symbols, startIso, endIso, pageToken, timeoutMs) => data.minuteBarsPageRaw(symbols, startIso, endIso, pageToken, timeoutMs),
  busy: () => shadowBusy(),
});

const listOn = settings.liveListTime !== null;
const openWatch = new OpenWatch({ now: () => new Date(), log: (level, event, fields) => logAndStore(level, event, fields), snapshots: (symbols, timeoutMs) => data.snapshotsRaw(symbols, timeoutMs), busy: () => shadowBusy() });

// Piece 5: one watch per pause window, the same reads and "not now" rules as the open watch.
const pauseWatches = [1, 2].map(() => new OpenWatch({ now: () => new Date(), log: (level, event, fields) => logAndStore(level, event, fields), snapshots: (symbols, timeoutMs) => data.snapshotsRaw(symbols, timeoutMs), busy: () => shadowBusy() }));

const worker = new Worker({
  shadow: settings.shadowWatch ? shadow : undefined,
  ...(listOn ? { buildWatchSet, openWatch, pauseWatch: (n: 1 | 2) => pauseWatches[n - 1]! } : {}),
  settings,
  // The moved take-profit (Michael's decision of 2026-11-18): one market-data read of the latest bid and ask (1 s limit; 68 ms median on paper).
  latestQuotes: (symbols) => data.latestQuotes(symbols),
  broker,
  governor,
  store,
  bot,
  now: () => new Date(),
  ping: (kind) => ping(settings.healthchecksPingUrl, kind),
  buildLiveList,
  budget,
  selfMonitor: new SelfMonitor(),
  // Michael's standing requirement of 2026-11-11: `load afternoon` (fixed in the release of 2026-11-12). This one line is the switch:
  // false turns the command off again (it then answers that it is off and changes nothing).
  loadAfternoon: true,
  makeStream: (symbols, onTrade) => {
    let status = "starting";
    const alerter = new FeedAlerter();
    const s = new TradeStream(settings, symbols, onTrade, (st, detail) => {
      status = st;
      if (st === "auth_failed" || st === "reconnecting") log("warn", "stream", { status: st, detail });
      const msg = alerter.onStatus(st, Date.now());
      if (msg) void bot.post("alerts", msg);
    });
    return { start: () => s.start(), stop: () => s.stop(), status: () => status, setSymbols: (list: string[]) => s.setSymbols(list) };
  },
  // Release B: Alpaca's live order updates, used on a load day only (the worker decides when). A listener: it never sends orders.
  makeOrderStream: (onUpdate, onStatus) => {
    let status = "starting";
    const s = new OrderStream(settings, onUpdate, (st, detail) => {
      status = st;
      onStatus?.(st);
      if (st === "live" || st === "connecting") logAndStore("info", "order_stream", { status: st });
      else if (st !== "stopped") logAndStore("warn", "order_stream", { status: st, detail });
    });
    return { start: () => s.start(), stop: () => s.stop(), status: () => status, reconnects: () => s.reconnects };
  },
  log: logAndStore,
});
onRidden = (info) => worker.noteRiddenStall(info);

await ping(settings.healthchecksPingUrl, "start");
const started = await recordStart(store, new Date(), releaseLabel(process.env));
await bot.post("commands", started.text);
if (started.repeated) await bot.post("alerts", `The worker has started ${started.recentStarts} times in the last hour. If you did not deploy or stop it, it may be crashing: check the Fly logs.`);
logWorkerStarted(logAndStore, { feed: settings.alpaca.dataFeed, closeoutMinutesBeforeClose: settings.closeoutMinutesBeforeClose, firstEntryMinutesAfterOpen: settings.firstEntryMinutesAfterOpen, recentStarts: started.recentStarts, deploy: started.deploy, middayPause1: clockWords(settings.middayPause1Minutes), middayPause2: settings.middayPause2Minutes === null ? "off" : clockWords(settings.middayPause2Minutes), liveListSize: settings.liveListSize, liveListTime: settings.liveListTime === null ? "off" : settings.liveListTime, trendPreset: settings.trendPreset, shadowWatch: settings.shadowWatch ? "on" : "off", watchSetSize: settings.watchSetSize, watchMinDollarVolume: settings.watchMinDollarVolume, firstEntriesGapSeconds: settings.firstEntriesGapSeconds === null ? "off" : settings.firstEntriesGapSeconds, maxOpenPositions: settings.maxOpenPositions === null ? "off" : settings.maxOpenPositions, listCheck: settings.listCheck ? "on" : "off" });
// The mid-day cycle: a new release started while flat and paused resumes on its own (unless `hold`); the same release stays paused.
worker.setStartInfo({ deploy: started.deploy, release: started.release });
shadowBusy = () => worker.shadowBusy();
worker.start();

// Michael's decision 5 of 2026-12-15, evening (records only): the worker_stopping row is stored before the exit (shutdown.ts).
const shutdown = makeShutdown({ log, store, redact, stopWorker: () => worker.stop(), endPool: () => pool.end(), exit: (code) => process.exit(code) });
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("uncaughtException", (err) => {
  log("error", "uncaught", { error: describeError(err, redact) });
  process.exit(1);
});
process.on("unhandledRejection", (err) => {
  log("error", "unhandled_rejection", { error: describeError(err, redact) });
  process.exit(1);
});
