/** Cover-letter template, the application email and the links that open a ready draft. */

export const TEMPLATE_MAX = 5000;
const MAX_URL = 1900; // browsers and mail apps cut links around 2000 characters

export function fillTemplate(
  template: string,
  job: { company: string; title: string; skills: string[] | null },
): string {
  const values: Record<string, string> = {
    company: job.company.trim() || "your company",
    title: job.title.trim() || "the position",
    skills: job.skills?.length ? job.skills.join(", ") : "the skills in your listing",
  };
  // A function replacement, so "$&" and friends in a company name stay as typed.
  return template.replace(/\{(company|title|skills)\}/g, (_, name: string) => values[name]);
}

export function parseTemplate(value: string): string | null {
  const text = value.trim();
  if (text.length > TEMPLATE_MAX) throw new Error("Template too long");
  return text || null;
}

// Plain characters only: the address goes into a mail link unencoded, so no ? & # / or % tricks.
const EMAIL = /^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const NOT_MAIL = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "css", "js"]);

/** One plain address, lower-cased; empty means none. It ends up in a mail link, so no lists or names. */
export function parseApplyEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (!email) return null;
  if (email.length > 254 || !EMAIL.test(email)) throw new Error("Invalid email");
  return email;
}

/** The first plausible email address in a listing's text, if it has one. Only a guess. */
export function findEmail(text: string | null): string | null {
  for (const match of text?.matchAll(/[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi) ?? []) {
    const email = match[0].toLowerCase();
    if (EMAIL.test(email) && !NOT_MAIL.has(email.split(".").pop()!)) return email;
  }
  return null;
}

/** Links that open a draft addressed to `to`, or null if `to` is not a plain address. The body is cut to fit. */
export function draftLinks({ to, subject, body }: { to: string; subject: string; body: string }) {
  if (!EMAIL.test(to)) return null;
  const su = encodeURIComponent(subject.replace(/\s+/g, " ").trim());
  const make = (text: string) => ({
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${su}&body=${encodeURIComponent(text)}`,
    // Mail apps want CRLF line breaks in a mailto body.
    mailto: `mailto:${to}?subject=${su}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`,
  });
  const fits = (links: { gmail: string; mailto: string }) => Math.max(links.gmail.length, links.mailto.length) <= MAX_URL;

  const full = make(body);
  if (fits(full)) return { ...full, truncated: false };
  // Cut on whole characters (an emoji is one, though two code units), then mark the cut.
  const chars = Array.from(body);
  const cut = (n: number) => chars.slice(0, n).join("").trimEnd() + "…";
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(make(cut(mid)))) low = mid;
    else high = mid - 1;
  }
  return { ...make(cut(low)), truncated: true };
}

export const QUESTION_MAX = 300;
export const ANSWER_MAX = 3000;

/** A saved answer from the Settings form: both parts are required. */
export function parseAnswer(data: FormData): { question: string; answer: string } {
  const text = (name: string, max: number) => {
    const value = data.get(name);
    const trimmed = typeof value === "string" ? value.trim() : "";
    // Refuse rather than save a silently cut answer.
    if (trimmed.length > max) throw new Error("Invalid answer");
    return trimmed;
  };
  const question = text("question", QUESTION_MAX);
  const answer = text("answer", ANSWER_MAX);
  if (!question || !answer) throw new Error("Invalid answer");
  return { question, answer };
}
