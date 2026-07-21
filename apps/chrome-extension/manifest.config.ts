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

export function createManifest({ mode, env }: ManifestBuildOptions) {
  const isDevelopment = mode === "development";
  const rightmoveEnabled = enabled(env.VITE_ENABLE_RIGHTMOVE_ADAPTER, false);
  const permissionCleared = enabled(
    env.VITE_RIGHTMOVE_PERMISSION_CLEARED,
    false,
  );
  const sandboxEnabled = enabled(env.VITE_ENABLE_SANDBOX_ADAPTER, true);
  if (!isDevelopment && rightmoveEnabled && !permissionCleared) {
    throw new Error(
      "Production Rightmove builds require VITE_RIGHTMOVE_PERMISSION_CLEARED=true",
    );
  }

  const sandboxPattern = "http://127.0.0.1:4173/*";
  const rightmovePattern = "https://www.rightmove.co.uk/*";
  const contentMatches = [
    ...(sandboxEnabled ? [sandboxPattern] : []),
    ...(isDevelopment && rightmoveEnabled ? [rightmovePattern] : []),
  ];
  const hostPermissions = [
    ...(sandboxEnabled ? [sandboxPattern] : []),
    ...(isDevelopment && rightmoveEnabled ? [rightmovePattern] : []),
    ...(publicSupabaseOrigin(env) ? [publicSupabaseOrigin(env)!] : []),
  ];
  const connectSources = [
    "'self'",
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
    permissions: ["storage", "sidePanel", "scripting", "tabs"],
    host_permissions: hostPermissions,
    optional_host_permissions: [rightmovePattern],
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
              js: ["content.js"],
              run_at: "document_idle",
            },
          ],
        }
      : {}),
    content_security_policy: {
      extension_pages: `script-src 'self'; object-src 'none'; connect-src ${connectSources.join(" ")}`,
    },
  };
}
