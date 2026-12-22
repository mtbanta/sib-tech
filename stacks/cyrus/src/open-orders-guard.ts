// THE OPEN-ORDERS PAGE GUARD (Michael's decisions of 2026-12-21, night). His words: "build a guard (group 2, records and alert only, no change
// to any sell decision): whenever any open-orders read returns a full page (500 legs), store a row and post one alert per day naming the read
// and the count", then: "The guard alerts at 400 counted legs (parents plus the exits returned with them), not 500, to leave room for exits
// Alpaca may count but not return. Store the count on every alert." Records and one alert a day only: nothing here changes what the worker
// reads, sends, cancels, sells or refuses. Paper trading only; research input for a human decision, never an instruction to act.
//
//  - What is seen: every page of every open-orders read the worker's Alpaca client makes (alpaca-trading.ts, LargeOpenPage) that holds
//    OPEN_ORDERS_ALERT_LEGS (400) or more orders, exit legs returned with them counted. What it cannot see is said there.
//  - Row `open_orders_large_page` for every such page: date (New York), at, read, parents, legs, total, page.
//  - One alert a New York date, for that date's first such page. The day is marked in the control row `open_orders_alert:<date>` once Discord
//    has taken the post, so a restart the same day posts no second one. Row `open_orders_alert` records the post, with the same counts.
//    Two narrow cases can still post twice: the worker dies between the post and the mark, or Discord takes a post but its answer is lost.
//  - Never in the read's path: `seen` only notes the page and hands the rest to a later turn of the event loop; nothing is awaited by a read,
//    no request goes to Alpaca, and no error leaves this file.
//  - Rows are written one at a time (the database pool has 3 connections, which the order path uses too). A row whose write fails is dropped,
//    as every run-log row is; its line is still in Fly's log. While the database is slow, up to ROWS_WAITING_MAX rows wait; past that a row
//    is left out and counted, and the next row stored carries that count (`rowsLeftOut`).
//  - The alert's retry (a day mark that could not be read or written, or a post Discord did not take): at most ALERT_TRIES_MAX tries a date,
//    30 s apart at first, doubling to 30 minutes. A try that hangs counts as failed after STEP_LIMIT_MS. With the mark unreadable nothing is
//    posted (it might be a second alert); if no try works, or the date changes first, the row `open_orders_alert_not_posted` says so.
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
export const openOrdersAlertKey = (date: string): string => `open_orders_alert:${date}`;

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

// The alert's words. The alerts channel adds "Paper trading only." itself (discord.ts, footerFor).
export function openOrdersAlertText(row: LargePageRow): string {
  const full = row.total >= ALPACA_ORDERS_PAGE_LIMIT;
  const head = full ? `A read of the open orders has reached Alpaca's limit of ${ALPACA_ORDERS_PAGE_LIMIT}.` : `A read of the open orders is getting close to Alpaca's limit of ${ALPACA_ORDERS_PAGE_LIMIT}.`;
  const means = full
    ? `Alpaca sends at most about ${ALPACA_ORDERS_PAGE_LIMIT} at a time, so some open orders may be missing from that read.`
    : `Alpaca sends at most about ${ALPACA_ORDERS_PAGE_LIMIT} at a time. I do not know of any order missing from this read, but open orders could be missing if a read passes that limit.`;
  return `**${head}** At ${centralClock(new Date(row.at))} on ${row.date}, ${row.read} got ${row.total} orders in one page (${row.parents} orders plus ${row.legs} exit orders attached to them). ${means} This is a notice only: nothing was changed or sold because of it. I post this at most once a day; every read of ${OPEN_ORDERS_ALERT_LEGS} or more is stored in the run log.`;
}

export class OpenOrdersGuard {
  private readonly d: OpenOrdersGuardDeps;
  private readonly sleep: (ms: number) => Promise<void>;
  private rows: Array<{ event: string; fields: Record<string, unknown> }> = [];
  private leftOut = 0;
  private writing = false;
  private alertDate = ""; // the newest date whose alert has been started (one start a date)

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
      this.record("open_orders_large_page", { ...row });
      if (row.date <= this.alertDate) return;
      this.alertDate = row.date;
      this.alert(row).catch((err) => this.fly("open_orders_guard_failed", { error: words(err) }));
    } catch (err) {
      this.fly("open_orders_guard_failed", { error: words(err) });
    }
  }

  private fly(event: string, fields: Record<string, unknown>): void {
    try {
      this.d.log("warn", event, fields);
    } catch {
      /* records only */
    }
  }

  // One row: Fly's log at once, then the run log in its turn.
  private record(event: string, fields: Record<string, unknown>): void {
    this.fly(event, fields);
    if (this.rows.length >= ROWS_WAITING_MAX && event === "open_orders_large_page") {
      this.leftOut++;
      return;
    }
    this.rows.push({ event, fields });
    if (!this.writing) void this.write();
  }

  // Never rejects.
  private async write(): Promise<void> {
    this.writing = true;
    for (let r = this.rows.shift(); r; r = this.rows.shift()) {
      const leftOut = this.leftOut;
      this.leftOut = 0;
      try {
        await this.d.storeRow(r.event, leftOut > 0 ? { ...r.fields, rowsLeftOut: leftOut } : r.fields);
      } catch (err) {
        this.leftOut += leftOut; // still owed to the next row stored
        this.fly("open_orders_row_not_stored", { event: r.event, error: words(err) });
      }
    }
    this.writing = false;
  }

  // Waits for `p` at most STEP_LIMIT_MS.
  private limited<T>(p: Promise<T>): Promise<T> {
    return Promise.race([
      p,
      this.sleep(STEP_LIMIT_MS).then((): never => {
        throw new Error("no answer in time");
      }),
    ]);
  }

  private async alert(row: LargePageRow): Promise<void> {
    const key = openOrdersAlertKey(row.date);
    const backoff = new RetryBackoff(ALERT_FIRST_WAIT_MS, ALERT_MAX_WAIT_MS);
    const text = openOrdersAlertText(row);
    let posted = false; // also set by a post answered only after its try was given up
    let recorded = false;
    let tries = 0;
    let why = "";
    while (tries < ALERT_TRIES_MAX) {
      tries++;
      try {
        if (!posted) {
          if (await this.limited(this.d.store.getControl(key))) return; // posted before a restart
          if (!posted) {
            const post = this.d.post(text).then((ok) => {
              if (ok === true) posted = true;
            });
            await this.limited(post);
            if (!posted) throw new Error("Discord did not take the post");
          }
        }
        if (!recorded) {
          recorded = true;
          this.record("open_orders_alert", { ...row, tries });
        }
        await this.limited(this.d.store.setControl(key, { ...row, postedAt: this.d.now().toISOString() }));
        return;
      } catch (err) {
        why = words(err);
        this.fly("open_orders_alert_retry", { date: row.date, tries, posted, error: why });
      }
      if (tries >= ALERT_TRIES_MAX) break;
      await this.sleep(backoff.failed(this.d.now().getTime()));
      if (etDate(this.d.now()) !== row.date) {
        why = `the date changed before a try worked (last: ${why})`;
        break;
      }
    }
    if (!posted) this.record("open_orders_alert_not_posted", { ...row, tries, error: why });
    else if (!recorded) this.record("open_orders_alert", { ...row, tries });
  }
}

function words(err: unknown): string {
  return String((err as Error)?.message ?? err).slice(0, 160);
}
