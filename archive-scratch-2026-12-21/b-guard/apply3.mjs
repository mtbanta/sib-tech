import { readFileSync, writeFileSync } from "node:fs";
const R = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-guard/stacks/cyrus/";
const edit = (file, list) => {
  let t = readFileSync(R + file, "utf8");
  for (const [a, b] of list) {
    if (t.split(a).length !== 2) throw new Error(`${file}: ${t.split(a).length - 1} matches for ${a.slice(0, 90)}`);
    t = t.replace(a, () => b);
  }
  writeFileSync(R + file, t);
  console.log("ok", file);
};
edit("src/sells.ts", [[`5, "the sale gate's check")`, `5, "the safety check before each sale")`]]);
edit("src/risk.ts", [[`"the look for a fresh stop at its time limit"`, `"the check on a new stop order that was slow to confirm"`]]);
edit("src/main.ts", [[`: it writes its own rows, one at a time,
// redacted like every stored row, so they never take more than one of the pool's connections (open-orders-guard.ts).`, `: it writes its own rows,
// redacted like every stored row. Everything it asks of the database (rows, day marks) goes one at a time, so it never takes more than one of the
// pool's connections (open-orders-guard.ts).`]]);
edit("src/open-orders-guard.ts", [
  [`//  - Rows are written one at a time (the database pool has 3 connections, which the order path uses too). A row whose write fails is dropped,
//    as every run-log row is;`, `//  - Everything asked of the database (rows, mark reads, mark writes) goes one at a time, marks before waiting rows: the pool has 3 connections,
//    which the order path uses too. One that has not answered after STEP_LIMIT_MS is given up (the database client's own limits, 10 s to
//    connect and 20 s for an answer, end it sooner), so nothing waits without end. A row whose write fails is dropped, as every run-log row is;`],
  [`a retry posts the numbers as they are then.`, `a retry posts the numbers as they are then; a late yes from Discord ends the wait for the retry.`],
  [`export type LargePageRow`, `\nexport type LargePageRow`],
  [`const got = (row: LargePageRow): string =>
  \`At \${centralClock(new Date(row.at))} on \${row.date}, `, `// Central time and the Central date, as every message to Michael (the rows and day marks keep the New York date).
const CENTRAL_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const when = (d: Date): string => \`\${centralClock(d)} on \${CENTRAL_DATE.format(d)}\`;
const got = (row: LargePageRow): string =>
  \`At \${when(new Date(row.at))}, `],
  [`\`\${centralClock(new Date(lastPostedMs))} on \${etDate(new Date(lastPostedMs))}\` : null`, `when(new Date(lastPostedMs)) : null`],
  [`  private leftOut = 0;
  private writing = false;`, `  private marks: Array<() => Promise<void>> = []; // mark reads and writes waiting for the database, before the rows
  private leftOut = 0;
  private working = false; // the database work is under way`],
  [`    if (!this.writing) void this.write();
  }

  // Never rejects.
  private async write(): Promise<void> {
    this.writing = true;
    for (let r = this.rows.shift(); r; r = this.rows.shift()) {
`, `    if (!this.working) void this.work();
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
`],
  [`        await this.d.storeRow(r.event, leftOut > 0 ? { ...r.fields, rowsLeftOut: leftOut } : r.fields);`, `        await this.limited(this.d.storeRow(r.event, leftOut > 0 ? { ...r.fields, rowsLeftOut: leftOut } : r.fields));`],
  [`    this.writing = false;`, `    this.working = false;`],
  [`    const recordOnce = (row: LargePageRow) => {`, `    let wake: () => void = () => undefined;
    const taken = new Promise<void>((r) => (wake = r));
    const recordOnce = (row: LargePageRow) => {`],
  [`if (await this.limited(this.d.store.getControl(key))) return;`, `if (await this.inTurn(() => this.d.store.getControl(key))) return;`],
  [`            () => void (posted ??= named),`, `            () => {
              posted ??= named;
              wake();
            },`],
  [`        await this.limited(this.d.store.setControl(key, { ...row, postedAt: this.d.now().toISOString() }));`, `        const mark = { ...row, postedAt: this.d.now().toISOString() };
        await this.inTurn(() => this.d.store.setControl(key, mark));`],
  [`      await this.sleep(backoff.failed(this.d.now().getTime()));`, `      const wait = this.sleep(backoff.failed(this.d.now().getTime()));
      await (done() ? wait : Promise.race([wait, taken])); // posted already: only the mark is left to retry`],
  [`await this.limited(this.d.store.getControl<{ postedAt?: unknown }>(key), ROW_WAIT_MS)`, `await this.limited(this.inTurn(() => this.d.store.getControl<{ postedAt?: unknown }>(key)), ROW_WAIT_MS)`],
  [`    const done = (): boolean => posted;
`, `    const done = (): boolean => posted;
    let wake: () => void = () => undefined;
    const taken = new Promise<void>((r) => (wake = r));
`],
  [`            posted = true;
            const postedAt`, `            posted = true;
            wake();
            const postedAt`],
  [`await this.sleep(wait);`, `await Promise.race([this.sleep(wait), taken]);`],
  [`    const failed = (err: unknown) => this.fly("open_orders_alert_mark_not_stored", { key, error: words(err) });
    try {
      this.d.store.setControl(key, fields).catch(failed);
    } catch (err) {
      failed(err);
    }
`, `    this.inTurn(() => this.d.store.setControl(key, fields)).catch((err) => this.fly("open_orders_alert_mark_not_stored", { key, error: words(err) }));
`],
]);
const T = "test/full-page-guard-2026-12-21.test.ts";
edit(T, [
  [`({ read: "the sale gate's check", parents`, `({ read: "the safety check before each sale", parents`],
  [`/the sale gate's check got 400 orders/`, `/the safety check before each sale got 400 orders/`],
  // A stuck database: the mark's read waits its turn (5 s), then the row (5 s), then the alert is posted.
  [`  await y.pass(ROW_WAIT_MS);
  assert.deepEqual(y.posts.map(stored), [0]);`, `  await y.pass(2 * ROW_WAIT_MS);
  assert.deepEqual(y.posts.map(stored), [0]);`],
  [`  await turns(5);
  assert.equal(x.posts.length, 1, "a stuck row does not hold the warning");
  release();
  await turns(50);`, `  await turns(5);
  release();
  await turns(50);
  assert.equal(x.posts.length, 1);`],
  [`test("the alerts' words: what is`, `test("reads stored while a post is under way are left for the next alert, none lost and none named twice", async () => {
  let answer: (ok: boolean) => void = () => undefined;
  const x = guard(new MemoryStore(), T0, { post: () => new Promise<boolean>((r) => (answer = r)) });
  await x.see(full());
  assert.equal(x.triedAt.length, 1);
  await x.see(full());
  await x.see(full());
  answer(true);
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  answer(true);
  await turns();
  assert.deepEqual(x.posts.map(stored), [1, 3]);
});

test("rows left out are still owed after a write that fails, and the next row stored carries them", async () => {
  const kept: Array<Record<string, unknown>> = [];
  let release: () => void = () => undefined;
  const first = new Promise<void>((r) => (release = r));
  let n = 0;
  const s = new MemoryStore();
  s.control.set(openOrdersAlertKey("2026-12-22"), { posted: true });
  const x = guard(s, T0, { storeRow: async (_e, f) => {
    n++;
    if (n === 1) await first;
    if (n === 2 || n === 3) throw new Error("database down"); // the first write that owes the left-out rows, and the one after it
    kept.push(f);
  } });
  for (let i = 0; i < ROWS_WAITING_MAX + 4; i++) x.g.seen(info());
  await turns(5);
  release();
  await turns(50);
  const owed = kept.map((f) => f.rowsLeftOut).filter((v) => v !== undefined);
  assert.equal(owed.length, 1);
  assert.equal(kept.length + 2 + Number(owed[0]), ROWS_WAITING_MAX + 4);
});

test("the clock moved back: a full alert is not silenced until the old time comes round again", async () => {
  const x = guard(new MemoryStore());
  await x.see(full());
  await x.pass(POST_GAP_MS);
  x.clock.t = T0 - 3_600_000;
  await x.see(full());
  assert.equal(x.posts.length, 2);
  await x.pass(FULL_ALERT_GAP_MS - 1_000);
  await x.see(full());
  assert.equal(x.posts.length, 2, "then every 5 minutes on the new clock");
  await x.pass(1_000);
  await x.see(full());
  assert.equal(x.posts.length, 3);
});

test("everything the guard asks of the database goes one at a time, marks before waiting rows, and a stuck call holds an alert only so long", async () => {
  const s = new MemoryStore();
  let open = 0;
  let most = 0;
  const order: string[] = [];
  const slow = <A extends unknown[], T>(name: string, f: (...a: A) => Promise<T>) => async (...a: A): Promise<T> => {
    order.push(name);
    most = Math.max(most, ++open);
    await new Promise((r) => setImmediate(r));
    open--;
    return f(...a);
  };
  s.getControl = slow("read", s.getControl.bind(s)) as typeof s.getControl;
  s.setControl = slow("mark", s.setControl.bind(s));
  const x = guard(s, T0, { storeRow: slow("row", (e: string, f: Record<string, unknown>) => s.addEvent("warn", e, f)) });
  for (let i = 0; i < 33; i++) x.g.seen(full({ read: \`check \${i % 11}\` }));
  x.g.seen(info());
  await turns(200);
  await x.pass(60_000);
  await turns(50);
  assert.equal(most, 1);
  assert.equal(x.posts.length, 12);
  assert.equal(order.slice(0, 13).filter((o) => o === "read").length, 12, "every mark read comes before the second row");
  assert.equal(order.filter((o) => o === "mark").length, 12);

  // A row that never answers: the early warning, which must read its mark, goes out once that row is given up.
  let calls = 0;
  const y = guard(new MemoryStore(), T0, { storeRow: () => (++calls === 1 ? new Promise<void>(() => undefined) : Promise.resolve()) });
  await y.see(info());
  assert.equal(y.posts.length, 0);
  await y.pass(STEP_LIMIT_MS);
  assert.equal(y.posts.length, 1);
});

test("Discord's yes after the time limit ends the wait for a retry, so the kind can alert again 5 minutes later", async () => {
  const answers: Array<(ok: boolean) => void> = [];
  const x = guard(new MemoryStore(), T0, { post: () => new Promise<boolean>((r) => void answers.push(r)) });
  await x.see(full());
  for (let i = 0; i < 6; i++) await x.pass(STEP_LIMIT_MS + ALERT_FIRST_WAIT_MS * 2 ** i); // six tries unanswered: the next wait is 30 minutes
  await x.pass(STEP_LIMIT_MS);
  assert.equal(answers.length, 7);
  answers[6]!(true);
  await x.pass(FULL_ALERT_GAP_MS);
  await x.see(full());
  await turns();
  assert.equal(answers.length, 8);

  // The early warning too: its mark is written at once, not after the wait.
  const s = new MemoryStore();
  const y = guard(s, T0, { post: () => new Promise<boolean>((r) => void answers.push(r)) });
  await y.see(info());
  await y.pass(STEP_LIMIT_MS);
  answers[8]!(true);
  await turns();
  assert.ok(s.control.has(openOrdersAlertKey("2026-12-22")));
});

test("the alerts' words: what is`],
  [`  assert.doesNotMatch(early, /has reached|may be missing/);`, `  assert.doesNotMatch(early, /has reached|may be missing/);
  // 11:30 PM Central on the 22nd is already the 23rd in New York.
  const late = { ...row(500), date: "2026-12-23", at: "2026-12-23T05:30:00.000Z" };
  for (const t of [earlyWarningText(late), fullAlertText(late, 1, "last alert", Date.parse("2026-12-23T05:20:00.000Z"))]) {
    assert.match(t, /At 11:30 PM CT on 2026-12-22, /);
    assert.doesNotMatch(t, /2026-12-23/);
  }`],
  [String.raw`t.matchAll(/([\w.]+)\??\.(listOrders|listOrdersPaged)\b(\??\.?\()?/g)`, String.raw`t.matchAll(/([\w.!?)\]]+)\s*\.\s*(listOrders|listOrdersPaged)\b(\s*!?\s*(?:\?\.\s*)?\()?/g)`],
  [String.raw`/(^|\.)(store|inner)$/.test(m[1]!)`, String.raw`/(^|\.)(store|inner)[!?]*$/.test(m[1]!)`],
  [`  return { bad, names };`, `  for (const m of t.matchAll(/\\[\\s*["'\`]listOrders/g)) bad.push(\`\${m[0]} reached by its name in brackets\`);
  return { bad, names };`],
  ["  assert.equal(problems(`const f = x.broker.listOrders;`).bad.length, 1);", "  assert.equal(problems(`const f = x.broker.listOrders;`).bad.length, 1);\n  for (const t of [`d.broker!.listOrders(\"open\")`, `d.broker?.listOrders(\"open\")`, `d.broker\\n    .listOrders(\"open\")`, `d.broker!\\n  .listOrdersPaged(\"open\", x, 5)`, `(await get()).listOrders(\"open\")`, `d.broker.listOrders!(\"open\")`, `d.broker[\"listOrders\"](\"open\")`, `d.broker.listOrders (\"open\")`]) assert.equal(problems(t).bad.length, 1, t);\n  assert.deepEqual(problems(`this.inner\\n  .listOrders(date); d.store!.listOrders(date)`).bad, []);"],
]);
