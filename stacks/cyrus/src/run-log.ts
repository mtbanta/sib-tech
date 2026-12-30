// What goes into the database's run log (the `events` table). On 2026-11-02 the table stayed empty all day because
// only warnings and errors were stored and the day logged none (the close-out failure was logged at info level).
// Now the info events that tell the story of a day are stored too: commands, limit decisions, the stream start,
// unprotected positions, sale problems, the start and stop of the worker. Per-trade events (signals, each entry
// sent) are NOT stored here: the orders table already holds every entry, and a busy day would bury this log. One exception, by Michael's
// answers of 2026-12-03 on capped entries: each capped entry's outcome (`capped_entry`, with its limit price and cushion) and a capped entry
// partly filled at its time limit (`capped_partial_at_limit`) are stored, a few rows per capped entry, so the reviews can judge them; and
// one `held_exits_of_cancelled_entry` row for each entry Alpaca cancelled after it bought some shares, its exits left held (2026-12-03).
import type { Logger } from "./log.ts";
import type { Redactor } from "./redact.ts";
import type { Store } from "./store.ts";

export const STORED_INFO_EVENTS = new Set([
  // The shadow watch (piece 1 of the screen-after-open proposal; logging only): the would-be watch set, each window's would-be list, the warm-up.
  "shadow_watch_set",
  // The after-open list (piece 3): the watch set, the hold, the list step's outcome and the list it built.
  "watch_set_done",
  "list_hold_on",
  "list_hold_cleared",
  "list_time_built",
  "list_time_none",
  "list_time_failed",
  // "Turns down" (piece 4): one row when a listed name turns down.
  "turned_down",
  "turn_down_ended",
  // The pause lists from the window (piece 5).
  "pause_list_built",
  "pause_list_none",
  "pause_list_failed",
  "shadow_list",
  "shadow_warmup",
  "shadow_open_compare",
  // The pause reference record (Michael's item 2 of 2026-12-16 evening; records only).
  "shadow_pause_refs",
  "shadow_pause_outcome",
  "command",
  "limits_decision",
  "stream_started",
  "worker_started",
  "worker_stopping",
  "unprotected_position",
  "loss_stop_sale_retried",
  "future_days_reset",
  "sell_refused",
  "invalid_free_count", // Michael's item 3 of 2026-12-04: a sale stopped before the gate by an invalid free count from Alpaca
  "sell_failed",
  "liquidation_result",
  "unprotected_position_already_gone",
  "order_list_incomplete",
  "entries_swept_while_stopped",
  "order_record_update_failed",
  // The live order updates connecting (every day since the speed release).
  "order_stream",
  "order_stream_reconnect_sync",
  "lost_exit_fast_ended",
  // The moved take-profit (Michael's decision of 2026-11-18): one row per move, and a phase skipped because the quote read failed or the
  // shared request budget had no room; a refusal by the sell gate.
  "take_profit_moved",
  "move_wait_cap_reached", // Michael's answer of 2026-12-08 (evening): a fill wait ended by its wake-up cap, not its clock (records only)
  "fill_wait_extra", // Michael's yes of 2026-12-29 (entry 244): each use of the fill wait's extra time at a scheduled close-out (records only)
  // The exit pair (Michael's approval of 2026-11-21; group 2, round 1): its refusals, a pair seen broken (answer 3) and its rest cancelled,
  // one found broken at start-up, and the day's switch (on or off), so the end-of-day review can count them from the run log.
  "exit_pair_refused",
  "exit_pair_broken",
  "exit_pair_rest_cancel",
  // Michael's answer 5 of 2026-11-30: a partly filled pair's rest sold and counted in the 5-minute line instead of posted in `alerts`.
  "exit_pair_rest_sold",
  // Michael's decisions 4 and 1 of 2026-11-24 (logging): why a broken pair waited, when its sale started, a broken pair forgotten, and a
  // remainder's sale that ended because its symbol was fully protected or its own shares were gone.
  "exit_pair_broken_wait",
  "exit_pair_sale_start",
  "exit_pair_forgotten",
  "cleanup_fully_protected",
  "cleanup_own_none_left",
  "cleanup_cover_disagrees",
  "startup_exit_pair_broken",
  "exit_pair_switch",
  // Piece b of 2026-12-02 (Michael's yes of 2026-12-03, 5:00 AM, item 1; logging only): an after-close `pair on`/`pair off` that could not be
  // stored for the next trading day (the calendar unreadable, or that day's record missing or not one to switch), as both review briefs say.
  "exit_pair_not_stored",
  // Capped entries (Michael's answers of 2026-12-03; logging only): the day's switch (`capped on` / `capped off`, for today or stored for the
  // next trading day; also set to off by `bracket default`, `load on` or a bracket too small for the cushion, with `by`), a switch not stored with the reason, each capped entry's outcome with its limit price and cushion (one row an entry, a
  // further row "crossed" when a fill arrives after its cancel was sent, and "bought_after_cancel" when the order sync finds it cancelled with
  // shares bought and its exits held), and a capped entry partly filled at its time limit (answer 3).
  "capped_switch",
  "capped_not_stored",
  "capped_entry",
  "capped_partial_at_limit",
  // Michael's item d of 2026-12-07 (capped-partial.ts; logging only): the cancel of a partly filled capped entry's rest (filled and asked
  // counts, answered or failed), one kept working instead (the stop flag on or not read), a crossing fill in part (no fast sale), the look's
  // wait for its exits to settle, its decision (the entry's final state, its exits, the route), each try of the fresh stop or pair (order
  // id, price, outcome), and a try that found the copy changed.
  "capped_partial_cancel",
  "capped_partial_kept",
  "capped_partial_crossed",
  "capped_partial_settle",
  "capped_partial_final",
  "capped_partial_protect",
  "capped_partial_skipped",
  // Option Q, piece 1 (Michael's decision 3 of 2026-12-15; records only): each live cancel try (or its hand-back), and each walk action the
  // re-check skipped because a live cancel try began after the walk's reads.
  "q_start",
  "q_walk_skipped",
  // Michael's approved change of 2026-12-03 (about 6:55 PM CT): an entry Alpaca cancelled after it bought some shares, its exits left held
  // (no protection), found by the missing-exit check, whose sale then sells exactly those shares (one row an entry).
  "held_exits_of_cancelled_entry",
  // The trailing stop (Michael's approvals of 2026-11-30): the switch; one row a raise; one a position; every safety sale that waited for a raise;
  // a raise taken for refused that Alpaca showed in force after all.
  "trail_switch",
  "stop_raise",
  "stop_raise_dropped",
  "stop_unanswered_wait",
  "stop_unanswered_wait_ended",
  "stop_raise_cancel_after_settle",
  "stop_raise_failed",
  "stop_raise_lookup_failed",
  "stop_raise_ended",
  "stop_raise_wait",
  "stop_raise_late",
  "stop_raise_reverted",
  "stop_raise_checked",
  "hidden_stop_ended",
  "hidden_stop_end_seen",
  "hidden_stop_sale",
  // Group 2, round 10, S4 (logging only, with trailing used that day): a stop cancelled when its take-profit partly filled, `ours` true when the
  // stack itself may have cancelled it (the Fly log's `stop_cancelled_at_partial_take_profit` is not stored, as with trailing off).
  "trail_stop_cancelled_at_partial_take_profit",
  "told_later_dropped",
  "fresh_stop_price",
  "trail_state_read",
  "trail_state_failed",
  // The day's bracket set (Michael's answer 4 of 2026-11-30).
  "bracket_set",
  // The day back to the default bracket (`bracket default`, Michael's backlog item of 2026-11-30).
  "bracket_default",
  "move_phase_skipped",
  "move_phase_failed",
  "move_phase_none",
  "move_phase_no_room",
  "move_phase_skips",
  "replace_refused",
  // Close-out speed (Michael's item a of 2026-12-07, night): every replace Alpaca refused, with its whole answer text (option P), and the
  // move phase's sends, their span and the most in flight at once (option A).
  "move_replace_refused",
  "move_phase_sends",
  // R1 (Michael's item b of 2026-12-07, night; logging only): the day switch (`r1 on` / `r1 off`) and one not stored with the reason; each
  // R1 replace sent (one row, with its answer and, from the live updates, its fill); each position due for R1 but not sent (`why`); and one
  // summary row per move phase run with R1 on.
  "r1_switch",
  "r1_not_stored",
  "r1_replace",
  "r1_skipped",
  "r1_summary",
  // R1's late fills (Michael's item of 2026-12-08; logging only): one row per fill of R1's order heard after the fill wait ended (the
  // `r1_replace` row holds only what was heard by its writing), with its time, shares and price (moved-take-profit.ts, R1_LATE_WINDOW_MS).
  "r1_late_fill",
  // R1 fix 1 (Michael's item b of 2026-12-08): the one cancel by id of an R1 order the cancel of every order did not reach, with Alpaca's answer.
  "r1_recancel",
  // Item 3 of 2026-11-16 (group 2, round 1): a missing-exit sale (the fast sale's too) that stood aside for a sale of the whole account or
  // the close-out, with its symbol (the stored `liquidation_result` row has none).
  "unprotected_position_yielded",
  "order_stream_started",
  // Michael's decision of 2026-11-09 (logging only): why a sale is blocked, and the remainder sales with the age of the order list.
  "sale_blocked",
  "bare_remainder",
  // Michael's approval of 2026-11-10: a sale noticed late (logging only), and a remainder sale recounted because its take-profit filled
  // more shares while its cancel landed (fix A).
  "late_notice",
  "remainder_recount",
  // Michael's decision 2 of 2026-11-25 (logging only): the missing-exit sale's checks (its looks, pauses, polls and market sale).
  "missing_exit_sale_checks",
  // Michael's yes of 2026-12-22 (entry 233; records only): the same checks for every other one-position protective sale, and each wait between
  // sales: behind another sale (`sale_turn_waited`) or for Alpaca's room (`sale_line_waited`, before this in Fly's log only).
  "protective_sale_checks",
  "sale_turn_waited",
  "sale_line_waited",
  // Michael's item c of 2026-12-07 (logging): a one-position sale's re-check of its entry's shares right before it sells (the fast sale
  // always, any other when it waited its turn in the sale queue): the counts before and after, the queue wait, the re-read's time, what it sold.
  "sale_recheck",
  // Group 2 review, round 1: a "not filled yet" sale whose closing line was dropped (ended unfilled, or not seen filled in 2 minutes).
  "awaiting_fill_dropped",
  // Michael, 2026-11-12 (afternoon, logging only): the fast sale for lost exits (A5) and the fresh stop for remainders (A4), so their
  // timing is kept in the run log and not only in Fly's short log.
  "lost_exit_fast_start",
  "lost_exit_fast",
  "lost_exit_fast_skipped",
  "lost_exit_fast_failed",
  "cleanup_covered_by_own_sale",
  "fresh_stop",
  "fresh_stop_gone",
  "fresh_stop_ended",
  "fresh_stop_recovered",
  "fresh_stop_unclear",
  "fresh_stop_refused",
  "fresh_stop_lookup_failed",
  // The same release: the afternoon load window's start and its 30 minute close-out, and symbols the screen dropped as not tradable.
  "load_afternoon",
  "load_afternoon_ended_early", // Michael's request of 2026-11-17: his stop or flatten during the window (it may start again)
  "afternoon_closeout",
  "screen_not_tradable",
  // Item 2 of 2026-11-13 (group 2, round 1 of the weekend build): the timed-out stop's status checks and end, a try that waited for room in
  // the shared request budget (since the redesign of 2026-11-14: a timed-out stop's try, the 15 second limit, or the list-lag recheck's own
  // timer, at most once per refusal, and the recheck at most until its 30 second window ends), and the start-up protection check.
  "fresh_stop_timeout_check",
  "fresh_stop_timeout_ended",
  "timed_out_try_out_of_room",
  "startup_protection_check",
  "startup_protection_check_failed",
  "startup_fresh_stop_confirmed",
  "startup_fresh_stop_unconfirmed",
  "timed_out_stops_save_failed",
  // Item 3 of 2026-11-13: the loss stop's retry pausing (after a rate limit, or a check whose sales were all refused).
  "loss_stop_retry_backoff",
  // Item 3 of 2026-11-13 (group 2, round 3 of the weekend build): a failed lookup of an entry missing from the listing, with its wait.
  "order_lookup_failed",
  // Michael's item 4 of 2026-11-13 (afternoon): a sync of 2 seconds or more, with the time of each step.
  "sync_slow",
  // B1 of 2026-12-10 (Michael's decision, records only): every order sync or look that sent a lookup, with each lookup's time and tries
  // (about 6 rows a minute in a session, inferred from part B's 5 to 8 lookups a sync every 10 s).
  "sync_lookups",
  // Michael's item 1 of 2026-11-13 (afternoon): the order list still showing a stop open that the live update reported cancelled.
  "stop_cancel_list_lag",
  "stop_cancel_list_cleared",
  // Item 4 of 2026-11-13: the morning screen's duration (now at 8:15 AM, 10 minutes before "Armed").
  "screen_done",
  // Michael's request of 2026-12-02: the screen's price ceiling (the day's largest position) and the names it skipped for price.
  "screen_price_ceiling",
  // Group 2, round 1 (rare, part of the day's story): the afternoon window's failures and cancels.
  "load_afternoon_failed",
  "load_afternoon_refused",
  "load_afternoon_cancelled",
  "load_afternoon_not_switched",
  // Michael's item of 2026-12-08 (logging only): the mid-day re-screens and the second pause's close-out never reached this log (their info
  // rows were not in this list; on 2026-12-08 there were none all day). Every `rescreen_` name the worker logs, and the second pause's own
  // close-out row (the first pause's story is in `closeout_result` and `liquidation_result`; the afternoon window's in `afternoon_closeout`).
  // A structure test checks every `rescreen_` and `midday2_closeout` name in worker.ts is here. The error-level ones are stored anyway
  // (every warning and error is); they are listed so the list names the whole set.
  "rescreen_done",
  "rescreen_failed",
  "rescreen_skipped",
  "rescreen_list_restored",
  "rescreen_restore_failed",
  "rescreen_phase_write_failed",
  "rescreen_step_failed",
  "midday2_closeout",
  // Michael's optional item of 2026-12-08 (evening; logging only, group 2): "add the midday2_skipped and midday_startup log rows the briefs
  // expect". The second pause skipped after an afternoon window (`date`, `why`, `pauseAt`), and a start during a mid-day pause and what it
  // decided (`action`, `deploy`, `release`, `pause` 2 for the second pause). Before this they were in Fly's log only.
  "midday2_skipped",
  "midday_startup",
  // Michael's ruling B of 2026-11-12: every fresh stop's time to confirm, and the 15 second limit.
  "fresh_stop_confirmed",
  "fresh_stop_timeout",
  "fresh_stop_timeout_cancel",
  "fresh_stop_timeout_cancel_failed",
  // Group 2, round 4 of the night release: a cancel of a timed-out stop the sale never sent, and a try that found that stop still open.
  "fresh_stop_timeout_cancel_not_sent",
  "fresh_stop_timeout_still_open",
  "fresh_stop_unclear_end",
  // The redesign of 2026-11-14, part 1 (for the reviews): a budgeted try that sent more than it reserved (at most once per try), a request
  // sent after its try ended, a fresh-stop lookup skipped for lack of room (once per wait: the first refusal in a row), and a list-lag recheck
  // dropped at the end of its window (at most once per window). Every refusal (`budget_refused`) stays in Fly's log only; the per-minute
  // statistics (`governor_stats`, stored) count them.
  "budget_overdraft",
  "budget_sent_after_end",
  "fresh_stop_lookup_skipped",
  "list_lag_recheck_window_over",
  // The redesign of 2026-11-14, part 2 (rare): an action of the protection loop that threw, when no worker reports it (the worker logs it at
  // error level and alerts; that entry's next action waits 5 s, doubling to 30 s).
  "protection_action_failed",
  // Night build of 2026-11-16 (group 2, round 1; logging only). Protect-first's episodes (item 2): they fire only while it is switched on
  // (`PROTECT_FIRST.on`; switched off: see the constant), about one started and one ended row an episode, and one when it reaches its 30 s
  // limit. Item 1: `cancel_not_confirmed`, in three forms: an answered lookup still shows the order working with the 2 re-sends used; the
  // third failed lookup with the re-sends used (`lookupsFailed`); the fourth thrown cancel (`thrown`). Up to about 3 rows an order per 60 s
  // cancel memory (group 2, night round 2: measured 3). The re-sends (`cancel_resent`, logged once Alpaca took the re-send), failed lookups
  // (`cancel_lookup_failed`) and skipped lookups (`cancel_lookup_skipped`) stay in Fly's log only.
  "protect_first_started",
  "protect_first_limit_reached",
  "protect_first_ended",
  "cancel_not_confirmed",
  // Michael's item 1d of 2026-12-29 (records only): each try of the emergency close-out (at most EMERGENCY_CLOSEOUT_TRIES a day), with its
  // number, whether it ended flat, how many symbols were left and the requests it used. Before this it was in Fly's log only.
  "emergency_closeout",
]);

