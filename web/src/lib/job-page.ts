/** Reads job details from a listing page: JSON-LD JobPosting first, then og tags. */

import { MIN_DATE } from "./form";

export type JobDraft = {
  title: string;
  company: string;
  location: string;
  remote: boolean;
  salaryRaw: string;
  postedAt: string;
  deadline: string;
  description: string;
};

type Json = Record<string, unknown>;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();
// Some sites escape their text twice.
const text = (value: unknown) => (typeof value === "string" ? clean(decode(decode(value))) : "");
const object = (value: unknown): Json => (value && typeof value === "object" ? (value as Json) : {});
const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

function findPosting(value: unknown): Json | undefined {
  if (Array.isArray(value)) return value.map(findPosting).find(Boolean);
  const node = object(value);
  if ([node["@type"]].flat().includes("JobPosting")) return node;
  return node["@graph"] ? findPosting(node["@graph"]) : undefined;
}

function postingFrom(html: string): Json {
  const scripts = html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, body] of scripts) {
    try {
      const posting = findPosting(JSON.parse(body));
      if (posting) return posting;
    } catch {
      // Broken JSON-LD is common: try the next block.
    }
  }
  return {};
}

function metaTags(html: string): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attributes: Record<string, string> = {};
    for (const [, name, double, single] of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attributes[name.toLowerCase()] = double ?? single;
    }
    const key = attributes.property ?? attributes.name;
    if (key) tags[key.toLowerCase()] = attributes.content ?? "";
  }
  return tags;
}

/** YYYY-MM-DD in Jakarta, or "" when the value isn't a usable date. */
function date(value: unknown): string {
  if (typeof value !== "string") return "";
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return "";
  // Without a zone the written day is the day meant: don't shift it from the server's zone.
  const day = /^\d{4}-\d{2}-\d{2}(?!.*(?:Z|[+-]\d{2}:?\d{2})$)/.test(value)
    ? value.slice(0, 10)
    : time.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return day >= MIN_DATE ? day : "";
}

function location(value: unknown): string {
  const raw = object(first(value)).address;
  if (typeof raw === "string") return text(raw);
  const address = object(raw);
  const country = address.addressCountry;
  const parts = [address.addressLocality, address.addressRegion, object(country).name ?? country];
  return parts.map(text).filter(Boolean).join(", ");
}

/** Remote jobs often list the countries applicants may live in instead of an office. */
function eligible(value: unknown): string {
  const names = [value].flat().map((place) => text(object(place).name)).filter(Boolean);
  if (!names.length) return "";
  const more = names.length > 5 ? ` +${names.length - 5} more` : "";
  return `Eligible: ${names.slice(0, 5).join(", ")}${more}`;
}

function salary(value: unknown): string {
  if (typeof value === "number" || typeof value === "string") return text(String(value));
  const base = object(value);
  const amount = object(base.value);
  const figures = [amount.minValue, amount.maxValue].filter((n) => n !== undefined);
  const range = (figures.length ? figures : [amount.value ?? base.value])
    .filter((n) => typeof n === "number" || typeof n === "string")
    .join(" - ");
  if (!range) return "";
  const period = text(amount.unitText);
  return clean(`${text(base.currency)} ${range}${period ? ` / ${period}` : ""}`);
}

// Descriptions are HTML, often with the tags themselves escaped.
function plain(value: unknown): string {
  const html = decode(String(value ?? ""));
  return clean(decode(html.replace(/<\/?(p|br|li|ul|ol|div|h\d)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, "")));
}

/** The whole listing text, or "" when the page only offers a summary. */
export function fullDescription(html: string): string {
  return plain(postingFrom(html).description);
}

export function parseJobPage(html: string): JobDraft {
  const posting = postingFrom(html);
  const meta = metaTags(html);
  const organization = first(posting.hiringOrganization);

  return {
    title:
      text(posting.title) || text(meta["og:title"]) || text(/<title[^>]*>([^<]*)</i.exec(html)?.[1]),
    company: text(object(organization).name ?? organization),
    location: location(posting.jobLocation) || eligible(posting.applicantLocationRequirements),
    remote: [posting.jobLocationType].flat().includes("TELECOMMUTE"),
    salaryRaw: salary(posting.baseSalary),
    postedAt: date(posting.datePosted),
    deadline: date(posting.validThrough),
    description: plain(posting.description ?? meta["og:description"]).slice(0, 500),
  };
}
