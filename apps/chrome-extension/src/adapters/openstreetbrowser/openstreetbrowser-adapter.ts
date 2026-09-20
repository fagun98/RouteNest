import { HostedSiteAdapter } from "../shared/hosted-site-adapter";
import {
  OPENSTREETBROWSER_HOSTS,
  OPENSTREETBROWSER_MAP_SELECTORS,
} from "./openstreetbrowser-signatures";
import { readOpenStreetBrowserUrlViewport } from "./openstreetbrowser-viewport-bridge";

export class OpenStreetBrowserAdapter extends HostedSiteAdapter {
  constructor() {
    super({
      id: "openstreetbrowser",
      displayName: "OpenStreetBrowser",
      supportedHosts: OPENSTREETBROWSER_HOSTS,
      mapSelectors: OPENSTREETBROWSER_MAP_SELECTORS,
      expectedLibrary: "leaflet",
      liveIntegrationMode: "url-synchronized-overlay",
      liveViewportSource: "public-url-hash",
      parseLiveViewport: readOpenStreetBrowserUrlViewport,
    });
  }
}
