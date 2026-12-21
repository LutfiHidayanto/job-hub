import { loadSettings } from "./settings";

const status = document.getElementById("status")!;
const settings = await loadSettings();
status.textContent = settings
  ? `Ready to save to ${settings.baseUrl}`
  : "Not set up yet. Open the extension's options and enter your Job Hub address and token.";
