/** Reading fields from a posted form. */

/** Trimmed and cut to `max` characters, or null when empty. */
export function formText(data: FormData, name: string, max: number): string | null {
  const value = data.get(name);
  return (typeof value === "string" && value.trim().slice(0, max)) || null;
}

/** A YYYY-MM-DD date, or null when empty. */
export function formDate(data: FormData, name: string): string | null {
  const value = formText(data, name, 20);
  if (value === null) return null;
  // Round-tripping rejects dates that don't exist, such as 30 February.
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid date");
  }
  return value;
}
