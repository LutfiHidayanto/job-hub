import { describe, expect, it } from "vitest";

import { CITIES, cityOf, cityPattern } from "./cities";

describe("cityOf", () => {
  it.each([
    ["Pasar Minggu, Jakarta Selatan, DKI Jakarta", "Jakarta"],
    ["South Jakarta City, Jakarta", "Jakarta"],
    ["Jakarta Metropolitan Area", "Jakarta"],
    ["Central Cikarang, West Java, Indonesia", "Bekasi"],
    ["Tangerang Selatan, Banten", "Tangerang"],
    ["Kabupaten Malang, Jawa Timur", "Malang"],
    ["Sleman, DI Yogyakarta", "Yogyakarta"],
    ["Coblong, Bandung, Jawa Barat", "Bandung"],
    ["Cikampek, Jawa Barat", "Karawang"],
    ["Denpasar Barat", "Bali"],
  ])("reads %s as %s", (location, city) => {
    expect(cityOf(location)).toBe(city);
  });

  it("knows no city for a province, a region or nothing", () => {
    for (const location of ["Jawa Tengah", "Anywhere in the World", "", null]) expect(cityOf(location)).toBeNull();
    // Only whole words: "Solok" is not Solo.
    expect(cityOf("Solok, Sumatera Barat")).toBeNull();
  });

  it("gives the database the same words to search for", () => {
    expect(cityPattern("Jakarta")).toBe("\\m(jakarta)\\M");
    expect(cityPattern("Yogyakarta")).toContain("sleman");
    expect(CITIES).toContain("Surabaya");
  });
});
