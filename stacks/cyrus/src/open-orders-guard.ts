// THE OPEN-ORDERS PAGE GUARD (Michael's decisions of 2026-12-21, night). His words: "build a guard (group 2, records and alert only, no change
// to any sell decision): whenever any open-orders read returns a full page (500 legs), store a row and post one alert per day naming the read
// and the count", then: "The guard alerts at 400 counted legs (parents plus the exits returned with them), not 500, to leave room for exits
// Alpaca may count but not return. Store the count on every alert.", then: "at most one early warning a day at 400 to 499, but any read of
// 500 or more always posts its own alert, even after that day's warning", changed to: "a read of 500 or more posts at most one alert per kind
// of read every 5 minutes, naming the count and how many reads of 500 or more were stored since the last alert. Every read is still stored.
// The once-a-day early warning at 400 to 499 stays as it is." Records and alerts only: nothing here changes what the worker reads, sends,
// cancels, sells or refuses. Paper trading only; research input for a human decision, never an instruction to act.
//
//  - What is seen: every page of every open-orders read the worker's Alpaca client makes (alpaca-trading.ts, LargeOpenPage) that holds
//    OPEN_ORDERS_ALERT_LEGS (400) or more orders, exit legs returned with them counted. What it cannot see is said there.
//  - Row `open_orders_large_page` for every such page: date (New York), at, read, parents, legs, total, page. Alerts look at a read's FIRST
//    page only: a second page is asked for only after a first of 500 or more, so it belongs to a read already counted.
//  - THE EARLY WARNING (400 to 499): one a New York date, for that date's first such read. The day is marked in the control row
//    `open_orders_alert:<date>` once Discord has taken the post, so a restart the same day posts no second one. Row `open_orders_alert`
//    records the post, with its counts. A read of 500 or more neither uses it up nor waits for it.
//  - THE FULL ALERT (500 or more): for each kind of read (its name) at most one in any FULL_ALERT_GAP_MS (5 minutes), counted from when the
//    last alert of that kind was posted; the first posts at once. It names the kind's newest read and how many reads of 500 or more OF THAT
//    KIND were stored since its last alert (or since the worker started, when that is later: the text says which). Only a read whose row the
//    database took is counted; the alert waits up to ROW_WAIT_MS for the row of the read that caused it. Reads inside the 5 minutes post
//    nothing; the next read of that kind after them posts and carries their number. If no later read comes, they are in the rows only.
//    Row `open_orders_full_alert` records each post, with its counts. Control row `open_orders_full_alert:<kind>` holds the last post's time,
//    read once after a start; if it cannot be read, the alert is posted (missing orders matter more than a second alert).
//  - What can still post twice: the worker dies between a post and its mark, a mark's write fails and the worker then restarts, a full alert's
//    mark cannot be read after a restart, or Discord takes a post but its answer is lost.
//  - Never in the read's path: `seen` only notes the page and hands the rest to a later turn of the event loop; nothing is awaited by a read,
//    no request goes to Alpaca, and no error leaves this file.
//  - Everything asked of the database (rows, mark reads, mark writes) goes one at a time, marks before waiting rows: the pool has 3 connections,
//    which the order path uses too. One that has not answered after STEP_LIMIT_MS is given up (the database client's own limits, 10 s to
//    connect and 20 s for an answer, end it sooner), so nothing waits without end. A row whose write fails is dropped, as every run-log row is; its line is still in Fly's log. While the database is slow, up to ROWS_WAITING_MAX rows wait; past that a row
//    is left out and counted, and the next row stored carries that count (`rowsLeftOut`).
//  - Posts go out one at a time, POST_GAP_MS apart, so the worker's other alerts are not crowded out.
//  - Retries: at most ALERT_TRIES_MAX tries an alert, 30 s apart at first, doubling to 30 minutes; a try that hangs counts as failed after
//    STEP_LIMIT_MS; a retry posts the numbers as they are then; a late yes from Discord ends the wait for the retry. The early warning is not posted while its mark is unreadable, and ends when the
//    date changes. After its last try a full alert starts again only with a new read, and no sooner than the 30 minute wait. An alert given up
//    leaves the row `open_orders_alert_not_posted`. A full alert's mark is written once, not retried.
import { ALPACA_ORDERS_PAGE_LIMIT, OPEN_ORDERS_ALERT_LEGS, type LargeOpenPage } from "./alpaca-trading.ts";
import { RetryBackoff } from "./retry-backoff.ts";
import type { Store } from "./store.ts";
import { centralClock, etDate } from "./time.ts";

