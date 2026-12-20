/** Fetches a page from an address the user typed, keeping the server off local networks. */

const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

/** The URL if it is safe to request, otherwise null. */
export function publicUrl(value: string): URL | null {
  const url = URL.parse(value);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return null;
  if (url.port || url.username || url.password) return null;
  const host = url.hostname.replace(/\.$/, "");
  // Job boards use names, so every IP address is refused. DNS answers aren't checked.
  if (host.startsWith("[") || /^[\d.]+$/.test(host) || !host.includes(".")) return null;
  if (/\.(localhost|local|internal)$/.test(host)) return null;
  return url;
}

export async function fetchPage(address: string): Promise<string> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let next = address;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = publicUrl(next);
    if (!url) throw new Error("That address is not allowed");
    const response = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { accept: "text/html", "user-agent": "jobhub/0.1" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      next = new URL(location, url).href;
      continue;
    }
    if (!response.ok) throw new Error(`The site answered ${response.status}`);
    if (!response.headers.get("content-type")?.includes("html")) throw new Error("Not a web page");
    return readText(response);
  }
  throw new Error("Too many redirects");
}

async function readText(response: Response): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("The page is too large");
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
