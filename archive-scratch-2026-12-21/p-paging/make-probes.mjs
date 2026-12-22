// usage: node make-probes.mjs COPYDIR ; adds probe files (never kept) beside the copy's tests
import { readFileSync, writeFileSync } from "node:fs";
const [dir] = process.argv.slice(2);
const t = `${dir}/stacks/cyrus/test`;
const night = readFileSync(`${t}/release-2026-11-12-night.test.ts`, "utf8");
writeFileSync(`${t}/probe-night.test.ts`, night + `
test("PROBE", async () => {
  for (const lag of [2_000, 11_000, 15_000, 20_000, 23_000, 25_000, 27_000, 29_000]) {
    const { w, syncs, rechecks } = await lagRun(lag, 60_000);
    const c = w.events.filter((e) => e.event === "stop_cancel_list_cleared")[0]?.data;
    const placed = w.sim.stopLog[0]?.at;
    console.log("PROBE lag", lag, "bounds", c?.lagAtLeastMs, c?.msFromLiveCancel, "spread", c?.msFromLiveCancel - c?.lagAtLeastMs, "rechecks", rechecks.length, "cost", Math.max(...rechecks.map((x) => x.used ?? 0)), "syncs", syncs.join(","));
  }
  const { asked, rechecks } = await lagRun(120_000, 90_000);
  console.log("PROBE window early", asked.filter((a) => a.at < 30_000).length, "p2", rechecks.length, asked.map((a) => a.at).join(","));
});
`);
const r8 = readFileSync(`${t}/trail-r8-2026-12-01.test.ts`, "utf8");
writeFileSync(`${t}/probe-r8.test.ts`, r8 + `
test("PROBE", async () => {
  for (const live of [false, true]) for (const kind of ["part filled", "both exits gone"] as const) for (const n of [1, 6]) for (const moment of [3_000, 24_000]) {
    const x = await losses({ n, kind, hangMs: 30_750, live, moment, restart: true });
    console.log("PROBE", live ? "told" : "shown", kind, n, moment, "on", x.on.join(","), "off", x.off.join(","), "most later", Math.max(...x.on.map((g, i) => g - x.off[i]!)));
  }
});
`);
const sl = readFileSync(`${t}/sale-lines-2026-12-21.test.ts`, "utf8");
writeFileSync(`${t}/probe-lines.test.ts`, sl.slice(0, sl.indexOf('test("two sales on the same shares')) + `
test("PROBE", async () => {
  for (const kind of ["missing", "pair"] as const) for (const cancelMs of [200, 2_000, 3_000, 7_000, 8_000, 11_000]) for (const k of [6, 10]) {
    const w = lineWorld({ tokens: 180 });
    w.sim.cancelMs = cancelMs;
    const syms = Array.from({ length: k }, (_, i) => String.fromCharCode(65 + i).repeat(3));
    for (const s of syms) await w.hold(s, 3, "left");
    let n = 0;
    for (const s of syms) {
      const cancelIds = w.sim.orders.find((o) => o.symbol === s)!.legs.filter((l) => ["new", "accepted", "held", "partially_filled", "pending_cancel"].includes(l.status)).map((l) => l.id);
      void w.own(s, 3, kind, 100, { cancelIds }).then(() => n++);
    }
    await w.run(() => n === k, 900_000);
    console.log("PROBE", kind, cancelMs, k, "429", w.sim.rejected429, "lowest", Math.floor(w.sim.lowestTokens), "end", w.now());
  }
});
`);
