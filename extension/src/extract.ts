/**
 * Reads a job from the open page. Only the head-like parts that describe a listing are taken
 * (JSON-LD, meta tags, title), never the page body, so a logged-in page's personal details stay out.
 * The reading itself is the web app's `parseJobPage`, so a clip and Quick Add give the same draft.
 */

import { parseJobPage, type JobDraft } from "../../web/src/lib/job-page";
import { cleanUrl, readSite } from "./sites";

export type Clip = JobDraft & { url: string; track: "remote" | "" };

/** The page's JSON-LD blocks, meta tags and title, as one small piece of HTML. */
export function snapshot(doc: Document): string {
  const parts = doc.querySelectorAll('script[type="application/ld+json" i], meta, title');
  return Array.from(parts, (node) => node.outerHTML).join("\n");
}

/** The draft the popup shows for review. The track stays open unless the page says remote. */
export function extractClip(doc: Document, url: string): Clip {
  // A known site\'s own markup wins where it has a value; dates come only from JSON-LD.
  const draft = { ...parseJobPage(snapshot(doc)), ...readSite(doc, url) };
  return { ...draft, url: cleanUrl(url), track: draft.remote ? "remote" : "" };
}
