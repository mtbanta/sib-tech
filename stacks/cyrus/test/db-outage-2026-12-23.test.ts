// The three-part database outage fix (Michael's yes of 2026-12-23, entry 240). Paper only. Times are UTC on a standard-time day: 16:30 is the
// 10:30 AM CT pause, 18:30 the 12:30 PM pause, 20:45 the 2:45 PM close-out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { world, type Mode, type Options } from "./db-outage-rig.ts";
import { settle } from "./rig.ts";
import { MIDDAY_NOT_FINISHED } from "../src/midday.ts";
import { AFTERNOON_FLAT_PHASE } from "../src/load-mode.ts";
import { CachingStore } from "../src/caching-store.ts";
import { CONTROL_STOP, MemoryStore } from "../src/store.ts";

type W = Awaited<ReturnType<typeof world>>;
const WITHOUT = /the database did not answer at the mid-day pause, so I ran its close-out without it\. The account is flat/;
const DONE = "Mid-day close-out done: the account is flat. Paused for the mid-day cycle.";
const n = (list: string[], re: RegExp | string) => list.filter((t) => (typeof re === "string" ? t === re : re.test(t))).length;

// Holds AAA and BBB from 5 minutes before a pause, with the database down from `down` to `up`, and AAA's stop lost at `lose`.
async function atPause(o: Options & { second?: boolean; down?: string; up?: string; lose?: string; until: string; refuseUntil?: string; before?: (x: W) => void; says?: Array<[string, string]> }): Promise<W> {
  const x = await world(o);
  if (o.second) {
    await x.run("16:31:00", 1000);
    x.says("go", "16:31:01");
    await x.run("16:40:00", 1000);
    assert.equal((await x.pause())!.resumedBy, "go");
  }
  await x.run(o.second ? "18:25:00" : "16:25:00", 1000);
  const id = await x.enter("AAA");
  await x.enter("BBB");
  o.before?.(x);
  if (o.refuseUntil) x.sim.refuseSellIf = () => true;
  const steps: Array<[string, () => void]> = [];
  if (o.down) steps.push([o.down, () => void (x.db.down = true)]);
  if (o.up) steps.push([o.up, () => void (x.db.down = false)]);
  if (o.lose) steps.push([o.lose, () => { if (x.sim.heldQty("AAA") > 0) x.sim.partialTakeProfitLive(id, 4, 102); }]);
  if (o.refuseUntil) steps.push([o.refuseUntil, () => void (x.sim.refuseSellIf = null)]);
  for (const [t, text] of o.says ?? []) steps.push([t, () => x.says(text, t)]);
  for (const [t, f] of steps.sort((a, b) => a[0].localeCompare(b[0]))) {
    await x.run(t);
    f();
    await settle();
  }
  await x.run(o.until);
  assert.equal(x.sim.oversellAttempts, 0, "no sale above the holding");
  return x;
}

test("normal day: both pauses run as before, with no outage row, alert or extra try", async () => {
  const x = await atPause({ until: "16:32:00" });
  assert.equal(x.soldAt(), "16:30:00");
  assert.equal(x.bare("AAA") + x.bare("BBB"), 0);
  assert.deepEqual([(await x.pause())!.on, (await x.pause())!.since, (await x.pause())!.reason], [true, "2026-11-02T16:30:00.000Z", "mid-day cycle"]);
  assert.equal((await x.phases()).middayFlat, "yes");
  assert.equal(n(x.trading(), DONE), 1);
  assert.equal(n(x.alerts(), /database/), 0);
  assert.equal(x.count("pause_not_saved") + x.count("closeout_flat_without_database"), 0);
  assert.equal((await x.ask("CCC")).reason, "paused for the mid-day cycle");
  x.says("go", "16:33:00");
  await x.run("16:33:10");
  assert.equal((await x.ask("CCC")).status, "sent");
});

