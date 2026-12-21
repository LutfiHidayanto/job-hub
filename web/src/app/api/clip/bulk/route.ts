import { isAuthorized, readBody, unauthorized } from "@/lib/clip-request";
import { filterByKeywords, MAX_BULK, parseBulk, saveBulk } from "@/lib/save-bulk";

const MAX_BODY = 100_000;

/** Many jobs from a results page, into the Feed. Guarded by the extension token like /api/clip. */
export async function POST(request: Request): Promise<Response> {
  if (!isAuthorized(request)) return unauthorized();

  let items: unknown[];
  try {
    const body = await readBody(request, MAX_BODY);
    if (!Array.isArray(body.jobs) || body.jobs.length === 0) throw new Error("Invalid jobs");
    if (body.jobs.length > MAX_BULK) throw new Error(`At most ${MAX_BULK} jobs at a time`);
    items = body.jobs;
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid body" }, { status: 400 });
  }

  const listed = parseBulk(items);
  try {
    const { kept, offTopic } = await filterByKeywords(listed);
    const { added, updated } = await saveBulk(kept);
    return Response.json({ received: items.length, skipped: items.length - listed.length, offTopic, added, updated });
  } catch (error) {
    console.error("Bulk clip not saved:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "Could not save" }, { status: 500 });
  }
}
