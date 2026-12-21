// Bundles the extension into dist/, ready to load unpacked (edge://extensions, "Load unpacked").
import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await build({
  entryPoints: { background: "src/background.ts", popup: "src/popup.ts", options: "src/options.ts" },
  outdir: "dist",
  bundle: true,
  format: "esm",
  target: "chrome120",
  logLevel: "info",
});
// The page script is injected as a plain script, so it is bundled apart, not as a module.
await build({ entryPoints: { content: "src/content.ts", fill: "src/fill-content.ts" }, outdir: "dist", bundle: true, format: "iife", target: "chrome120" });
await cp("manifest.json", "dist/manifest.json");
await cp("src/popup.html", "dist/popup.html");
await cp("src/options.html", "dist/options.html");
