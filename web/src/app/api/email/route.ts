import { checkEmailToken } from "@/lib/auth";
import { readBody, unauthorized } from "@/lib/clip-request";
import { MAX_EMAILS, parseEmails } from "@/lib/email";
import { saveSuggestions } from "@/lib/save-email";

// 50 emails of 5000 characters each, at up to 4 bytes a character.
const MAX_BODY = 1_200_000;

/**
 * The Gmail script posts job-like emails here. The proxy skips this path: EMAIL_TOKEN is the only guard.
 */
export async function POST(request: Request): Promise<Response> {
  if (!checkEmailToken(request.headers.get("authorization"))) return unauthorized();

  let items: unknown[];
  try {
    const body = await readBody(request, MAX_BODY);
    if (!Array.isArray(body.emails) || body.emails.length === 0) throw new Error("Invalid emails");
    if (body.emails.length > MAX_EMAILS) throw new Error(`At most ${MAX_EMAILS} emails at a time`);
    items = body.emails;
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid body" }, { status: 400 });
  }

  try {
    const added = await saveSuggestions(parseEmails(items));
    return Response.json({ added, skipped: items.length - added });
  } catch (error) {
    // Database errors can quote the values, so the message stays out of the log.
    console.error("Emails not saved:", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "Could not save" }, { status: 500 });
  }
}
