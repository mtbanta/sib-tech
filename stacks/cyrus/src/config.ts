// Settings for stack C. Everything comes from environment variables. On the owner's Mac they are read
// from the git-ignored file `.env.local`; on Fly.io they are secrets set on the app.
//
// PAPER ONLY. The trading host is a constant, not a setting. No variable can point this code at a live
// endpoint, and live-shaped keys are refused.

export const PAPER_TRADING_HOST = "paper-api.alpaca.markets";
export const PAPER_TRADING_BASE_URL = `https://${PAPER_TRADING_HOST}`;
export const DATA_BASE_URL = "https://data.alpaca.markets";

export type DataFeed = "iex" | "sip";

export interface Settings {
  alpaca: {
    keyId: string;
    secretKey: string;
    tradingBaseUrl: typeof PAPER_TRADING_BASE_URL;
    dataBaseUrl: string;
    // iex is the free feed. sip is the full consolidated feed and needs a live account, so it is a later
    // configuration change (ALPACA_DATA_FEED=sip), not a code change.
    dataFeed: DataFeed;
  };
  discord: {
    botToken: string;
    guildId: string;
    commandChannelId: string;
    alertsWebhookUrl: string;
    ownerUserId: string;
  };
  healthchecksPingUrl: string;
  supabaseDbUrl: string | undefined;
  // Michael's night build request of 2026-11-16, item 4: the regular close-out runs this many minutes before the market close
  // (CLOSEOUT_MINUTES_BEFORE_CLOSE; default 5, 2:55 PM Central on a normal day; 15 gives 2:45 PM, or 11:45 AM on a 12:00 PM half day).
  closeoutMinutesBeforeClose: number;
  // Michael's decision of 2026-12-02 (option B of the slow-fill stop proposal): on a normal day no entry is sent until this many minutes
  // after Alpaca's open (FIRST_ENTRY_MINUTES_AFTER_OPEN; default 10, 8:40 AM Central on a regular day). Load days keep the old 5 minutes
  // (their load window starts at 8:45 anyway). A deploy-time setting, not a command.
  firstEntryMinutesAfterOpen: number;
  // Michael's request A of 2026-12-06: the two mid-day pauses, as Central clock times in minutes after midnight (MIDDAY_PAUSE_1, default
  // 10:30 AM; MIDDAY_PAUSE_2, default 12:30 PM, or "off": null). Deploy-time settings, not commands.
  middayPause1Minutes: number;
  middayPause2Minutes: number | null;
  // Michael's request A of 2026-12-06: the live list size on a normal day (LIVE_LIST_SIZE, default 25, 1 to 30). Load days keep 30 (LOAD_SCREEN).
  liveListSize: number;
  // The position cap (MAX_OPEN_POSITIONS; parseMaxOpenPositions): null is off, the default and the shipped value.
  maxOpenPositions: number | null;
  // The list check (LIST_CHECK; parseListCheck): false is off, the default and the shipped value.
  listCheck: boolean;
  // The gap between the first minute's entries (FIRST_ENTRIES_GAP_SECONDS; parseFirstEntriesGap): null is off, the default.
  firstEntriesGapSeconds: number | null;
  // The after-open list (piece 3): LIVE_LIST_TIME in minutes after the open, null is off (the default and the shipped value); TREND_PRESET.
  liveListTime: number | null;
  trendPreset: "conservative" | "aggressive";
  // The shadow watch (piece 1): SHADOW_WATCH (false is off, the default and the shipped value), WATCH_SET_SIZE and WATCH_MIN_DOLLAR_VOLUME.
  shadowWatch: boolean;
  watchSetSize: number;
  watchMinDollarVolume: number;
  // Settings that were not valid and fell back to their defaults (main.ts logs each one as a warning). Never holds a secret.
  warnings: string[];
}

// The regular close-out's time, in minutes before the market close: a whole number from MIN to MAX; anything else is the default plus a
// warning (it does not stop the worker, unlike a missing key: the default is the time the stack has always used).
export const DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE = 5;
export const MIN_CLOSEOUT_MINUTES_BEFORE_CLOSE = 5;
export const MAX_CLOSEOUT_MINUTES_BEFORE_CLOSE = 30;

