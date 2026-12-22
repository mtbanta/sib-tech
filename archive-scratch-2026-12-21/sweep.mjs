// usage: node sweep.mjs RIGPATH KIND,KIND STEP [lag]
const [rig, kinds, stepArg, lag, mode] = process.argv.slice(2);
const { scenario } = await import(rig);
const step = Number(stepArg);
const close = new Set(["mid-day close-out", "regular close-out"]);
for (const kind of kinds.split(",")) for (const staleMs of [0, 500, 2000, 10000]) {
  if (mode === "ends" && staleMs !== 0 && staleMs !== 10000) continue;
  const t0 = Date.now();
  const got = [];
  const [from, to] = close.has(kind) ? [0, 5000] : [15000, 30000];
  for (let x = from; x < to; x += step) {
    const at = close.has(kind) ? { passMs: x + 25 } : { beforeMs: x };
    try {
      const o = await scenario(kind, { held: 5, left: 2, staleMs, ...at, ...(lag && lag !== "-" ? { lagMs: Number(lag) } : {}) }, 60000);
      got.push({ x, n: o.nextOrderS, b: o.bareS, ok: o.trying().stuck === 0 && (o.held === 0 || o.stopS !== null), r: o.refused.length });
    } catch (e) { got.push({ x, n: null, b: 0, ok: false, r: String(e.message).slice(0, 80) }); }
  }
  const good = got.filter((g) => g.n !== null);
  const n = good.map((g) => g.n), b = good.map((g) => g.b);
  const w = good.reduce((a, g) => (g.n > a.n ? g : a), good[0]);
  const bad = got.filter((g) => !g.ok);
  console.log(`${kind} stale ${staleMs}: next ${Math.min(...n)} to ${Math.max(...n)} (worst at ${w?.x}), bare ${Math.min(...b)} to ${Math.max(...b)}, runs ${got.length}, bad ${bad.length} ${JSON.stringify(bad.slice(0, 2))}, ${Date.now() - t0} ms`);
}
process.exit(0);
