// usage: node probe-many.ts RIG ; K single-stock sales asked together, over a grid; per remaining count and cancel speed
const rig = await import(`/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/rigs/${process.argv[2]}.ts`);
const LIVE = ["new", "accepted", "held", "partially_filled", "pending_cancel"];
type R = { r429: number; low: number; lines: number; mean: number; last: number; over: number; most: number; open: number };
const many = async (k: number, kind: string, cancelMs: number | null, lag: number, tokens: number, refill: number): Promise<R> => {
  const w = rig.lineWorld({ tokens });
  w.sim.refillPerMinute = refill;
  if (cancelMs !== null) w.sim.cancelMs = cancelMs;
  const syms = Array.from({ length: k }, (_, i) => String.fromCharCode(65 + i).repeat(3));
  for (const s of syms) await w.hold(s, 3, cancelMs === null ? "gone" : "left");
  await w.hold("ZZZ", 3, "live");
  w.sim.lowestTokens = tokens;
  const ends: number[] = [];
  let lines = 0;
  const orig = w.liquidator.lineMayStart;
  for (const s of syms) {
    const cancelIds = cancelMs === null ? [] : w.sim.orders.find((o: any) => o.symbol === s)!.legs.filter((l: any) => LIVE.includes(l.status)).map((l: any) => l.id);
    void w.own(s, 3, kind, lag, { cancelIds }).then(() => ends.push(w.now() / 1000));
  }
  await w.run(() => { lines = Math.max(lines, w.liquidator.linesRunning.size); return ends.length === k; }, 900_000);
  const open = syms.filter((s) => w.sim.heldQty(s) > 0 && !w.sim.pairLog.some((x: any) => x.symbol === s)).length;
  return { r429: w.sim.rejected429, low: w.sim.lowestTokens, lines, mean: ends.reduce((a, b) => a + b, 0) / k, last: Math.max(...ends), over: w.sim.oversellAttempts, most: Math.max(...w.uses.map((u: any) => u.r.used)), open };
};
const fmt = (rs: R[]) => `runs ${rs.length} | with 429 ${rs.filter((r) => r.r429 > 0).length} (${rs.reduce((n, r) => n + r.r429, 0)}) | under 80 ${rs.filter((r) => r.low < 80).length}, under 20 ${rs.filter((r) => r.low < 20).length}, lowest ${Math.floor(Math.min(...rs.map((r) => r.low)))} | lines at once most ${Math.max(...rs.map((r) => r.lines))} | mean end ${(rs.reduce((n, r) => n + r.mean, 0) / rs.length).toFixed(1)} s, last ${(rs.reduce((n, r) => n + r.last, 0) / rs.length).toFixed(1)}, worst ${Math.max(...rs.map((r) => r.last)).toFixed(1)} | most req a sale ${Math.max(...rs.map((r) => r.most))} | oversell ${rs.reduce((n, r) => n + r.over, 0)} | unsold ${rs.reduce((n, r) => n + r.open, 0)}`;
for (const refill of [200, 125]) {
  console.log(`== refill ${refill}`);
  const byTok = new Map<string, R[]>();
  const add = (key: string, r: R) => void (byTok.get(key) ?? byTok.set(key, []).get(key)!).push(r);
  for (const tokens of [180, 150, 125, 100]) for (const cancelMs of [null, 200, 2_000, 7_000]) for (const k of [6, 8, 10, 12]) for (const kind of ["missing", "pair"]) for (const lag of [100, 350]) {
    const r = await many(k, kind, cancelMs, lag, tokens, refill);
    add("all", r);
    add(`start ${tokens}`, r);
    add(`cancel ${cancelMs ?? "none"}`, r);
  }
  for (const [k, v] of byTok) console.log(k.padEnd(12), fmt(v));
}
