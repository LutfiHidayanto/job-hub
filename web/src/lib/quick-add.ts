/** Parsing for the form that saves a job added by hand. */

import { TABS } from "./feed";
import { formDate, formText } from "./form";

const MAX_URL = 2000;

// Listings on a board the ingest reads get the same source name it uses.
const BOARDS: Record<string, string> = {
  "himalayas.app": "himalayas",
  "jobicy.com": "jobicy",
  "remotive.com": "remotive",
  "remoteok.com": "remoteok",
  "weworkremotely.com": "weworkremotely",
  "jobstreet.co.id": "jobstreet",
  "jobstreet.com": "jobstreet",
  "linkedin.com": "linkedin",
  "glints.com": "glints",
  "kalibrr.com": "kalibrr",
  "kalibrr.id": "kalibrr",
  "dealls.com": "dealls",
  "kitalulus.com": "kitalulus",
};

// A regional or subdomain address (sg.linkedin.com) counts as its board.
function sourceName(host: string): string {
  const board = Object.keys(BOARDS).find((name) => host === name || host.endsWith(`.${name}`));
  return board ? BOARDS[board] : host;
}

export const TRACKS = TABS.filter((tab) => tab.value);

export function parseQuickAddForm(data: FormData) {
  // Only linked to, never fetched, so any web address will do.
  // One over the limit, so a longer address is refused and not saved cut off.
  const address = formText(data, "url", MAX_URL + 1) ?? "";
  const url = address.length > MAX_URL ? null : URL.parse(address);
  if (!url || !["http:", "https:"].includes(url.protocol)) throw new Error("Invalid address");
  const title = formText(data, "title", 200);
  if (!title) throw new Error("Invalid title");
  const company = formText(data, "company", 200);
  if (!company) throw new Error("Invalid company");
  const track = String(data.get("track"));
  if (!TRACKS.some((t) => t.value === track)) throw new Error("Invalid track");

  const host = url.hostname.replace(/^www\./, "");

  return {
    applyUrl: url.href,
    source: sourceName(host),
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
