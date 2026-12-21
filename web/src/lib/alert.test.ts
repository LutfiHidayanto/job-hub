import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { blockedMessage, sendAlert, signInMessage } from "./alert";

const fetch = vi.fn();
const hook = "https://discord.com/api/webhooks/123/abc";

beforeEach(() => {
  fetch.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("DISCORD_WEBHOOK_DEADLINES", hook);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendAlert", () => {
  it("posts the text without allowing mentions", async () => {
    await sendAlert("hello");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(hook);
    expect(JSON.parse(init.body)).toEqual({ content: "hello", allowed_mentions: { parse: [] } });
  });

  it.each([undefined, "", "https://example.com/api/webhooks/1/x", "http://discord.com/api/webhooks/1/x"])(
    "does nothing for webhook %j",
    async (value) => {
      vi.stubEnv("DISCORD_WEBHOOK_DEADLINES", value as string);
      await sendAlert("hello");
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("never throws and never logs the webhook address", async () => {
    fetch.mockRejectedValue(new Error(`boom ${hook}`));
    await expect(sendAlert("hello")).resolves.toBeUndefined();
    fetch.mockResolvedValue(new Response(null, { status: 429 }));
    await expect(sendAlert("hello")).resolves.toBeUndefined();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("abc");
  });
});

describe("messages", () => {
  // 18:30 UTC is 01:30 the next day in Jakarta.
  const now = new Date("2026-12-21T18:30:00Z");

  it("names the time in Jakarta and the browser, never an address", () => {
    const text = signInMessage("Mozilla/5.0 (Windows) Edg/140", now);
    expect(text).toContain("2026-12-22 01:30 WIB");
    expect(text).toContain("`Mozilla/5.0 (Windows) Edg/140`");
  });

  it("keeps a browser string from changing the message", () => {
    const text = signInMessage("`@everyone` " + "x".repeat(300), now);
    expect(text).not.toContain("`@everyone`");
    expect(text.length).toBeLessThan(300);
    expect(signInMessage(null, now)).toContain("unknown browser");
  });

  it("describes a block", () => {
    expect(blockedMessage("Edg", now)).toContain("blocked");
  });
});
