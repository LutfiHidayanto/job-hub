import "./profile-ui";
import { loadSettings, parseSettings, saveSettings } from "./settings";

const form = document.getElementById("form") as HTMLFormElement;
const baseUrl = document.getElementById("baseUrl") as HTMLInputElement;
const token = document.getElementById("token") as HTMLInputElement;
const message = document.getElementById("message")!;

const saved = await loadSettings();
if (saved) {
  baseUrl.value = saved.baseUrl;
  token.value = saved.token;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const settings = parseSettings(baseUrl.value, token.value);
    // The site is an optional permission, asked for here (a click) so saving can reach it later.
    const granted = await chrome.permissions.request({ origins: [`${settings.baseUrl}/*`] });
    if (!granted) throw new Error("Access to your Job Hub was not allowed");
    await saveSettings(settings);
    message.textContent = "Saved.";
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Could not save";
  }
});
