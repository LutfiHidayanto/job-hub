import { createHash } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clientKey, recordAttempt } from "./login-limit";

let own = 0;
const remove = vi.fn(() => ({ where: async () => {} }));
vi.mock("@/db", () => ({
  getDb: () => ({
    batch: async () => [undefined, [{ id: 1 }]],
    delete: remove,
    insert: () => ({ values: () => ({ returning: () => {} }) }),
    select: () => ({ from: () => ({ where: async () => [{ own }] }) }),
  }),
}));

beforeEach(() => {
  remove.mockClear();
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

describe("recordAttempt", () => {
  it("allows the tenth attempt from an address and keeps it", async () => {
    own = 10;
    expect(await recordAttempt("a")).toBe(true);
    // Only the clean-up of old rows.
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("refuses the eleventh and doesn't keep it", async () => {
    own = 11;
    expect(await recordAttempt("a")).toBe(false);
    expect(remove).toHaveBeenCalledTimes(2);
  });
});

describe("clientKey", () => {
  const key = (headers: Record<string, string>) => clientKey(new Headers(headers));

  it("tells addresses apart without storing them", () => {
    const one = key({ "x-forwarded-for": "203.0.113.7" });
    expect(one).not.toContain("203.0.113.7");
    expect(key({ "x-forwarded-for": "203.0.113.8" })).not.toBe(one);
    expect(key({ "x-real-ip": "203.0.113.7" })).toBe(one);
  });

  it("can't be matched by hashing every address without the secret", () => {
    const plain = createHash("sha256").update("203.0.113.7").digest("hex");
    expect(key({ "x-real-ip": "203.0.113.7" })).not.toBe(plain);
  });

  it("treats one IPv6 network as one address", () => {
    expect(key({ "x-real-ip": "2001:db8:1:2:aaaa::1" })).toBe(key({ "x-real-ip": "2001:db8:1:2:bbbb::2" }));
  });

  it("reads an IPv4 address written as IPv6", () => {
    expect(key({ "x-real-ip": "::ffff:203.0.113.7" })).toBe(key({ "x-real-ip": "203.0.113.7" }));
  });

  it("falls back when a header is empty", () => {
    expect(key({ "x-real-ip": "", "x-forwarded-for": "203.0.113.7" })).toBe(key({ "x-real-ip": "203.0.113.7" }));
  });
});
