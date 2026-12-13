// Step 0 of the screen-after-open proposal (builds/c2-proposal-2026-12-13-screen-after-open-revised.md, section 12, piece 0): read-only
// measurements, off hours. Paper trading only; research input for a human decision, never an instruction to act. Nothing here sends an
// order, changes a setting, writes to the database or posts to Discord: every request is a GET to Alpaca's paper trading host or its market
// data host, and the stream test only connects, authenticates and subscribes to one name, then closes.
//
// Bounds (Michael's standing rule of 2026-11-13: every retry loop has a limit and a backoff):
//  - each read is tried at most READ_TRIES times, waits READ_WAITS_MS (2 s, then 8 s) before the 2nd and 3rd tries, each try with its own
//    time limit; a definite answer (any 4xx but 429) is not retried;
//  - every paged read stops at a page limit;
//  - the stream test: at most STREAM_TRIES connection tries in all, waits STREAM_WAITS_MS (5 s, then 15 s) before a retry, each connection
//    held at most STREAM_HOLD_MS (30 s), one name; a first connection that is refused for the connection limit stops the test at once (it
//    would mean another connection of this key is open, perhaps the worker's), with no retry.
// The callers (step0-measure.mjs, second-stream-test.mjs) add a hard exit.

export const READ_TRIES = 3;
export const READ_WAITS_MS = [2_000, 8_000];
export const READ_TIMEOUT_MS = 20_000;
export const STREAM_TRIES = 3;
export const STREAM_WAITS_MS = [5_000, 15_000];
export const STREAM_HOLD_MS = 30_000;
export const STREAM_WATCH_AFTER_MS = 8_000; // how long the first connection is watched after the second one's outcome
export const PAPER_TRADING = "https://paper-api.alpaca.markets";
export const DATA = "https://data.alpaca.markets";
export const STREAM_URL = "wss://stream.data.alpaca.markets/v2/iex";

const HOSTS = new Set(["paper-api.alpaca.markets", "data.alpaca.markets"]);

// The rate headers Alpaca sends (absent ones are null).
export function rateHeaders(headers) {
  const get = (n) => {
    const v = headers?.get?.(n);
    return v === null || v === undefined ? null : String(v);
  };
  return { limit: get("x-ratelimit-limit"), remaining: get("x-ratelimit-remaining"), reset: get("x-ratelimit-reset") };
}

// One read-only GET with bounded retries. Returns what happened; never throws for an HTTP answer. The keys go only in Alpaca's two headers.
export async function boundedGet(url, opts) {
  const u = new URL(url);
  if (u.protocol !== "https:" || !HOSTS.has(u.host)) throw new Error(`refused: ${u.host} is not one of the two Alpaca hosts`);
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const clock = opts.clock ?? (() => performance.now());
  const tries = Math.min(opts.tries ?? READ_TRIES, READ_TRIES);
  const out = { url: redactUrl(u), ok: false, status: 0, ms: 0, bytes: 0, tries: 0, rate: null, body: null, error: null };
  for (let i = 0; i < tries; i++) {
    if (i > 0) await sleep(READ_WAITS_MS[Math.min(i - 1, READ_WAITS_MS.length - 1)]);
    out.tries = i + 1;
    const t0 = clock();
    try {
      const res = await fetchImpl(u, { method: "GET", headers: { "APCA-API-KEY-ID": opts.keyId, "APCA-API-SECRET-KEY": opts.secretKey }, signal: AbortSignal.timeout(opts.timeoutMs ?? READ_TIMEOUT_MS), redirect: "error" });
      const text = await res.text();
      out.ms = Math.round(clock() - t0);
      out.status = res.status;
      out.bytes = Buffer.byteLength(text);
      out.rate = rateHeaders(res.headers);
      out.ok = res.ok;
      out.error = null;
      if (res.ok) {
        try {
          out.body = JSON.parse(text);
        } catch {
          out.ok = false;
          out.error = "the answer was not JSON";
        }
        return out;
      }
      out.error = text.slice(0, 160);
      if (res.status !== 429 && res.status < 500) return out; // a definite answer: not retried
    } catch (e) {
      out.ms = Math.round(clock() - t0);
      out.status = 0;
      out.error = String(e?.message ?? e).slice(0, 160);
    }
  }
  return out;
}