export function parseCloseoutMinutes(raw: string | undefined): { minutes: number; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "") return { minutes: DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE, warning: null };
  const n = /^\d{1,3}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_CLOSEOUT_MINUTES_BEFORE_CLOSE && n <= MAX_CLOSEOUT_MINUTES_BEFORE_CLOSE) return { minutes: n, warning: null };
  const shown = value.length > 20 ? `${value.slice(0, 20)}...` : value;
  return {
    minutes: DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE,
    warning: `Setting CLOSEOUT_MINUTES_BEFORE_CLOSE is "${shown}", not a whole number from ${MIN_CLOSEOUT_MINUTES_BEFORE_CLOSE} to ${MAX_CLOSEOUT_MINUTES_BEFORE_CLOSE}: using the default, ${DEFAULT_CLOSEOUT_MINUTES_BEFORE_CLOSE}`,
  };
}

// The first entry on a normal day, in minutes after the open (Michael's decision of 2026-12-02): a whole number from MIN to MAX; anything else is
// the default plus a warning, as for the close-out time. Never below 5, the gate's own floor (MIN_MINUTES_AFTER_OPEN in limits.ts).
export const DEFAULT_FIRST_ENTRY_MINUTES_AFTER_OPEN = 10;
export const MIN_FIRST_ENTRY_MINUTES_AFTER_OPEN = 5;
export const MAX_FIRST_ENTRY_MINUTES_AFTER_OPEN = 60;

export function parseFirstEntryMinutes(raw: string | undefined): { minutes: number; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "") return { minutes: DEFAULT_FIRST_ENTRY_MINUTES_AFTER_OPEN, warning: null };
  const n = /^\d{1,3}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_FIRST_ENTRY_MINUTES_AFTER_OPEN && n <= MAX_FIRST_ENTRY_MINUTES_AFTER_OPEN) return { minutes: n, warning: null };
  const shown = value.length > 20 ? `${value.slice(0, 20)}...` : value;
  return {
    minutes: DEFAULT_FIRST_ENTRY_MINUTES_AFTER_OPEN,
    warning: `Setting FIRST_ENTRY_MINUTES_AFTER_OPEN is "${shown}", not a whole number from ${MIN_FIRST_ENTRY_MINUTES_AFTER_OPEN} to ${MAX_FIRST_ENTRY_MINUTES_AFTER_OPEN}: using the default, ${DEFAULT_FIRST_ENTRY_MINUTES_AFTER_OPEN}`,
  };
}

// MICHAEL'S REQUEST A OF 2026-12-06 (about 12:30 PM CT), word for word: "A. Three sessions a day: a second mid-day pause, default 12:30 PM
// CT, run exactly like the 10:30 one (close-out to flat, review, deploy window by the mid-day route with my written yes, resume on my go).
// Both pause times become settings. In the same piece: the live list size becomes a setting, default 25 on normal days (load days stay 30),
// and the screen re-runs at each pause while flat, using the 8:15 ranking, so each session gets its own list."
// The pause times are Central clock times, written "HH:MM" on a 24-hour clock (12:30 is half past noon). Bounds (CC's design, for Michael
// to confirm): the first from 9:00 AM to 10:30 AM only (CC's decision of 2026-12-06 in round 2, so a load day's window of up to 150 orders a
// minute never runs past Michael's "until the 10:30 pause"); the second "off", or at least 30 minutes after the first and no later than
// 1:30 PM (so a resume is still possible). A value that does not read as a time falls back to its own default with a warning; a pair
// outside the bounds (a first pause after 10:30 included) falls back to both defaults with a warning (it does not stop the worker).
export const DEFAULT_MIDDAY_PAUSE_1_MINUTES = 10 * 60 + 30;
export const DEFAULT_MIDDAY_PAUSE_2_MINUTES = 12 * 60 + 30;
export const MIN_MIDDAY_PAUSE_1_MINUTES = 9 * 60;
export const MAX_MIDDAY_PAUSE_1_MINUTES = 10 * 60 + 30;
export const MAX_MIDDAY_PAUSE_MINUTES = 13 * 60 + 30;
export const MIN_MIDDAY_PAUSE_GAP_MINUTES = 30;

// "10:30 AM CT" for minutes after midnight Central.
export function clockWords(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"} CT`;
}

function parseClock(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h <= 23 && mi <= 59 ? h * 60 + mi : null;
}

const shownValue = (value: string) => (value.length > 20 ? `${value.slice(0, 20)}...` : value);

