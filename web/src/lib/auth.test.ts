import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkPassword, createSession, SESSION_SECONDS, verifySession } from "./auth";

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
