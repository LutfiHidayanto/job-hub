import { isAuthorized, readBody, unauthorized } from "@/lib/clip-request";
import { parseQuickAddForm } from "@/lib/quick-add";
import { saveJob } from "@/lib/save-job";

const MAX_BODY = 20_000;
const FIELDS = ["url", "title", "company", "track", "location", "salaryRaw", "description", "postedAt", "deadline"];

/**
 * The browser extension saves a clipped job here, fetching from its service worker (no CORS headers needed).
 * The proxy skips this path: the token is the only guard.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isAuthorized(request)) return unauthorized();

  let job: ReturnType<typeof parseQuickAddForm>;
  try {
    const body = await readBody(request, MAX_BODY);
    // The same parser as Quick Add, so the checks live in one place.
    const data = new FormData();
    for (const name of FIELDS) {
      const value = body[name];
      if (typeof value === "string") data.set(name, value);
    }
    job = parseQuickAddForm(data);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid body" }, { status: 400 });
  }

  try {
    const id = await saveJob(job);
    return Response.json({ id, path: `/board/${id}` });
  } catch (error) {
    console.error("Clip not saved:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "Could not save" }, { status: 500 });
  }
}
