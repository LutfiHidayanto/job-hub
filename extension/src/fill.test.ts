import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { describe, expect, it, vi } from "vitest";

import { fillForm } from "./fill";
import { EMPTY_PROFILE, type Profile } from "./profile";

const profile: Profile = {
  ...EMPTY_PROFILE,
  fullName: "Budi Santoso Putra",
  email: "budi@example.com",
  phone: "+62 812 0000 0000",
  city: "Yogyakarta",
  github: "https://github.com/budi",
  linkedin: "https://www.linkedin.com/in/budi",
  portfolio: "https://budi.example.com/",
  summary: "Fresh graduate who builds web apps.",
  stack: ["TypeScript", "Python"],
  education: [{ school: "Universitas Contoh", degree: "S1", field: "Informatika", gpa: "3.70", start: "2022", end: "2026" }],
  experience: [{ company: "Acme", role: "Intern", start: "2025", end: "2025", summary: "x" }],
};

function load() {
  const { document } = parseHTML(readFileSync("src/fixtures/application-form.html", "utf8"));
  return document as unknown as Document;
}
const field = (doc: Document, name: string) => doc.querySelector<HTMLInputElement>(`[name="${name}"]`)!;

function formWith(inputs: string): Document {
  return parseHTML(`<html><body><form>${inputs}</form></body></html>`).document as unknown as Document;
}

describe("fillForm", () => {
  it("leaves fields about somebody else or about the job alone", () => {
    const doc = formWith(
      `<input name="ref" placeholder="Reference name"><input name="pos" placeholder="Position applied for">
       <input name="hotel" placeholder="Hotel booked"><input name="loc" placeholder="Job location">
       <input name="emergency_phone" type="tel"><input name="mine" placeholder="Nama lengkap">`,
    );
    fillForm(doc, profile);
    for (const name of ["ref", "pos", "hotel", "loc", "emergency_phone"]) expect(field(doc, name).value, name).toBe("");
    expect(field(doc, "mine").value).toBe("Budi Santoso Putra");
  });

  it.each([
    "Why do you want to work at our company?",
    "Home mailing address",
    "Years of mobile development experience",
    "How did you hear about us? (LinkedIn, friend, other)",
    "Nama ibu kandung",
    "Mother's maiden name",
    "Nama ayah",
    "Nama referensi",
    "No HP referensi",
    "Middle name",
    "Project name",
  ])("leaves %j blank, whatever kind of box it is", (label) => {
    const doc = formWith(`<label>${label}<input name="a"></label><label>${label}<textarea name="b"></textarea></label>`);
    fillForm(doc, profile);
    expect([field(doc, "a").value, field(doc, "b").value]).toEqual(["", ""]);
  });

  it.each([
    ["user_email", "budi@example.com"],
    ["userEmail", "budi@example.com"],
    ["e-mail", "budi@example.com"],
    ["user_e-mail", "budi@example.com"],
    ["Full name (including middle name)", "Budi Santoso Putra"],
    ["mobile", "+62 812 0000 0000"],
    ["mobile_number", "+62 812 0000 0000"],
  ])("still fills %s", (name, value) => {
    const doc = formWith(`<input name="${name}">`);
    fillForm(doc, profile);
    expect(field(doc, name).value).toBe(value);
  });

  it("keeps a title the site already set", () => {
    const doc = formWith('<input name="mail" type="email" title="Enter your work email">');
    fillForm(doc, profile);
    expect(field(doc, "mail").getAttribute("title")).toBe("Enter your work email");
    expect(field(doc, "mail").value).toBe("budi@example.com");
  });

  it("fills the fields it recognises by autocomplete, type, name, label and placeholder", () => {
    const doc = load();
    const result = fillForm(doc, profile);
    expect(field(doc, "first_name").value).toBe("Budi");
    expect(field(doc, "lname").value).toBe("Santoso Putra");
    expect(field(doc, "mail").value).toBe("budi@example.com");
    expect(field(doc, "q7").value).toBe("+62 812 0000 0000");
    expect(field(doc, "kota").value).toBe("Yogyakarta");
    expect(field(doc, "gh").value).toBe("https://github.com/budi");
    expect(field(doc, "li").value).toBe("https://www.linkedin.com/in/budi");
    expect(field(doc, "site").value).toBe("https://budi.example.com/");
    expect(field(doc, "uni").value).toBe("Universitas Contoh");
    expect(field(doc, "ipk").value).toBe("3.70");
    expect(field(doc, "skills").value).toBe("TypeScript, Python");
    expect(field(doc, "cover").value).toBe("Fresh graduate who builds web apps.");
    expect(result.filled).toBe(12);
  });

  it("highlights what it filled and nothing else", () => {
    const doc = load();
    fillForm(doc, profile);
    expect(field(doc, "mail").style.outline).toContain("solid");
    expect(field(doc, "mail").getAttribute("title")).toContain("check");
    expect(field(doc, "unknown").style.outline).toBe("");
  });

  it("leaves typed, disabled, password, file, checkbox, hidden and unknown fields alone", () => {
    const doc = load();
    fillForm(doc, profile);
    expect(field(doc, "existing").value).toBe("0811 typed by user");
    for (const name of ["locked", "pw", "agree", "email_hidden", "unknown"]) expect(field(doc, name).value, name).toBe("");
    expect(field(doc, "cv").value).toBe("");
    // A one-line box doesn't get the paragraph meant for a text area.
    expect(field(doc, "about").value).toBe("");
  });

  it("fires input and change events so the page notices", () => {
    const doc = load();
    const seen: string[] = [];
    for (const name of ["input", "change"]) field(doc, "mail").addEventListener(name, () => seen.push(name));
    fillForm(doc, profile);
    expect(seen).toEqual(["input", "change"]);
  });

  it("never submits, clicks or presses anything", () => {
    const doc = load();
    const form = doc.getElementById("apply") as HTMLFormElement;
    const button = doc.getElementById("go") as HTMLButtonElement;
    const calls = vi.fn();
    form.submit = calls;
    form.requestSubmit = calls;
    button.click = calls;
    for (const name of ["submit", "click", "keydown", "keypress", "keyup"]) {
      form.addEventListener(name, calls);
      button.addEventListener(name, calls);
    }
    fillForm(doc, profile);
    expect(calls).not.toHaveBeenCalled();
  });

  it("fills nothing from an empty profile", () => {
    const doc = load();
    expect(fillForm(doc, EMPTY_PROFILE).filled).toBe(0);
  });
});
