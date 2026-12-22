// Not a test file. The recorded `status` replies of v78 (fixtures/msg-reply-v78.json) hold its two settings lines as they read then. Michael's
// item of 2026-12-22 (entries 228 and 229) added today's close-out time, the first-entries gap and the trend preset, with shorter words around
// them, so a comparison with the recording reads those two lines as they are now (the recorded scenarios' settings: close-out 2:55 PM CT, gap off,
// the conservative preset). The recording stays as recorded.
const CHANGED = [
  ["Settings: mid-day pauses 10:30 AM CT and 12:30 PM CT; live list size on a normal day 25 (a load day 30)", "Settings: pauses 10:30 AM and 12:30 PM CT; close-out 2:55 PM CT today; list size 25 (load day 30)"],
  ["After-open settings: shadow watch off; list time off; position cap off; list check off", "After the open: shadow watch off; list time off; position cap off; list check off; first-entries gap off; trend preset conservative"],
] as const;
export const withStatusWords = (recorded: string): string => CHANGED.reduce((t, [was, is]) => t.replaceAll(was, is), recorded);
