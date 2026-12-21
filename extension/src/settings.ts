/** Where the Job Hub lives and the token that lets this extension save to it. */

export const MIN_TOKEN = 32;

export type Settings = { baseUrl: string; token: string };

/** The site's origin: https, or http only for localhost. Throws on anything else. */
export function parseBaseUrl(input: string): string {
  const url = URL.parse(input.trim());
  const local = url?.hostname === "localhost" || url?.hostname === "127.0.0.1";
  if (!url || !(url.protocol === "https:" || (url.protocol === "http:" && local))) {
    throw new Error("Use the https address of your Job Hub (http only for localhost)");
  }
  return url.origin;
}

export function parseSettings(baseUrl: string, token: string): Settings {
  const trimmed = token.trim();
  if (trimmed.length < MIN_TOKEN) throw new Error(`The token must be at least ${MIN_TOKEN} characters`);
  return { baseUrl: parseBaseUrl(baseUrl), token: trimmed };
}

/** The saved settings, or null when none (or a broken value) are stored. */
export async function loadSettings(): Promise<Settings | null> {
  const { baseUrl, token } = await chrome.storage.local.get(["baseUrl", "token"]);
  try {
    return parseSettings(String(baseUrl ?? ""), String(token ?? ""));
  } catch {
    return null;
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set(settings);
}
