// The core of fly-logs.mjs (Michael's approval of 2026-12-12, word for word: "Fly logs without my sign-in: approved, read only, same rules as
// the Fly script."). Reads stack C's recent log lines from Fly's API (GET https://api.fly.io/api/v1/apps/<app>/logs, the endpoint the Fly
// command line tool reads), page by page with Fly's next_token. Read only: GET requests only; it changes nothing at Fly. Paper trading only.
// The token is passed in by the caller and sent only to api.fly.io as the Authorization header (authHeader); it is never printed, copied or logged: every error
// text and every line returned goes through `scrub`, which replaces the token (and any other secret value the caller gives) by "<redacted>".
//
// Bounds (the standing rule of 2026-11-13: every retry loop has a limit and a backoff):
// - Retries: a page that fails with a network error, a timeout, 429 or 5xx is tried at most LOG_TRIES times in all, waiting 1 s, 2 s, then
//   4 s between tries; any other answer (401, 403, 404) is not retried.
// - Paging: at most `maxPages` pages (default LOG_MAX_PAGES, never more than LOG_MAX_PAGES_CEILING) per run, with a wait between pages that
//   grows from 250 ms, doubling, to at most 2 s. Paging also stops at an empty page, a missing or repeated next_token, or a line past `untilMs`.
// - Each request has a 15 s timeout, and redirects are refused (the token never goes to another host). One page can take at most about
//   67 s (4 tries of 15 s plus 7 s of waits); the script's own 3-minute exit bounds a whole run.

import { parseEnv } from "node:util";

export const FLY_API = "https://api.fly.io";
export const LOG_TRIES = 4;
export const LOG_RETRY_WAITS_MS = [1_000, 2_000, 4_000];
export const LOG_MAX_PAGES = 30;
export const LOG_MAX_PAGES_CEILING = 100;
export const LOG_PAGE_WAIT_FIRST_MS = 250;
export const LOG_PAGE_WAIT_MAX_MS = 2_000;
export const LOG_REQUEST_TIMEOUT_MS = 15_000;

// The pieces of a token worth scrubbing on their own: the whole token, the part after a "FlyV1 " scheme, and each comma-separated part of a
// Fly macaroon (group 2 round 1 of 2026-12-12).
export function tokenPieces(token) {
  const t = String(token ?? "").trim();
  const body = t.replace(/^FlyV1\s+/, "");
  return [t, body, ...body.split(/[\s,]+/)].filter((s) => s.length >= 8);
}

// Every value of the key file (Node's own parser, util.parseEnv, on the file's text), whatever its name, with each value's token pieces: the
// list the script scrubs (group 2 round 1 of 2026-12-12: not only names that look secret).
export function keyFileSecrets(text) {
  const vals = Object.values(parseEnv(String(text ?? ""))).map((v) => String(v ?? "").trim());
  return [...new Set(vals.flatMap((v) => [v, ...tokenPieces(v)]).filter((s) => s.length >= 8))];
}

// Replaces every secret value (8 characters or more) in a text by "<redacted>" (longest first, so a whole value goes before its pieces).
export function makeScrub(secrets) {
  const list = [...new Set((secrets ?? []).map((s) => String(s ?? "").trim()).filter((s) => s.length >= 8))].sort((a, b) => b.length - a.length);
  return (text) => list.reduce((t, s) => t.split(s).join("<redacted>"), String(text ?? ""));
}

