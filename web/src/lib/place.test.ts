import { describe, expect, it } from "vitest";

import { dedupeHash } from "./dedupe";
import { dedupePlace, placeKey } from "./place";

describe("dedupePlace", () => {
  it.each([
    ["Bandung, West Java, Indonesia (Hybrid)", "bandung"],
    ["Jakarta [On-site]", "jakarta"],
    ["Jakarta (Remote) ", "jakarta"],
    ["Jakarta", "jakarta"],
    ["Medan (Hybrid)", "medan"],
    ["Medan (Kota)", "medan kota"],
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

// The same table is in ingest/tests/test_normalize.py: both sides must hash a place alike.
describe("placeKey matches ingest", () => {
  it.each([
    ["Jakarta", "jakarta"],
    ["Jakarta Selatan, DKI Jakarta", "jakarta"],
    ["South Jakarta, Jakarta, Indonesia", "jakarta"],
    ["Bandung, Jawa Barat", "bandung"],
    ["Bandung, West Java, Indonesia", "bandung"],
    ["Kota Bandung", "bandung"],
    ["Sleman, Yogyakarta", "yogyakarta"],
    ["Surabaya, East Java", "surabaya"],
    ["Karawang, Jawa Barat", "karawang"],
    ["Kabupaten Karawang, West Java", "karawang"],
    ["Cirebon, Jawa Barat", "cirebon"],
    ["Kediri, East Java, Indonesia", "kediri"],
    ["Jawa Barat", "west java"],
    ["West Java, Indonesia", "west java"],
    ["Medan, Sumatera Utara", "medan sumatera utara"],
    ["Kemayoran (Jakarta Pusat)", "jakarta"],
    ["", ""],
  ])("%j is %j", (location, key) => {
    expect(placeKey(location)).toBe(key);
  });
});
