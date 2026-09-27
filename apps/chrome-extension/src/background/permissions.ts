export const RIGHTMOVE_ORIGIN_PATTERN =
  "https://www.rightmove.co.uk/*" as const;
import { siteIdForUrl } from "@extension/adapters/shared/permission-gate";

export function rightmovePageKind(url: URL) {
  if (url.hostname !== "www.rightmove.co.uk") return "unsupported" as const;
  if (/^\/properties\/\d+/.test(url.pathname)) {
    return "property-detail" as const;
  }
  if (/^\/property-to-rent\/map\.html/.test(url.pathname)) {
    return "map" as const;
  }
  if (/^\/property-to-rent\/(find|search)\.html/.test(url.pathname)) {
    return "search-results" as const;
  }
  return "unsupported" as const;
}

export function sandboxMatches(url: URL): boolean {
  return (
    url.origin === "http://127.0.0.1:4173" &&
    !url.pathname.startsWith("/adapters/") &&
    !url.pathname.startsWith("/engines/")
  );
}

export function isSupportedUrl(url: URL): boolean {
  return (
    sandboxMatches(url) ||
    rightmovePageKind(url) !== "unsupported" ||
    siteIdForUrl(url) !== null
  );
}

export function canInjectRightmove(options: {
  buildEnabled: boolean;
  runtimeEnabled: boolean;
  permissionGranted: boolean;
  production: boolean;
  permissionCleared: boolean;
}): boolean {
  return (
    options.buildEnabled &&
    options.runtimeEnabled &&
    options.permissionGranted &&
    (!options.production || options.permissionCleared)
  );
}
