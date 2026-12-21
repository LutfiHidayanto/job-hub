import type { BulkResult, ClipJob, ClipResult } from "./clip-api";
import type { Clip } from "./extract";
import { loadSettings } from "./settings";
import type { Listed } from "./sites";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $("status");
const form = $<HTMLFormElement>("form");
const message = $("message");
const FIELDS = ["title", "company", "track", "location", "salaryRaw", "deadline", "postedAt", "description", "url"] as const;

function show(text: string, error = false) {
  message.textContent = text;
  message.className = error ? "error" : "";
}

async function pageTab(): Promise<number> {
  // `?tab=<id>` lets a test page name the tab, because a popup opened as a page is itself the active tab.
  const named = Number(new URLSearchParams(location.search).get("tab"));
  const [tab] = named ? [await chrome.tabs.get(named)] : await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) throw new Error("Open a job page in this tab first.");
  return tab.id;
}

async function fillTab() {
  const tabId = await pageTab();
  await chrome.scripting.executeScript({ target: { tabId }, files: ["fill.js"] });
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => (globalThis as { __jobhubFill?: Promise<unknown> }).__jobhubFill,
  });
  return result?.result as { filled: number; checked: number } | undefined;
}

async function readTab(): Promise<{ clip: Clip; list: Listed[] }> {
  const tab = { id: await pageTab() };
  // activeTab lets this read only the tab the user clicked on, only now.
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const page = globalThis as { __jobhubClip?: unknown; __jobhubList?: unknown };
      return { clip: page.__jobhubClip, list: page.__jobhubList };
    },
  });
  if (!result?.result?.clip) throw new Error("Couldn't read this page.");
  const { clip, list } = result.result as { clip: Clip; list?: Listed[] };
  return { clip, list: list ?? [] };
}

function setUpFill() {
  const fill = $<HTMLButtonElement>("fill");
  fill.hidden = false;
  fill.onclick = async () => {
    fill.disabled = true;
    try {
      const result = await fillTab();
      show(
        result?.filled
          ? `Filled ${result.filled} field${result.filled === 1 ? "" : "s"} (outlined in green). Check them, finish the rest and submit yourself.`
          : "Nothing to fill on this page.",
      );
    } catch (error) {
      show(error instanceof Error ? error.message : "Couldn't fill this page.", true);
    }
    fill.disabled = false;
  };
}

async function main() {
  setUpFill();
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
  let list: Listed[];
  try {
    ({ clip, list } = await readTab());
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Couldn't read this page.";
    return;
  }
  status.textContent = "Check the details, then save.";
  if (list.length > 0) {
    const bulk = $<HTMLButtonElement>("bulk");
    bulk.textContent = `Save all ${list.length} jobs on this page to the Feed`;
    bulk.hidden = false;
    bulk.onclick = async () => {
      bulk.disabled = true;
      show("Saving…");
      const result: BulkResult = await chrome.runtime
        .sendMessage({ type: "bulk", jobs: list })
        .catch(() => ({ ok: false, error: "The extension didn't answer. Try again." }));
      bulk.disabled = false;
      if (!result.ok) return show(result.error, true);
      const already = result.received - result.skipped - result.offTopic - result.added - result.updated;
      show(`Added ${result.added} new to the Feed; ${already} were already there${result.updated ? ` (${result.updated} got a missing posted date)` : ""}; ${result.offTopic} didn't match your keywords.`);
    };
  }
  for (const name of FIELDS) $<HTMLInputElement>(name).value = clip[name];
  form.hidden = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const job = Object.fromEntries(FIELDS.map((name) => [name, $<HTMLInputElement>(name).value])) as ClipJob;
    $<HTMLButtonElement>("save").disabled = true;
    show("Saving…");
    const result: ClipResult = await chrome.runtime
      .sendMessage({ type: "clip", job })
      .catch(() => ({ ok: false, error: "The extension didn't answer. Try again." }));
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
