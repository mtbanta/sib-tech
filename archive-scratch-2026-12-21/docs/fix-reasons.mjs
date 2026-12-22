import { readFileSync, writeFileSync } from "node:fs";
const f = "/private/tmp/claude-501/s/586247586514/scratchpad/wt-docs/builds/session-tools/docs-trim.mjs";
let s = readFileSync(f, "utf8");
const swap = (a, b) => { if (s.split(a).length !== 2) throw new Error(`not once: ${a}`); s = s.replace(a, () => b); };
swap("\"Pointers only: each says where an older resume note or stage entry is; the open items found in them were already copied into Open Issues, which stays.\"",
  "\"Pointers only: each says where an older resume note or stage entry is. The open items that splits 1 to 3 found in them are in Open Issues, which stays; later pointers (all but split 19's, which says nothing on it) say no item is open that is not carried.\"");
swap("\"Superseded: the next steps are in the current resume note and the C2 log's last handoff (v73 is long replaced); the rest are pointers.\"",
  "\"Superseded: v80 has replaced v73; the five decisions it names are entry 202 of the decisions file, and the paging work is carried in the live C2 log (\\\"Paging part 2\\\") and Michael's item 3 of 2026-12-21, night; the rest are pointers.\"");
swap("\"Done: the 2026-12-03 waits and reviews ran, piece a and `pair on` stored for the next session shipped in v49 and v50; its parked items were answered by Michael on 2026-12-02 (decisions file, entry 112).\"",
  "\"Its dates have passed; piece a and `pair on` stored for the next session shipped in v49 and v50 (Open Issues, the builder's note of 2026-12-03, which stays); parked items were answered on 2026-12-02 (decisions file, entry 112).\"");
swap("\"Done on 2026-11-23, then settled at 2:45 PM (decisions file, entry 71 item 3).\"",
  "\"Spent: it was for Monday 2026-11-23 only; the close-out time was then settled at 2:45 PM (decisions file, entry 71 item 3).\"");
writeFileSync(f, s);
