// usage: node make-rig.mjs COPYDIR ; writes probe-rig.ts (in this scratch folder's rigs/) from the copy's own sale-lines-rig.ts, importing the copy's source
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const [dir, name] = process.argv.slice(2);
const here = "/private/tmp/claude-501/s/586247586514/scratchpad/p-paging";
let s = readFileSync(`${dir}/stacks/cyrus/test/sale-lines-rig.ts`, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("missing " + a); s = s.replaceAll(a, b); };
rep('"../src/', `"${dir}/stacks/cyrus/src/`);
rep('"./sim-broker.ts"', `"${dir}/stacks/cyrus/test/sim-broker.ts"`);
// each further page of the order list takes its own request time (the shared rig gives one read one time, whatever its pages)
rep("  const events: Array<", `  if ((sim as any).listPage) {
    const page = (sim as any).listPage.bind(sim);
    let last = new WeakMap<object, string>();
    (sim as any).listPage = async (st: string, after?: string, until?: string) => {
      const w = who.getStore();
      if (w && w.lagMs > 0 && after && !/^(19|200|201)/.test(after)) await afterFn(w.lagMs);
      return page(st, after, until);
    };
  }
  const events: Array<`);
rep("  const reqs: Req[] = [];", "  const reqs: Req[] = []; const afterFn = (ms: number) => after(ms); const uses: any[] = [];");
rep('who.run({ sym, lagMs }, () => withReservation(budget.first("test sale"), fn, "first"));', 'who.run({ sym, lagMs }, () => { const r = budget.first("test sale"); uses.push({ sym, r }); return withReservation(r, fn, "first"); });');
rep("return { sim, broker, reqs,", "return { uses, sim, broker, reqs,");
mkdirSync(here + "/rigs", { recursive: true });
writeFileSync(`${here}/rigs/${name}.ts`, s);