export function parseMiddayPauses(raw1: string | undefined, raw2: string | undefined): { first: number; second: number | null; warnings: string[] } {
  const warnings: string[] = [];
  const v1 = raw1?.trim() ?? "";
  const v2 = raw2?.trim() ?? "";
  let first = DEFAULT_MIDDAY_PAUSE_1_MINUTES;
  let second: number | null = DEFAULT_MIDDAY_PAUSE_2_MINUTES;
  if (v1 !== "") {
    const t = parseClock(v1);
    if (t === null) warnings.push(`Setting MIDDAY_PAUSE_1 is "${shownValue(v1)}", not a Central time written HH:MM: using the default, ${clockWords(DEFAULT_MIDDAY_PAUSE_1_MINUTES)}`);
    else first = t;
  }
  if (v2 !== "") {
    if (v2.toLowerCase() === "off") second = null;
    else {
      const t = parseClock(v2);
      if (t === null) warnings.push(`Setting MIDDAY_PAUSE_2 is "${shownValue(v2)}", not a Central time written HH:MM or "off": using the default, ${clockWords(DEFAULT_MIDDAY_PAUSE_2_MINUTES)}`);
      else second = t;
    }
  }
  const firstOk = first >= MIN_MIDDAY_PAUSE_1_MINUTES && first <= MAX_MIDDAY_PAUSE_1_MINUTES;
  const secondOk = second === null || (second >= first + MIN_MIDDAY_PAUSE_GAP_MINUTES && second <= MAX_MIDDAY_PAUSE_MINUTES);
  if (!firstOk || !secondOk) {
    warnings.push(`Settings MIDDAY_PAUSE_1 and MIDDAY_PAUSE_2 give ${clockWords(first)} and ${second === null ? "off" : clockWords(second)}: the first must be from ${clockWords(MIN_MIDDAY_PAUSE_1_MINUTES)} to ${clockWords(MAX_MIDDAY_PAUSE_1_MINUTES)}, and the second "off" or at least ${MIN_MIDDAY_PAUSE_GAP_MINUTES} minutes after the first and no later than ${clockWords(MAX_MIDDAY_PAUSE_MINUTES)}: using both defaults, ${clockWords(DEFAULT_MIDDAY_PAUSE_1_MINUTES)} and ${clockWords(DEFAULT_MIDDAY_PAUSE_2_MINUTES)}`);
    return { first: DEFAULT_MIDDAY_PAUSE_1_MINUTES, second: DEFAULT_MIDDAY_PAUSE_2_MINUTES, warnings };
  }
  return { first, second, warnings };
}

// The live list size on a normal day: a whole number from 1 to 30 (the free IEX stream's cap; `liveListSize` in screen.ts still applies it).
export const DEFAULT_LIVE_LIST_SIZE = 25;
export const MIN_LIVE_LIST_SIZE = 1;
export const MAX_LIVE_LIST_SIZE = 30;

export function parseLiveListSize(raw: string | undefined): { size: number; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "") return { size: DEFAULT_LIVE_LIST_SIZE, warning: null };
  const n = /^\d{1,3}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_LIVE_LIST_SIZE && n <= MAX_LIVE_LIST_SIZE) return { size: n, warning: null };
  return { size: DEFAULT_LIVE_LIST_SIZE, warning: `Setting LIVE_LIST_SIZE is "${shownValue(value)}", not a whole number from ${MIN_LIVE_LIST_SIZE} to ${MAX_LIVE_LIST_SIZE}: using the default, ${DEFAULT_LIVE_LIST_SIZE}` };
}

// The position cap (Michael's answers 10 and 11 of 2026-12-13 to the screen-after-open proposal, builds/c2-proposal-2026-12-13-screen-after-open-revised.md,
// section 5, piece 2): the most symbols held or with an entry still working at once, on a normal day. "off" (the default, and the shipped value: his
// rule "every piece ships switched off ... the position cap off until I say") or a whole number from 1 to 28 (28 is the most open symbols the fixed
// reserve of 80 covers, governor.ts; section 9.3). His value for when it is switched on: 20. A bad value is "off" with a warning, as the other settings fall
// back to their defaults.
export const MIN_MAX_OPEN_POSITIONS = 1;
export const MAX_MAX_OPEN_POSITIONS = 28;
export function parseMaxOpenPositions(raw: string | undefined): { cap: number | null; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "" || value.toLowerCase() === "off") return { cap: null, warning: null };
  const n = /^\d{1,3}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_MAX_OPEN_POSITIONS && n <= MAX_MAX_OPEN_POSITIONS) return { cap: n, warning: null };
  return { cap: null, warning: `Setting MAX_OPEN_POSITIONS is "${shownValue(value)}", not "off" or a whole number from ${MIN_MAX_OPEN_POSITIONS} to ${MAX_MAX_OPEN_POSITIONS}: using the default, off` };
}

