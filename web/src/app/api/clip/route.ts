import { checkExtensionToken } from "@/lib/auth";
import { parseQuickAddForm } from "@/lib/quick-add";
import { saveJob } from "@/lib/save-job";

const MAX_BODY = 20_000;
const FIELDS = ["url", "title", "company", "track", "location", "salaryRaw", "description", "postedAt", "deadline"];

/** The browser extension saves a clipped job here. The proxy skips this path: the token is the only guard. */
export async function POST(request: Request): Promise<Response> {
  if (!checkExtensionToken(request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let data: FormData;
  let job: ReturnType<typeof parseQuickAddForm>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) throw new Error("Too large");
    const body: unknown = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    // The same parser as Quick Add, so the checks live in one place.
    data = new FormData();
    for (const name of FIELDS) {
      const value = (body as Record<string, unknown>)[name];
      if (typeof value === "string") data.set(name, value);
    }
    job = parseQuickAddForm(data);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid body" }, { status: 400 });
  }

  const id = await saveJob(job);
  return Response.json({ id, path: `/board/${id}` });
}
