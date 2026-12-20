/** Parsing for the form that saves a job added by hand. */

import { TABS } from "./feed";
import { formDate, formText } from "./form";

export const TRACKS = TABS.filter((tab) => tab.value);

export function parseQuickAddForm(data: FormData) {
  // Only linked to, never fetched, so any web address will do.
  const url = URL.parse(formText(data, "url", 2000) ?? "");
  if (!url || !["http:", "https:"].includes(url.protocol)) throw new Error("Invalid address");
  const title = formText(data, "title", 200);
  if (!title) throw new Error("Invalid title");
  const company = formText(data, "company", 200);
  if (!company) throw new Error("Invalid company");
  const track = String(data.get("track"));
  if (!TRACKS.some((t) => t.value === track)) throw new Error("Invalid track");

  return {
    applyUrl: url.href,
    source: url.hostname.replace(/^www\./, ""),
    title,
    company,
    track,
    location: formText(data, "location", 200),
    salaryRaw: formText(data, "salaryRaw", 200),
    descriptionSnippet: formText(data, "description", 500),
    postedAt: formDate(data, "postedAt"),
    deadline: formDate(data, "deadline"),
  };
}
