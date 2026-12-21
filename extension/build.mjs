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
await cp("manifest.json", "dist/manifest.json");
await cp("src/popup.html", "dist/popup.html");
await cp("src/options.html", "dist/options.html");
