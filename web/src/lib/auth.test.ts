import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkExtensionToken, checkPassword, createSession, SESSION_SECONDS, verifySession } from "./auth";

const SECRET = "s".repeat(32);
const NOW = Date.UTC(2026, 11, 21);

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", "correct horse battery");
  vi.stubEnv("SESSION_SECRET", SECRET);
});
afterEach(() => vi.unstubAllEnvs());

describe("checkPassword", () => {
  it("accepts only the exact password", () => {
    expect(checkPassword("correct horse battery")).toBe(true);
    for (const wrong of ["", "correct", "correct horse battery ", "Correct horse"]) {
      expect(checkPassword(wrong)).toBe(false);
    }
  });

  it("refuses everything when not configured", () => {
    vi.stubEnv("APP_PASSWORD", "");
    expect(checkPassword("")).toBe(false);
  });

  it("refuses a password shorter than 16 characters, and logs why", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("APP_PASSWORD", "fifteen chars!!");
    expect(checkPassword("fifteen chars!!")).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("APP_PASSWORD"));
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining("fifteen"));
    log.mockRestore();
  });

  it("refuses the right password when the secret is too short", () => {
    vi.stubEnv("SESSION_SECRET", "short");
    expect(checkPassword("correct horse battery")).toBe(false);
  });
});

describe("checkExtensionToken", () => {
  const TOKEN = "e".repeat(32);
  beforeEach(() => vi.stubEnv("EXTENSION_TOKEN", TOKEN));

  it("accepts only the exact bearer token", () => {
    expect(checkExtensionToken(`Bearer ${TOKEN}`)).toBe(true);
    for (const wrong of [null, "", TOKEN, `bearer ${TOKEN}`, `Bearer ${TOKEN} `, `Bearer ${TOKEN}x`, "Bearer "]) {
      expect(checkExtensionToken(wrong), String(wrong)).toBe(false);
    }
  });

  it("refuses everything when the token is unset or under 32 characters, and logs why without the value", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("EXTENSION_TOKEN", "");
    expect(checkExtensionToken("Bearer ")).toBe(false);
    vi.stubEnv("EXTENSION_TOKEN", "e".repeat(31));
    expect(checkExtensionToken(`Bearer ${"e".repeat(31)}`)).toBe(false);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("EXTENSION_TOKEN"));
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining("eeee"));
    log.mockRestore();
  });

  it("logs a missing token once, not on every request", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("EXTENSION_TOKEN", "x".repeat(7));
    for (let i = 0; i < 5; i++) checkExtensionToken("Bearer nope");
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe("verifySession", () => {
  it("accepts a fresh session until it expires", () => {
    const token = createSession(NOW);
    expect(verifySession(token, NOW)).toBe(true);
    expect(verifySession(token, NOW + SESSION_SECONDS * 1000 + 1)).toBe(false);
  });

  it("refuses missing, malformed and tampered tokens", () => {
    const [expires, signature] = createSession(NOW).split(".");
    const bad = [
      undefined,
      "",
      "abc",
      `${expires}.`,
      `${Number(expires) + 1}.${signature}`,
      `${expires}.${signature}x`,
      `${expires}.${signature}.extra`,
    ];
    for (const token of bad) expect(verifySession(token, NOW)).toBe(false);
  });

  it("refuses sessions signed with another secret", () => {
    const token = createSession(NOW);
    vi.stubEnv("SESSION_SECRET", "t".repeat(32));
    expect(verifySession(token, NOW)).toBe(false);
  });

  it("signs out old sessions when the password changes", () => {
    const token = createSession(NOW);
    vi.stubEnv("APP_PASSWORD", "another long password");
    expect(verifySession(token, NOW)).toBe(false);
  });

  it("refuses everything when the secret is missing", () => {
    const token = createSession(NOW);
    vi.stubEnv("SESSION_SECRET", "");
    expect(verifySession(token, NOW)).toBe(false);
    expect(() => createSession(NOW)).toThrow();
  });
});
