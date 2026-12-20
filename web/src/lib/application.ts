/** Checks for input that reaches Server Actions, which anyone can post to. */

const MAX_ID = 2 ** 31 - 1;

export function checkId(id: number): void {
  if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw new Error("Invalid id");
}

export function parseApplicationForm(data: FormData) {
  const text = (name: string, max: number) => {
    const value = data.get(name);
    return (typeof value === "string" && value.trim().slice(0, max)) || null;
  };
  const date = (name: string) => {
    const value = text(name, 20);
    if (value === null) return null;
    // Round-tripping rejects dates that don't exist, such as 30 February.
    const time = Date.parse(`${value}T00:00:00Z`);
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) {
      throw new Error("Invalid date");
    }
    return value;
  };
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
  };
}
