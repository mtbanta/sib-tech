// THE LOWEST REQUEST BUDGET OF ONE DAY'S TRADING SESSION, for the daily summary (Michael, 2026-12-29, evening, item 1a, word for word: "The
// daily summary's "lowest budget" shows the lowest figure from that day's trading session only, never a leftover from the previous evening's
// summary. It must stay correct if the worker restarts during the day."). Records and wording only: nothing here decides, delays or refuses
// anything. The governor's own `lowest` is unchanged (it is cleared only after each daily summary, so the summary's last requests, and
// everything until the next one, stay in it: on 2026-12-29 the summary printed 154, the evening before's).
//
// `note` is told every answer of Alpaca's trading interface that carries a remaining count (a rate-limit answer is 0), with the worker's
// clock. A figure counts for a day only when it came from that day's open up to, not including, its close (the day record's times, so a half
// day's own close). The newest samples are kept, so the answers heard between the open and the pass that names the day are counted too.
// The figure is saved under `session_low:<date>` whenever it falls (worker.ts), and a worker started during the day takes the lower of the
// saved figure and its own. What a restart can lose is what was not saved before it: at most the last pass or two (about 5 seconds each),
// or longer if the database was not taking saves.
export const sessionLowKey = (date: string): string => `session_low:${date}`;
export interface SessionLowSaved {
  lowest: number;
}
// More than a minute and a half of requests at Alpaca's limit of 200 a minute.
export const SESSION_LOW_SAMPLES = 300;

export class SessionLow {
  private samples: Array<{ at: number; remaining: number }> = [];
  private day: { date: string; openMs: number; closeMs: number } | null = null;
  private low: number | null = null;
  private storedLow: number | null = null; // the last figure known to be in the database for this day
  private read = false; // the day's saved figure was looked for (found or not)
  private found = false; // and one was there

  note(remaining: number, at: number): void {
    this.samples.push({ at, remaining });
    if (this.samples.length > SESSION_LOW_SAMPLES) this.samples.shift();
    this.count(remaining, at);
  }

  private count(remaining: number, at: number): void {
    if (this.day && at >= this.day.openMs && at < this.day.closeMs) this.low = this.low === null ? remaining : Math.min(this.low, remaining);
  }

  // Names the day the figure is for. The same day again changes nothing.
  startDay(date: string, openAt: Date, closeAt: Date): void {
    if (this.day?.date === date) return;
    this.day = { date, openMs: openAt.getTime(), closeMs: closeAt.getTime() };
    this.low = null;
    this.storedLow = null;
    this.read = false;
    this.found = false;
    for (const s of this.samples) this.count(s.remaining, s.at);
  }

  needsRead(): boolean {
    return this.day !== null && !this.read;
  }

  // The day's saved figure, as read from the database (null: none there). An answer for another day is ignored.
  loaded(date: string, saved: SessionLowSaved | null): void {
    if (this.day?.date !== date || this.read) return;
    this.read = true;
    if (typeof saved?.lowest !== "number" || !Number.isFinite(saved.lowest)) return;
    this.found = true;
    this.storedLow = saved.lowest;
    this.low = this.low === null ? saved.lowest : Math.min(this.low, saved.lowest);
  }

  // The figure to save, when it is lower than the one in the database; never before the saved one was read, so a restart cannot raise it.
  toSave(): { date: string; value: SessionLowSaved } | null {
    if (!this.day || !this.read || this.low === null || (this.storedLow !== null && this.low >= this.storedLow)) return null;
    return { date: this.day.date, value: { lowest: this.low } };
  }

  savedOk(date: string, lowest: number): void {
    if (this.day?.date === date) this.storedLow = this.storedLow === null ? lowest : Math.min(this.storedLow, lowest);
  }

  // The day's lowest so far (null: none known), and whether a figure saved earlier that day is part of it.
  lowestFor(date: string): number | null {
    return this.day?.date === date ? this.low : null;
  }
  includesSaved(date: string): boolean {
    return this.day?.date === date && this.found;
  }
}
