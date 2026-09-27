type ManifestEnvironment = Record<string, string | undefined>;

export type ManifestBuildOptions = {
  mode: "development" | "production";
  env: ManifestEnvironment;
};

function enabled(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  return value === "true";
}

function publicSupabaseOrigin(env: ManifestEnvironment): string | null {
  const raw = env.VITE_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  const url = new URL(raw);
  if (url.protocol !== "https:") {
    throw new Error("Extension Supabase URL must use HTTPS");
  }
  return `${url.origin}/*`;
}

const adapterReleaseGates = [
  [
    "OsmAPP",
    "VITE_ENABLE_OSMAPP_ADAPTER",
    "VITE_OSMAPP_PUBLIC_RELEASE_CLEARED",
  ],
  [
    "Wheelmap",
    "VITE_ENABLE_WHEELMAP_ADAPTER",
    "VITE_WHEELMAP_PUBLIC_RELEASE_CLEARED",
  ],
  [
    "OpenStreetBrowser",
    "VITE_ENABLE_OPENSTREETBROWSER_ADAPTER",
    "VITE_OPENSTREETBROWSER_PUBLIC_RELEASE_CLEARED",
  ],
  [
    "OpenStreetMap",
    "VITE_ENABLE_OPENSTREETMAP_ADAPTER",
    "VITE_OPENSTREETMAP_PUBLIC_RELEASE_CLEARED",
  ],
  [
    "OpenRailwayMap",
    "VITE_ENABLE_OPENRAILWAYMAP_ADAPTER",
    "VITE_OPENRAILWAYMAP_PUBLIC_RELEASE_CLEARED",
  ],
] as const;

export function createManifest({ mode, env }: ManifestBuildOptions) {
  const isDevelopment = mode === "development";
  const storeReadyBuild = enabled(env.VITE_STORE_READY_BUILD, false);
  const rightmoveEnabled = enabled(env.VITE_ENABLE_RIGHTMOVE_ADAPTER, false);
  const permissionCleared = enabled(
    env.VITE_RIGHTMOVE_PERMISSION_CLEARED,
    false,
  );
  const sandboxEnabled = enabled(
    env.VITE_ENABLE_SANDBOX_ADAPTER,
    !storeReadyBuild,
  );
  if (!isDevelopment && rightmoveEnabled && !permissionCleared) {
    throw new Error(
      "Production Rightmove builds require VITE_RIGHTMOVE_PERMISSION_CLEARED=true",
    );
  }
  if (storeReadyBuild) {
    const blocked = adapterReleaseGates
      .filter(
        ([, enableKey, clearanceKey]) =>
          enabled(env[enableKey], true) && !enabled(env[clearanceKey], false),
      )
      .map(([name]) => name);
    if (blocked.length) {
      throw new Error(
        `Store-ready build blocked: public release clearance is missing for ${blocked.join(", ")}`,
      );
    }
  }

  const sandboxPattern = "http://127.0.0.1:4173/*";
  const rightmovePattern = "https://www.rightmove.co.uk/*";
  const contentMatches = [...(sandboxEnabled ? [sandboxPattern] : [])];
  const hostPermissions = [
    ...(sandboxEnabled ? [sandboxPattern] : []),
    "https://tiles.openfreemap.org/*",
    ...(publicSupabaseOrigin(env) ? [publicSupabaseOrigin(env)!] : []),
  ];
  const connectSources = [
    "'self'",
    "https://tiles.openfreemap.org",
    ...(publicSupabaseOrigin(env)
      ? [publicSupabaseOrigin(env)!.replace("/*", "")]
      : []),
  ];

  return {
    manifest_version: 3,
    name: isDevelopment
      ? "RouteNest Bus Overlay — Dev"
      : "RouteNest Bus Overlay",
    version: "0.2.0",
    version_name: "0.2.0-local-prototype",
    description:
      "Search and compare London bus routes in a private companion panel.",
    minimum_chrome_version: "114",
    permissions: ["storage", "sidePanel", "scripting", "tabs", "activeTab"],
    host_permissions: hostPermissions,
    optional_host_permissions: [
      rightmovePattern,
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
    ],
    background: {
      service_worker: "background.js",
      type: "module",
    },
    action: {
      default_title: "Open RouteNest",
      default_icon: {
        16: "icons/icon-16.png",
        32: "icons/icon-32.png",
      },
    },
    icons: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
      128: "icons/icon-128.png",
    },
    side_panel: {
      default_path: "sidepanel.html",
    },
    ...(contentMatches.length
      ? {
          content_scripts: [
            {
              matches: contentMatches,
              js: ["bridge.js"],
              run_at: "document_start",
              world: "MAIN",
            },
            {
              matches: contentMatches,
              js: ["content.js"],
              run_at: "document_idle",
            },
          ],
        }
      : {}),
    content_security_policy: {
      extension_pages: `script-src 'self'; worker-src 'self'; object-src 'none'; connect-src ${connectSources.join(" ")}`,
    },
  };
}