// The URL as recorded: the long symbol lists are shortened to a count.
export function redactUrl(u) {
  const c = new URL(String(u));
  const syms = c.searchParams.get("symbols");
  if (syms) c.searchParams.set("symbols", `<${syms.split(",").length} names>`);
  return c.toString();
}

// The watch set's 8:15 pre-filter, from daily bars: at least minSessions bars; last close from minPrice up to maxPrice; average daily dollar
// volume (close times volume, averaged over the bars returned) at or above the floor; ranked by that average, highest first.
export function floorPass(barsBySymbol, { minPrice, maxPrice, minDollarVolume, minSessions }) {
  const out = [];
  for (const [symbol, bars] of barsBySymbol) {
    if (!Array.isArray(bars) || bars.length < minSessions) continue;
    const sorted = [...bars].sort((a, b) => String(a.t).localeCompare(String(b.t)));
    const last = sorted[sorted.length - 1];
    if (!(last.c >= minPrice && last.c <= maxPrice)) continue;
    const avg = sorted.reduce((s, b) => s + b.c * b.v, 0) / sorted.length;
    if (!(avg >= minDollarVolume)) continue;
    out.push({ symbol, lastClose: last.c, avgDollarVolume: avg, sessions: sorted.length });
  }
  out.sort((a, b) => b.avgDollarVolume - a.avgDollarVolume || a.symbol.localeCompare(b.symbol));
  return out;
}

// Of the asset list, the symbols Alpaca marks active and tradable.
export function tradableSet(assets) {
  const s = new Set();
  for (const a of Array.isArray(assets) ? assets : []) if (a && a.status === "active" && a.tradable === true && typeof a.symbol === "string") s.add(a.symbol);
  return s;
}

// Median, smallest and largest of a list of numbers (null when empty).
export function spread(xs) {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return { n: v.length, median: mid, min: v[0], max: v[v.length - 1] };
}

// The first trade of each symbol in a multi-symbol trades answer (Alpaca returns them by symbol, in time order within each).
export function firstTrades(tradesBySymbol) {
  const out = new Map();
  for (const [sym, list] of Object.entries(tradesBySymbol ?? {})) {
    if (!Array.isArray(list) || list.length === 0) continue;
    const first = [...list].sort((a, b) => String(a.t).localeCompare(String(b.t)))[0];
    out.set(sym, { p: first.p, t: first.t });
  }
  return out;
}

// The guards and helpers the two scripts use (round 1 of group 2, B2: pure functions, tested).

// The date in New York (Alpaca's calendar dates are Eastern), as YYYY-MM-DD.
export function etDateOf(d) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// New York's offset from UTC in hours on a date (-5 in winter, -4 in summer), read at noon UTC of that date.
export function easternOffsetHours(dateStr) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" }).formatToParts(new Date(`${dateStr}T12:00:00Z`)).find((x) => x.type === "timeZoneName")?.value;
  const n = Number(String(p ?? "").replace("GMT", ""));
  if (!Number.isInteger(n) || n > -4 || n < -5) throw new Error(`unexpected New York offset ${p}`);
  return n;
}

// A session's Eastern wall time ("09:30") on a date, in UTC milliseconds.
export function easternToUtcMs(dateStr, hhmm) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh - easternOffsetHours(dateStr), mm);
}

// The second-stream test runs only when the clock says closed and the calendar has no session today (Eastern date). Either unreadable refuses.
export function streamTestAllowed(clock, cal, now) {
  const etDate = etDateOf(now);
  if (!clock?.ok || clock.body?.is_open !== false) return { ok: false, why: "refused: the clock could not be read or the market is open", etDate };
  if (!cal?.ok || !Array.isArray(cal.body)) return { ok: false, why: "refused: the calendar could not be read", etDate };
  if (cal.body.some((d) => d?.date === etDate)) return { ok: false, why: "refused: today has a session; this test runs only on a day with no session", etDate };
  return { ok: true, why: null, etDate };
}