export const ROWS_WAITING_MAX = 5_000;
export const ALERT_TRIES_MAX = 20;
export const ALERT_FIRST_WAIT_MS = 30_000;
export const ALERT_MAX_WAIT_MS = 30 * 60_000;
// Longer than the Discord client's own longest post (two tries of 10 s and a wait of at most 10 s) and a database query's own limits.
export const STEP_LIMIT_MS = 45_000;
export const FULL_ALERT_GAP_MS = 5 * 60_000;
export const ROW_WAIT_MS = 5_000;
export const POST_GAP_MS = 2_000;
export const openOrdersAlertKey = (date: string): string => `open_orders_alert:${date}`;
export const openOrdersFullAlertKey = (read: string): string => `open_orders_full_alert:${read}`;

export type LargePageRow = { date: string; at: string } & LargeOpenPage;

export interface OpenOrdersGuardDeps {
  log: (level: "info" | "warn" | "error", event: string, fields?: Record<string, unknown>) => void; // Fly's log
  storeRow: (event: string, fields: Record<string, unknown>) => Promise<void>; // the run log
  store: Pick<Store, "getControl" | "setControl">;
  post: (text: string) => Promise<boolean>; // the alerts channel; false when Discord did not take it
  now: () => Date;
  sleep?: (ms: number) => Promise<void>; // tests; by default a timer that never keeps the process running
}

const unrefSleep = (ms: number) => new Promise<void>((r) => void setTimeout(r, ms).unref());

// Central time and the Central date, as every message to Michael (the rows and day marks keep the New York date).
const CENTRAL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const when = (d: Date): string => `${centralClock(d)} on ${CENTRAL_DATE.format(d)}`;
const got = (row: LargePageRow): string =>
  `At ${when(new Date(row.at))}, ${row.read} got ${row.total} orders in one page (${row.parents} orders plus ${row.legs} exit orders attached to them). Alpaca sends at most about ${ALPACA_ORDERS_PAGE_LIMIT} at a time`;
const NOTICE = "This is a notice only: nothing was changed or sold because of it.";

// The alerts' words. The alerts channel adds "Paper trading only." itself (discord.ts, footerFor).
export function earlyWarningText(row: LargePageRow): string {
  return `**A read of the open orders is getting close to Alpaca's limit of ${ALPACA_ORDERS_PAGE_LIMIT}.** ${got(row)}. I do not know of any order missing from this read, but open orders could be missing if a read passes that limit. ${NOTICE} I post this early warning at most once a day; a read of ${ALPACA_ORDERS_PAGE_LIMIT} or more gets an alert of its own. Every read of ${OPEN_ORDERS_ALERT_LEGS} or more goes to the run log.`;
}

// `stored`: reads of 500 or more of this kind stored since `since` (its last alert, or the worker's start when that is later). `lastPostedMs`:
// this kind's last alert, null when none is on record, undefined when the record could not be read.
export function fullAlertText(row: LargePageRow, stored: number, since: "last alert" | "start", lastPostedMs: number | null | undefined): string {
  const last = typeof lastPostedMs === "number" ? when(new Date(lastPostedMs)) : null;
  const before = last ? `My last alert about this check was at ${last}.` : lastPostedMs === null ? "I have no earlier alert about this check on record." : "I could not look up whether I alerted about this check before.";
  return `**A read of the open orders has reached Alpaca's limit of ${ALPACA_ORDERS_PAGE_LIMIT}.** ${got(row)}, so some open orders may be missing from that read. ${before} Reads of ${ALPACA_ORDERS_PAGE_LIMIT} or more by this check stored in the run log since ${since === "start" ? "I last started" : "then"}: ${stored} (other checks are not counted here). ${NOTICE} I post at most one alert every 5 minutes about each check.`;
}

