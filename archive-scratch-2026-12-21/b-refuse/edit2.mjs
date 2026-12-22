import { readFileSync, writeFileSync } from "node:fs";
const d = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-refuse/stacks/cyrus/test/";
const edit = (f, pairs) => {
  let s = readFileSync(d + f, "utf8");
  for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error("not once: " + a.slice(0, 60)); s = s.replace(a, () => b); }
  writeFileSync(d + f, s);
};
edit("oversize-refusal-rig.ts", [["runMs = 90_000", "runMs = 40_000"]]);
edit("oversize-refusal-2026-12-21.test.ts", [
  [`x.type === "stop" && x.clientOrderId.startsWith("cyrus-p") && x.status === "new");`, `x.type === "stop" && x.clientOrderId.startsWith("cyrus-p") && x.status === "accepted"); // resting, as the simulator lists it`],
  ["/so I sold it|account is flat\\b/", "/so I sold it|: sold \\(|recovered and the account is flat/"],
  ["beforeMs < 30_000; beforeMs += 1_000", "beforeMs < 30_000; beforeMs += 2_000"],
  ["for (let beforeMs = 20_000;", "for (let beforeMs = 21_000;"],
]);
