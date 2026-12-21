/** The Master IT Profile: personal details the autofill uses. It lives only in this browser (chrome.storage.local). */

export type Education = { school: string; degree: string; field: string; gpa: string; start: string; end: string };
export type Experience = { company: string; role: string; start: string; end: string; summary: string };

export type Profile = {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  github: string;
  linkedin: string;
  portfolio: string;
  summary: string;
  stack: string[];
  education: Education[];
  experience: Experience[];
};

export const EMPTY_PROFILE: Profile = {
  fullName: "",
  email: "",
  phone: "",
  city: "",
  github: "",
  linkedin: "",
  portfolio: "",
  summary: "",
  stack: [],
  education: [],
  experience: [],
};

const MAX_TEXT = 200;
const MAX_SUMMARY = 1000;
const MAX_ROWS = 20;
const MAX_STACK = 50;

const text = (value: unknown, max = MAX_TEXT): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

function link(value: unknown, name: string): string {
  const address = text(value);
  if (!address) return "";
  const url = URL.parse(address);
  if (!url || !["http:", "https:"].includes(url.protocol)) throw new Error(`${name} must be a web address`);
  return url.href;
}

function rows<T>(value: unknown, read: (row: Record<string, unknown>) => T): T[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => !!row && typeof row === "object" && !Array.isArray(row))
    .slice(0, MAX_ROWS)
    .map(read);
}

/** A profile from anything (an import, stored data): known fields only, trimmed and cut to length. Throws on bad links. */
export function parseProfile(input: unknown): Profile {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Not a profile");
  const p = input as Record<string, unknown>;
  const email = text(p.email);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("The email address looks wrong");
  return {
    fullName: text(p.fullName),
    email,
    phone: text(p.phone, 30),
    city: text(p.city),
    github: link(p.github, "GitHub"),
    linkedin: link(p.linkedin, "LinkedIn"),
    portfolio: link(p.portfolio, "Portfolio"),
    summary: text(p.summary, MAX_SUMMARY),
    stack: (Array.isArray(p.stack) ? p.stack : []).map((item) => text(item, 50)).filter(Boolean).slice(0, MAX_STACK),
    education: rows(p.education, (r) => ({
      school: text(r.school),
      degree: text(r.degree),
      field: text(r.field),
      gpa: text(r.gpa, 10),
      start: text(r.start, 10),
      end: text(r.end, 10),
    })).filter((row) => row.school),
    experience: rows(p.experience, (r) => ({
      company: text(r.company),
      role: text(r.role),
      start: text(r.start, 10),
      end: text(r.end, 10),
      summary: text(r.summary, MAX_SUMMARY),
    })).filter((row) => row.company),
  };
}

export const exportProfile = (profile: Profile): string => JSON.stringify(profile, null, 2);

export function importProfile(json: string): Profile {
  try {
    return parseProfile(JSON.parse(json));
  } catch (error) {
    throw error instanceof SyntaxError ? new Error("That file isn't valid JSON") : error;
  }
}

// One line per entry for the options page, fields split by " | ".
const split = (line: string, count: number) => {
  const parts = line.split("|").map((part) => part.trim());
  return Array.from({ length: count }, (_, i) => parts[i] ?? "");
};
const lines = (value: string) => value.split("\n").map((line) => line.trim()).filter(Boolean);

export const educationToLines = (rows: Education[]) =>
  rows.map((r) => [r.school, r.degree, r.field, r.gpa, r.start, r.end].join(" | ")).join("\n");
export const educationFromLines = (value: string): Education[] =>
  lines(value).map((line) => {
    const [school, degree, field, gpa, start, end] = split(line, 6);
    return { school, degree, field, gpa, start, end };
  });

export const experienceToLines = (rows: Experience[]) =>
  rows.map((r) => [r.company, r.role, r.start, r.end, r.summary.replace(/\s*\n\s*/g, " ")].join(" | ")).join("\n");
export const experienceFromLines = (value: string): Experience[] =>
  lines(value).map((line) => {
    // The summary is last, so a bar inside it stays part of it.
    const [company = "", role = "", start = "", end = "", ...rest] = line.split("|").map((part) => part.trim());
    return { company, role, start, end, summary: rest.join(" | ") };
  });

export const stackToText = (stack: string[]) => stack.join(", ");
export const stackFromText = (value: string): string[] => value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean);

export async function loadProfile(): Promise<Profile> {
  const { profile } = await chrome.storage.local.get("profile");
  try {
    return parseProfile(profile);
  } catch {
    return EMPTY_PROFILE;
  }
}

export async function saveProfile(profile: Profile): Promise<void> {
  await chrome.storage.local.set({ profile });
}
