/** Plain date helpers, safe to import from client components. */

/** Calendar-date arithmetic on YYYY-MM-DD strings, so no time zone gets involved. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const ms = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** "today", "tomorrow", "in 3 days", "yesterday", "3 days ago" for a day offset from today. */
export function relativeDays(offset: number): string {
  if (offset === 0) return "today";
  if (offset === 1) return "tomorrow";
  if (offset === -1) return "yesterday";
  return offset > 0 ? `in ${offset} days` : `${-offset} days ago`;
}

/** How urgent a deadline looks: overdue is danger, within three days is warning. */
export function deadlineTone(daysLeft: number): "danger" | "warning" | "neutral" {
  if (daysLeft < 0) return "danger";
  return daysLeft <= 3 ? "warning" : "neutral";
}
