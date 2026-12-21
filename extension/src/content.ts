// Injected into the tab the user clicked on, once, when they open the popup. It only reads the page.
import { extractClip } from "./extract";

(globalThis as { __jobhubClip?: unknown }).__jobhubClip = extractClip(document, location.href);
