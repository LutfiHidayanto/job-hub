import { describe, expect, it } from "vitest";

import { clientKey, isAllowed } from "./login-limit";

describe("isAllowed", () => {
  it.each([
    [1, 1, true],
    [10, 10, true],
    [11, 11, false],
    [1, 100, true],
    [1, 101, false],
  ])("own %i, total %i -> %s", (own, total, allowed) => {
    expect(isAllowed(own, total)).toBe(allowed);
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

  it("treats one IPv6 network as one address", () => {
    expect(key({ "x-real-ip": "2001:db8:1:2:aaaa::1" })).toBe(key({ "x-real-ip": "2001:db8:1:2:bbbb::2" }));
  });
});
