// usage: node probe-one.ts RIG ; requests one single-stock sale sends, alone
const rig = await import(`/private/tmp/claude-501/s/586247586514/scratchpad/p-paging/rigs/${process.argv[2]}.ts`);
const LIVE = ["new", "accepted", "held", "partially_filled", "pending_cancel"];
const one = async (kind: string, exits: string, cancelMs: number | null, lag: number) => {
  const w = rig.lineWorld({ tokens: 200 });
  if (cancelMs !== null) w.sim.cancelMs = cancelMs;
  await w.hold("AAA", 3, exits);
  await w.hold("ZZZ", 3, "live"); // another position, so the open list is never empty (its last page is a real second request)
  const cancelIds = exits === "left" ? w.sim.orders.find((o: any) => o.symbol === "AAA")!.legs.filter((l: any) => LIVE.includes(l.status)).map((l: any) => l.id) : [];
  let done = false;
  void w.own("AAA", 3, kind, lag, { cancelIds }).then(() => (done = true));
  await w.run(() => done, 900_000);
  const calls: Record<string, number> = {};
  for (const r of w.reqs) calls[r.call] = (calls[r.call] ?? 0) + 1;
  return { used: w.uses[0].r.used, s: w.now() / 1000, held: w.sim.heldQty("AAA"), calls, over: w.sim.oversellAttempts };
};
const rows: Array<[string, string, string, number | null]> = [
  ["plain, exits gone, market sale", "missing", "gone", null],
  ["plain, exits gone, exit pair", "pair", "gone", null],
  ["plain, exits gone, quick", "quick", "gone", null],
  ["no-op quick (exits kept)", "quick", "live", null],
];
for (const k of ["missing", "pair"]) for (const c of [200, 2_000, 7_000, 11_000]) rows.push([`cancel ${c} ms, ${k}`, k, "left", c]);
for (const [name, k, e, c] of rows) {
  const out: string[] = [];
  let calls = "";
  for (const lag of [20, 100, 350]) {
    const r = await one(k, e, c, lag);
    out.push(`${lag}ms: ${r.used} req, ${r.s.toFixed(1)}s, held ${r.held}`);
    if (lag === 100) calls = JSON.stringify(r.calls);
  }
  console.log(name.padEnd(34), out.join(" | "), calls);
}