// The list check (Michael's answer 13 of 2026-12-13: "Add the gate check that refuses any name not on the current list."; piece 2b): the gate refuses an
// entry whose name is not on the day record's current list. "off" (the default and the shipped value) or "on". A bad value is "off" with a warning.
// The after-open list (piece 3 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md, sections 2 and 4): LIVE_LIST_TIME, minutes after the open
// when the list is built and sent, or "off" (today's 8:15 behaviour: the default and the shipped value, by Michael's rule of 2026-12-13 "Every piece
// ships switched off"; his value for when it is on: 15, 8:45). Range 5 to 45 (8:35 to 9:15). A bad value is "off" with a warning.
export const MIN_LIVE_LIST_TIME = 5;
export const MAX_LIVE_LIST_TIME = 45;
export function parseLiveListTime(raw: string | undefined): { minutes: number | null; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "" || value.toLowerCase() === "off") return { minutes: null, warning: null };
  const n = /^\d{1,2}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_LIVE_LIST_TIME && n <= MAX_LIVE_LIST_TIME) return { minutes: n, warning: null };
  return { minutes: null, warning: `Setting LIVE_LIST_TIME is "${shownValue(value)}", not "off" or a whole number of minutes from ${MIN_LIVE_LIST_TIME} to ${MAX_LIVE_LIST_TIME}: using the default, off` };
}

// The 9:00 split (Michael's approval of 2026-12-21, evening, word for word: "The 9:00 split, option A: a new deploy setting (for example
// FIRST_ENTRIES_GAP_SECONDS), off by default, set to 3 for this release; one entry every 3 s for the first minute."): "off", or the least whole
// seconds between two entries in the minute that starts at the first entry time (first-entry.ts). A bad value is "off" with a warning.
export const MIN_FIRST_ENTRIES_GAP_SECONDS = 1;
export const MAX_FIRST_ENTRIES_GAP_SECONDS = 30;
export function parseFirstEntriesGap(raw: string | undefined): { seconds: number | null; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "" || value.toLowerCase() === "off") return { seconds: null, warning: null };
  const n = /^\d{1,2}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_FIRST_ENTRIES_GAP_SECONDS && n <= MAX_FIRST_ENTRIES_GAP_SECONDS) return { seconds: n, warning: null };
  return { seconds: null, warning: `Setting FIRST_ENTRIES_GAP_SECONDS is "${shownValue(value)}", not "off" or a whole number of seconds from ${MIN_FIRST_ENTRIES_GAP_SECONDS} to ${MAX_FIRST_ENTRIES_GAP_SECONDS}: using the default, off` };
}

// The trend preset (section 2, TREND_PRESET): "conservative" (the default: up more than 1.0 percent, held 5 minutes) or "aggressive" (up more than
// 0.3 percent, no hold). A bad value is "conservative" with a warning.
export function parseTrendPreset(raw: string | undefined): { preset: "conservative" | "aggressive"; warning: string | null } {
  const value = raw?.trim().toLowerCase() ?? "";
  if (value === "" || value === "conservative") return { preset: "conservative", warning: null };
  if (value === "aggressive") return { preset: "aggressive", warning: null };
  return { preset: "conservative", warning: `Setting TREND_PRESET is "${shownValue(raw?.trim() ?? "")}", not "conservative" or "aggressive": using the default, conservative` };
}

export function parseListCheck(raw: string | undefined): { on: boolean; warning: string | null } {
  const value = raw?.trim().toLowerCase() ?? "";
  if (value === "" || value === "off") return { on: false, warning: null };
  if (value === "on") return { on: true, warning: null };
  return { on: false, warning: `Setting LIST_CHECK is "${shownValue(raw?.trim() ?? "")}", not "on" or "off": using the default, off` };
}

// The shadow watch (piece 1 of builds/c2-proposal-2026-12-13-screen-after-open-revised.md; logging only): SHADOW_WATCH "off" (the default and the
// shipped value, by Michael's rule of 2026-12-13 "Every piece ships switched off") or "on". A bad value is "off" with a warning.
export function parseShadowWatch(raw: string | undefined): { on: boolean; warning: string | null } {
  const value = raw?.trim().toLowerCase() ?? "";
  if (value === "" || value === "off") return { on: false, warning: null };
  if (value === "on") return { on: true, warning: null };
  return { on: false, warning: `Setting SHADOW_WATCH is "${shownValue(raw?.trim() ?? "")}", not "on" or "off": using the default, off` };
}

