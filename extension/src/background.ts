// Service worker: saves a reviewed clip to the Job Hub. Fetching from here needs no CORS headers.
import { sendBulk, sendClip, type ClipJob } from "./clip-api";
import type { Listed } from "./sites";
import { loadSettings } from "./settings";

const NOT_SET_UP = { ok: false, error: "Set up the extension in its options first." };

chrome.runtime.onMessage.addListener((message: { type?: string; job?: ClipJob; jobs?: Listed[] }, _sender, respond) => {
  const { type, job, jobs } = message;
  if (!(type === "clip" && job) && !(type === "bulk" && jobs)) return false;
  void (async () => {
    const settings = await loadSettings();
    if (!settings) return respond(NOT_SET_UP);
    respond(type === "clip" ? await sendClip(settings, job!) : await sendBulk(settings, jobs!));
  })();
  return true; // the answer comes later
});