for (const up of ["16:31:00", "16:33:00"]) test(`down 10:28 to ${up === "16:31:00" ? "10:31" : "10:33"} CT: sold at 10:30:00, nothing bare, the pause and the flat mark saved once after it`, async () => {
  const x = await atPause({ down: "16:28:00", up, lose: "16:30:10", until: "16:36:00" });
  assert.equal(x.soldAt(), "16:30:00");
  assert.equal(x.bare("AAA") + x.bare("BBB"), 0);
  assert.equal(n(x.alerts(), WITHOUT), 1, x.alerts().join(" | "));
  assert.deepEqual([(await x.pause())!.on, (await x.pause())!.since], [true, "2026-11-02T16:30:00.000Z"]);
  assert.equal((await x.phases()).middayFlat, "yes");
  assert.deepEqual(x.order, ["pause first"]);
  assert.equal(n(x.trading(), DONE), 1);
  assert.equal(x.db.calls.filter((c) => c.method === "updateDay" && c.args[1].phases?.midday && c.at >= Date.parse(`2026-11-02T${up}Z`)).length > 0, true);
  assert.equal(n(x.alerts(), /NOT FLAT/), 0);
});

test("a stop lost before the pause during the outage is replaced or sold then, not left to the pause", async () => {
  const x = await atPause({ down: "16:28:00", up: "16:33:00", lose: "16:29:00", until: "16:36:00" });
  assert.ok(x.bare("AAA") <= 6, String(x.bare("AAA")));
  assert.equal(x.soldAt(), "16:30:00");
});

test("a short blip over 10:30 that ends during the sale: never a flat mark without a saved pause, and no entry goes out", async () => {
  for (const [down, up] of [["16:29:58", "16:30:00"], ["16:29:58", "16:30:03"], ["16:30:00", "16:30:01"]]) {
    const x = await atPause({ down, up, until: "16:30:04" });
    for (let i = 5; i < 100; i += 5) {
      const r = await x.ask("CCC");
      assert.notEqual(r.status, "sent", `${down} to ${up}`);
      await x.run(new Date(Date.parse("2026-11-02T16:30:00Z") + i * 1000).toISOString().slice(11, 19));
    }
    assert.deepEqual(x.order, ["pause first"]);
    assert.equal((await x.pause())!.on, true);
  }
});

test("after the database returns, the gate refuses entries until the pause is saved, then because of the pause", async () => {
  const x = await atPause({ down: "16:28:00", up: "16:33:25", until: "16:33:32" });
  const seen: string[] = [];
  for (const t of ["16:33:50", "16:34:15", "16:34:40", "16:35:10"]) {
    const r = await x.ask("CCC");
    assert.equal(r.status, "refused");
    seen.push(r.reason!);
    await x.run(t);
  }
  assert.equal(seen[0], MIDDAY_NOT_FINISHED);
  assert.equal((await x.ask("CCC")).reason, "paused for the mid-day cycle");
  assert.equal(x.sim.positionsCount(), 0);
});

