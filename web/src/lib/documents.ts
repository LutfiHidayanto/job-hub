/** Parsing for the document checklist. It holds metadata only, never files. */

import { formDate, formText } from "./form";

// Both lists match the check constraints on document_checklist.
export const CATEGORIES = ["General", "CPNS", "BUMN"];

export const STATUSES: Record<string, string> = {
  missing: "Missing",
  needs_update: "Needs update",
  ready: "Ready",
};

/** True once the date has passed in Jakarta, the same day the digest uses. */
export function isExpired(expiryDate: string | null, now: Date): boolean {
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return expiryDate !== null && expiryDate < today;
}

export function parseDocumentForm(data: FormData) {
  const docName = formText(data, "docName", 100);
  if (!docName) throw new Error("Invalid name");
  const category = String(data.get("category"));
  if (!CATEGORIES.includes(category)) throw new Error("Invalid category");
  const status = String(data.get("status"));
  if (!Object.hasOwn(STATUSES, status)) throw new Error("Invalid status");

  return {
    docName,
    category,
    status,
    expiryDate: formDate(data, "expiryDate"),
    localNote: formText(data, "localNote", 500),
  };
}