// The watch set's size and volume floor (Michael's answer 4 of 2026-12-13 and his addition: "the volume floor (WATCH_MIN_DOLLAR_VOLUME) and the watch set
// size (300) stay as settings; keep 300 until the paper test measures how many names qualify"). Ranges from the proposal's section 2.
export const DEFAULT_WATCH_SET_SIZE = 300;
export const MIN_WATCH_SET_SIZE = 30;
export const MAX_WATCH_SET_SIZE = 600;
export function parseWatchSetSize(raw: string | undefined): { size: number; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "") return { size: DEFAULT_WATCH_SET_SIZE, warning: null };
  const n = /^\d{1,4}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_WATCH_SET_SIZE && n <= MAX_WATCH_SET_SIZE) return { size: n, warning: null };
  return { size: DEFAULT_WATCH_SET_SIZE, warning: `Setting WATCH_SET_SIZE is "${shownValue(value)}", not a whole number from ${MIN_WATCH_SET_SIZE} to ${MAX_WATCH_SET_SIZE}: using the default, ${DEFAULT_WATCH_SET_SIZE}` };
}
export const DEFAULT_WATCH_MIN_DOLLAR_VOLUME = 100_000_000;
export const MIN_WATCH_MIN_DOLLAR_VOLUME = 20_000_000;
export const MAX_WATCH_MIN_DOLLAR_VOLUME = 1_000_000_000;
export function parseWatchMinDollarVolume(raw: string | undefined): { dollars: number; warning: string | null } {
  const value = raw?.trim() ?? "";
  if (value === "") return { dollars: DEFAULT_WATCH_MIN_DOLLAR_VOLUME, warning: null };
  const n = /^\d{1,10}$/.test(value) ? Number(value) : NaN;
  if (Number.isInteger(n) && n >= MIN_WATCH_MIN_DOLLAR_VOLUME && n <= MAX_WATCH_MIN_DOLLAR_VOLUME) return { dollars: n, warning: null };
  return { dollars: DEFAULT_WATCH_MIN_DOLLAR_VOLUME, warning: `Setting WATCH_MIN_DOLLAR_VOLUME is "${shownValue(value)}", not a whole number of dollars from ${MIN_WATCH_MIN_DOLLAR_VOLUME} to ${MAX_WATCH_MIN_DOLLAR_VOLUME}: using the default, ${DEFAULT_WATCH_MIN_DOLLAR_VOLUME}` };
}

export class ConfigError extends Error {}

type Env = Record<string, string | undefined>;

function need(env: Env, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new ConfigError(`Missing setting ${name}`);
  return value;
}

function needSnowflake(env: Env, name: string): string {
  const value = need(env, name);
  if (!/^\d{15,25}$/.test(value)) throw new ConfigError(`Setting ${name} is not a Discord id`);
  return value;
}

// Throws unless the address is exactly Alpaca's paper trading host over https.
export function assertPaperHost(address: string): void {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new ConfigError("Trading address is not a valid web address");
  }
  if (url.protocol !== "https:" || url.hostname !== PAPER_TRADING_HOST || url.port !== "") {
    throw new ConfigError("Refusing a trading address that is not Alpaca's paper host");
  }
}

// Alpaca paper key ids start with PK. Live key ids start with AK. Anything else is refused too.
export function assertPaperKeyId(keyId: string): void {
  if (!/^PK[A-Z0-9]{10,}$/.test(keyId)) {
    throw new ConfigError("Refusing an Alpaca key id that does not look like a paper key (paper keys start with PK)");
  }
}

