// The 2:30 close-out days against the 2:45 days (Michael, 2026-12-22, evening, word for word: "A comparison script for the 2:30 trial
// (reviews only, no trading code): for each close-out from Dec 16 to Dec 24, time to last sale, time to confirmed flat, worst time without a
// stop, leftovers, market sales, and the session's result, with 2:30 days against 2:45 days. Ready to run Thursday after the close.").
// Research input for a human decision, never an instruction to act. Paper trading only.
//
// Read only: select statements in a read-only transaction, and order files already on disk. It asks Alpaca for nothing, and prints no key.
//
// How to run it (Thursday 2026-12-24 after the 12:00 PM CT close and the 12:05 PM daily summary; market closed):
//  0. Make the folder: mkdir /private/tmp/claude-501/s/.../scratchpad/cmp
//     Until the branch is merged (after the switch-back), this script is not in the main checkout. Make a worktree of its branch first:
//       git -C /Users/mtbanta/Projects/sib-tech worktree add --detach /private/tmp/claude-501/s/.../scratchpad/cmp-tree origin/closeout-compare-2026-12-22
//     It needs nothing installed there: it takes the database package and the key file from the main checkout. alpaca-orders.mjs is run from the
//     main checkout.
//  1. For each trading day, one order file named orders-YYYY-MM-DD.json in one folder of your scratch folder, read with `flat`, from the open
//     to after the close, for example:
//       node /Users/mtbanta/Projects/sib-tech/builds/session-tools/alpaca-orders.mjs 2026-12-23T14:30:00Z 2026-12-23T21:05:00Z /private/tmp/claude-501/s/.../scratchpad/cmp/orders-2026-12-23.json flat
//     Days: 2026-12-16, 17, 18, 21, 22, 23 (each 14:30:00Z to 21:05:00Z) and 2026-12-24 (a half day: 14:30:00Z to 18:10:00Z). About 30 s a day;
//     with the market closed, up to four at once (each sends at most 30 requests a minute).
//  2. Before the merge:
//       node /private/tmp/claude-501/s/.../scratchpad/cmp-tree/builds/session-tools/closeout-compare.mjs /private/tmp/claude-501/s/.../scratchpad/cmp
//     After it: node /Users/mtbanta/Projects/sib-tech/builds/session-tools/closeout-compare.mjs /private/tmp/claude-501/s/.../scratchpad/cmp
//  3. Remove the worktree: git -C /Users/mtbanta/Projects/sib-tech worktree remove /private/tmp/claude-501/s/.../scratchpad/cmp-tree
// A day with no close-out stored yet, or no usable order file, is listed as "not ready" with why, and left out of the comparison.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { compareGroups, measureDay } from "./closeout-compare-core.mjs";

const DAYS = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"];
const dir = process.argv[2];
if (!dir || !dir.startsWith("/private/tmp/claude-501/s/") || !dir.includes("/scratchpad/") || dir.includes("..")) {
  console.log("refused: give one folder inside your own scratch folder (/private/tmp/claude-501/s/.../scratchpad/...) holding orders-YYYY-MM-DD.json");
  process.exit(2);
}
const repo = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus";
const pg = createRequire(`${repo}/package.json`)("pg");
process.loadEnvFile(`${repo}/.env.local`);
const limit = setTimeout(() => { console.log("stopped: 60 s time limit"); process.exit(4); }, 60_000);
const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, connectionTimeoutMillis: 10_000, statement_timeout: 20_000, query_timeout: 25_000 });

const s = (v) => (v === null || v === undefined ? "none" : `${(v / 1000).toFixed(2)} s`);
const usd = (v) => `${v < 0 ? "-" : "+"}$${Math.abs(v).toFixed(2)}`;
const ct = (v) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" }).format(new Date(v));
const ctDay = (v) => `${new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(v))} CT`;
const range = (r, f) => (r === null ? "none" : r.n === 1 ? `${f(r.lowest)} (one day)` : `${f(r.median)} median, ${f(r.lowest)} to ${f(r.highest)} (${r.n} days)`);

