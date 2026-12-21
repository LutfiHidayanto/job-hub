/**
 * Reads a job from the open page. Only the head-like parts that describe a listing are taken
 * (JSON-LD, meta tags, title), never the page body, so a logged-in page's personal details stay out.
 * The reading itself is the web app's `parseJobPage`, so a clip and Quick Add give the same draft.
 */

import { parseJobPage, type JobDraft } from "../../web/src/lib/job-page";
import { cleanUrl, isKnownBoard, readSite } from "./sites";

export type Clip = JobDraft & { url: string; track: "remote" | "id_private" | "" };

/** The page's JSON-LD blocks, meta tags and title, as one small piece of HTML. */
export function snapshot(doc: Document): string {
  const parts = doc.querySelectorAll('script[type="application/ld+json" i], meta, title');
  return Array.from(parts, (node) => node.outerHTML).join("\n");
}

/** The draft the popup shows for review. The track stays open unless the page says remote. */
export function extractClip(doc: Document, url: string): Clip {
  // A known site\'s own markup wins where it has a value; dates come only from JSON-LD.
  const base = parseJobPage(snapshot(doc));
  const site = readSite(doc, url);
  // A date the page gives outright beats one worked out from "4 days ago".
  const draft = { ...base, ...site, postedAt: base.postedAt || site.postedAt || "" };
  // JobStreet and LinkedIn listings are the private (Indonesian) track unless the page says remote.
  const track = draft.remote ? "remote" : isKnownBoard(url) ? "id_private" : "";
  return { ...draft, url: cleanUrl(url), track };
}
