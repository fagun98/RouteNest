import type {
  AdapterInspection,
  MapDetectionResult,
  MapViewport,
  MountedOverlay,
  SiteMapAdapter,
  Unsubscribe,
} from "../site-adapter";
import {
  findRightmoveMap,
  RIGHTMOVE_MAP_PATH,
  RIGHTMOVE_PROPERTY_PATH,
  RIGHTMOVE_SEARCH_PATH,
} from "./signatures";

class CompanionOnlyHandle implements MountedOverlay {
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
  readonly id = "rightmove";
  readonly displayName = "Rightmove";
  readonly supportedHosts = ["www.rightmove.co.uk"] as const;

  matches(url: URL): boolean {
    return (
      url.hostname === "www.rightmove.co.uk" &&
      (RIGHTMOVE_MAP_PATH.test(url.pathname) ||
        RIGHTMOVE_SEARCH_PATH.test(url.pathname) ||
        RIGHTMOVE_PROPERTY_PATH.test(url.pathname))
    );
  }

  async detectMap(): Promise<MapDetectionResult> {
    const container = findRightmoveMap();
    return {
      container,
      mapFound: Boolean(container),
      iframeStatus: container?.querySelector("iframe") ? "unknown" : "none",
      candidateCount: container ? 1 : 0,
      warnings: container ? [] : ["RouteNest could not find the map."],
    };
  }

  async inspectPage(): Promise<AdapterInspection> {
    const url = new URL(location.href);
    const property = RIGHTMOVE_PROPERTY_PATH.test(url.pathname);
    const search = RIGHTMOVE_SEARCH_PATH.test(url.pathname);
    const mapPage = RIGHTMOVE_MAP_PATH.test(url.pathname);
    const detection = await this.detectMap();
    return {
      siteId: this.id,
      supportedPage: !property && (search || mapPage),
      pageKind: property
        ? "property-detail"
        : search
          ? "search-results"
          : mapPage
            ? "map"
            : "unsupported",
      mapFound: detection.mapFound,
      mapContainerFound: detection.mapFound,
      mapLibrary: "unknown",
      integrationMode: property ? "unsupported" : "companion-map",
      viewportSource: "unavailable-without-host-api",
      iframeStatus: detection.iframeStatus,
      warnings: property
        ? ["RouteNest does not run on property-detail pages."]
        : search
          ? ["Open Rightmove Map view to display bus routes."]
          : [
              "Written permission has not been supplied; routes remain in the companion map.",
            ],
    };
  }

  async detect() {
    const inspection = await this.inspectPage();
    return {
      supported: inspection.supportedPage,
      pageKind: inspection.pageKind,
      mapFound: inspection.mapFound,
      integrationMode: inspection.integrationMode,
      warnings: inspection.warnings,
    };
  }

  async mountOverlay(): Promise<MountedOverlay> {
    return new CompanionOnlyHandle();
  }

  async getViewport(): Promise<MapViewport | null> {
    return null;
  }

  async subscribeViewport(): Promise<Unsubscribe> {
    return () => undefined;
  }

  async refreshDetection(): Promise<void> {
    await this.detectMap();
  }

  async destroy(): Promise<void> {}
}
