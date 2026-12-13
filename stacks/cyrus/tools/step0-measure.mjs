// Step 0 reads of the screen-after-open proposal (builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 12 and 13, piece 0),
// off hours, read only. Paper trading only; research input for a human decision, never an instruction to act.
// It measures: how many names pass the watch set's 8:15 pre-filter (10 dollars up to the ceiling, 100 million dollars a day, at least 4
// sessions in a 12-calendar-day SIP daily-bar read, as today's screen reads); the bulk asset list (size, time, rate headers, tradable count);
// IEX snapshot requests of 60, 100, 200 and 300 names of the watch set (time, size, names returned, market-data rate headers); whether the IEX
// day bar's open equals the first IEX trade at or after the open, for 20 names of the last session; one multi-symbol trades read for 30 names
// (can it seed 12 prints a name in one or two requests?); IEX against SIP daily volume of the watch set for the last session.
// Every request is a GET (Alpaca's paper trading host, its market data host, and the two public Nasdaq Trader symbol files the worker reads
// at 8:15); bounds in step0-core.mjs (3 tries, waits 2 s then 8 s, page limits), a pause of 250 ms between requests, and a hard exit at 3
// minutes. It refuses while the market is open or within 30 minutes of the open.
// The keys are read from stacks/cyrus/.env.local by Node's own reader (never by sourcing it), sent only to Alpaca, never printed; every printed
// text has every value of the key file replaced by "<redacted>".
// Run: node stacks/cyrus/tools/step0-measure.mjs [--ceiling 250] [--out <file in the scratch folder>]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { keyFileSecrets, makeScrub, printable } from "./fly-logs-core.mjs";
import { DATA, PAPER_TRADING, boundedGet, easternToUtcMs, firstTrades, floorPass, measureAllowed, outPathAllowed, pageProgress, spread, tradableSet } from "./step0-core.mjs";
import { fetchUniverse } from "../src/universe.ts";

