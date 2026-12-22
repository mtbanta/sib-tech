import { readFileSync } from "node:fs";
const f = process.argv[2];
readFileSync(f, "utf8").split("\n").forEach((l, i) => { if (l) console.log(i + 1, Buffer.byteLength(l), l.slice(0, 110)); });
