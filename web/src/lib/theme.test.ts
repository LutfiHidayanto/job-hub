import { describe, expect, it } from "vitest";

import { isDark, parseTheme, THEME_KEY, THEME_SCRIPT } from "./theme";

describe("parseTheme", () => {
  it("keeps the three known values and treats anything else as system", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme("DARK")).toBe("system");
    expect(parseTheme("")).toBe("system");
    expect(parseTheme(null)).toBe("system");
    expect(parseTheme(undefined)).toBe("system");
  });
});

describe("isDark", () => {
  it("follows the system only in system mode", () => {
    expect(isDark("system", true)).toBe(true);
    expect(isDark("system", false)).toBe(false);
    expect(isDark("dark", false)).toBe(true);
    expect(isDark("light", true)).toBe(false);
  });
});

// The inline script runs before the page paints, so it can't import isDark: run it against fakes
// and check it agrees with isDark for every combination.
describe("THEME_SCRIPT", () => {
  function run(stored: string | null, systemDark: boolean, broken = false): boolean {
    const classes = new Set<string>();
    const root = {
      classList: { toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)) },
    };
    new Function("localStorage", "matchMedia", "document", THEME_SCRIPT)(
      {
        getItem: (key: string) => {
          if (broken) throw new Error("storage blocked");
          return key === THEME_KEY ? stored : null;
        },
      },
      () => ({ matches: systemDark }),
      { documentElement: root },
    );
    return classes.has("dark");
  }

  it.each([
    [null, true],
    [null, false],
    ["system", true],
    ["system", false],
    ["light", true],
    ["light", false],
    ["dark", true],
    ["dark", false],
    ["garbage", true],
    ["garbage", false],
  ])("stored %s, system dark %s", (stored, systemDark) => {
    expect(run(stored, systemDark)).toBe(isDark(parseTheme(stored), systemDark));
  });

  it("does not throw when storage is blocked", () => {
    expect(() => run(null, true, true)).not.toThrow();
  });
});
