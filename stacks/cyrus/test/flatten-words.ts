// Not a test file. The recorded replies of older releases (fixtures/) say what `flatten` answered then. Michael's answer 3 of 2026-12-21, night (entry
// 225) changed those two sentences, and his answer of 2026-12-22 (entry 234) the `stop` line of `help`, so a comparison with a recording reads it with the new
// words; the recordings stay as recorded.
const CHANGED = [
  ["cancelling every open order now; I will say when the account is flat.", "cancelling every open order now; I will post the result here."],
  ["Selling every position now anyway; I will say when it is done.", "Selling every position now anyway; I will post the result here."],
  ["`stop` no new entries; unfilled entries are cancelled; positions keep their stops until the close-out", "`stop` no new entries, unfilled ones cancelled; positions keep their stops to the close-out, unless the daily loss stop fired"],
] as const;
export const withFlattenWords = (recorded: string): string => CHANGED.reduce((t, [was, is]) => t.replaceAll(was, is), recorded);
