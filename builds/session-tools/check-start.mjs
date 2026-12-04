// Read-only look at stack C's run log since a time, and Thursday's day record phases. Never prints a key.
// Usage: node check-start.mjs <sinceIso> <tradeDate>
import { createRequire } from "node:module";
import path from "node:path";

const [sinceIso, tradeDate] = process.argv.slice(2);
const repo = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus";
const require = createRequire(path.join(repo, "package.json"));
const pg = require("pg");
process.loadEnvFile(path.join(repo, ".env.local"));
const client = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, connectionTimeoutMillis: 10_000, statement_timeout: 10_000, query_timeout: 15_000 });
const timer = setTimeout(() => { console.log("hard exit"); process.exit(4); }, 60_000);
try {
  await client.connect();
  await client.query("begin read only");
  const cols = await client.query("select column_name from information_schema.columns where table_name = 'events' order by ordinal_position");
  const names = cols.rows.map((r) => r.column_name);
  const at = names.includes("at") ? "at" : names.includes("created_at") ? "created_at" : names[1];
  const ev = await client.query(`select ${at} as at, level, event, data as fields from events where ${at} >= $1 order by ${at} limit 40`, [sinceIso]);
  for (const r of ev.rows) {
    const f = r.event === "worker_started" ? JSON.stringify(r.fields).slice(0, 600) : JSON.stringify(r.fields ?? {}).slice(0, 160);
    console.log(new Date(r.at).toISOString(), r.level, r.event, f);
  }
  const day = await client.query("select trade_date, status, phases from trading_days where trade_date = $1", [tradeDate]);
  for (const r of day.rows) console.log("day", String(r.trade_date).slice(0, 15), r.status, JSON.stringify(r.phases));
  await client.query("rollback");
} catch (e) {
  console.log("error", String(e?.message ?? e).slice(0, 200).replace(/postgres(ql)?:\/\/\S+/g, "<redacted>"));
} finally {
  await client.end().catch(() => {});
  clearTimeout(timer);
}
