/** Sign-in alerts to Discord. A failure here must never get in the way of signing in. */

const WEBHOOK = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;

/** Posts to the `#deadlines-and-health` webhook, if one is set. Never throws. */
export async function sendAlert(text: string): Promise<void> {
  const url = process.env.DISCORD_WEBHOOK_DEADLINES;
  if (!url || !WEBHOOK.test(url)) return;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // No mentions, whatever the text says.
      body: JSON.stringify({ content: text, allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.error(`Discord alert refused: ${response.status}`);
  } catch {
    // The error can quote the webhook address, so say nothing of it.
    console.error("Discord alert failed to send");
  }
}

function details(userAgent: string | null, now: Date): string {
  const time = now.toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).slice(0, 16);
  // The browser string is sent by the client: keep it short and free of markup.
  const browser = userAgent?.replace(/[^\w ./;,()-]/g, "").slice(0, 120).trim() || "unknown browser";
  // In a code span, so Discord shows no links or formatting from it.
  return `${time} WIB, \`${browser}\``;
}

export const signInMessage = (userAgent: string | null, now = new Date()) =>
  `🔐 Job Hub sign-in: ${details(userAgent, now)}`;

export const blockedMessage = (userAgent: string | null, now = new Date()) =>
  `⚠️ Job Hub sign-in blocked after 10 wrong passwords from one address: ${details(userAgent, now)}`;
