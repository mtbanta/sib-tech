import { earlyWarningText, fullAlertText } from "../wt-guard/stacks/cyrus/src/open-orders-guard.ts";
const row = (parents, legs) => ({ date: "2026-12-22", at: "2026-12-22T16:42:00.000Z", read: "the sale gate's check", parents, legs, total: parents + legs, page: 1 });
console.log(earlyWarningText(row(140, 260)) + "\n");
console.log(fullAlertText(row(170, 350), 37, "last alert", Date.parse("2026-12-22T16:37:00Z")) + "\n");
console.log(fullAlertText(row(170, 350), 1, "start", null));
