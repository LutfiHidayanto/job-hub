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

describe("review fixes", () => {
  it.each([
    "We received your application. If you are not selected, we will keep your CV on file.",
    "Lamaran kamu sudah kami terima. Jika kamu tidak lolos, data akan kami simpan.",
    "Thank you for applying. We are reviewing you alongside other candidates.",
    "Lamaran kamu sudah kami terima. Jika data tidak sesuai, hubungi kami.",
    "Thank you for applying. If you are shortlisted, we will invite you\nto an interview.",
  ])("reads an acknowledgement as received: %s", (text) => {
    expect(classify("Your application", text)).toBe("received");
  });

  it.each([
    ["interview", "Thank you for applying to Acme", "We would like to invite you to an interview on Monday."],
    ["offer", "Interview", "We are pleased to offer you the role."],
    ["rejected", "Update", "Thank you for applying. We will not be moving\nforward."],
    ["rejected", "Update", "We won’t be proceeding with your application."],
    ["rejected", "Update", "We have chosen another candidate."],
    ["rejected", "Hasil", "Kualifikasi kamu belum sesuai dengan kebutuhan kami."],
    ["interview", "Hello", "Please let us know if you can attend the interview on Tuesday."],
    ["interview", "Hello", "Jika berkenan, mohon hadir wawancara hari Senin."],
    ["interview", "Schedule your interviews", ""],
    ["received", "Application submitted", ""],
  ])("reads %s: %s %s", (kind, subject, text) => {
    expect(classify(subject, text)).toBe(kind);
  });

  const apps = [
    { id: 1, company: "Google", title: "Data Analyst" },
    { id: 2, company: "XL", title: "Network Engineer" },
  ];

  it("needs the title too when a company is only named in the body", () => {
    const email = { sender: "hr@other.example", subject: "Interview", text: "Your interview will be on Google Meet." };
    expect(matchApplication(apps, email)).toBeNull();
    expect(matchApplication(apps, { ...email, text: "Data Analyst at Google" })).toBe(1);
  });

  it("matches a two-letter company in the subject, not in the body", () => {
    expect(matchApplication(apps, { sender: "hr@x.example", subject: "Interview at XL", text: "" })).toBe(2);
    expect(matchApplication(apps, { sender: "hr@x.example", subject: "Shirts", text: "Network Engineer, size XL" })).toBeNull();
  });

  it("never leaves half an emoji at a cut", () => {
    const [parsed] = parseEmails([
      { messageId: "a", date: "2026-12-29", subject: `${"s".repeat(299)}😀`, from: "x\ud800y", text: "" },
    ]);
    expect(parsed.subject.endsWith("😀")).toBe(true);
    expect(parsed.sender).toBe("xy");
  });
});
