/** Reading job emails with word rules (English and Indonesian). The user confirms every suggestion. */

import { canonical } from "./dedupe";

export type Kind = "received" | "screening" | "assessment" | "interview" | "offer" | "rejected" | "unclear";

export type Email = { messageId: string; sender: string; subject: string; receivedAt: string; text: string };

export const MAX_EMAILS = 50;

const REJECTED =
  /\b(not (be )?(moving|move|proceed(ing)?) forward|not to (proceed|move forward)|(will not|won't|unable to) (be )?(proceed|progress)(ing)?|not (been )?(selected|shortlisted|successful)|other candidates|position has been filled|we regret|(belum|tidak) (dapat |bisa )?(lolos|melanjutkan|meneruskan|berhasil|sesuai)|belum dapat (kami )?(terima|lanjutkan))\b/i;

// In the order they win: a later stage mentions the earlier ones.
const STAGES: [Kind, RegExp][] = [
  ["offer", /\b(offer letter|job offer|offer of employment|pleased to offer|surat penawaran|penawaran kerja)\b/i],
  ["interview", /\b(interview|wawancara)\b/i],
  ["assessment", /\b(assessment|(coding|technical|online) (test|challenge)|take[- ]home|hackerrank|codility|psikotes|psikotest|tes (teknis|online))\b/i],
  ["screening", /\b(phone screen|screening|shortlisted|seleksi administrasi|lolos seleksi|recruiter call)\b/i],
  [
    "received",
    /\b(received your application|application (has been |was )?(received|sent)|thank(s| you) for (applying|your application)|lamaran(mu| anda| kamu)? (telah|sudah) (kami )?(terima|diterima|terkirim|dikirim)|terima kasih (telah|sudah) melamar)\b/i,
  ],
];

// "If you are shortlisted we will invite you to an interview" promises nothing yet.
const CONDITIONAL = /\b(if|should you|jika|apabila|bila)\b/i;

export function classify(subject: string, text: string): Kind {
  if (REJECTED.test(`${subject}\n${text}`)) return "rejected";
  const stated = (value: string) =>
    value.split(/[.!?\n]+/).filter((sentence) => !CONDITIONAL.test(sentence)).join(". ");
  // The subject says what the email is about; the body often mentions other steps.
  for (const part of [subject, text]) {
    const found = STAGES.find(([, pattern]) => pattern.test(stated(part)));
    if (found) return found[0];
  }
  return "unclear";
}

const COMPANY_WORDS = new Set(["pt", "cv", "tbk", "inc", "llc", "ltd", "limited", "gmbh", "corp", "co", "pte"]);

/** The one application the email is about, by company name, then title. Null when none or several. */
export function matchApplication(
  applications: { id: number; company: string; title: string }[],
  email: { sender: string; subject: string; text: string },
): number | null {
  const haystack = ` ${canonical(`${email.sender} ${email.subject} ${email.text}`)} `;
  const mentions = (name: string) => name.length >= 3 && haystack.includes(` ${name} `);
  let found = applications.filter((application) =>
    mentions(
      canonical(application.company)
        .split(" ")
        .filter((word) => !COMPANY_WORDS.has(word))
        .join(" "),
    ),
  );
  if (found.length > 1) found = found.filter((application) => mentions(canonical(application.title)));
  return found.length === 1 ? found[0].id : null;
}

/** The usable emails of a request; the others are left out. */
export function parseEmails(items: unknown[]): Email[] {
  return items.flatMap((item) => {
    const value = (item ?? {}) as Record<string, unknown>;
    const field = (name: string, max: number) =>
      typeof value[name] === "string" ? (value[name] as string).replaceAll("\0", "").trim().slice(0, max) : "";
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
