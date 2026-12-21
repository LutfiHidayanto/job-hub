// Injected into the tab the user clicked on, once, when they open the popup. It only reads the page.
import { extractClip } from "./extract";
import { readList } from "./sites";

const page = globalThis as { __jobhubClip?: unknown; __jobhubList?: unknown };
page.__jobhubClip = extractClip(document, location.href);
page.__jobhubList = readList(document, location.href);
