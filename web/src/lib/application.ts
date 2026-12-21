/** Checks for input that reaches Server Actions, which anyone can post to. */

import { formDate, formText } from "./form";

const MAX_ID = 2 ** 31 - 1;

export function checkId(id: number): void {
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw new Error("Invalid id");
}

/** Browsers post textarea line breaks as CRLF, which would count double against the limit. */
function coverLetter(data: FormData): string | null {
  const value = data.get("coverLetter");
  const text = typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
  return text.slice(0, 10_000) || null;
}

export function parseApplicationForm(data: FormData) {
  const text = (name: string, max: number) => formText(data, name, max);
  const date = (name: string) => formDate(data, name);
  const stageId = Number(data.get("stageId"));
  checkId(stageId);

  return {
    stageId,
    cvVersion: text("cvVersion", 200),
    appliedAt: date("appliedAt"),
    deadlineAt: date("deadlineAt"),
    nextActionDate: date("nextActionDate"),
    nextActionNote: text("nextActionNote", 500),
    stageNotes: text("stageNotes", 10_000),
    coverLetter: coverLetter(data),
  };
}
