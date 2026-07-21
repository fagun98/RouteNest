import type {
  AdapterDetectionResult,
  MapViewport,
  OverlayHandle,
  OverlayMountOptions,
  SiteMapAdapter,
} from "../site-adapter";
import {
  findRightmoveMap,
  RIGHTMOVE_MAP_PATH,
  RIGHTMOVE_PROPERTY_PATH,
  RIGHTMOVE_SEARCH_PATH,
} from "./signatures";

class CompanionOnlyHandle implements OverlayHandle {
  updateState() {}
  updateViewport() {}
  fitSelectedRoutes() {}
  diagnostics() {
    return {
      overlayWidth: 0,
      overlayHeight: 0,
      hostWidth: 0,
      hostHeight: 0,
      activeObservers: 0,
      activeListeners: 0,
    };
  }
  destroy() {}
}

export class RightmoveAdapter implements SiteMapAdapter {
  readonly siteId = "rightmove";
  readonly displayName = "Rightmove";

  matches(url: URL): boolean {
    return (
      url.hostname === "www.rightmove.co.uk" &&
      (RIGHTMOVE_MAP_PATH.test(url.pathname) ||
        RIGHTMOVE_SEARCH_PATH.test(url.pathname) ||
        RIGHTMOVE_PROPERTY_PATH.test(url.pathname))
    );
  }

  async detect(): Promise<AdapterDetectionResult> {
    const url = new URL(location.href);
    if (RIGHTMOVE_PROPERTY_PATH.test(url.pathname)) {
      return {
        supported: false,
        pageKind: "property-detail",
        mapFound: false,
        integrationMode: "unsupported",
        warnings: ["RouteNest does not run on property-detail pages."],
      };
    }
    if (RIGHTMOVE_SEARCH_PATH.test(url.pathname)) {
      return {
        supported: true,
        pageKind: "search-results",
        mapFound: false,
        integrationMode: "companion-map",
        warnings: ["Open Rightmove Map view to display bus routes."],
      };
    }
    const map = findRightmoveMap();
    return {
      supported: RIGHTMOVE_MAP_PATH.test(url.pathname),
      pageKind: RIGHTMOVE_MAP_PATH.test(url.pathname) ? "map" : "unsupported",
      mapFound: Boolean(map),
      integrationMode: "companion-map",
      warnings: map
        ? [
            "Written permission has not been supplied; routes remain in the companion map.",
          ]
        : ["RouteNest could not find the map."],
    };
  }

  async mount(options: OverlayMountOptions): Promise<OverlayHandle> {
    void options;
    return new CompanionOnlyHandle();
  }

  async getViewport(): Promise<MapViewport | null> {
    return null;
  }

  async subscribeViewport(): Promise<() => void> {
    return () => undefined;
  }

  async destroy(): Promise<void> {}
}
