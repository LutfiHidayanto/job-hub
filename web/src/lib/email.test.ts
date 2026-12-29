import { describe, expect, it } from "vitest";

import { classify, matchApplication, parseEmails } from "./email";

const mail = (subject: string, text = "") => classify(subject, text);

describe("classify", () => {
  it.each([
    ["received", "Thank you for applying to Acme", ""],
    ["received", "Lamaran kamu sudah terkirim", ""],
    ["screening", "Your application: phone screen", ""],
    ["screening", "Selamat, kamu lolos seleksi administrasi", ""],
    ["assessment", "Coding test for Backend Developer", ""],
    ["assessment", "Undangan psikotes", ""],
    ["interview", "Interview invitation", ""],
    ["interview", "Undangan Wawancara", ""],
    ["offer", "Your offer letter", ""],
    ["offer", "Kabar baik", "Kami lampirkan surat penawaran kerja."],
    ["rejected", "Your application to Acme", "Unfortunately we will not be moving forward."],
    ["rejected", "Hasil seleksi", "Mohon maaf, kamu belum lolos ke tahap wawancara."],
    ["rejected", "Thank you for applying", "We decided to proceed with other candidates."],
    ["unclear", "Weekly newsletter", "We offer great deals."],
  ])("reads %s: %s", (kind, subject, text) => {
    expect(mail(subject, text)).toBe(kind);
  });

  it("is not fooled by what might happen later", () => {
    const text = "We have received your application. If you are shortlisted, we will invite you to an interview.";
    expect(mail("Your application", text)).toBe("received");
    expect(mail("Lamaran", "Lamaran kamu sudah kami terima. Jika lolos, kamu akan diundang wawancara.")).toBe("received");
  });
});

describe("matchApplication", () => {
  const apps = [
    { id: 1, company: "PT Maju Jaya Tbk", title: "Backend Developer" },
    { id: 2, company: "Acme, Inc.", title: "Frontend Developer" },
    { id: 3, company: "Acme, Inc.", title: "Data Engineer" },
  ];
  const email = (subject: string, sender = "HR <hr@mail.example>") => ({ sender, subject, text: "" });

  it("finds the one application at the company named", () => {
    expect(matchApplication(apps, email("Interview at Maju Jaya"))).toBe(1);
    expect(matchApplication(apps, email("Interview", "Maju Jaya Careers <x@y.example>"))).toBe(1);
  });

  it("uses the title when a company has several", () => {
    expect(matchApplication(apps, email("Acme: your Data Engineer application"))).toBe(3);
    expect(matchApplication(apps, email("Your application at Acme"))).toBeNull();
  });

  it("matches nothing on a title alone or part of a word", () => {
    expect(matchApplication(apps, email("Backend Developer interview"))).toBeNull();
    expect(matchApplication(apps, email("Acmeville newsletter"))).toBeNull();
  });
});

describe("parseEmails", () => {
  const email = { messageId: "a1", from: "HR <hr@x.example>", subject: "Interview", date: "2026-12-29T10:00:00Z", text: "Hi" };

  it("keeps valid emails and counts the others out", () => {
    const parsed = parseEmails([email, { ...email, messageId: "" }, { ...email, date: "nope" }, null]);
    expect(parsed).toEqual([
      { messageId: "a1", sender: email.from, subject: "Interview", receivedAt: "2026-12-29T10:00:00.000Z", text: "Hi" },
    ]);
  });

  it("cuts long fields", () => {
    const [parsed] = parseEmails([{ ...email, subject: "s".repeat(999), text: "t".repeat(9999) }]);
    expect(parsed.subject).toHaveLength(300);
    expect(parsed.text).toHaveLength(5000);
  });
});
