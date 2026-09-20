import { HostedSiteAdapter } from "../shared/hosted-site-adapter";
import { WHEELMAP_HOSTS, WHEELMAP_MAP_SELECTORS } from "./wheelmap-signatures";
import { readWheelmapUrlViewport } from "./wheelmap-viewport-bridge";

export class WheelmapAdapter extends HostedSiteAdapter {
  constructor() {
    super({
      id: "wheelmap",
      displayName: "Wheelmap",
      supportedHosts: WHEELMAP_HOSTS,
      mapSelectors: WHEELMAP_MAP_SELECTORS,
      expectedLibrary: "leaflet",
      liveIntegrationMode: "companion-map",
      liveViewportSource: "unavailable-without-host-api",
      parseLiveViewport: readWheelmapUrlViewport,
    });
  }
}