// The step 0 reads run only while the market is closed and more than 30 minutes before the next open (so never beside the 8:15 screen or Armed).
export function measureAllowed(clock, nowMs) {
  if (!clock?.ok || clock.body?.is_open !== false) return { ok: false, why: "refused: the clock could not be read or the market is open" };
  const toOpen = Date.parse(clock.body.next_open) - nowMs;
  if (!(toOpen > 30 * 60_000)) return { ok: false, why: "refused: the market opens within 30 minutes (or the next open is unreadable)" };
  return { ok: true, why: null };
}

// Where --out may write (round 2, R2-N1): only a new file inside a session scratch folder (/private/tmp/claude-501/s/<session>/scratchpad/),
// never inside the project (its hooks, settings or logs), never a harness folder, never a key file, never over a file that exists (the caller checks).
export function outPathAllowed(p) {
  return typeof p === "string" && !p.includes("..") && /^\/private\/tmp\/claude-501\/s\/[A-Za-z0-9_-]+\/scratchpad\/[A-Za-z0-9_.\/-]+$/.test(p) && !/\.env/.test(p);
}

// Running counts of a paged multi-symbol trades read: after each page, how many names were seen and how many had at least 12 prints.
export function pageProgress(counts, names) {
  return { seen: names.filter((s) => (counts[s] ?? 0) > 0).length, with12: names.filter((s) => (counts[s] ?? 0) >= 12).length };
}

