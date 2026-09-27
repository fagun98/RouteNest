export function extensionNetworkAllowlist(): ReadonlySet<string> {
  const origins = new Set<string>(["https://tiles.openfreemap.org"]);
  if (__ROUTENEST_ROUTE_CONFIG__.dataSource === "supabase") {
    try {
      const url = new URL(__ROUTENEST_ROUTE_CONFIG__.supabaseUrl);
      if (url.protocol === "https:") origins.add(url.origin);
    } catch {
      // Invalid configuration is rejected by the route client and manifest build.
    }
  }
  return origins;
}

export function isAllowedExtensionNetworkUrl(url: URL): boolean {
  return extensionNetworkAllowlist().has(url.origin);
}
