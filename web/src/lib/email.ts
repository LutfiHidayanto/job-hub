/** Reading job emails with word rules (English and Indonesian). The user confirms every suggestion. */

import { canonical } from "./dedupe";

export type Kind = "received" | "screening" | "assessment" | "interview" | "offer" | "rejected" | "unclear";

export type Email = { messageId: string; sender: string; subject: string; receivedAt: string; text: string };

export const MAX_EMAILS = 50;

const REJECTED =
  /\b(not (be )?(moving|move|proceed(ing)?) forward|not to (proceed|move forward)|(will not|won't|unable to) (be )?(proceed|progress)(ing)?|not (been )?(selected|shortlisted|successful)|(proceed(ed|ing)?|mov(e|ed|ing) forward|continu(e|ed|ing)|go(ne|ing)?) with (an)?other candidates?|(chosen|selected) (an)?other candidates?|position has been filled|we regret|(belum|tidak) (dapat |bisa )?(lolos|melanjutkan|meneruskan|berhasil)|belum dapat (kami )?(terima|lanjutkan)|(kualifikasi|profil|lamaran)( \w+){0,3} (belum|tidak) sesuai)\b/i;

// In the order they win: a later stage mentions the earlier ones.
const STAGES: [Kind, RegExp][] = [
  ["offer", /\b(offer letter|job offer|offer of employment|pleased to offer|surat penawaran|penawaran kerja)\b/i],
  ["interview", /\b(interviews?|wawancara)\b/i],
  ["assessment", /\b(assessment|(coding|technical|online) (test|challenge)|take[- ]home|hackerrank|codility|psikotes|psikotest|tes (teknis|online))\b/i],
  ["screening", /\b(phone screen|screening|shortlisted|seleksi administrasi|lolos seleksi|recruiter call)\b/i],
  [
    "received",
    /\b(received your application|application (has been |was )?(received|sent|submitted)|thank(s| you) for (applying|your application)|lamaran(mu| anda| kamu)? (telah|sudah) (kami )?(terima|diterima|terkirim|dikirim)|terima kasih (telah|sudah) melamar)\b/i,
  ],
];

// "If you are shortlisted we will invite you to an interview" promises nothing yet.
const CONDITIONAL = /\b(if|should you|jika|apabila|bila)\b/i;
// Polite ways of asking that come with a real invitation.
const POLITE =
  /\b(let (us|me) know if|even if|if (you can|you are available|that works|this works|possible)|(jika|apabila|bila) (berkenan|bersedia|bisa|memungkinkan))\b/gi;

/** The sentences that state something, with hard-wrapped lines joined back together. */
function stated(value: string): string {
  return value
    .replaceAll("’", "'")
    .split(/\n\s*\n|[.!?;]+(?=\s|$)/)
    .map((sentence) => sentence.replace(/\s+/g, " "))
    .filter((sentence) => !CONDITIONAL.test(sentence.replace(POLITE, "")))
    .join(". ");
}

export function classify(subject: string, text: string): Kind {
  const said = `${stated(subject)}. ${stated(text)}`;
  if (REJECTED.test(said)) return "rejected";
  return STAGES.find(([, pattern]) => pattern.test(said))?.[0] ?? "unclear";
}

const COMPANY_WORDS = new Set(["pt", "cv", "tbk", "inc", "llc", "ltd", "limited", "gmbh", "corp", "co", "pte"]);

const companyName = (company: string) =>
  canonical(company)
    .split(" ")
    .filter((word) => !COMPANY_WORDS.has(word))
    .join(" ");

/**
 * The one application the email is about. The company is looked for in the sender and subject; a
 * body mentions other names ("Google Meet"), so there the title must appear too. Null when none or several.
 */
export function matchApplication(
  applications: { id: number; company: string; title: string }[],
  email: { sender: string; subject: string; text: string },
): number | null {
  const words = (value: string) => ` ${canonical(value)} `;
  const head = words(`${email.sender} ${email.subject}`);
  const all = words(`${email.sender} ${email.subject} ${email.text}`);
  const mentions = (haystack: string, name: string, min: number) =>
    name.length >= min && haystack.includes(` ${name} `);
  const titled = (application: { title: string }) => mentions(all, canonical(application.title), 2);

  let found = applications.filter((application) => mentions(head, companyName(application.company), 2));
  if (found.length === 0) {
    found = applications.filter(
      (application) => mentions(all, companyName(application.company), 3) && titled(application),
    );
  } else if (found.length > 1) {
    found = found.filter(titled);
  }
  return found.length === 1 ? found[0].id : null;
}

/** The usable emails of a request; the others are left out. */
export function parseEmails(items: unknown[]): Email[] {
  return items.flatMap((item) => {
    const value = (item ?? {}) as Record<string, unknown>;
    // Cut on whole characters, and drop NULs and half characters: the database refuses them.
    const field = (name: string, max: number) =>
      typeof value[name] === "string"
        ? Array.from((value[name] as string).replace(/[\0\p{Surrogate}]/gu, "").trim()).slice(0, max).join("")
        : "";
    const messageId = field("messageId", 200);
    const date = new Date(field("date", 40));
    if (!messageId || Number.isNaN(date.getTime())) return [];
    return [
      {
        messageId,
        sender: field("from", 200),
        subject: field("subject", 300),
        receivedAt: date.toISOString(),
        text: field("text", 5000),
      },
    ];
  });
}