// One kind of read of 500 or more (its name). There are as many as there are named reads, about a dozen.
interface Kind {
  latest: LargePageRow;
  stored: number; // reads stored since the worker started
  told: number; // how many of those the alerts have already named
  lastPostedMs: number | null | undefined; // undefined: not read from the store yet
  postedHere: boolean; // the last alert was posted since the worker started
  busy: boolean; // an alert of this kind is on its way
  backoff: RetryBackoff;
}

export class OpenOrdersGuard {
  private readonly d: OpenOrdersGuardDeps;
  private readonly sleep: (ms: number) => Promise<void>;
  private rows: Array<{ event: string; fields: Record<string, unknown>; settled?: ((stored: boolean) => void) | undefined }> = [];
  private marks: Array<() => Promise<void>> = []; // mark reads and writes waiting for the database, before the rows
  private leftOut = 0;
  private working = false; // the database work is under way
  private early: { date: string; latest: LargePageRow } | null = null; // the newest date whose early warning was started (one start a date)
  private readonly kinds = new Map<string, Kind>();
  private lane: Promise<unknown> = Promise.resolve(); // the guard's posts, one at a time

  constructor(deps: OpenOrdersGuardDeps) {
    this.d = deps;
    this.sleep = deps.sleep ?? unrefSleep;
  }

  // Called inside the Alpaca client's read: notes the page and returns. Never throws.
  seen(info: LargeOpenPage): void {
    try {
      const at = this.d.now();
      setImmediate(() => this.handle(info, at));
    } catch {
      /* records only */
    }
  }

  private handle(info: LargeOpenPage, at: Date): void {
    try {
      const row: LargePageRow = { date: etDate(at), at: at.toISOString(), read: info.read, parents: info.parents, legs: info.legs, total: info.total, page: info.page };
      const full = row.total >= ALPACA_ORDERS_PAGE_LIMIT;
      if (row.page !== 1) this.record("open_orders_large_page", { ...row });
      else if (full) this.handleFull(row);
      else {
        this.record("open_orders_large_page", { ...row });
        if (this.early?.date === row.date) this.early.latest = row;
        else if (!this.early || row.date > this.early.date) {
          this.early = { date: row.date, latest: row };
          this.earlyWarning(this.early).catch((err) => this.fly("open_orders_guard_failed", { error: words(err) }));
        }
      }
    } catch (err) {
      this.fly("open_orders_guard_failed", { error: words(err) });
    }
  }

  private handleFull(row: LargePageRow): void {
    let k = this.kinds.get(row.read);
    if (!k) this.kinds.set(row.read, (k = { latest: row, stored: 0, told: 0, lastPostedMs: undefined, postedHere: false, busy: false, backoff: new RetryBackoff(ALERT_FIRST_WAIT_MS, ALERT_MAX_WAIT_MS) }));
    const kind = k;
    kind.latest = row;
    const settled = new Promise<void>((done) =>
      this.record("open_orders_large_page", { ...row }, (stored) => {
        if (stored) kind.stored++;
        done();
      }),
    );
    if (kind.busy || !this.gapOver(kind) || !kind.backoff.due(this.d.now().getTime())) return;
    kind.busy = true;
    this.fullAlert(kind, settled)
      .catch((err) => this.fly("open_orders_guard_failed", { error: words(err) }))
      .finally(() => void (kind.busy = false));
  }

