// Injected into the tab the user clicked on, when they press "Fill this form". Fills fields, nothing else.
import { fillForm } from "./fill";
import { loadProfile } from "./profile";

// The popup awaits this promise: a content script can't use top-level await.
(globalThis as { __jobhubFill?: Promise<unknown> }).__jobhubFill = loadProfile().then((profile) => fillForm(document, profile));
