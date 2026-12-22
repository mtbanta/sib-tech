import { readFileSync, writeFileSync } from "node:fs";
const p = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/oversize-refusal-rig.ts";
let s = readFileSync(p, "utf8");
const rep = (a, b) => { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 80)); s = s.replace(a, () => b); };
rep(`on a clock moved 50 ms at a
// time: every pause of the worker and every request takes simulated time (100 ms a request: a guess near the 50 to 244 ms measured on paper), so
// the times read here are the code's own, plus that guess. Not a test file itself. Paper trading only.`, `on a clock moved 25 ms at a
// time. Every pause of the worker takes its simulated time, and so does all it waits for: 100 ms a request to Alpaca (a guess near the 50 to 244 ms
// measured on paper), 100 ms a read or post at Discord (a guess), 25 ms a database call that the worker's own copy (caching-store.ts, as main.ts
// uses it) does not answer (a write took a median 25 ms on paper). So the times read here are the code's own, plus those. The time before a pass
// reaches its order sync matters: the pass compares the time it STARTED with the time the last sync started, so any time spent before it (the
// command read, the day's record, the account view) makes a sync due after 10 s wait for the next pass: 15 s. Not a test file. Paper trading only.`);
rep(`import assert from "node:assert/strict";`, `import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";`);
rep(`import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";`, `import { CachingStore } from "../src/caching-store.ts";
import { EXIT_PAIR_PHASE } from "../src/exit-pair.ts";`);
rep(`import { setPhase } from "../src/store.ts";`, `import { MemoryStore, setPhase } from "../src/store.ts";`);
rep(`lagMs?: number; beforeMs?: number }`, `lagMs?: number; beforeMs?: number; passMs?: number; trouble?: Trouble }
// Trouble near the close (with the regular close-out), so that the broker-only emergency close-out is asked: the pass hangs on a command read from
// 3 minutes before the close-out's time; the database stops answering then; or that and a worker that holds no copy of today's record.
export type Trouble = "pass stuck" | "database down" | "database down, no copy of the day";`);
rep("const STEP = 50;", "const STEP = 25;\nconst DISCORD_MS = 100;\nconst DATABASE_MS = 25;");
rep(`const REQUESTS = ["getClock", "getAccount", "listPositions", "listOrders", "findOrderByClientId", "getOrderById", "submitSell", "cancelOrder", "cancelAllOrders"] as const;`, `// Every request the worker makes in these runs (listOrdersPaged asks listOrders once a page).
const REQUESTS = ["getClock", "getAccount", "getAccountConfig", "setAccountConfig", "listPositions", "listOrders", "listOrdersWindow", "findOrderByClientId", "getOrderById", "submitSell", "cancelOrder", "cancelAllOrders"] as const;
const DATABASE = ["getControl", "setControl", "getDay", "createDay", "updateDay", "insertOrder", "updateOrder", "getOrder", "listOrders", "recentDays", "daysFrom", "addRefusal", "listRefusals", "addEvent"] as const;`);
rep(`  const r = rig<SimBroker>({ broker: sim,`, `  const db = new MemoryStore();
  const store = new CachingStore(db, () => sim.simMs);
  const r = rig<SimBroker, CachingStore>({ store, broker: sim,`);
rep(`"mid-day close-out" ? "16:29:50" : kind`, `"mid-day close-out" ? "16:29:50" : f.trouble ? "20:52:00" : kind`);
rep(`  // ---- the fault ----`, `  let down = false;
  for (const m of DATABASE) {
    const call = (db as any)[m].bind(db);
    (db as any)[m] = async (...a: any[]) => {
      if (timed) await after(DATABASE_MS);
      if (down) throw new Error("the database is unreachable (test)");
      return call(...a);
    };
  }
  let hung = false;
  for (const m of ["post", "commandMessagesAfter", "latestCommandMessageId"] as const) {
    const call = (r.bot as any)[m].bind(r.bot);
    (r.bot as any)[m] = async (...a: any[]) => {
      if (timed) await after(DISCORD_MS / 2);
      if (hung && m !== "post") await new Promise(() => undefined); // never answers
      const x = await call(...a);
      if (timed) await after(DISCORD_MS / 2);
      return x;
    };
  }
  // What a positions read is made for: a sale's own (inside a sale, or the sell gate's check of a sell), or anything else of the worker's.
  const within = new AsyncLocalStorage<"sale">();
  for (const [o, m] of [[w.liquidator, "flatten"], [w.sellGate, "read"]] as const) {
    const call = o[m].bind(o);
    o[m] = (...a: any[]) => within.run("sale", () => call(...a));
  }

  // ---- the fault ----`);
rep("  const reads: number[] = [];", "  const saleReads: number[] = [];");
rep("    if (sim.simMs >= goneAt) reads.push(sim.simMs);", `    if (sim.simMs >= goneAt && within.getStore() === "sale") saleReads.push(sim.simMs);`);
rep("looked at every 50 ms", "looked at every step");
rep("  let lastPass = sim.simMs;", "  let lastPass = sim.simMs - (f.passMs ?? 0); // `passMs`: how long before this the last pass started");
rep("  const lossLine = () => r.store.updateDay(D, { dayStartEquity: 1_000_000 });", `  const lossLine = () => void r.store.updateDay(D, { dayStartEquity: 1_000_000 });
  if (f.trouble === "pass stuck") hung = true;
  else if (f.trouble) down = true;
  if (f.trouble === "database down, no copy of the day") Object.assign(w, { lastDay: null, sessionForSync: null }); // as after a restart`);
rep(`if (kind === "loss stop re-sell") await lossLine();`, `if (kind === "loss stop re-sell") lossLine();`);
rep(`if (kind === "loss stop") await lossLine();`, `if (kind === "loss stop") lossLine();`);
rep("  await run(60_000, () => goneAt < Infinity);", "  await run(f.trouble ? 240_000 : 60_000, () => goneAt < Infinity);");
rep("    rereadS: s(reads.find((x) => x > goneAt)),", "    rereadS: s(saleReads.find((x) => x > goneAt)), // the first positions read made for a sale after it");
rep("r.store.events.slice(from.events)", "db.events.slice(from.events)");
rep("events: r.store.events.length", "events: db.events.length");
rep(`    alerts: r.bot.posts.slice(from.posts)`, `    posts: r.bot.posts.slice(from.posts).map((p) => \`\${p.channel}: \${p.text}\`), // every channel, in order
    pings: r.pings,
    alerts: r.bot.posts.slice(from.posts)`);
writeFileSync(p, s);
