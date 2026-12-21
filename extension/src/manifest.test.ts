import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));

describe("manifest", () => {
  it("is Manifest V3 with a popup, options page and service worker", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.action.default_popup).toBe("popup.html");
    expect(manifest.options_ui.page).toBe("options.html");
    expect(manifest.background.service_worker).toBe("background.js");
  });

  it("needs a Chrome that has URL.parse (126)", () => {
    expect(Number(manifest.minimum_chrome_version)).toBeGreaterThanOrEqual(126);
  });

  it("asks for no site access up front and never for cookies", () => {
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.permissions).not.toContain("cookies");
    expect(manifest.permissions).not.toContain("webRequest");
    expect(manifest.permissions).not.toContain("history");
  });
});
