// Service worker: saves a reviewed clip to the Job Hub. Fetching from here needs no CORS headers.
import { sendClip, type ClipJob } from "./clip-api";
import { loadSettings } from "./settings";

chrome.runtime.onMessage.addListener((message: { type?: string; job?: ClipJob }, _sender, respond) => {
  if (message.type !== "clip" || !message.job) return false;
  void (async () => {
    const settings = await loadSettings();
    respond(settings ? await sendClip(settings, message.job!) : { ok: false, error: "Set up the extension in its options first." });
  })();
  return true; // the answer comes later
});
