/** Tells the app a job's original link was clicked. Fire and forget: a failure must never stop the click. */
export function reportOpen(jobId: number): void {
  try {
    navigator.sendBeacon("/api/events", new Blob([JSON.stringify({ jobId })], { type: "application/json" }));
  } catch {
    // The click still opens the listing.
  }
}
