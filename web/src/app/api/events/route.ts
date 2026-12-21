import { getDb } from "@/db";
import { jobEvents } from "@/db/schema";
import { requireSession } from "@/lib/session";

/** The feed reports a click on a job's original link, so the recommender knows what was opened. */
export async function POST(request: Request): Promise<Response> {
  await requireSession();
  let jobId: unknown;
  try {
    jobId = ((await request.json()) as { jobId?: unknown })?.jobId;
  } catch {
    return Response.json({ error: "Invalid body" }, { status: 400 });
  }
  if (typeof jobId !== "number" || !Number.isInteger(jobId) || jobId < 1 || jobId > 2147483647) {
    return Response.json({ error: "Invalid job id" }, { status: 400 });
  }
  try {
    await getDb().insert(jobEvents).values({ jobId, kind: "open" });
  } catch (error) {
    // An unknown job fails on the foreign key; either way the page is unaffected.
    console.error("Open event not saved:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "Could not save" }, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
