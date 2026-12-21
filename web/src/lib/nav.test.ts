import { describe, expect, it } from "vitest";

import { isActive } from "./nav";

describe("isActive", () => {
  it("matches a page and the pages under it", () => {
    expect(isActive("/board", "/board")).toBe(true);
    expect(isActive("/board/12", "/board")).toBe(true);
    expect(isActive("/settings", "/settings")).toBe(true);
  });

  it("does not match a different page that merely starts with the same letters", () => {
    expect(isActive("/boardroom", "/board")).toBe(false);
    expect(isActive("/documents", "/board")).toBe(false);
  });

  it("keeps the Feed lit on its own pages and on a job's page", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/jobs/265", "/")).toBe(true);
    expect(isActive("/today", "/")).toBe(false);
    expect(isActive("/board", "/")).toBe(false);
  });
});
