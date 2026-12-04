// Posts one plain line to stack C's Discord commands channel as the bot, with no mentions. Never prints a key or token.
// Usage: node post-commands.mjs "<text under 1900 characters>"
import path from "node:path";
const repo = "/Users/mtbanta/Projects/sib-tech/stacks/cyrus";
process.loadEnvFile(path.join(repo, ".env.local"));
const text = process.argv[2] ?? "";
if (!text || text.length > 1900 || /[–—]/.test(text)) { console.log("refused: empty, too long, or has a dash"); process.exit(2); }
const id = process.env.DISCORD_COMMAND_CHANNEL_ID;
if (!/^\d{15,22}$/.test(id ?? "")) { console.log("refused: no channel id"); process.exit(2); }
const res = await fetch(`https://discord.com/api/v10/channels/${id}/messages`, {
  method: "POST",
  headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }),
  signal: AbortSignal.timeout(15000),
});
console.log("posted:", res.status);
