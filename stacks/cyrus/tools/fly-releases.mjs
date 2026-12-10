// Read-only Fly check (Michael's approval of 2026-12-08, about 7:14 PM CT, word for word: "Fly script: approved. It counts as a Fly check under
// the exception. Keep it read-only, never print, copy or log the token, and use it only for deploys and Fly checks."). Paper trading only.
// Prints stack C's latest Fly releases (version, status, time, image) and its machines (id, state, region), via Fly's GraphQL API.
// It changes nothing at Fly: one read-only query. Deploys and rollbacks still go only through the reviewed checkers from a clean clone.
// The token is read from stacks/cyrus/.env.local by Node's own key-file reader (never by sourcing the file in the shell); it is sent only to
// https://api.fly.io/graphql as a Bearer header; it is never printed, copied or logged: any error text has it replaced by "<redacted>".
// Run: node stacks/cyrus/tools/fly-releases.mjs
// The key file of the main checkout, as the deploy checkers read it (so the script also works from a clean clone or worktree).
const KEY_FILE = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus/.env.local";
try {
  process.loadEnvFile(KEY_FILE);
} catch {
  console.log("error: the key file could not be read");
  process.exit(3);
}
const tok = (process.env.FLY_API_TOKEN || "").trim();
const scrub = (s) => (tok ? String(s).split(tok).join("<redacted>") : String(s));
const query = 'query { app(name: "sib-tech-cyrus") { releases(first: 4) { nodes { version status createdAt imageRef } } machines { nodes { id state region } } } }';
const timer = setTimeout(() => {
  console.log("hard exit");
  process.exit(4);
}, 30_000);
let code = 0;
try {
  if (!tok) throw new Error("no FLY_API_TOKEN in the key file");
  const res = await fetch("https://api.fly.io/graphql", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json();
  if (body.errors) {
    code = 2;
    console.log("errors", scrub(JSON.stringify(body.errors)).slice(0, 300));
  }
  for (const n of body?.data?.app?.releases?.nodes ?? []) console.log(`v${n.version}`, n.status, n.createdAt, String(n.imageRef).replace(/^.*:/, ""));
  for (const m of body?.data?.app?.machines?.nodes ?? []) console.log("machine", m.id, m.state, m.region);
} catch (e) {
  code = 3;
  console.log("error", scrub(e?.message ?? e).slice(0, 200));
} finally {
  clearTimeout(timer);
}
process.exitCode = code;
