import type { SupportedSiteId } from "../contracts/site-map-adapter";
import { siteIdForUrl } from "../shared/permission-gate";

export function matchSupportedHost(url: URL): SupportedSiteId | null {
  return siteIdForUrl(url);
}
