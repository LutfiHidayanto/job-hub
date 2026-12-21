import { describe, expect, it } from "vitest";

import { titleWanted } from "./keywords";

const include = ["Software Engineer", "Web Developer", "QA Engineer"];

describe("titleWanted", () => {
  it("wants a title that has every word of an include keyword, in any order", () => {
    expect(titleWanted("Senior Software Engineer (Backend)", include, [])).toBe(true);
    expect(titleWanted("Engineer, Software", include, [])).toBe(true);
    expect(titleWanted("Web Developer", include, [])).toBe(true);
  });

  it("drops titles with none of the keywords", () => {
    for (const title of ["Accounting Manager", "Quantity Surveyor", "Software Quality Assurance", "Engineer"]) {
      expect(titleWanted(title, include, []), title).toBe(false);
    }
  });

  it("lets everything through when no include keyword is set, ignoring blanks", () => {
    expect(titleWanted("Accounting Manager", [], [])).toBe(true);
    expect(titleWanted("Accounting Manager", [""], [])).toBe(true);
  });

  it("rejects an exclude keyword even when an include one matches", () => {
    expect(titleWanted("Software Engineer Intern", include, ["Intern"])).toBe(false);
    expect(titleWanted("Software Engineer", include, ["", "Intern"])).toBe(true);
  });
});
