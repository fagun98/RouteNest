import type { SupportedSiteId } from "../contracts/site-map-adapter";

export const SITE_HOST_PERMISSIONS: Record<SupportedSiteId, readonly string[]> =
  {
    osmapp: ["https://osmapp.org/*", "https://www.osmapp.org/*"],
    wheelmap: ["https://wheelmap.org/*", "https://www.wheelmap.org/*"],
    openstreetbrowser: [
      "https://openstreetbrowser.org/*",
      "https://www.openstreetbrowser.org/*",
    ],
    openstreetmap: [
      "https://openstreetmap.org/*",
      "https://www.openstreetmap.org/*",
    ],
    openrailwaymap: [
      "https://openrailwaymap.org/*",
      "https://www.openrailwaymap.org/*",
      "https://openrailwaymap.app/*",
    ],
  };

export const SUPPORTED_SITE_IDS = Object.freeze([
  "osmapp",
  "wheelmap",
  "openstreetbrowser",
  "openstreetmap",
  "openrailwaymap",
] as const satisfies readonly SupportedSiteId[]);

export const SITE_DISPLAY_NAMES: Record<SupportedSiteId, string> = {
  osmapp: "OsmAPP",
  wheelmap: "Wheelmap",
  openstreetbrowser: "OpenStreetBrowser",
  openstreetmap: "OpenStreetMap",
  openrailwaymap: "OpenRailwayMap",
};

export function siteIdForUrl(url: URL): SupportedSiteId | null {
  const hostname = url.hostname;
  if (hostname === "osmapp.org" || hostname === "www.osmapp.org") {
    return "osmapp";
  }
  if (hostname === "wheelmap.org" || hostname === "www.wheelmap.org") {
    return "wheelmap";
  }
  if (
    hostname === "openstreetbrowser.org" ||
    hostname === "www.openstreetbrowser.org"
  ) {
    return "openstreetbrowser";
  }
  if (
    hostname === "openstreetmap.org" ||
    hostname === "www.openstreetmap.org"
  ) {
    return "openstreetmap";
  }
  if (
    hostname === "openrailwaymap.org" ||
    hostname === "www.openrailwaymap.org" ||
    hostname === "openrailwaymap.app"
  ) {
    return "openrailwaymap";
  }
  const fixture =
    url.hostname === "127.0.0.1" || url.hostname === "localhost"
      ? url.pathname.match(
          /^\/adapters\/(osmapp|wheelmap|openstreetbrowser|openstreetmap|openrailwaymap)(?:\/|$)/,
        )
      : null;
  return (fixture?.[1] as SupportedSiteId | undefined) ?? null;
}

export function adapterBuildEnabled(siteId: SupportedSiteId): boolean {
  return {
    osmapp: __ROUTENEST_FLAGS__.enableOsmappAdapter,
    wheelmap: __ROUTENEST_FLAGS__.enableWheelmapAdapter,
    openstreetbrowser: __ROUTENEST_FLAGS__.enableOpenStreetBrowserAdapter,
    openstreetmap: __ROUTENEST_FLAGS__.enableOpenStreetMapAdapter,
    openrailwaymap: __ROUTENEST_FLAGS__.enableOpenRailwayMapAdapter,
  }[siteId];
}
