import type { ClipJob, ClipResult } from "./clip-api";
import type { Clip } from "./extract";
import { loadSettings } from "./settings";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $("status");
const form = $<HTMLFormElement>("form");
const message = $("message");
const FIELDS = ["title", "company", "track", "location", "salaryRaw", "deadline", "postedAt", "description", "url"] as const;

function show(text: string, error = false) {
  message.textContent = text;
  message.className = error ? "error" : "";
}

async function readTab(): Promise<Clip> {
  // `?tab=<id>` lets a test page name the tab, because a popup opened as a page is itself the active tab.
  const named = Number(new URLSearchParams(location.search).get("tab"));
  const [tab] = named ? [await chrome.tabs.get(named)] : await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) throw new Error("Open a job page in this tab first.");
  // activeTab lets this read only the tab the user clicked on, only now.
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => (globalThis as { __jobhubClip?: unknown }).__jobhubClip,
  });
  if (!result?.result) throw new Error("Couldn't read this page.");
  return result.result as Clip;
}

async function main() {
  const settings = await loadSettings();
  if (!settings) {
    status.textContent = "Not set up yet. Enter your Job Hub address and token in the options.";
    const open = document.createElement("button");
    open.textContent = "Open options";
    open.onclick = () => chrome.runtime.openOptionsPage();
    status.after(open);
    return;
  }
  let clip: Clip;
  try {
    clip = await readTab();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Couldn't read this page.";
    return;
  }
  status.textContent = "Check the details, then save.";
  for (const name of FIELDS) $<HTMLInputElement>(name).value = clip[name];
  form.hidden = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const job = Object.fromEntries(FIELDS.map((name) => [name, $<HTMLInputElement>(name).value])) as ClipJob;
    $<HTMLButtonElement>("save").disabled = true;
    show("Saving…");
    const result: ClipResult = await chrome.runtime.sendMessage({ type: "clip", job });
    $<HTMLButtonElement>("save").disabled = false;
    if (!result.ok) return show(result.error, true);
    show("Saved. ");
    const link = document.createElement("a");
    link.href = `${settings.baseUrl}${result.path}`;
    link.target = "_blank";
    link.textContent = "Open in Job Hub";
    message.append(link);
  });
}

void main();
