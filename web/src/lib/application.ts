/** Checks for input that reaches Server Actions, which anyone can post to. */

import { formDate, formText } from "./form";

const MAX_ID = 2 ** 31 - 1;

export function checkId(id: number): void {
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw new Error("Invalid id");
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
    coverLetter: text("coverLetter", 10_000),
  };
}