  // Whether FULL_ALERT_GAP_MS has passed since the kind's last alert (a time ahead of the clock is no reason to stay silent).
  private gapOver(k: Kind): boolean {
    if (typeof k.lastPostedMs !== "number") return true;
    const ms = this.d.now().getTime() - k.lastPostedMs;
    return ms < 0 || ms >= FULL_ALERT_GAP_MS;
  }

  private fly(event: string, fields: Record<string, unknown>): void {
    try {
      this.d.log("warn", event, fields);
    } catch {
      /* records only */
    }
  }

  // One row: Fly's log at once, then the run log in its turn. `settled` is told once whether the database took it.
  private record(event: string, fields: Record<string, unknown>, settled?: (stored: boolean) => void): void {
    this.fly(event, fields);
    if (this.rows.length >= ROWS_WAITING_MAX && event === "open_orders_large_page") {
      this.leftOut++;
      settled?.(false);
      return;
    }
    this.rows.push({ event, fields, settled });
    if (!this.working) void this.work();
  }

  // A mark read or write in its turn at the database.
  private inTurn<T>(ask: () => Promise<T>): Promise<T> {
    return new Promise<T>((done, failed) => {
      this.marks.push(async () => {
        try {
          done(await this.limited(ask()));
        } catch (err) {
          failed(err);
        }
      });
      if (!this.working) void this.work();
    });
  }

  // The database work, one thing at a time. Never rejects.
  private async work(): Promise<void> {
    this.working = true;
    for (;;) {
      const mark = this.marks.shift();
      if (mark) {
        await mark();
        continue;
      }
      const r = this.rows.shift();
      if (!r) break;
      const leftOut = this.leftOut;
      this.leftOut = 0;
      try {
        await this.limited(this.d.storeRow(r.event, leftOut > 0 ? { ...r.fields, rowsLeftOut: leftOut } : r.fields));
        r.settled?.(true);
      } catch (err) {
        this.leftOut += leftOut; // still owed to the next row stored
        this.fly("open_orders_row_not_stored", { event: r.event, error: words(err) });
        r.settled?.(false);
      }
    }
    this.working = false;
  }

  // Waits for `p` at most `ms`.
  private limited<T>(p: Promise<T>, ms = STEP_LIMIT_MS): Promise<T> {
    return Promise.race([
      p,
      this.sleep(ms).then((): never => {
        throw new Error("no answer in time");
      }),
    ]);
  }

  // One post, in its turn: never beside another post of this guard, and POST_GAP_MS after the last. `text` is asked for when the turn comes, so
  // it holds the numbers of that moment ("" when there is nothing left to post). `taken` is told when Discord took the post, even if the
  // answer came after the try was given up. Rejects when the try failed.
  private postInTurn(text: () => string, taken: () => void): Promise<void> {
    const run = this.lane.then(async () => {
      const words = text();
      if (words === "") return;
      let ok = false;
      const post = this.d.post(words).then((x) => {
        if (x !== true) return;
        ok = true;
        taken();
      });
      await this.limited(post);
      if (!ok) throw new Error("Discord did not take the post");
    });
    this.lane = run.catch(() => undefined).then(() => this.sleep(POST_GAP_MS)).catch(() => undefined);
    return run;
  }