try {
  await client.connect();
  await client.query("begin read only");
  const days = (await client.query("select trade_date::text as date, open_at, close_at from trading_days where trade_date = any($1::date[])", [DAYS])).rows;
  const rows = (await client.query("select at, event, data from events where event in ('closeout_result', 'liquidation_result') and at >= '2026-12-16T14:00:00Z' and at < '2026-12-25T06:00:00Z' order by at")).rows;
  const starts = (await client.query("select at, data from events where event = 'worker_started' and at >= '2026-12-15T21:00:00Z' and at < '2026-12-24T17:30:00Z' order by at")).rows;
  await client.query("rollback");

  const measured = DAYS.map((date) => {
    const day = days.find((d) => d.date === date);
    if (!day || !day.open_at || !day.close_at) return { date, ready: false, why: "no trading day stored yet" };
    const inDay = rows.filter((r) => r.at >= day.open_at && r.at <= new Date(day.close_at.getTime() + 60 * 60_000));
    const path = `${dir}/orders-${date}.json`;
    return measureDay({ date, openAt: day.open_at, closeAt: day.close_at, closeouts: inDay.filter((r) => r.event === "closeout_result"), liquidations: inDay.filter((r) => r.event === "liquidation_result"), file: existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null });
  });

  console.log("# The 2:30 close-out days against the 2:45 days\n\nResearch input for a human decision, never an instruction to act. Paper trading only.\n");
  console.log("## Every close-out\n");
  console.log("| Day | Close-out (CT) | Setting | Positions | Time to last sale | Time to confirmed flat | Worst time without a stop | Leftovers | Market sales | Market sales below the stop | The session's result |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const d of measured) {
    if (!d.ready) { console.log(`| ${d.date} | not ready: ${d.why} | | | | | | | | | |`); continue; }
    for (const c of d.closeouts) {
      const res = c.result.unbalanced.length ? `not a true result (shares bought and sold differ: ${c.result.unbalanced.join(", ")})` : c.result.entries === 0 ? "no entries" : `${usd(c.result.usd)} on ${c.result.entries} entries`;
      if (!c.measured) { console.log(`| ${d.date} | ${c.path ?? "a close-out"}, times not measured: ${c.why} | | | | ${c.flat ? "flat" : "NOT FLAT"} | | | | | ${res} |`); continue; }
      const setting = c.minutesBeforeClose === null ? (c.path === "midday" ? "mid-day pause" : (c.path ?? "other")) : `${c.minutesBeforeClose} min before the close`;
      const worst = c.nothingHeld ? "nothing held" : `${c.worstNoStop ? `${c.worstNoStop.atLeast ? "at least " : ""}${s(c.worstNoStop.ms)} (${c.worstNoStop.symbol}${c.worstNoStop.atLeast ? ", still held" : ""})` : "not measured"}${c.noStopUnknown.length ? `; not measured for ${c.noStopUnknown.join(", ")}` : ""}`;
      const flat = c.flat ? `${s(c.flatMs)}${c.flatFrom === "closeout_result" ? " (closeout_result row)" : ""}` : "NOT FLAT";
      const left = [...c.leftovers.map((l) => `${l.symbol} ${l.qty}`), ...(c.stillHeld.length ? [`still held: ${c.stillHeld.join(", ")}`] : [])].join("; ") || "none";
      console.log(`| ${d.date} | ${ct(c.startMs)}${c.fromDue ? "" : " (triggered)"}${c.retries ? `, ${c.retries} retries` : ""} | ${setting} | ${c.positions.length} | ${s(c.lastSaleMs)} | ${flat} | ${worst} | ${left} | ${c.marketSales.positions ? `${c.marketSales.positions} (${c.marketSales.qty} shares)` : "none"} | ${c.belowStop.qty ? `${c.belowStop.qty} shares, $${c.belowStop.usd.toFixed(2)}` : "none"} | ${res} |`);
    }
    if (!d.regular) console.log(`| ${d.date} | the regular close-out is not stored yet | | | | | | | | | |`);
  }
  const g = compareGroups(measured);
  console.log("\n## The regular close-out: 2:30 days against 2:45 days\n");
  console.log("| Measure | 2:30 days (30 minutes before the close) | 2:45 days (15 minutes before) |\n|---|---|---|");
  const line = (name, f) => console.log(`| ${name} | ${f(g.at230)} | ${f(g.at245)} |`);
  line("Days", (x) => x.days.join(", ") || "none");
  line("Days with nothing held (no times)", (x) => x.nothingHeld.join(", ") || "none");
  line("Days not flat at the end", (x) => x.notFlat.join(", ") || "none");
  line("Positions", (x) => range(x.positions, String));
  line("Time to last sale", (x) => range(x.lastSaleMs, s));
  line("Time to confirmed flat", (x) => range(x.flatMs, s));
  line("Worst time without a stop", (x) => `${range(x.worstNoStopMs, s)}${x.worstIsAtLeast ? "; at least, a position was still held" : ""}${x.noStopUnknown.length ? `; not measured for every position on ${x.noStopUnknown.join(", ")}` : ""}`);
  line("Leftovers (and still held)", (x) => `${x.leftovers} (${x.stillHeld})`);
  line("Market sales", (x) => String(x.marketSales));
  line("Market sales below the stop", (x) => (x.belowStop.qty ? `${x.belowStop.qty} shares, $${x.belowStop.usd.toFixed(2)}` : "none"));
  line("The last session's result (days with entries)", (x) => range(x.resultUsd, usd));

  console.log("\nA few days on each side, with very different numbers of positions, cannot settle which time is better.");
  console.log("\n## What else differed between the days (from the worker's stored start rows)\n");
  let prev = null;
  for (const w of starts) {
    const changed = prev === null ? [] : Object.keys({ ...prev, ...w.data }).filter((k) => k !== "recentStarts" && JSON.stringify(prev[k]) !== JSON.stringify(w.data[k])).map((k) => `${k} ${JSON.stringify(prev[k]) ?? "not there"} to ${JSON.stringify(w.data[k]) ?? "not there"}`);
    if (prev === null || changed.length) console.log(`- Started ${ctDay(w.at)}: ${prev === null ? `close-out ${w.data.closeoutMinutesBeforeClose} minutes before the close` : changed.join("; ")}`);
    prev = w.data;
  }
  console.log(`
## How to read it

- The clock is not the only difference. From Friday 2026-12-18 the list is built after the open, entries start at 9:00 and at most 20 positions are held; from Tuesday 2026-12-22 each stock has its own sale line (v80). So a gap between the two groups cannot be put down to the close-out time alone. The mid-day close-outs are not moved by the setting: they show how much close-outs vary by themselves.
- A handful of days, some with few positions or none. Thursday 2026-12-24 is a half day (close-out 11:30 AM CT).
- Times run from the close-out's due time (the worker's clock) to Alpaca's last fill, and to the stored flat row (the database's clock). The gaps between the clocks are not measured. A close-out marked "(triggered)" has no due time and runs from its trigger.
- Worst time without a stop: from Alpaca's cancel of a position's stop to its last share sold; 0 when it sold in one piece. "At least" means the position was still held at the close-out's last row, so its time had not ended. Leftovers: positions whose last shares went by a market sale, and any still held.
- The session's result is the paper dollars from sales less purchases, from the close-out before it (or the open) to this one, before any fees. It is what the whole session made, not what the close-out made.
- A sale by \`flatten\` or the daily loss stop stores no close-out row, so it has no line here; its dollars are in its session's result.`);
} catch (e) {
  console.log("failed:", String(e?.message ?? e).replace(/postgres\S*|\S*supabase\S*/gi, "[hidden]").slice(0, 200));
  process.exitCode = 1;
} finally {
  clearTimeout(limit);
  await client.end().catch(() => {});
}
