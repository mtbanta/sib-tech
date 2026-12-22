// usage: node stuck.mjs DIR... ; whole-worker probe of stuck retries, several stocks at once; the probe file is removed after
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
const probe = `
test("PROBE", async () => {
  for (const k of [1, 3, 6]) {
    const { sim, r } = await armedDay();
    const wk: any = r.worker;
    const syms = ["QXA", "QXB", "QXC", "QXD", "QXE", "QXF"].slice(0, k);
    const ids: string[] = [];
    for (const s of syms) ids.push(await holdOne(sim, r, s));
    await r.at("14:30:10");
    for (const id of ids) for (const l of sim.orders.find((o: any) => o.clientOrderId === id)!.legs) await sim.cancelOrder(l.id);
    let refuse = true;
    sim.refuseSellIf = () => refuse;
    const tries: number[] = [];
    const real = sim.submitSell.bind(sim);
    sim.submitSell = async (x: any) => (tries.push(sim.simMs), real(x));
    const t0 = sim.simMs;
    await drive(r, sim, t0 + 90_000, t0 + 100);
    refuse = false;
    const tA = sim.simMs;
    const soldAt = new Map<string, number>();
    while (sim.simMs < tA + 180_000 && soldAt.size < k) {
      await drive(r, sim, sim.simMs + 1_000);
      for (const s of syms) if (sim.heldQty(s) === 0 && !soldAt.has(s)) soldAt.set(s, sim.simMs - tA);
      if (sim.simMs < tA) break;
      sim.advance(200);
    }
    const b = wk.budget;
    console.log("PROBE refused 90 s, stocks", k, "sell tries", tries.length, "sold after accept (s)", [...soldAt.values()].map((x) => (x / 1000).toFixed(1)).join(","), "overdraft", b.totals.overdraft, "peak minute", b.peak.minute, "five", b.peak.five, "429", sim.rejected429);
    r.worker.stop?.();
  }
  for (const cancelMs of [200, 2_000, 4_000]) for (const k of [1, 3, 6]) {
    const { sim, r } = await armedDay();
    const wk: any = r.worker;
    const syms = ["QXA", "QXB", "QXC", "QXD", "QXE", "QXF"].slice(0, k);
    const ids: string[] = [];
    for (const s of syms) ids.push(await holdOne(sim, r, s));
    await r.at("14:30:10");
    sim.cancelMs = cancelMs;
    const t0 = sim.simMs;
    for (const [i, id] of ids.entries()) {
      sim.partialTakeProfit(id, 2, 12.08);
      wk.syncMemory.stuck.set(id, { symbol: syms[i], since: t0, nextAt: t0, delayMs: 0, alerted: true, escalated: false, lastTriedAt: t0, why: "x" });
      wk.loop.wake(id, t0, "protect");
    }
    const done = new Map<string, number>();
    const safe = (s: string) => sim.heldQty(s) === 0 || [...sim.stopLog, ...sim.pairLog].some((x: any) => x.symbol === s && x.at >= t0);
    while (sim.simMs < t0 + 180_000 && done.size < k) {
      await drive(r, sim, sim.simMs + 200, sim.simMs - ((sim.simMs - t0) % 5_000) + 5_000);
      for (const s of syms) if (safe(s) && !done.has(s)) done.set(s, sim.simMs - t0);
      sim.advance(50);
    }
    const b = wk.budget;
    console.log("PROBE retry cancels", cancelMs, "ms, stocks", k, "protected after (s)", [...done.values()].map((x) => (x / 1000).toFixed(1)).join(","), "overdraft", b.totals.overdraft, "peak minute", b.peak.minute, "five", b.peak.five, "oversell", sim.oversellAttempts);
    r.worker.stop?.();
  }
});
`;
for (const dir of process.argv.slice(2)) {
  const cwd = dir + "/stacks/cyrus";
  const s = readFileSync(cwd + "/test/redesign-part2.test.ts", "utf8");
  const f = cwd + "/test/probe-stuck.test.ts";
  writeFileSync(f, s + probe);
  const r = spawnSync(process.execPath, ["--test-name-pattern=^PROBE$", "test/probe-stuck.test.ts"], { cwd, encoding: "utf8", maxBuffer: 1 << 28 });
  rmSync(f);
  console.log("==", dir.split("/").pop(), "exit", r.status);
  console.log(r.stdout.split("\n").filter((l) => /^PROBE /.test(l)).join("\n"));
  if (r.status !== 0) console.log(r.stdout.slice(-1800), r.stderr.slice(0, 800));
}
