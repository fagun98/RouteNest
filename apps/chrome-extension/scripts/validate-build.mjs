import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(scriptDirectory, "..");
const dist = path.join(appRoot, "dist/chrome-mv3");
const requiredFiles = [
  "manifest.json",
  "background.js",
  "content.js",
  "bridge.js",
  "maplibre-gl-csp-worker.js",
  "sidepanel.html",
  "icons/icon-16.png",
  "icons/icon-32.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
];

const failures = [];

for (const relative of requiredFiles) {
  try {
    await fs.access(path.join(dist, relative));
  } catch {
    failures.push(`Missing packaged file: ${relative}`);
  }
}

let manifest = null;
try {
  manifest = JSON.parse(
    await fs.readFile(path.join(dist, "manifest.json"), "utf8"),
  );
} catch {
  failures.push("manifest.json is not valid JSON");
}

if (manifest) {
  if (manifest.manifest_version !== 3) failures.push("Manifest V3 is required");
  const permissions = new Set(manifest.permissions ?? []);
  const allowedPermissions = new Set([
    "storage",
    "sidePanel",
    "scripting",
    "tabs",
    "activeTab",
  ]);
  for (const permission of permissions) {
    if (!allowedPermissions.has(permission)) {
      failures.push(`Unexpected permission: ${permission}`);
    }
  }
  for (const forbidden of [
    "cookies",
    "webRequest",
    "webRequestBlocking",
    "history",
  ]) {
    if (permissions.has(forbidden))
      failures.push(`Forbidden permission: ${forbidden}`);
  }
  const csp = manifest.content_security_policy?.extension_pages ?? "";
  if (!csp.includes("script-src 'self'"))
    failures.push("Strict script CSP is missing");
  if (csp.includes("unsafe-eval")) failures.push("unsafe-eval is forbidden");
  if (
    !(manifest.optional_host_permissions ?? []).includes(
      "https://www.rightmove.co.uk/*",
    )
  ) {
    failures.push("Rightmove must remain an optional host permission");
  }
  const optionalSitePatterns = [
    "https://osmapp.org/*",
    "https://www.osmapp.org/*",
    "https://wheelmap.org/*",
    "https://www.wheelmap.org/*",
    "https://openstreetbrowser.org/*",
    "https://www.openstreetbrowser.org/*",
    "https://openstreetmap.org/*",
    "https://www.openstreetmap.org/*",
    "https://openrailwaymap.org/*",
    "https://www.openrailwaymap.org/*",
    "https://openrailwaymap.app/*",
  ];
  const optionalHosts = new Set(manifest.optional_host_permissions ?? []);
  const grantedHosts = new Set(manifest.host_permissions ?? []);
  const staticMatches = new Set(
    (manifest.content_scripts ?? []).flatMap((entry) => entry.matches ?? []),
  );
  for (const pattern of optionalSitePatterns) {
    if (!optionalHosts.has(pattern)) {
      failures.push(`Hosted adapter permission must be optional: ${pattern}`);
    }
    if (grantedHosts.has(pattern)) {
      failures.push(
        `Hosted adapter access must not be pre-granted: ${pattern}`,
      );
    }
    if (staticMatches.has(pattern)) {
      failures.push(
        `Hosted adapter must not be statically injected: ${pattern}`,
      );
    }
  }
  if (optionalHosts.has("<all_urls>") || grantedHosts.has("<all_urls>")) {
    failures.push("<all_urls> is forbidden");
  }
  if (
    (manifest.host_permissions ?? []).includes("https://www.rightmove.co.uk/*")
  ) {
    failures.push("Production manifest must not pre-grant Rightmove access");
  }
  const rightmoveStaticMatch = (manifest.content_scripts ?? []).some((entry) =>
    (entry.matches ?? []).includes("https://www.rightmove.co.uk/*"),
  );
  if (rightmoveStaticMatch) {
    failures.push(
      "Production manifest must not statically inject on Rightmove",
    );
  }
}

async function files(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await files(absolute)));
    else result.push(absolute);
  }
  return result;
}

const forbiddenText = [
  "sb" + "_secret_",
  "service_role",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_DATABASE_URL",
  "DATABASE_URL=",
  "TFL_PRIMARY_KEY",
  "TFL_SECONDARY_KEY",
  "eval(",
  "new Function(",
];

try {
  for (const file of await files(dist)) {
    if (file.endsWith(".map")) {
      failures.push(
        `Production source map found: ${path.relative(dist, file)}`,
      );
      continue;
    }
    if (!/\.(?:js|html|css|json|svg|txt)$/i.test(file)) continue;
    const content = await fs.readFile(file, "utf8");
    for (const marker of forbiddenText) {
      if (content.includes(marker)) {
        failures.push(
          `Forbidden package marker in ${path.relative(dist, file)}: ${marker}`,
        );
      }
    }
    if (/<script[^>]+src=["']https?:/i.test(content)) {
      failures.push(`Remote executable code in ${path.relative(dist, file)}`);
    }
  }
} catch {
  failures.push("Unable to scan the extension output");
}

if (failures.length) {
  console.error("Extension validation failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  "Extension validation passed: MV3, permissions, CSP, package files, and secret markers are clean.",
);