const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local";
const args = process.argv.slice(2);
const value = (n) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith("--") ? args[i + 1] : null; };
const outFile = value("--out");
if (outFile !== null && (!outPathAllowed(outFile) || existsSync(outFile))) {
  console.log("error: --out must be a new file inside a session scratch folder");
  process.exit(2);
}
let secrets;
try {
  process.loadEnvFile(KEY_FILE);
  secrets = keyFileSecrets(readFileSync(KEY_FILE, "utf8"));
} catch {
  console.log("error: the key file could not be read");
  process.exit(3);
}
const scrub = makeScrub(secrets);
const say = (s, max = 1500) => console.log(scrub(printable(String(s))).slice(0, max));
let saved = false; // the first save creates the file and refuses one that exists ("wx"); later saves replace this run's own file
const save = () => { if (outFile) { writeFileSync(outFile, scrub(JSON.stringify(out, null, 1)), { flag: saved ? "w" : "wx" }); saved = true; } };
// The hard exit still writes what was measured so far (round 1, N4).
const timer = setTimeout(() => { out.error = "hard exit at 3 minutes"; try { save(); } catch { /* nothing more to do */ } console.log("hard exit"); process.exit(4); }, 180_000);
const keyId = process.env.ALPACA_PAPER_API_KEY_ID;
const secretKey = process.env.ALPACA_PAPER_API_SECRET_KEY;
const pause = () => new Promise((r) => setTimeout(r, 250));
const get = async (url) => { const r = await boundedGet(url, { keyId, secretKey }); await pause(); return r; };
const brief = (r) => ({ ok: r.ok, status: r.status, ms: r.ms, bytes: r.bytes, tries: r.tries, rate: r.rate, error: r.error });
const MAX_PAGES = 20;
// Multi-symbol trades between two times, paged (at most 10 pages): each name's count and first trade.
async function pagedTrades(names, startIso, endIso) {
  let token = null;
  let pages = 0;
  const counts = {};
  const all = {};
  const reads = [];
  const progress = [];
  do {
    const q = new URLSearchParams({ symbols: names.join(","), start: startIso, end: endIso, limit: "10000", feed: "iex" });
    if (token) q.set("page_token", token);
    const r = await get(`${DATA}/v2/stocks/trades?${q}`);
    reads.push(brief(r));
    if (!r.ok) break;
    for (const [s, list] of Object.entries(r.body.trades ?? {})) {
      counts[s] = (counts[s] ?? 0) + list.length;
      if (!all[s]) all[s] = list.slice(0, 1);
    }
    token = r.body.next_page_token ?? null;
    progress.push({ page: reads.length, ...pageProgress(counts, names) }); // round 1, B1: names seen and with 12 prints after each page
  } while (token && ++pages < 10);
  const lastOk = reads.at(-1)?.ok === true; // round 2, R2-N2: a 200 that was not JSON is a failed read
  return { counts, firsts: firstTrades(all), reads, progress, stoppedAtPageLimit: lastOk && Boolean(token), failedRead: !lastOk };
}
const out = { ranAt: new Date().toISOString() };
let code = 0;
try {
  if (!keyId || !secretKey) throw new Error("the paper keys are missing from the key file");
  const ceiling = Number(value("--ceiling") ?? "250");
  if (!(ceiling >= 10 && ceiling <= 1000)) throw new Error("--ceiling must be from 10 to 1000");
  const clock = await get(`${PAPER_TRADING}/v2/clock`);
  const allowed = measureAllowed(clock, Date.now());
  if (!allowed.ok) throw new Error(allowed.why);
  out.clock = { is_open: clock.body.is_open, next_open: clock.body.next_open };

  // 1. The universe and 12 calendar days of SIP daily bars, as the 8:15 screen reads them.
  const universe = await fetchUniverse();
  out.universe = universe.length;
  const end = new Date(Date.now() - 16 * 60_000).toISOString();
  const start = new Date(Date.now() - 12 * 86_400_000).toISOString();
  const bars = new Map();
  const barReads = [];
  let barsTruncated = false;
  for (let i = 0; i < universe.length; i += 400) {
    const chunk = universe.slice(i, i + 400);
    let token = null;
    let pages = 0;
    do {
      const q = new URLSearchParams({ symbols: chunk.join(","), timeframe: "1Day", start, end, limit: "10000", adjustment: "raw", feed: "sip" });
      if (token) q.set("page_token", token);
      const r = await get(`${DATA}/v2/stocks/bars?${q}`);
      barReads.push(brief(r));
      if (!r.ok) throw new Error(`daily bars answered ${r.status}`);
      for (const [s, list] of Object.entries(r.body.bars ?? {})) bars.set(s, [...(bars.get(s) ?? []), ...list]);
      token = r.body.next_page_token ?? null;
    } while (token && ++pages < MAX_PAGES);
    if (token) barsTruncated = true;
  }
  const msList = barReads.map((b) => b.ms);
  out.dailyBars = { truncatedAtPageLimit: barsTruncated, requests: barReads.length, names: bars.size, msTotal: msList.reduce((a, b) => a + b, 0), lastRate: barReads.at(-1)?.rate ?? null };
  const newest = [...bars.values()].flat().reduce((m, b) => (b.t > m ? b.t : m), "");
  const lastSession = newest.slice(0, 10);
  out.lastSession = lastSession;
  const floor = { minPrice: 10, minDollarVolume: 100_000_000, minSessions: 4 };
  const passCeil = floorPass(bars, { ...floor, maxPrice: ceiling });
  const pass500 = floorPass(bars, { ...floor, maxPrice: 500 });
  const passAny = floorPass(bars, { ...floor, maxPrice: Infinity });
  out.floor = { ceiling, passWithCeiling: passCeil.length, passUpTo500: pass500.length, passNoCeiling: passAny.length };

  // 2. The bulk asset list (one request on the trading host).
  const assets = await get(`${PAPER_TRADING}/v2/assets?status=active&asset_class=us_equity`);
  out.assets = { ...brief(assets), count: Array.isArray(assets.body) ? assets.body.length : null };
  const tradable = tradableSet(assets.body);
  out.assets.tradable = tradable.size;
  const watch = passCeil.filter((c) => tradable.has(c.symbol));
  out.floor.passAndTradable = watch.length;
  const watchSet = watch.slice(0, 300).map((c) => c.symbol);
  out.watchSet = { size: watchSet.length, smallestAvgDollarVolume: watch[Math.min(299, watch.length - 1)]?.avgDollarVolume ?? null, first10: watchSet.slice(0, 10) };

  // 3. IEX snapshots of 60, 100, 200 and 300 names of the watch set.
  out.snapshots = [];
  for (const n of [60, 100, 200, 300]) {
    if (watchSet.length < n) { out.snapshots.push({ n, skipped: `the watch set has only ${watchSet.length}` }); continue; }
    const r = await get(`${DATA}/v2/stocks/snapshots?${new URLSearchParams({ symbols: watchSet.slice(0, n).join(","), feed: "iex" })}`);
    const body = r.body && typeof r.body === "object" ? (r.body.snapshots ?? r.body) : {};
    const returned = Object.values(body).filter((v) => v && typeof v === "object").length;
    const sample = Object.values(body).find((v) => v && v.dailyBar);
    out.snapshots.push({ n, ...brief(r), returned, dailyBarFields: sample ? Object.keys(sample.dailyBar) : null, minuteBarTime: sample?.minuteBar?.t ?? null, dailyBarTime: sample?.dailyBar?.t ?? null });
  }

  // 4. The IEX day bar's open against the first IEX trade at or after the open, 20 names, the last session.
  const names20 = watchSet.slice(0, 20);
  const calR = await get(`${PAPER_TRADING}/v2/calendar?start=${lastSession}&end=${lastSession}`);
  const sess = Array.isArray(calR.body) ? calR.body.find((d) => d.date === lastSession) : null;
  if (sess) {
    // The session's open in UTC (the calendar gives Eastern wall time; easternToUtcMs is tested).
    const openMs = easternToUtcMs(lastSession, sess.open);
    const openIso = new Date(openMs).toISOString();
    const dayEnd = new Date(openMs + 12 * 3600_000).toISOString();
    const iexDay = await get(`${DATA}/v2/stocks/bars?${new URLSearchParams({ symbols: names20.join(","), timeframe: "1Day", start: `${lastSession}T00:00:00Z`, end: dayEnd, feed: "iex", adjustment: "raw" })}`);
    const min1 = await get(`${DATA}/v2/stocks/bars?${new URLSearchParams({ symbols: names20.join(","), timeframe: "1Min", start: openIso, end: new Date(openMs + 60_000).toISOString(), feed: "iex", adjustment: "raw" })}`);
    const tr = await pagedTrades(names20, openIso, new Date(openMs + 60_000).toISOString());
    const firsts = tr.firsts;
    const rows = names20.map((s) => {
      const d = iexDay.body?.bars?.[s]?.[0];
      const m = min1.body?.bars?.[s]?.[0];
      const f = firsts.get(s);
      return { s, dayOpen: d?.o ?? null, firstTradeAtOpen: f?.p ?? null, firstTradeTime: f?.t ?? null, firstMinuteOpen: m?.o ?? null, equalDayVsTrade: d && f ? d.o === f.p : null };
    });
    // For names whose day-bar open differs, the first IEX trade of the day (pre-market included), to see whether the day bar starts there.
    const differ = rows.filter((r) => r.equalDayVsTrade === false).slice(0, 20);
    for (const r of differ) {
      const pre = await get(`${DATA}/v2/stocks/${encodeURIComponent(r.s)}/trades?${new URLSearchParams({ start: `${lastSession}T08:00:00Z`, end: openIso, limit: "1", feed: "iex" })}`);
      const t = pre.body?.trades?.[0];
      r.firstPreMarketTrade = t ? { p: t.p, t: t.t, equalsDayOpen: t.p === r.dayOpen } : null;
    }
    out.openCheck = { session: lastSession, openIso, reads: [brief(iexDay), brief(min1), ...tr.reads], tradesProgress: tr.progress, tradesStoppedAtPageLimit: tr.stoppedAtPageLimit, tradesFailedRead: tr.failedRead, equal: rows.filter((r) => r.equalDayVsTrade === true).length, differ: rows.filter((r) => r.equalDayVsTrade === false).length, unknown: rows.filter((r) => r.equalDayVsTrade === null).length, rows };

    // 5. One multi-symbol trades read for 30 names, the minute ending 15 minutes after the open, and the 5 minutes ending there.
    const names30 = watchSet.slice(0, 30);
    out.seed = [];
    for (const span of [1, 5]) {
      const endMs = openMs + 15 * 60_000;
      const { counts, reads, progress, stoppedAtPageLimit, failedRead } = await pagedTrades(names30, new Date(endMs - span * 60_000).toISOString(), new Date(endMs).toISOString());
      out.seed.push({ minutes: span, requests: reads.length, ms: reads.reduce((a, b) => a + b.ms, 0), progress, stoppedAtPageLimit, failedRead, namesWith12: names30.filter((s) => (counts[s] ?? 0) >= 12).length, namesWithNone: names30.filter((s) => !counts[s]).length, prints: spread(names30.map((s) => counts[s] ?? 0)) });
    }

    // 6. IEX against SIP daily volume of the watch set, the last session.
    const iexVol = new Map();
    const shareReads = [];
    for (let i = 0; i < watchSet.length; i += 200) {
      const r = await get(`${DATA}/v2/stocks/bars?${new URLSearchParams({ symbols: watchSet.slice(i, i + 200).join(","), timeframe: "1Day", start: `${lastSession}T00:00:00Z`, end: dayEnd, feed: "iex", adjustment: "raw", limit: "10000" })}`);
      shareReads.push(brief(r)); // round 1, N6: every read recorded; a failed chunk shows here
      if (!r.ok) continue;
      for (const [s, list] of Object.entries(r.body?.bars ?? {})) if (list?.[0]) iexVol.set(s, list[0].v);
    }
    const ratios = watchSet.map((s) => { const sip = (bars.get(s) ?? []).find((b) => b.t.slice(0, 10) === lastSession)?.v; const iex = iexVol.get(s); return sip > 0 && iex >= 0 ? iex / sip : NaN; });
    out.iexShare = { reads: shareReads, ...spread(ratios) };
  } else out.openCheck = { skipped: "no calendar session found for the last bar day" };
  const { rows: _rows, ...openBrief } = out.openCheck ?? {};
  say(JSON.stringify({ ...out, openCheck: openBrief }, null, 1), 12_000);
} catch (e) {
  code = 3;
  out.error = String(e?.message ?? e).slice(0, 200);
  say(`error ${out.error}`);
} finally {
  clearTimeout(timer);
  save();
}
process.exitCode = code;