test("down from 10:28 to the end of the day: sold at 10:30:00, the alerts limited, tries at most three a minute and then one", async () => {
  const x = await atPause({ down: "16:28:00", lose: "16:30:10", until: "20:50:00" });
  assert.equal(x.soldAt(), "16:30:00");
  assert.equal(x.bare("AAA") + x.bare("BBB"), 0);
  assert.equal(n(x.alerts(), WITHOUT), 1);
  // The day-read alert's waits grow (10, 20, 40, then 60 minutes); everything else about the outage is told once.
  assert.equal(n(x.alerts(), /cannot read today's record/), 7, "at 10:28, 10:38, 10:58, 11:38, 12:38, 1:38 and 2:38");
  assert.equal(n(x.alerts(), /no working stop/i), 0);
  const tries = x.logs.filter((l) => l.event === "pause_not_saved").length;
  assert.ok(tries <= 2 * (4 * 60 + 15) + 10, `${tries} tries`);
  assert.equal(x.sim.positionsCount(), 0);
});

for (const [mode, hangMs, down] of [["hang", 10_000, "16:28:00"], ["hang", 20_000, "16:28:00"], ["hang", 20_000, "16:29:20"], ["hang", 30_000, "16:29:46"]] as Array<[Mode, number, string]>)
  test(`calls that hang ${hangMs / 1000} s from ${down}: sold within 3 s of 10:30`, async () => {
    const x = await atPause({ mode, hangMs, down, up: "16:35:00", lose: "16:30:10", until: "16:39:00" });
    assert.ok(x.soldAt()! <= "16:30:03", String(x.soldAt()));
    assert.ok(x.bare("AAA") + x.bare("BBB") <= 3, `${x.bare("AAA")} ${x.bare("BBB")}`);
    assert.deepEqual(x.order, ["pause first"]);
    assert.equal(n(x.trading(), DONE), 1);
    assert.equal(n(x.alerts(), /no working stop/i), 0, "a stock already sold is never named");
  });

for (const [mode, hangMs] of [["refuse", 0], ["hang", 20_000]] as Array<[Mode, number]>)
  test(`the first try's sales refused until 10:30:40, database ${mode === "hang" ? "hanging" : "down"}: the retry sells on its usual 20 s, as with the database up`, async () => {
    const up = await atPause({ refuseUntil: "16:30:40", until: "16:33:00" });
    const x = await atPause({ mode, hangMs, down: "16:28:00", up: "16:35:00", refuseUntil: "16:30:40", until: "16:39:00" });
    assert.ok(x.bare("AAA") <= up.bare("AAA") + 7, `${x.bare("AAA")} against ${up.bare("AAA")}`);
    assert.equal(n(x.alerts(), /NOT FLAT yet: .*AAA.*runs without it; treat the stocks named as having no working stop/), 1);
    assert.equal(n(x.alerts(), /still NOT FLAT after 5 minutes/), 0, "flat, so the 5 minute alert is not posted");
    assert.equal((await x.phases()).middayFlat, "yes");
  });

test("a `go` in the outage: read when the database is back; refused with the true reason until the pause is saved, accepted after, and nothing turns the pause back on", async () => {
  for (const mode of ["refuse", "late"] as Mode[]) {
    const x = await atPause({ mode, hangMs: 8_000, down: "16:28:00", until: "16:32:00", says: [["16:31:00", "go"]] });
    await x.run("16:33:01");
    x.db.down = false;
    await x.run("16:35:30");
    if (mode === "refuse") assert.equal(n(x.commands(), /Not resumed: the mid-day pause is not saved in the database yet/), 1, x.commands().slice(-3).join(" | "));
    assert.equal((await x.pause())!.on, true);
    x.says("go", "16:36:00");
    await x.run("16:36:10");
    assert.equal((await x.pause())!.resumedBy, "go");
    await x.run("16:40:00");
    assert.equal((await x.pause())!.on, false);
    assert.equal((await x.ask("CCC")).status, "sent", mode);
  }
});

test("a `go` that could not be saved: still paused, entries refused, and the 12:30 pause then does not run without the database", async () => {
  const x = await atPause({ until: "16:32:00" });
  x.db.failIf = (m, a) => m === "setControl" && a[0].startsWith("midday_pause:");
  x.says("go", "16:33:00");
  await x.run("16:33:10");
  x.db.failIf = null;
  assert.equal(n(x.commands(), /That command failed\. Nothing may have changed/), 1);
  assert.equal((await x.ask("CCC")).reason, "paused for the mid-day cycle");
  await x.run("18:28:00", 1000);
  const sells = x.sim.sellLog.length;
  x.db.down = true;
  await x.run("18:33:00");
  assert.equal(x.sim.sellLog.length, sells);
  assert.equal(n(x.alerts(), /second mid-day pause/), 0);
  x.db.down = false;
  await x.run("18:36:00");
  assert.equal((await x.phases()).midday2Skipped, "trading was still paused from the first mid-day pause");
});

test("`hold`, `stop` and `resume` sent in the outage are read in order when it ends; no entry goes out meanwhile", async () => {
  const x = await atPause({ down: "16:28:00", until: "16:31:20", says: [["16:30:40", "hold"], ["16:30:50", "stop"], ["16:31:00", "resume"], ["16:31:10", "stop"]] });
  await x.run("16:33:00");
  assert.equal((await x.ask("CCC")).status, "refused");
  x.db.down = false;
  await x.run("16:35:00");
  assert.equal((await x.mem.getControl<any>(`midday_hold:${x.D}`))?.on, true);
  assert.equal((await x.mem.getControl<any>(CONTROL_STOP))?.on, true);
  assert.equal((await x.ask("CCC")).status, "refused");
  assert.equal((await x.pause())!.on, true);
});

for (const [label, up, mode, hangMs] of [["to 12:33", "18:33:00", "refuse", 0], ["to 12:33, hanging 20 s", "18:33:00", "hang", 20_000], ["to the end of the day", undefined, "refuse", 0]] as Array<[string, string | undefined, Mode, number]>)
  test(`the second pause after a \`go\`, down 12:28 ${label}: sold at 12:30, nothing left bare`, async () => {
    const x = await atPause({ second: true, mode, hangMs, down: "18:28:00", up, lose: "18:30:10", until: up ? "18:37:00" : "20:50:00" });
    assert.ok(x.soldAt()! <= "18:30:03", String(x.soldAt()));
    assert.ok(x.bare("AAA") + x.bare("BBB") <= 3);
    assert.equal(n(x.alerts(), /did not answer at the second mid-day pause/), 1);
    if (up) assert.deepEqual([(await x.pause(2))!.on, (await x.phases()).midday2Flat], [true, "yes"]);
  });

test("a second pause not run from memory stays not run: a `go` right after the database returns never starts a late second close-out", async () => {
  const x = await atPause({ until: "16:32:00" });
  await x.run("18:28:00", 1000);
  x.db.down = true;
  await x.run("18:30:30");
  x.db.down = false;
  x.says("go", "18:30:31");
  await x.run("18:30:37");
  assert.equal((await x.pause())!.resumedBy, "go", x.commands().slice(-2).join(" | "));
  await x.run("18:33:00");
  assert.ok((await x.phases()).midday2Skipped);
  assert.equal((await x.pause(2))?.on ?? false, false);
  assert.equal((await x.phases()).midday2Flat, undefined);
  assert.equal((await x.ask("CCC")).status, "sent");
});

test("the second pause's decision from memory is the rule it uses with the database", async () => {
  const x = await world();
  await x.run("16:31:00", 1000);
  const day = structuredClone((await x.mem.getDay(x.D))!);
  const key = `midday_pause:${x.D}`;
  const why = (p1: any, phases: Record<string, string> = {}, p2: any = null) => {
    const d = { ...day, phases: { ...day.phases, ...phases } };
    x.w.lastDay = d;
    x.store.lastSeenControl = ((k: string) => (k === key ? p1 : p2)) as any;
    return x.w.secondPauseSkipFromMemory(x.D, d);
  };
  const p = (o: object) => ({ on: false, since: "2026-11-02T16:30:00.000Z", reason: "", resumedAt: null, resumedBy: null, ...o });
  assert.equal(why(p({ resumedAt: "x", resumedBy: "go" })), null);
  assert.equal(why(p({ resumedAt: "x", resumedBy: "deploy" })), null);
  assert.match(why(p({ on: true })), /still paused/);
  assert.match(why(null), /did not run/);
  assert.match(why(p({ resumedAt: "x", resumedBy: "go" }), { loadAfternoon: "2026-11-02T17:00:00.000Z" }), /afternoon load window/);
  assert.match(why(p({ resumedAt: "x", resumedBy: "go" }), { midday2Skipped: "x" }), /recorded as not run/);
  assert.match(why(p({ resumedAt: "x", resumedBy: "go" }), {}, p({ resumedAt: "x", resumedBy: "go" })), /already resumed/);
  assert.equal(why(undefined), null, "never read here: the first pause's flat mark says a session followed it");
  assert.match(why(undefined, { midday: "" }), /has not finished/);
});

test("a half day (close 12:00 PM CT): the 10:30 pause sells without the database; there is no second pause", async () => {
  const x = await atPause({ close: "13:00", down: "16:28:00", up: "16:33:00", lose: "16:30:10", until: "18:40:00" });
  assert.equal(x.bare("AAA") + x.bare("BBB"), 0);
  assert.equal((await x.phases()).middayFlat, "yes");
  assert.equal(await x.pause(2), null);
  assert.equal(n(x.alerts(), /second mid-day/), 0);
});

test("the afternoon load window's close-out runs without the database, and its flat mark is saved after", async () => {
  const x = await world();
  await x.run("16:31:00", 1000);
  x.says("load afternoon", "16:40:00");
  await x.run("16:41:00", 1000);
  const end = Date.parse((await x.phases()).loadAfternoon!) + 30 * 60_000;
  const at = (s: number) => new Date(end + s * 1000).toISOString().slice(11, 19);
  await x.run(at(-120), 1000);
  const id = await x.enter("AAA");
  await x.run(at(-60));
  x.db.down = true;
  await x.run(at(10));
  if (x.sim.heldQty("AAA") > 0) x.sim.partialTakeProfitLive(id, 4, 102);
  await x.run(at(180));
  assert.ok(x.soldAt()! <= at(1), String(x.soldAt()));
  assert.equal(x.bare("AAA"), 0);
  assert.equal(n(x.alerts(), /did not answer at the pause after the afternoon load window/), 1);
  assert.equal(x.count("afternoon_closeout_stale"), 0);
  x.db.down = false;
  await x.run(at(190));
  assert.equal((await x.ask("CCC")).status, "refused");
  await x.run(at(300));
  assert.ok((await x.phases())[AFTERNOON_FLAT_PHASE]);
  assert.equal((await x.pause())!.on, true);
  assert.equal((await x.pause())!.since, "2026-11-02T16:30:00.000Z", "the pause's start stays the mid-day one");
  assert.equal(n(x.commands(), /Afternoon load window over/), 1);
});

test("a restart loses the memory: entries stay blocked by the clock until the pause is saved, during the outage and after it", async () => {
  for (const when of ["during", "after"]) {
    const x = await atPause({ down: "16:28:00", until: "16:31:30" });
    if (when === "during") x.restart();
    await x.run("16:33:01");
    x.db.down = false;
    if (when === "after") x.restart();
    for (let s = 2; s < 90; s += 2) {
      const r = await x.ask("CCC");
      assert.notEqual(r.status, "sent", `${when} ${s}`);
      await x.run(new Date(Date.parse("2026-11-02T16:33:00Z") + s * 1000).toISOString().slice(11, 19));
    }
    assert.equal((await x.pause())!.on, true);
    assert.equal((await x.phases()).middayFlat, "yes");
    assert.equal(x.sim.oversellAttempts, 0);
  }
});

test("the flat mark that cannot be saved while the pause is: entries stay blocked, one true alert, saved on a later try", async () => {
  const x = await atPause({ until: "16:29:50", before: (w) => { w.db.failIf = (m, a) => m === "updateDay" && Boolean(a[1].phases?.midday); } });
  await x.run("16:31:30");
  assert.equal(n(x.alerts(), /the close-out at the mid-day pause is done and the account is flat, but the database did not answer when I recorded it/), 1);
  x.db.failIf = null;
  await x.run("16:33:00");
  assert.equal((await x.phases()).middayFlat, "yes");
  assert.equal(n(x.trading(), DONE), 1);
});

test("one pause save at a time: while one hangs, no other is started, and the next starts once it has ended", async () => {
  const x = await world();
  let end: (v: boolean) => void = () => undefined;
  let started = 0;
  const first = x.w.preparePause("first", () => (started++, new Promise<boolean>((g) => { end = g; })));
  await x.run("14:30:08");
  assert.equal(await first, "unsaved", "the wait ends after 2 s; the save itself goes on");
  assert.equal(await x.w.preparePause("first", async () => (started++, true)), "unsaved");
  assert.equal(started, 1);
  end(true);
  await settle();
  assert.equal(await x.w.preparePause("first", async () => (started++, true)), "run");
  assert.equal(started, 2);
});

// Part 2: the order sync.
async function sync(o: Options & { blocker: "none" | "fills" | "exitQuiet"; victim: "old" | "fillsInOutage"; live?: boolean; both?: boolean; up?: string; until?: string }): Promise<W> {
  const x = await world(o);
  await x.run("15:00:00", 1000);
  const a = await x.enter("AAA", { working: o.blocker === "fills" });
  const b = await x.enter("BBB", { working: o.victim === "fillsInOutage" });
  await x.run("15:01:01", 1000);
  x.db.down = true;
  await x.run("15:01:20");
  if (o.victim === "fillsInOutage") await x.fill(b);
  if (o.blocker === "fills") await x.fill(a);
  if (o.blocker === "exitQuiet") { x.live(false); x.sim.fillExit(a, "take_profit", 102); x.live(true); }
  await x.run("15:01:40");
  if (o.live === false) x.live(false);
  if (o.both) x.sim.cancelExitsAtFill(b);
  else x.sim.partialTakeProfitLive(b, 4, 102);
  await settle();
  x.live(true);
  await x.run(o.up ?? "15:06:40");
  x.db.down = false;
  await x.run(o.until ?? "15:09:00");
  assert.equal(x.sim.oversellAttempts, 0);
  return x;
}

for (const [label, o, most] of [
  ["an earlier stock's record must change, live update", { blocker: "fills", victim: "old" }, 1],
  ["an earlier stock's record must change, no live update", { blocker: "fills", victim: "old", live: false }, 12],
  ["an earlier stock's exit filled unseen", { blocker: "exitQuiet", victim: "old", live: false }, 12],
  ["its own record must change, live update", { blocker: "none", victim: "fillsInOutage" }, 12],
  ["its own record must change, both exits lost", { blocker: "none", victim: "fillsInOutage", both: true }, 12],
  ["hanging 10 s, an earlier record must change", { blocker: "fills", victim: "old", mode: "hang", hangMs: 10_000 }, 12],
  ["hanging 20 s, its own record must change", { blocker: "none", victim: "fillsInOutage", mode: "hang", hangMs: 20_000 }, 12],
  ["hanging 20 s, no live update", { blocker: "fills", victim: "old", live: false, mode: "hang", hangMs: 20_000 }, 20],
] as Array<[string, Parameters<typeof sync>[0], number]>)
  test(`outage outside the pauses, ${label}: BBB is protected or sold, and every record is saved after`, async () => {
    const x = await sync(o);
    assert.ok(x.bare("BBB") <= most, `bare ${x.bare("BBB")} s`);
    const rows = await x.mem.listOrders(x.D);
    for (const r of rows) {
      assert.equal(r.status, "filled", r.symbol);
      const mine = (await x.store.listOrders(x.D)).find((q) => q.clientOrderId === r.clientOrderId)!;
      assert.deepEqual([r.status, r.filledQty, r.closedAt ?? null], [mine.status, mine.filledQty, mine.closedAt ?? null], "the database holds what memory holds");
    }
    assert.equal(x.store.failingOrderSaves(), null);
    assert.equal(n(x.alerts(), /Step "risk" failed/), 0);
  });

test("the caching store: one write of a row at a time, the newer fields win, and a failed save is written once when the database is back", async () => {
  let t = 0;
  const mem = new MemoryStore();
  const row = { clientOrderId: "a", tradeDate: "2026-11-02", symbol: "AAA", qty: 10, referencePrice: 1, stopPrice: 1, status: "submitted", alpacaOrderId: null, filledQty: null, filledAvgPrice: null, note: null } as any;
  await mem.insertOrder(row);
  const waits: Array<() => void> = [];
  let mode: "up" | "hang" | "down" = "up";
  const writes: any[] = [];
  const inner: any = new Proxy(mem, { get: (o: any, k: string) => k !== "updateOrder" ? (typeof o[k] === "function" ? o[k].bind(o) : o[k]) : async (id: string, p: any) => {
    if (mode === "down") throw new Error("down");
    if (mode === "hang") await new Promise<void>((g) => void waits.push(g));
    writes.push(p);
    return o.updateOrder(id, p);
  } });
  const s = new CachingStore(inner, () => t);
  await s.listOrders("2026-11-02");
  mode = "hang";
  void s.updateOrderSoon("a", { status: "filled", filledQty: 4 });
  void s.updateOrderSoon("a", { filledQty: 7 });
  void s.updateOrderSoon("a", { filledQty: 10 });
  await settle();
  assert.equal(waits.length, 1, "the newer write waits for the older one");
  mode = "up";
  waits[0]!();
  await settle();
  assert.equal((await mem.getOrder("a"))!.filledQty, 10);
  assert.deepEqual(writes.map((w) => w.filledQty), [4, 10], "one write for both later changes");
  mode = "down";
  void s.updateOrderSoon("a", { status: "submitted", note: "older" });
  await settle();
  assert.equal(s.failingOrderSaves()!.count, 1);
  mode = "up";
  await s.updateOrder("a", { status: "filled" });
  t = 60_000;
  await s.retrySoonWrites();
  assert.deepEqual([(await mem.getOrder("a"))!.status, (await mem.getOrder("a"))!.note], ["filled", "older"], "an old save never undoes a newer one");
  const done = writes.length;
  t = 120_000;
  await s.retrySoonWrites();
  assert.equal(writes.length, done, "written once");
  assert.equal(s.failingOrderSaves(), null);
});

test("saves that keep failing are tried at most every 30 s, with one alert in 10 minutes when only they fail", async () => {
  const x = await world();
  await x.run("15:00:00", 1000);
  const a = await x.enter("AAA", { working: true });
  await x.run("15:01:00", 1000);
  x.db.failIf = (m) => m === "updateOrder";
  await x.fill(a);
  const from = x.sim.simMs;
  await x.run("15:09:00", 500);
  const tries = x.db.calls.filter((c) => c.method === "updateOrder" && c.at > from).length;
  assert.ok(tries >= 5 && tries <= 24, String(tries));
  assert.equal(n(x.alerts(), /^I cannot save 1 order record to the database \(since /), 1, x.alerts().join(" | "));
});

// Part 3: the alert.
test("the outage alert says what runs: the missing-exit check outside a pause, the mid-day close-out during it", async () => {
  const x = await atPause({ down: "16:28:00", until: "16:39:00" });
  const said = x.alerts().filter((t) => /cannot read today's record/.test(t));
  assert.match(said[0]!, /I keep running the daily loss stop, the missing-exit check and the day's close-out from the copy in memory/);
  assert.match(said[1]!, /I keep running the daily loss stop, the mid-day close-out, which sells everything \(the missing-exit check stands aside meanwhile\), and the day's close-out from the copy in memory/);
  assert.ok(said.every((t) => /The order gate refuses any entry it cannot write down first/.test(t)));
});

test("a stock left without a working stop in an outage is named once", async () => {
  const x = await world();
  await x.run("15:00:00", 1000);
  const b = await x.enter("BBB");
  await x.enter("AAA");
  await x.run("15:01:00", 1000);
  x.db.down = true;
  x.sim.refuseSellIf = () => true; // Alpaca refuses every sale and every fresh stop
  await x.run("15:01:20");
  x.sim.cancelExitsAtFill(b);
  await x.run("15:12:30", 500);
  const named = x.alerts().filter((t) => /no working stop for BBB, and the database is not answering/.test(t));
  assert.equal(named.length, 1, x.alerts().join(" | "));
  assert.ok(!named[0]!.includes("AAA"));
  assert.ok(x.alerts().some((t) => /cannot read today's record/.test(t) && /No working stop at my last look at Alpaca: BBB\./.test(t)));
});

test("a database that comes and goes (20 s down, 5 s up) names a stock without a stop at most every 10 minutes, and the regular close-out's timer is left to the pass", async () => {
  const x = await world();
  await x.run("15:00:00", 1000);
  const b = await x.enter("BBB");
  x.sim.refuseSellIf = () => true;
  await x.run("15:01:00");
  x.sim.cancelExitsAtFill(b);
  for (let t = Date.parse("2026-11-02T15:01:00Z"); t < Date.parse("2026-11-02T15:13:00Z"); t += 25_000) {
    x.db.down = true;
    await x.run(new Date(t + 20_000).toISOString().slice(11, 19), 500);
    x.db.down = false;
    await x.run(new Date(t + 25_000).toISOString().slice(11, 19), 500);
  }
  const named = n(x.alerts(), /no working stop for BBB, and the database is not answering/);
  assert.ok(named >= 1 && named <= 2, String(named));
  const now = new Date("2026-11-02T20:44:50Z");
  x.w.clearCloseoutTimer("regular");
  x.w.armCloseoutTimers(x.w.lastDay, now, true);
  assert.equal(x.w.closeoutTimers.has("regular"), false);
  x.w.armCloseoutTimers(x.w.lastDay, now);
  assert.equal(x.w.closeoutTimers.has("regular"), true);
  x.w.clearCloseoutTimer("regular");
});
