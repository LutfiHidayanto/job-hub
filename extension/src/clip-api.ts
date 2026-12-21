/** Sending a reviewed clip to the Job Hub. Runs in the service worker, which may reach the site. */

import type { Settings } from "./settings";

export type ClipJob = {
  url: string;
  title: string;
  company: string;
  track: string;
  location: string;
  salaryRaw: string;
  description: string;
  postedAt: string;
  deadline: string;
};

export type ClipResult = { ok: true; path: string } | { ok: false; error: string };

export async function sendClip(
  settings: Settings,
  job: ClipJob,
  fetchFn: typeof fetch = fetch,
): Promise<ClipResult> {
  let response: Response;
  try {
    response = await fetchFn(`${settings.baseUrl}/api/clip`, {
      method: "POST",
      headers: { authorization: `Bearer ${settings.token}`, "content-type": "application/json" },
      body: JSON.stringify(job),
    });
  } catch {
    return { ok: false, error: "Couldn't reach your Job Hub. Check the address in the options." };
  }
  if (response.status === 401) return { ok: false, error: "The Job Hub refused the token. Check it in the options." };
  const body: { path?: unknown; error?: unknown } = await response.json().catch(() => ({}));
  if (response.ok && typeof body.path === "string" && body.path.startsWith("/board/")) {
    return { ok: true, path: body.path };
  }
  return { ok: false, error: typeof body.error === "string" ? body.error : `The Job Hub answered ${response.status}.` };
}

export type BulkResult = { ok: true; added: number; skipped: number; offTopic: number; updated: number; received: number } | { ok: false; error: string };

export async function sendBulk(
  settings: Settings,
  jobs: { url: string; title: string; company: string; location: string; postedAt: string }[],
  fetchFn: typeof fetch = fetch,
): Promise<BulkResult> {
  let response: Response;
  try {
    response = await fetchFn(`${settings.baseUrl}/api/clip/bulk`, {
      method: "POST",
      headers: { authorization: `Bearer ${settings.token}`, "content-type": "application/json" },
      body: JSON.stringify({ jobs }),
    });
  } catch {
    return { ok: false, error: "Couldn't reach your Job Hub. Check the address in the options." };
  }
  if (response.status === 401) return { ok: false, error: "The Job Hub refused the token. Check it in the options." };
  const body: { added?: unknown; skipped?: unknown; offTopic?: unknown; updated?: unknown; received?: unknown; error?: unknown } = await response.json().catch(() => ({}));
  if (response.ok && typeof body.added === "number" && typeof body.skipped === "number" && typeof body.offTopic === "number" && typeof body.received === "number") {
    const updated = typeof body.updated === "number" ? body.updated : 0;
    return { ok: true, added: body.added, skipped: body.skipped, offTopic: body.offTopic, updated, received: body.received };
  }
  return { ok: false, error: typeof body.error === "string" ? body.error : `The Job Hub answered ${response.status}.` };
}
