// Trade news for Michael's phone, in batches. Posting to Discord one message per trade would flood the phone and, worse,
// make trading wait on Discord's own rate limit. The worker only adds to it here (instant, never waits) and posts the batch every so
// often as ONE message to `trading`.
//
// The speed release (Michael's decision 6, 2026-11-05, "Discord, quieter"): on 2026-11-05 the digest was 792 of the day's 896
// messages, one line per entry, every 20 seconds. Since then it is counts per period. A line of any other kind is still listed (at most a few).
// An entry whose outcome at Alpaca is unclear is not posted here: it keeps its own post in `commands`.
//
// Michael's request of 2026-12-23 (entry 237): "the 5-minute trading lines stay short and add up to entries sent (say "still working" where
// needed)". So each entry is followed by its client order id: what became of the entries sent in this period always adds up to the entries
// sent in it, and an outcome of an entry sent in an earlier period is said apart ("Sent earlier"). "Still working" is by Alpaca's live
// updates: an entry whose update was missed (found only by the sync) stays so in its period's post. Counting for the message only.

export type DigestKind = "refused" | "take_profit" | "stop" | "pair_sale" | "other";
// How an entry ended: filled whole; ended with nothing filled (cancelled, expired or rejected); filled in part and the rest ended.
export type EntryOutcome = "filled" | "unfilled" | "partly";

// How often the worker posts the digest during the session: at most 78 posts on a full day (6.5 hours), against 792 messages on
// 2026-11-05. Five minutes is short enough to see the load window minute by minute in three posts, long enough not to buzz.
export const DIGEST_PERIOD_MS = 5 * 60_000;

// Entry ids kept, so a repeated update is counted once (a full day is far below this).
const ENTRIES_KEPT = 20_000;

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const EXITS: Array<[DigestKind, (n: number) => string]> = [
  ["take_profit", (n) => plural(n, "take-profit")],
  ["stop", (n) => plural(n, "stop")],
  ["pair_sale", (n) => `${plural(n, "partly filled pair")} (rest sold at market)`],
];
const OUTCOMES: Array<[EntryOutcome, (n: number) => string]> = [
  ["filled", (n) => `${n} filled`],
  ["unfilled", (n) => `${n} unfilled and cancelled`],
  ["partly", (n) => `${n} partly filled, rest cancelled`],
];
const outcomeParts = (c: ReadonlyMap<EntryOutcome, number>): string[] => OUTCOMES.filter(([k]) => (c.get(k) ?? 0) > 0).map(([k, f]) => f(c.get(k)!));

export class TradeDigest {
  private counts = new Map<DigestKind, number>();
  private others: string[] = [];
  private droppedOthers = 0;
  private readonly maxOthers: number;
  // Every entry known, with its outcome once told (null: still working); the ids sent in this period; earlier entries' outcomes told in it.
  private readonly entries = new Map<string, EntryOutcome | null>();
  private period = new Set<string>();
  private earlier = new Map<EntryOutcome, number>();
  constructor(maxOthers = 5) {
    this.maxOthers = maxOthers;
  }

  // Adds one event. `line` is kept only for the "other" kind (for the counted kinds the count is the news).
  add(line: string, kind: DigestKind = "other"): void {
    if (kind !== "other") {
      this.counts.set(kind, (this.counts.get(kind) ?? 0) + 1);
      return;
    }
    if (this.others.length >= this.maxOthers) this.droppedOthers++;
    else this.others.push(line);
  }

  count(kind: Exclude<DigestKind, "other">): void {
    this.add("", kind);
  }

  private keep(id: string, outcome: EntryOutcome | null): void {
    this.entries.set(id, outcome);
    if (this.entries.size > ENTRIES_KEPT) this.entries.delete(this.entries.keys().next().value!);
  }

  // An entry Alpaca accepted. Its live update can arrive first (then it is already counted as sent).
  sent(id: string): void {
    if (this.entries.has(id)) return;
    this.keep(id, null);
    this.period.add(id);
  }

  // What Alpaca's live update says became of an entry; only the first outcome of an entry counts. An entry not known here is one whose
  // update came before `sent`, or whose answer was unclear (it did reach Alpaca): it counts as sent in this period, unless Alpaca created it
  // before the period began (`createdEarlier`: sent before a restart of the worker).
  outcome(id: string, kind: EntryOutcome, createdEarlier = false): void {
    const known = this.entries.get(id);
    if (known) return;
    if (known === undefined && !createdEarlier) this.period.add(id);
    this.keep(id, kind);
    if (!this.period.has(id)) this.earlier.set(kind, (this.earlier.get(kind) ?? 0) + 1);
  }

  pending(): number {
    const sum = (m: ReadonlyMap<unknown, number>) => [...m.values()].reduce((a, b) => a + b, 0);
    return sum(this.counts) + sum(this.earlier) + this.period.size + this.others.length + this.droppedOthers;
  }

  // Takes what is waiting, as messages that each fit Discord's limit. Empty when there is nothing. `label` names the period, for example
  // "9:05:48 AM CT to 9:10:48 AM CT".
  take(label = "", maxChars = 1800): string[] {
    if (this.pending() === 0) return [];
    const facts: string[] = [];
    if (this.period.size > 0) {
      const now = new Map<EntryOutcome, number>();
      let working = 0;
      for (const id of this.period) {
        const o = this.entries.get(id) ?? null;
        if (o === null) working++;
        else now.set(o, (now.get(o) ?? 0) + 1);
      }
      facts.push(`- ${plural(this.period.size, "entry", "entries")} sent: ${[...outcomeParts(now), ...(working > 0 ? [`${working} still working`] : [])].join(", ")}`);
    }
    if (this.earlier.size > 0) facts.push(`- Sent earlier: ${outcomeParts(this.earlier).join(", ")}`);
    const exits = EXITS.filter(([k]) => (this.counts.get(k) ?? 0) > 0).map(([k, f]) => f(this.counts.get(k)!));
    if (exits.length > 0) facts.push(`- Exits: ${exits.join(", ")}`);
    const refused = this.counts.get("refused") ?? 0;
    if (refused > 0) facts.push(`- Refused by Alpaca: ${refused} (not sent)`);
    const lines = [label && facts.length > 0 ? `**${label}**` : "", ...facts, ...this.others, this.droppedOthers > 0 ? `(+${this.droppedOthers} more not listed)` : ""].filter(Boolean);
    this.counts = new Map();
    this.others = [];
    this.droppedOthers = 0;
    this.period = new Set();
    this.earlier = new Map();
    const out: string[] = [];
    let chunk = "";
    for (const l of lines) {
      if (chunk && chunk.length + l.length + 1 > maxChars) {
        out.push(chunk);
        chunk = "";
      }
      chunk = chunk ? `${chunk}\n${l}` : l;
    }
    if (chunk) out.push(chunk);
    return out;
  }
}
