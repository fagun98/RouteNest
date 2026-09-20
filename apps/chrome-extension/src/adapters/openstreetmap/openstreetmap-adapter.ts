import { HostedSiteAdapter } from "../shared/hosted-site-adapter";
import {
  classifyOpenStreetMapPage,
  OPENSTREETMAP_HOSTS,
  OPENSTREETMAP_MAP_SELECTORS,
} from "./openstreetmap-signatures";
import { readOpenStreetMapUrlViewport } from "./openstreetmap-viewport-bridge";

export class OpenStreetMapAdapter extends HostedSiteAdapter {
  constructor() {
    super({
      id: "openstreetmap",
      displayName: "OpenStreetMap.org",
      supportedHosts: OPENSTREETMAP_HOSTS,
      mapSelectors: OPENSTREETMAP_MAP_SELECTORS,
      expectedLibrary: "leaflet",
      liveIntegrationMode: "url-synchronized-overlay",
      liveViewportSource: "public-url-hash",
      parseLiveViewport: readOpenStreetMapUrlViewport,
      classifyPage: classifyOpenStreetMapPage,
    });
  }
}
