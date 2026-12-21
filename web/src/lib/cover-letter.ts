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

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

/** One plain address, lower-cased; empty means none. It ends up in a mail link, so no lists or names. */
export function parseApplyEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  if (!email) return null;
  if (email.length > 254 || !EMAIL.test(email)) throw new Error("Invalid email");
  return email;
}

/** The first email address in a listing's text, if it has one. */
export function findEmail(text: string | null): string | null {
  const found = text?.match(/[^\s@<>,;()"']+@[^\s@<>,;()"']+\.[a-z]{2,}/i)?.[0];
  return found ? found.replace(/[.]+$/, "").toLowerCase() : null;
}

/** Links that open a draft addressed to `to`; the body is cut so the link still works. */
export function draftLinks({ to, subject, body }: { to: string; subject: string; body: string }) {
  const su = encodeURIComponent(subject.replace(/\s+/g, " ").trim());
  const make = (text: string) => ({
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${su}&body=${encodeURIComponent(text)}`,
    // Mail apps want CRLF line breaks in a mailto body.
    mailto: `mailto:${to}?subject=${su}&body=${encodeURIComponent(text.replace(/\n/g, "\r\n"))}`,
  });
  const fits = (links: { gmail: string; mailto: string }) => Math.max(links.gmail.length, links.mailto.length) <= MAX_URL;

  let text = body;
  let links = make(text);
  if (fits(links)) return { ...links, truncated: false };
  // Binary search for the longest body that still fits, then mark the cut.
  let low = 0;
  let high = body.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(make(body.slice(0, mid).trimEnd() + "…"))) low = mid;
    else high = mid - 1;
  }
  text = body.slice(0, low).trimEnd() + "…";
  links = make(text);
  return { ...links, truncated: true };
}

export const QUESTION_MAX = 300;
export const ANSWER_MAX = 3000;

/** A saved answer from the Settings form: both parts are required. */
export function parseAnswer(data: FormData): { question: string; answer: string } {
  const text = (name: string, max: number) => {
    const value = data.get(name);
    return typeof value === "string" ? value.trim().slice(0, max) : "";
  };
  const question = text("question", QUESTION_MAX);
  const answer = text("answer", ANSWER_MAX);
  if (!question || !answer) throw new Error("Invalid answer");
  return { question, answer };
}
