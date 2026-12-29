import { describe, expect, it } from "vitest";

import { CITIES, citiesOf, cityPattern } from "./cities";

describe("citiesOf", () => {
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
    expect(citiesOf(location)).toEqual([city]);
  });

  it("knows no city for a province, a region or nothing", () => {
    for (const location of ["Jawa Tengah", "Anywhere in the World", "", null]) expect(citiesOf(location)).toEqual([]);
    // Only whole words: "Solok" is not Solo.
    expect(citiesOf("Solok, Sumatera Barat")).toEqual([]);
  });

  it("counts a job in two cities for both", () => {
    expect(citiesOf("Jakarta, Bandung")).toEqual(["Jakarta", "Bandung"]);
  });

  it("gives the database the same words to search for", () => {
    expect(cityPattern("Jakarta")).toBe("\\m(jakarta)\\M");
    expect(cityPattern("Yogyakarta")).toContain("sleman");
    expect(CITIES).toContain("Surabaya");
  });
});