// The second-stream test. `makeSocket(url)` gives an object with send, close and the four on- handlers (Node's WebSocket, or a fake in the
// tests). It never sends anything but the auth frame (with the keys, never recorded), one subscribe of one name, and nothing else.
// A first connection is tried again only when the server never said "connected" (round 1, N1): any answer after that (an error frame, a close
// after the auth, silence until the hold time) ends the test without a second connection.
export async function runStreamTest(opts) {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? (() => Date.now());
  const holdMs = Math.min(opts.holdMs ?? STREAM_HOLD_MS, STREAM_HOLD_MS);
  const symbol = opts.symbol;
  if (!/^[A-Z]{1,5}$/.test(symbol ?? "")) throw new Error("one plain symbol is needed");
  const result = { holdMs, tries: 0, firstTries: [], first: null, second: null, firstAfterSecond: null, verdict: null };
  let triesLeft = STREAM_TRIES;
  let failures = 0;

  // One connection: resolves when it is authenticated (and, for the first, subscribed), refused, closed, or its hold time is up.
  const open = (label, subscribe, hold) => new Promise((resolve) => {
    triesLeft--;
    result.tries++;
    const rec = { label, openedAt: new Date(now()).toISOString(), connected: false, messages: [], authenticated: false, subscribed: false, refusedCode: null, closed: null, error: null, outcome: null };
    let done = false;
    let sock;
    const finish = (why) => {
      if (done) return;
      done = true;
      clearTimeout(holdTimer);
      rec.outcome = why;
      resolve({ rec, sock });
    };
    const holdTimer = setTimeout(() => finish("hold time up"), hold);
    try {
      sock = opts.makeSocket(STREAM_URL);
    } catch (e) {
      rec.error = String(e?.message ?? e).slice(0, 160);
      finish("could not open");
      return;
    }
    sock.onmessage = (ev) => {
      let msgs;
      try {
        msgs = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data));
      } catch {
        rec.messages.push({ at: new Date(now()).toISOString(), raw: "(not JSON)" });
        return;
      }
      for (const m of Array.isArray(msgs) ? msgs : [msgs]) {
        rec.messages.push({ at: new Date(now()).toISOString(), T: m?.T ?? null, msg: m?.msg ?? null, code: m?.code ?? null, ...(m?.T === "subscription" ? { trades: m.trades ?? null } : {}) });
        if (m?.T === "success" && m.msg === "connected") {
          rec.connected = true;
          sock.send(JSON.stringify({ action: "auth", key: opts.keyId, secret: opts.secretKey }));
        } else if (m?.T === "success" && m.msg === "authenticated") {
          rec.authenticated = true;
          if (subscribe) sock.send(JSON.stringify({ action: "subscribe", trades: [symbol] }));
          else finish("authenticated");
        } else if (m?.T === "subscription") {
          rec.subscribed = Array.isArray(m.trades) && m.trades.includes(symbol);
          finish(rec.subscribed ? "subscribed" : "subscription without the name");
        } else if (m?.T === "error") {
          rec.refusedCode = m.code ?? null;
          finish(`error ${m.code ?? ""} ${m.msg ?? ""}`.trim());
        }
      }
    };
    sock.onclose = (ev) => {
      rec.closed = { at: new Date(now()).toISOString(), code: ev?.code ?? null, reason: ev?.reason ? String(ev.reason).slice(0, 120) : null };
      finish("closed");
    };
    sock.onerror = (ev) => {
      rec.error = String(ev?.message ?? ev?.error?.message ?? "socket error").slice(0, 160);
    };
  });

  const closeQuietly = (s) => {
    try {
      s?.close();
    } catch {
      /* already closed */
    }
  };

  // The first connection, tried again only when it never connected.
  let first = null;
  while (triesLeft > 0) {
    if (failures > 0) await sleep(STREAM_WAITS_MS[Math.min(failures - 1, STREAM_WAITS_MS.length - 1)]);
    const r = await open("first", true, holdMs);
    first = r;
    result.firstTries.push(r.rec);
    if (r.rec.subscribed) break;
    closeQuietly(r.sock);
    if (r.rec.connected || r.rec.refusedCode !== null) break; // answered, or refused (a 406 even before "connected"): never retried
    failures++;
  }
  result.first = first?.rec ?? null;
  if (!first || !first.rec.subscribed) {
    result.verdict = first?.rec.refusedCode === 406 ? "the FIRST connection was refused for the connection limit: another connection of this key is open; stopped, no second connection" : "the first connection did not reach a subscription; no second connection was opened";
    return result;
  }
  // Watch the first connection while the second one tries.
  const firstEvents = [];
  first.sock.onmessage = (ev) => {
    firstEvents.push({ at: new Date(now()).toISOString(), data: String(typeof ev.data === "string" ? ev.data : "").slice(0, 200) });
  };
  let firstClosed = null;
  first.sock.onclose = (ev) => {
    firstClosed = { at: new Date(now()).toISOString(), code: ev?.code ?? null, reason: ev?.reason ? String(ev.reason).slice(0, 120) : null };
  };
  // The second connection is not a retry, so no wait. Its hold ends inside the first one's hold, leaving time for the look below; with under
  // 1 s left it is not opened (round 1, N3: the first connection is never held past its bound).
  // The look after the second connection's outcome: at most STREAM_WATCH_AFTER_MS, and at most a quarter of the hold.
  const watchMs = Math.min(STREAM_WATCH_AFTER_MS, Math.floor(holdMs / 4));
  const firstOpenedMs = Date.parse(first.rec.openedAt);
  const secondHold = Math.min(holdMs, firstOpenedMs + holdMs - now() - watchMs);
  let second = null;
  if (triesLeft > 0 && secondHold >= 1_000) {
    second = await open("second", false, secondHold);
    result.second = second.rec;
  }
  const left = Math.max(0, firstOpenedMs + holdMs - now());
  await sleep(Math.min(watchMs, left));
  result.firstAfterSecond = { closed: firstClosed, messages: firstEvents.slice(0, 20) };
  closeQuietly(second?.sock);
  closeQuietly(first.sock);
  if (!second) result.verdict = triesLeft > 0 ? "too little of the first connection's hold time was left for a second connection" : "no try was left for the second connection";
  else if (second.rec.refusedCode === 406) result.verdict = firstClosed ? "the second connection was refused (406) AND the first was closed" : "the second connection was refused (406); the first stayed open";
  else if (second.rec.authenticated) result.verdict = firstClosed ? "the second connection was accepted and the first was closed" : "the second connection was accepted and the first stayed open";
  else result.verdict = `the second connection ended without authentication (${second.rec.outcome})${firstClosed ? "; the first was closed" : ""}`;
  return result;
}
