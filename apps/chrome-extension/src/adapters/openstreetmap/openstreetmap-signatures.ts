import type { AdapterPageKind } from "../contracts/site-map-adapter";

export const OPENSTREETMAP_HOSTS = [
  "www.openstreetmap.org",
  "openstreetmap.org",
] as const;
export const OPENSTREETMAP_MAP_SELECTORS = [".leaflet-container"] as const;

export function classifyOpenStreetMapPage(url: URL): AdapterPageKind {
  return url.pathname.startsWith("/edit") ? "edit" : "map";
}
