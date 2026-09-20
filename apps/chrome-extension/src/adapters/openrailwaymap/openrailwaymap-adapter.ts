import { HostedSiteAdapter } from "../shared/hosted-site-adapter";
import {
  OPENRAILWAYMAP_HOSTS,
  OPENRAILWAYMAP_MAP_SELECTORS,
} from "./openrailwaymap-signatures";
import { readOpenRailwayMapUrlViewport } from "./openrailwaymap-viewport-bridge";

export class OpenRailwayMapAdapter extends HostedSiteAdapter {
  constructor() {
    super({
      id: "openrailwaymap",
      displayName: "OpenRailwayMap",
      supportedHosts: OPENRAILWAYMAP_HOSTS,
      mapSelectors: OPENRAILWAYMAP_MAP_SELECTORS,
      expectedLibrary: "leaflet",
      liveIntegrationMode: "companion-map",
      liveViewportSource: "unavailable-without-host-api",
      parseLiveViewport: readOpenRailwayMapUrlViewport,
    });
  }
}
