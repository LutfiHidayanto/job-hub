/** Light, dark, or whatever the device uses. Stored in localStorage; the default is the device. */

export type Theme = "system" | "light" | "dark";

export const THEME_KEY = "theme";

export function parseTheme(value: string | null | undefined): Theme {
  return value === "light" || value === "dark" ? value : "system";
}

export function isDark(theme: Theme, systemDark: boolean): boolean {
  return theme === "dark" || (theme === "system" && systemDark);
}

/**
 * Runs in <head> before the first paint so a dark page never flashes white. It must agree with
 * isDark (theme.test.ts runs it against fakes). Errors are swallowed: blocked storage means system.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");document.documentElement.classList.toggle("dark",t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))}catch(e){}`;
