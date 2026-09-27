import { build } from "vite";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDirectory, "..");
const requestedMode = process.argv.includes("--mode")
  ? process.argv[process.argv.indexOf("--mode") + 1]
  : "production";
const mode = requestedMode === "development" ? "development" : "production";

for (const target of ["panel", "bridge", "content", "background"]) {
  process.env.ROUTENEST_BUILD_TARGET = target;
  await build({
    configFile: path.join(appRoot, "vite.config.ts"),
    mode,
  });
}

await fs.copyFile(
  path.resolve(
    appRoot,
    "../../node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js",
  ),
  path.join(appRoot, "dist/chrome-mv3/maplibre-gl-csp-worker.js"),
);
