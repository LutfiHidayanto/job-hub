import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vitest";

import { parseEmails } from "./email";

const source = readFileSync(resolve(__dirname, "../../../gmail/Code.gs"), "utf8");
const encode = (text: string) => Buffer.from(text).toString("base64url");

type Part = { mimeType: string; body?: { data?: unknown }; parts?: Part[] };

/** Runs the script's checkMail() against a fake mailbox of `count` messages. */
function run({ count = 1, payload, status = 200, properties = {} }: { count?: number; payload?: Part; status?: number; properties?: object } = {}) {
  const posts: { url: string; headers: Record<string, string>; emails: Record<string, string>[] }[] = [];
  const stored: Record<string, string> = { SITE_URL: "https://hub.example/", EMAIL_TOKEN: "e".repeat(32), ...properties };
  const ids = Array.from({ length: count }, (_, i) => ({ id: `m${i}` }));
  const context = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => stored[name] ?? null }) },
    Gmail: {
      Users: {
        Messages: {
          list: (_me: string, { pageToken }: { pageToken?: string }) => {
            const from = Number(pageToken ?? 0);
            return { messages: ids.slice(from, from + 100), nextPageToken: from + 100 < count ? String(from + 100) : undefined };
          },
          get: (_me: string, id: string) => ({
            id,
            internalDate: "1798560000000",
            payload: {
              headers: [{ name: "From", value: "HR <hr@acme.example>" }, { name: "Subject", value: "Interview" }],
              ...(payload ?? { mimeType: "text/plain", body: { data: encode("Halo, see you") } }),
            },
          }),
        },
      },
    },
    Utilities: {
      base64DecodeWebSafe: (data: string) => [...Buffer.from(data, "base64url")],
      newBlob: (bytes: number[]) => ({ getDataAsString: () => Buffer.from(bytes).toString("utf8") }),
    },
    UrlFetchApp: {
      fetch: (url: string, options: { headers: Record<string, string>; payload: string }) => {
        posts.push({ url, headers: options.headers, emails: JSON.parse(options.payload).emails });
        return { getResponseCode: () => status, getContentText: () => '{"added":1,"skipped":0}' };
      },
    },
    console: { log: () => {} },
  };
  runInNewContext(`${source}\ncheckMail();`, context);
  return posts;
}

describe("the Gmail script", () => {
  it("posts what the endpoint reads, with its own token", () => {
    const [post] = run();
    expect(post.url).toBe("https://hub.example/api/email");
    expect(post.headers.authorization).toBe(`Bearer ${"e".repeat(32)}`);
    expect(parseEmails(post.emails)).toEqual([
      { messageId: "m0", sender: "HR <hr@acme.example>", subject: "Interview", receivedAt: "2026-12-29T16:00:00.000Z", text: "Halo, see you" },
    ]);
  });

  it("sends at most 50 at a time, across pages", () => {
    expect(run({ count: 120 }).map((post) => post.emails.length)).toEqual([50, 50, 20]);
  });

  it("prefers the plain text part, and strips HTML when there is none", () => {
    const html = { mimeType: "text/html", body: { data: encode("<style>p{}</style><p>Hello&nbsp;there</p><p>Bye</p>") } };
    const plain = { mimeType: "text/plain", body: { data: [...Buffer.from("Plain words")] } };
    const nested = { mimeType: "multipart/mixed", parts: [{ mimeType: "multipart/alternative", parts: [html, plain] }] };
    expect(run({ payload: nested })[0].emails[0].text).toBe("Plain words");
    expect(run({ payload: html })[0].emails[0].text.replace(/\s+/g, " ").trim()).toBe("Hello there Bye");
  });

  it("cuts long text", () => {
    const long = { mimeType: "text/plain", body: { data: encode("x".repeat(9000)) } };
    expect(run({ payload: long })[0].emails[0].text).toHaveLength(5000);
  });

  it("posts nothing when there is no mail", () => {
    expect(run({ count: 0 })).toEqual([]);
  });

  it("fails loudly on a refusal or a missing setting, so Google reports it", () => {
    expect(() => run({ status: 401 })).toThrow("401");
    expect(() => run({ properties: { EMAIL_TOKEN: "" } })).toThrow("EMAIL_TOKEN");
    expect(() => run({ properties: { SITE_URL: "http://hub.example" } })).toThrow("SITE_URL");
  });
});
