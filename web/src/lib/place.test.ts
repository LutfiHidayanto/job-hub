import { describe, expect, it } from "vitest";

import { dedupeHash } from "./dedupe";
import { dedupePlace } from "./place";

describe("dedupePlace", () => {
  it.each([
    ["Bandung, West Java, Indonesia (Hybrid)", "Bandung, West Java, Indonesia"],
    ["Jakarta [On-site]", "Jakarta"],
    ["Jakarta (Remote) ", "Jakarta"],
    ["Jakarta", "Jakarta"],
    ["Jakarta (Selatan)", "Jakarta (Selatan)"],
  ])("turns %j into %j", (location, place) => {
    expect(dedupePlace("id_private", location)).toBe(place);
  });

  it("uses 'remote' for the remote track and nothing for no location", () => {
    expect(dedupePlace("remote", "Anywhere")).toBe("remote");
    expect(dedupePlace("id_private", null)).toBe("");
  });

  it("gives a results-page card and the job's own page the same hash", () => {
    const card = dedupeHash("Delta", "Data Analyst", dedupePlace("id_private", "Bandung, West Java, Indonesia (Hybrid)"));
    const page = dedupeHash("Delta", "Data Analyst", dedupePlace("id_private", "Bandung, West Java, Indonesia"));
    expect(card).toBe(page);
  });
});
