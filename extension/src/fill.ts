/**
 * Fills an application form from the profile. It only sets field values and marks them:
 * it never submits, clicks, uploads or presses a key, and never overwrites something already typed.
 */

import type { Profile } from "./profile";

type Kind =
  | "firstName" | "lastName" | "fullName" | "email" | "phone" | "city" | "github" | "linkedin" | "portfolio"
  | "summary" | "stack" | "school" | "degree" | "field" | "gpa" | "company" | "role";

// The standard `autocomplete` words first: they are what the site says the field is.
const AUTOCOMPLETE: Record<string, Kind> = {
  "given-name": "firstName",
  "family-name": "lastName",
  name: "fullName",
  email: "email",
  tel: "phone",
  "address-level2": "city",
  "organization-title": "role",
  organization: "company",
};

// Then the field's name, id, placeholder and label. The first match wins, so the specific kinds come first.
const PATTERNS: [Kind, RegExp][] = [
  ["firstName", /first[\s_-]*name|given[\s_-]*name|nama[\s_-]*depan/],
  ["lastName", /last[\s_-]*name|family[\s_-]*name|surname|nama[\s_-]*belakang/],
  ["email", /email|(?<![a-z])e[\s_-]mail|surel/],
  ["phone", /phone|mobile(?![\s_-]*(?:dev|app|eng|platform))|\btel\b|telepon|no[\s_.-]*hp|whatsapp|handphone/],
  ["github", /github/],
  ["linkedin", /linkedin/],
  ["portfolio", /portfolio|portofolio|website|personal[\s_-]*site|\bweb(site)?\b/],
  ["gpa", /\bgpa\b|\bipk\b|grade[\s_-]*point/],
  ["school", /school|university|universitas|college|institution|kampus|sekolah/],
  ["degree", /degree|jenjang|education[\s_-]*level|tingkat[\s_-]*pendidikan/],
  ["field", /major|field[\s_-]*of[\s_-]*study|jurusan|program[\s_-]*studi/],
  ["company", /current[\s_-]*(company|employer)|employer|perusahaan|company/],
  ["role", /current[\s_-]*(title|role|position)|job[\s_-]*title|jabatan[\s_-]*(saat|terakhir)/],
  ["city", /\bcity\b|kota|domicile|domisili|(current|home)[\s_-]*location|lokasi[\s_-]*(saat|tinggal)/],
  ["stack", /skills?|tech[\s_-]*stack|keahlian|technolog/],
  ["summary", /summary|about[\s_-]*(you|me)|cover[\s_-]*letter|motivation|introduce|tentang|ringkasan|profile/],
  ["fullName", /full[\s_-]*name|your[\s_-]*name|nama[\s_-]*lengkap|\bname\b|\bnama\b/],
];

// Fields about somebody else, or about the job itself, never get the user's own details.
const NOT_ABOUT_ME = /reference|referee|emergency|darurat|spouse|parent|guardian|wali|supervisor|applied[\s_-]*for|dilamar|referral|referensi|mother|father|maiden|(?<![a-z])(?:ibu|ayah)(?![a-z])|project[\s_-]*name/;
// "Full name (including middle name)" is still your whole name.
const MIDDLE_ONLY = /^(?!.*(?:full|first|last|legal|lengkap)).*middle[\s_-]*name/s;

// Questions that only mention one of the words above ("Why our company?", "How did you hear about us? LinkedIn…").
const QUESTION = /\bwhy\b|\bhow (?:did|do|many)\b|\bhear about\b|\byears? of\b|\bmengapa\b|\bkenapa\b/;

const SKIPPED_TYPES = ["hidden", "password", "file", "checkbox", "radio", "submit", "button", "reset", "image", "date", "number", "range", "color"];

function valueFor(kind: Kind, profile: Profile): string {
  const [first = "", ...rest] = profile.fullName.split(/\s+/);
  const school = profile.education[0];
  const job = profile.experience[0];
  switch (kind) {
    case "firstName": return first;
    case "lastName": return rest.join(" ");
    case "fullName": return profile.fullName;
    case "email": return profile.email;
    case "phone": return profile.phone;
    case "city": return profile.city;
    case "github": return profile.github;
    case "linkedin": return profile.linkedin;
    case "portfolio": return profile.portfolio;
    case "summary": return profile.summary;
    case "stack": return profile.stack.join(", ");
    case "school": return school?.school ?? "";
    case "degree": return school?.degree ?? "";
    case "field": return school?.field ?? "";
    case "gpa": return school?.gpa ?? "";
    case "company": return job?.company ?? "";
    case "role": return job?.role ?? "";
  }
}

function labelText(el: Element, doc: Document): string {
  const parts: string[] = [el.getAttribute("aria-label") ?? ""];
  const id = el.getAttribute("id");
  if (id) {
    for (const label of doc.querySelectorAll("label")) {
      if (label.getAttribute("for") === id) parts.push(label.textContent ?? "");
    }
  }
  parts.push(el.closest("label")?.textContent ?? "");
  for (const ref of (el.getAttribute("aria-labelledby") ?? "").split(/\s+/)) {
    if (ref) parts.push(doc.getElementById(ref)?.textContent ?? "");
  }
  return parts.join(" ");
}

function kindOf(el: Element, doc: Document): Kind | null {
  const haystack = [el.getAttribute("name"), el.getAttribute("id"), el.getAttribute("placeholder"), labelText(el, doc)]
    .join(" ")
    .toLowerCase();
  if (NOT_ABOUT_ME.test(haystack) || MIDDLE_ONLY.test(haystack) || QUESTION.test(haystack)) return null;
  for (const token of (el.getAttribute("autocomplete") ?? "").toLowerCase().split(/\s+/)) {
    if (AUTOCOMPLETE[token]) return AUTOCOMPLETE[token];
  }
  const type = (el.getAttribute("type") ?? "").toLowerCase();
  if (type === "email") return "email";
  if (type === "tel") return "phone";
  return PATTERNS.find(([, pattern]) => pattern.test(haystack))?.[0] ?? null;
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string, doc: Document) {
  // The native setter, so frameworks that track the value (React) notice the change.
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
  const EventType = doc.defaultView?.Event ?? Event;
  for (const name of ["input", "change"]) el.dispatchEvent(new EventType(name, { bubbles: true }));
}

export type FillResult = { filled: number; checked: number };

export function fillForm(doc: Document, profile: Profile): FillResult {
  let filled = 0;
  let checked = 0;
  for (const el of doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")) {
    const type = (el.getAttribute("type") ?? "text").toLowerCase();
    if (SKIPPED_TYPES.includes(type) || el.disabled || el.readOnly) continue;
    checked++;
    if (el.value.trim()) continue; // never overwrite what is already there
    const kind = kindOf(el, doc);
    // A short text box gets a short answer: the summary only goes into a textarea.
    if (!kind || (kind === "summary" && el.tagName !== "TEXTAREA")) continue;
    const value = valueFor(kind, profile);
    if (!value) continue;
    setValue(el, value, doc);
    el.style.outline = "2px solid #2e7d32";
    if (!el.getAttribute("title")) el.setAttribute("title", "Filled by Job Hub: check this");
    filled++;
  }
  return { filled, checked };
}
