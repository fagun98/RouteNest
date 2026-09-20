import { HostedSiteAdapter } from "../shared/hosted-site-adapter";
import { OSMAPP_HOSTS, OSMAPP_MAP_SELECTORS } from "./osmapp-signatures";
import { readOsmappUrlViewport } from "./osmapp-viewport-bridge";

export class OsmappAdapter extends HostedSiteAdapter {
  constructor() {
    super({
      id: "osmapp",
      displayName: "OsmAPP",
      supportedHosts: OSMAPP_HOSTS,
      mapSelectors: OSMAPP_MAP_SELECTORS,
      expectedLibrary: "maplibre",
      liveIntegrationMode: "url-synchronized-overlay",
      liveViewportSource: "public-url-hash",
      parseLiveViewport: readOsmappUrlViewport,
    });
  }
}