// One line for the terminal: terminal colour codes and other control characters removed, runs of white space made one space.
export function printable(text) {
  return String(text ?? "").replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

// The wait before page number `n` (n = 1 for the second page): 250 ms, 500 ms, 1 s, 2 s, then 2 s.
export function pageWaitMs(n) {
  return Math.min(LOG_PAGE_WAIT_FIRST_MS * 2 ** Math.max(0, n - 1), LOG_PAGE_WAIT_MAX_MS);
}

const retryable = (status) => status === 429 || status >= 500;

// A Fly macaroon token ("FlyV1 fm2_...") is the whole Authorization header, as the Fly command line tool sends it; any other token goes
// after "Bearer " (the 401 of 2026-12-12: the logs endpoint refused "Bearer FlyV1 ...", which the GraphQL endpoint accepts).
export function authHeader(token) {
  const t = String(token ?? "").trim();
  return t.startsWith("FlyV1 ") ? t : `Bearer ${t}`;
}

// One page, with the bounded retry. Returns { status, body } for an answer, or throws after the last try. `note.requests` counts requests.
async function getPage(o, url, note) {
  let last = null;
  for (let attempt = 0; attempt < LOG_TRIES; attempt++) {
    if (attempt > 0) await o.sleep(LOG_RETRY_WAITS_MS[Math.min(attempt - 1, LOG_RETRY_WAITS_MS.length - 1)]);
    note.requests++;
    try {
      const res = await o.fetchImpl(url, { method: "GET", headers: { authorization: authHeader(o.token), accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(LOG_REQUEST_TIMEOUT_MS) });
      if (res.ok) return await res.json();
      last = new Error(`Fly logs answered ${res.status}`);
      if (!retryable(res.status)) throw Object.assign(last, { final: true });
    } catch (e) {
      if (e?.final) throw e;
      last = e;
    }
  }
  throw last ?? new Error("Fly logs: no answer");
}

// Reads the app's log lines. Options: token, app, fetchImpl, sleep, sinceMs and untilMs (optional; lines outside are dropped, and a line past
// untilMs ends the paging), match (optional text a line's message must contain), maxPages, secrets (more values to scrub).
// Returns { lines: [{ timestamp, region, instance, level, message }], pages, requests, stoppedBy }. Throws (with a scrubbed message) when
// the first page cannot be read; a later page that fails ends the paging with stoppedBy "error: ...".
export async function readFlyLogs(opts) {
  const scrub = makeScrub([...tokenPieces(opts.token), ...(opts.secrets ?? [])]);
  if (!opts.token || !String(opts.token).trim()) throw new Error("no FLY_API_TOKEN in the key file");
  if (!/^[a-z0-9-]+$/.test(opts.app ?? "")) throw new Error("bad app name");
  const o = { token: String(opts.token).trim(), fetchImpl: opts.fetchImpl ?? fetch, sleep: opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))) };
  const maxPages = Math.max(1, Math.min(Number.isFinite(opts.maxPages) ? Math.floor(opts.maxPages) : LOG_MAX_PAGES, LOG_MAX_PAGES_CEILING));
  const note = { requests: 0 };
  const lines = [];
  let token = null;
  let pages = 0;
  let stoppedBy = "page limit";
  while (pages < maxPages) {
    if (pages > 0) await o.sleep(pageWaitMs(pages));
    const url = `${FLY_API}/api/v1/apps/${opts.app}/logs${token ? `?next_token=${encodeURIComponent(token)}` : ""}`;
    let body;
    try {
      body = await getPage(o, url, note);
    } catch (e) {
      const msg = scrub(e?.message ?? e).slice(0, 200);
      if (pages === 0) throw new Error(msg);
      stoppedBy = `error: ${msg}`;
      break;
    }
    pages++;
    const data = Array.isArray(body?.data) ? body.data : [];
    let past = false;
    for (const d of data) {
      const a = d?.attributes ?? {};
      const at = Date.parse(a.timestamp ?? "");
      if (opts.untilMs !== undefined && Number.isFinite(at) && at > opts.untilMs) { past = true; continue; }
      if (opts.sinceMs !== undefined && (!Number.isFinite(at) || at < opts.sinceMs)) continue;
      const message = scrub(a.message ?? "");
      if (opts.match && !message.includes(opts.match)) continue;
      lines.push({ timestamp: String(a.timestamp ?? ""), region: scrub(a.region ?? ""), instance: scrub(a.instance ?? ""), level: scrub(a.level ?? ""), message });
    }
    const next = body?.meta?.next_token ?? null;
    if (past) { stoppedBy = "past the end time"; break; }
    if (data.length === 0) { stoppedBy = "empty page"; break; }
    if (!next || next === token) { stoppedBy = "no next page"; break; }
    token = next;
  }
  return { lines, pages, requests: note.requests, stoppedBy };
}
