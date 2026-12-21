import { describe, expect, it } from "vitest";

import { ANSWER_MAX, QUESTION_MAX, draftLinks, parseAnswer, fillTemplate, findEmail, parseApplyEmail, parseTemplate, TEMPLATE_MAX } from "./cover-letter";

describe("fillTemplate", () => {
  const job = { company: "Acme", title: "Backend Engineer", skills: ["Python", "Postgres"] };

  it("fills company, title and skills", () => {
    expect(fillTemplate("Dear {company}, I want the {title} role ({skills}).", job)).toBe(
      "Dear Acme, I want the Backend Engineer role (Python, Postgres).",
    );
  });

  it("fills every occurrence and leaves unknown placeholders alone", () => {
    expect(fillTemplate("{company} {company} {name}", job)).toBe("Acme Acme {name}");
  });

  it("falls back to plain words when a field is missing", () => {
    expect(fillTemplate("{company} / {title} / {skills}", { company: "", title: "  ", skills: null })).toBe(
      "your company / the position / the skills in your listing",
    );
  });

  it("inserts values literally, whatever characters they hold", () => {
    expect(fillTemplate("{company}", { ...job, company: "A$&B $1 {title}" })).toBe("A$&B $1 {title}");
  });
});

describe("parseTemplate", () => {
  it("trims, and stores an empty template as null", () => {
    expect(parseTemplate("  hello  ")).toBe("hello");
    expect(parseTemplate("   ")).toBeNull();
  });
  it("rejects one that is too long", () => {
    expect(() => parseTemplate("x".repeat(TEMPLATE_MAX + 1))).toThrow("too long");
  });
});

describe("parseApplyEmail", () => {
  it("accepts an address and empty means none", () => {
    expect(parseApplyEmail(" HR@Acme.co.id ")).toBe("hr@acme.co.id");
    expect(parseApplyEmail("")).toBeNull();
  });
  it("rejects anything that is not one plain address", () => {
    for (const bad of ["nope", "a@b", "a b@c.com", "a@b.com, c@d.com", "Name <a@b.com>", "a@b.com\nBcc: x@y.com", "a@b.com?bcc=x@y.com", "a@b.com/x", "a%40b@c.com"]) {
      expect(() => parseApplyEmail(bad)).toThrow("Invalid email");
    }
  });
});

describe("findEmail", () => {
  it("finds the first address in a description", () => {
    expect(findEmail("Send your CV to Careers@Acme.com or hr@acme.com today.")).toBe("careers@acme.com");
  });
  it("stops at the address, so a link tail or query is not part of it", () => {
    expect(findEmail("mail hr@x.com?bcc=spy.org now")).toBe("hr@x.com");
    expect(findEmail("see hr@x.com/careers.html")).toBe("hr@x.com");
  });
  it("skips file names that only look like addresses", () => {
    expect(findEmail("logo@2x.png and then jobs@acme.id")).toBe("jobs@acme.id");
    expect(findEmail("logo@2x.png")).toBeNull();
  });
  it("returns null when there is none", () => {
    expect(findEmail("Apply on our site")).toBeNull();
    expect(findEmail(null)).toBeNull();
  });
});

describe("draftLinks", () => {
  it("encodes the address, subject and body for Gmail and the mail app", () => {
    const links = draftLinks({ to: "hr@acme.com", subject: "Application: C# & .NET", body: "Hi,\nThanks" })!;
    expect(links.gmail).toBe(
      "https://mail.google.com/mail/?view=cm&fs=1&to=hr%40acme.com&su=Application%3A%20C%23%20%26%20.NET&body=Hi%2C%0AThanks",
    );
    expect(links.mailto).toBe("mailto:hr@acme.com?subject=Application%3A%20C%23%20%26%20.NET&body=Hi%2C%0D%0AThanks");
    expect(links.truncated).toBe(false);
  });

  it("keeps a subject on one line", () => {
    const links = draftLinks({ to: "a@b.co", subject: "One\r\nBcc: x@y.com", body: "" })!;
    expect(decodeURIComponent(links.gmail)).not.toMatch(/\n/);
  });

  it("never cuts an emoji in half, however long the body", () => {
    for (const filler of ["😀", "a😀", "ab😀"]) {
      const links = draftLinks({ to: "a@b.co", subject: "S", body: filler.repeat(3000) })!;
      expect(links.truncated).toBe(true);
      expect(() => decodeURIComponent(links.gmail)).not.toThrow();
      expect(links.gmail.length).toBeLessThanOrEqual(1900);
    }
  });

  it("refuses a recipient that is not a plain address", () => {
    for (const to of ["hr@x.com?bcc=spy.org", "a@b", "a@b.com,c@d.com"]) {
      expect(draftLinks({ to, subject: "S", body: "" })).toBeNull();
    }
  });

  it("cuts a long body so both links stay short enough for browsers", () => {
    const links = draftLinks({ to: "a@b.co", subject: "S", body: "word ".repeat(2000) })!;
    expect(links.truncated).toBe(true);
    expect(links.gmail.length).toBeLessThanOrEqual(1900);
    expect(links.mailto.length).toBeLessThanOrEqual(1900);
    expect(decodeURIComponent(links.gmail.split("body=")[1])).toMatch(/…$/);
  });
});

describe("parseAnswer", () => {
  const form = (fields: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(fields)) data.set(key, value);
    return data;
  };
  it("trims both parts and accepts them at the limit", () => {
    expect(parseAnswer(form({ question: "  Why us?  ", answer: " Because. " }))).toEqual({ question: "Why us?", answer: "Because." });
    const edge = parseAnswer(form({ question: "q".repeat(QUESTION_MAX), answer: "a".repeat(ANSWER_MAX) }));
    expect([edge.question.length, edge.answer.length]).toEqual([QUESTION_MAX, ANSWER_MAX]);
  });
  it("refuses an answer that is too long instead of cutting it", () => {
    expect(() => parseAnswer(form({ question: "Q", answer: "a".repeat(ANSWER_MAX + 1) }))).toThrow("Invalid answer");
    expect(() => parseAnswer(form({ question: "q".repeat(QUESTION_MAX + 1), answer: "A" }))).toThrow("Invalid answer");
  });
  it("needs both parts", () => {
    expect(() => parseAnswer(form({ question: "Q", answer: "  " }))).toThrow("Invalid answer");
    expect(() => parseAnswer(form({ answer: "A" }))).toThrow("Invalid answer");
  });
});