export function shouldStoreEvent(level: "info" | "warn" | "error", event: string): boolean {
  return level !== "info" || STORED_INFO_EVENTS.has(event);
}

export type LogAndStore = (level: "info" | "warn" | "error", event: string, fields?: Record<string, unknown>) => void;

// Every line goes to Fly's log; the ones `shouldStoreEvent` picks also go into the run log, already redacted. A failed write is dropped
// (the line is still in Fly's log). Moved here from main.ts unchanged (group 2, night build of 2026-11-16, round 1) so it can be tested.
// Michael's item 1d of 2026-12-29: the emergency close-out runs mostly while the database is failing, so its record, alone, is tried again when
// its write fails: after 30 s, doubling to 5 minutes, at most KEPT_EVENT_TRIES writes in all (about 43 minutes), with the time it was logged
// in the row (`loggedAt`). At most EMERGENCY_CLOSEOUT_TRIES such rows a day. A worker that stops before then loses the row, as before; the
// line is still in Fly's log. Never waited on; the timers do not keep the process alive.
export const KEPT_EVENTS = new Set(["emergency_closeout"]);
export const KEPT_EVENT_TRIES = 12;
export function makeLogAndStore(
  log: Logger,
  store: Pick<Store, "addEvent">,
  redact: Redactor,
  later: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms).unref(),
): LogAndStore {
  return (level, event, fields) => {
    log(level, event, fields);
    if (KEPT_EVENTS.has(event)) {
      const row = JSON.parse(redact(JSON.stringify({ ...fields, loggedAt: new Date().toISOString() })));
      const write = (n: number): void =>
        void store.addEvent(level, event, row).catch(() => {
          if (n < KEPT_EVENT_TRIES) later(() => write(n + 1), Math.min(30_000 * 2 ** (n - 1), 300_000));
        });
      write(1);
      return;
    }
    if (shouldStoreEvent(level, event)) void store.addEvent(level, event, JSON.parse(redact(JSON.stringify(fields ?? {})))).catch(() => undefined);
  };
}
