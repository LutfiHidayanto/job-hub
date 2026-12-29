/**
 * The cities a listing's location names. Boards write districts, regencies and English names
 * ("South Jakarta"), so each city lists the words that mean it. Extend as new places turn up.
 */
const PLACES: Record<string, string[]> = {
  Jakarta: ["jakarta"],
  Bogor: ["bogor"],
  Depok: ["depok"],
  Tangerang: ["tangerang"],
  Bekasi: ["bekasi", "cikarang"],
  Karawang: ["karawang", "cikampek"],
  Bandung: ["bandung", "cimahi"],
  Cirebon: ["cirebon"],
  Serang: ["serang", "cilegon"],
  Semarang: ["semarang"],
  Surakarta: ["surakarta", "solo"],
  Yogyakarta: ["yogyakarta", "jogja", "sleman", "bantul"],
  Magelang: ["magelang"],
  Salatiga: ["salatiga"],
  Sukoharjo: ["sukoharjo"],
  Karanganyar: ["karanganyar"],
  Grobogan: ["grobogan"],
  Surabaya: ["surabaya"],
  Sidoarjo: ["sidoarjo"],
  Gresik: ["gresik"],
  Mojokerto: ["mojokerto"],
  Pasuruan: ["pasuruan"],
  Malang: ["malang"],
  Bali: ["bali", "denpasar", "badung"],
  Medan: ["medan"],
  Batam: ["batam"],
  Pekanbaru: ["pekanbaru"],
  Padang: ["padang"],
  Palembang: ["palembang"],
  Lampung: ["lampung"],
  Pontianak: ["pontianak"],
  Banjarmasin: ["banjarmasin"],
  Balikpapan: ["balikpapan"],
  Samarinda: ["samarinda"],
  Makassar: ["makassar"],
  Manado: ["manado"],
};

export const CITIES = Object.keys(PLACES).sort();

const MATCHERS = Object.entries(PLACES).map(
  ([city, words]) => [city, new RegExp(`\\b(${words.join("|")})\\b`, "i")] as const,
);

/** Every city the location names, as the Feed's city filter finds them. */
export function citiesOf(location: string | null): string[] {
  if (!location) return [];
  return MATCHERS.filter(([, pattern]) => pattern.test(location)).map(([city]) => city);
}

/** The same words as a Postgres regular expression (\m and \M are its word edges). */
export function cityPattern(city: string): string {
  return `\\m(${PLACES[city].join("|")})\\M`;
}
