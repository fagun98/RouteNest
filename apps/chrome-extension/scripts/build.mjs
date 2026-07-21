import { build } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDirectory, "..");
const requestedMode = process.argv.includes("--mode")
  ? process.argv[process.argv.indexOf("--mode") + 1]
  : "production";
const mode = requestedMode === "development" ? "development" : "production";

for (const target of ["panel", "content", "background"]) {
  process.env.ROUTENEST_BUILD_TARGET = target;
  await build({
    configFile: path.join(appRoot, "vite.config.ts"),
    mode,
  });
}