  private async earlyWarning(e: { date: string; latest: LargePageRow }): Promise<void> {
    const key = openOrdersAlertKey(e.date);
    const backoff = new RetryBackoff(ALERT_FIRST_WAIT_MS, ALERT_MAX_WAIT_MS);
    let posted: LargePageRow | null = null; // the read the post named; also set by a post answered only after its try was given up
    const done = (): LargePageRow | null => posted;
    let recorded = false;
    let tries = 0;
    let why = "";
    let wake: () => void = () => undefined;
    const taken = new Promise<void>((r) => (wake = r));
    const recordOnce = (row: LargePageRow) => {
      if (!recorded) this.record("open_orders_alert", { ...row, tries });
      recorded = true;
    };
    while (tries < ALERT_TRIES_MAX) {
      tries++;
      try {
        if (!done()) {
          if (await this.inTurn(() => this.d.store.getControl(key))) return; // posted before a restart
          let named = e.latest;
          await this.postInTurn(
            () => (done() ? "" : earlyWarningText((named = e.latest))),
            () => {
              posted ??= named;
              wake();
            },
          );
        }
        const row = done() ?? e.latest;
        recordOnce(row);
        const mark = { ...row, postedAt: this.d.now().toISOString() };
        await this.inTurn(() => this.d.store.setControl(key, mark));
        return;
      } catch (err) {
        why = words(err);
        this.fly("open_orders_alert_retry", { date: e.date, tries, posted: done() !== null, error: why });
      }
      if (tries >= ALERT_TRIES_MAX) break;
      const wait = this.sleep(backoff.failed(this.d.now().getTime()));
      await (done() ? wait : Promise.race([wait, taken])); // posted already: only the mark is left to retry
      if (etDate(this.d.now()) !== e.date) {
        why = `the date changed before a try worked (last: ${why})`;
        break;
      }
    }
    const row = done();
    if (row) recordOnce(row);
    else this.record("open_orders_alert_not_posted", { ...e.latest, tries, error: why });
  }

  private async fullAlert(k: Kind, settled: Promise<void>): Promise<void> {
    const key = openOrdersFullAlertKey(k.latest.read);
    if (k.lastPostedMs === undefined) {
      try {
        const at = Date.parse(String((await this.limited(this.inTurn(() => this.d.store.getControl<{ postedAt?: unknown }>(key)), ROW_WAIT_MS))?.postedAt));
        k.lastPostedMs = Number.isFinite(at) ? at : null;
      } catch (err) {
        this.fly("open_orders_alert_mark_not_read", { read: k.latest.read, error: words(err) }); // posted all the same
      }
      if (!this.gapOver(k)) return; // posted less than 5 minutes ago, before a restart
    }
    await this.limited(settled, ROW_WAIT_MS).catch(() => undefined);
    let posted = false; // also set by a post answered only after its try was given up
    const done = (): boolean => posted;
    let wake: () => void = () => undefined;
    const taken = new Promise<void>((r) => (wake = r));
    let why = "";
    for (let tries = 1; tries <= ALERT_TRIES_MAX; tries++) {
      let row = k.latest;
      let upTo = 0;
      let number = 0;
      try {
        await this.postInTurn(
          () => {
            if (done()) return "";
            row = k.latest;
            upTo = k.stored;
            number = upTo - k.told;
            return fullAlertText(row, number, k.postedHere ? "last alert" : "start", k.lastPostedMs);
          },
          () => {
            posted = true;
            wake();
            const postedAt = this.d.now();
            k.lastPostedMs = postedAt.getTime();
            k.postedHere = true;
            k.told = Math.max(k.told, upTo);
            k.backoff.succeeded();
            const fields = { ...row, storedSinceLastAlert: number, tries, postedAt: postedAt.toISOString() };
            this.record("open_orders_full_alert", fields);
            this.mark(key, fields);
          },
        );
        return;
      } catch (err) {
        why = words(err);
        this.fly("open_orders_alert_retry", { read: row.read, tries, posted: done(), error: why });
      }
      if (done()) return;
      const wait = k.backoff.failed(this.d.now().getTime());
      if (tries < ALERT_TRIES_MAX) await Promise.race([this.sleep(wait), taken]);
      if (done()) return;
    }
    this.record("open_orders_alert_not_posted", { ...k.latest, storedSinceLastAlert: k.stored - k.told, tries: ALERT_TRIES_MAX, error: why });
  }

  // A full alert's mark: one write, not waited for; if it fails only a restart inside the 5 minutes could post again.
  private mark(key: string, fields: Record<string, unknown>): void {
    this.inTurn(() => this.d.store.setControl(key, fields)).catch((err) => this.fly("open_orders_alert_mark_not_stored", { key, error: words(err) }));
  }
}

function words(err: unknown): string {
  return String((err as Error)?.message ?? err).slice(0, 160);
}
