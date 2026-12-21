/** What the extension's routes share: the token check and a size-limited JSON body. */

import { checkExtensionToken } from "./auth";

export const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });

export function isAuthorized(request: Request): boolean {
  return checkExtensionToken(request.headers.get("authorization"));
}

/** The parsed JSON object, or throws "Too large" / "Invalid body". Size counts bytes, not characters. */
export async function readBody(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new Error("Too large");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes) throw new Error("Too large");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error("Invalid body");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
  return body as Record<string, unknown>;
}
