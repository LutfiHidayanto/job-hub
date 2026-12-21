import { describe, expect, it } from "vitest";

import { parseBaseUrl, parseSettings } from "./settings";

const TOKEN = "t".repeat(32);

describe("parseBaseUrl", () => {
  it("reduces an https address to its origin", () => {
    expect(parseBaseUrl(" https://job-hub.vercel.app/board?x=1 ")).toBe("https://job-hub.vercel.app");
  });

  it("allows http only for localhost", () => {
    expect(parseBaseUrl("http://localhost:3000/add")).toBe("http://localhost:3000");
    expect(() => parseBaseUrl("http://job-hub.vercel.app")).toThrow("https");
  });

  it.each(["", "nope", "javascript:alert(1)", "ftp://example.com"])("refuses %j", (input) => {
    expect(() => parseBaseUrl(input)).toThrow();
  });
});

describe("parseSettings", () => {
  it("trims the token and keeps the origin", () => {
    expect(parseSettings("https://a.example/x", ` ${TOKEN} `)).toEqual({ baseUrl: "https://a.example", token: TOKEN });
  });

  it("refuses a short token", () => {
    expect(() => parseSettings("https://a.example", "short")).toThrow("32");
  });
});