export function loadSettings(env: Env = process.env, options: { requireDatabase?: boolean } = {}): Settings {
  const keyId = need(env, "ALPACA_PAPER_API_KEY_ID");
  assertPaperKeyId(keyId);
  assertPaperHost(PAPER_TRADING_BASE_URL);

  const feedRaw = (env.ALPACA_DATA_FEED?.trim() || "iex").toLowerCase();
  if (feedRaw !== "iex" && feedRaw !== "sip") {
    throw new ConfigError("Setting ALPACA_DATA_FEED must be iex or sip");
  }

  const webhook = need(env, "DISCORD_ALERTS_WEBHOOK_URL");
  if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//.test(webhook)) {
    throw new ConfigError("Setting DISCORD_ALERTS_WEBHOOK_URL is not a Discord webhook address");
  }
  const ping = need(env, "HEALTHCHECKS_PING_URL");
  if (!/^https:\/\/hc-ping\.com\//.test(ping)) {
    throw new ConfigError("Setting HEALTHCHECKS_PING_URL is not a Healthchecks ping address");
  }

  const supabaseDbUrl = env.SUPABASE_DB_URL?.trim() || undefined;
  if (options.requireDatabase && !supabaseDbUrl) throw new ConfigError("Missing setting SUPABASE_DB_URL");
  if (options.requireDatabase && supabaseDbUrl && !/^postgres(ql)?:\/\/[^:@/\s]+:[^@\s]+@[^/\s]+\/\S+$/.test(supabaseDbUrl)) {
    throw new ConfigError("Setting SUPABASE_DB_URL is not a Postgres connection address (use the Postgres connection string from the Connect page of the Supabase project, with the database password filled in)");
  }

  const closeout = parseCloseoutMinutes(env.CLOSEOUT_MINUTES_BEFORE_CLOSE);
  const firstEntry = parseFirstEntryMinutes(env.FIRST_ENTRY_MINUTES_AFTER_OPEN);
  const pauses = parseMiddayPauses(env.MIDDAY_PAUSE_1, env.MIDDAY_PAUSE_2);
  const listSize = parseLiveListSize(env.LIVE_LIST_SIZE);
  const openCap = parseMaxOpenPositions(env.MAX_OPEN_POSITIONS);
  const listCheck = parseListCheck(env.LIST_CHECK);
  const firstGap = parseFirstEntriesGap(env.FIRST_ENTRIES_GAP_SECONDS);
  const listTime = parseLiveListTime(env.LIVE_LIST_TIME);
  const trendPreset = parseTrendPreset(env.TREND_PRESET);
  const shadow = parseShadowWatch(env.SHADOW_WATCH);
  const watchSize = parseWatchSetSize(env.WATCH_SET_SIZE);
  const watchFloor = parseWatchMinDollarVolume(env.WATCH_MIN_DOLLAR_VOLUME);

  return {
    alpaca: {
      keyId,
      secretKey: need(env, "ALPACA_PAPER_API_SECRET_KEY"),
      tradingBaseUrl: PAPER_TRADING_BASE_URL,
      dataBaseUrl: DATA_BASE_URL,
      dataFeed: feedRaw,
    },
    discord: {
      botToken: need(env, "DISCORD_BOT_TOKEN"),
      guildId: needSnowflake(env, "DISCORD_GUILD_ID"),
      commandChannelId: needSnowflake(env, "DISCORD_COMMAND_CHANNEL_ID"),
      alertsWebhookUrl: webhook,
      ownerUserId: needSnowflake(env, "DISCORD_OWNER_USER_ID"),
    },
    healthchecksPingUrl: ping,
    supabaseDbUrl,
    closeoutMinutesBeforeClose: closeout.minutes,
    firstEntryMinutesAfterOpen: firstEntry.minutes,
    middayPause1Minutes: pauses.first,
    middayPause2Minutes: pauses.second,
    liveListSize: listSize.size,
    maxOpenPositions: openCap.cap,
    listCheck: listCheck.on,
    firstEntriesGapSeconds: firstGap.seconds,
    liveListTime: listTime.minutes,
    trendPreset: trendPreset.preset,
    shadowWatch: shadow.on,
    watchSetSize: watchSize.size,
    watchMinDollarVolume: watchFloor.dollars,
    warnings: [closeout.warning, firstEntry.warning, ...pauses.warnings, listSize.warning, openCap.warning, listCheck.warning, firstGap.warning, listTime.warning, trendPreset.warning, shadow.warning, watchSize.warning, watchFloor.warning].filter((w): w is string => w !== null),
  };
}

// Every value that must never appear in a log line, a Discord message or an error.
export function secretValues(settings: Settings, env: Env = process.env): string[] {
  const values = [
    settings.alpaca.keyId,
    settings.alpaca.secretKey,
    settings.discord.botToken,
    settings.discord.alertsWebhookUrl,
    settings.healthchecksPingUrl,
    settings.supabaseDbUrl,
    env.SUPABASE_SERVICE_ROLE_KEY,
    env.HEALTHCHECKS_API_KEY,
    env.SUPABASE_ACCESS_TOKEN,
  ];
  return values.filter((v): v is string => typeof v === "string" && v.length >= 8);
}
