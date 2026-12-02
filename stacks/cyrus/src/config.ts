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
    warnings: [closeout.warning, firstEntry.warning].filter((w): w is string => w !== null),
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
