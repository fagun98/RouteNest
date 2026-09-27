import { SvgRouteOverlay } from "@extension/overlay/svg-route-overlay";
import type {
  AdapterInspection,
  MapDetectionResult,
  MapViewport,
  MountedOverlay,
  OverlayMountContext,
  SiteMapAdapter,
  Unsubscribe,
} from "../site-adapter";

export const SANDBOX_MAP_SELECTOR = "[data-routenest-sandbox-map]";

export function readSandboxViewport(element: HTMLElement): MapViewport | null {
  const longitude = Number(element.dataset.centerLongitude);
  const latitude = Number(element.dataset.centerLatitude);
  const zoom = Number(element.dataset.zoom);
  const bearing = Number(element.dataset.bearing ?? 0);
  const pitch = Number(element.dataset.pitch ?? 0);
  if (
    !Number.isFinite(longitude) ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(zoom) ||
    longitude < -180 ||
    longitude > 180 ||
    latitude < -90 ||
    latitude > 90
  ) {
    return null;
  }
  return {
    center: [longitude, latitude],
    zoom,
    bearing,
    pitch,
    timestamp: Date.now(),
  };
}

export class SandboxAdapter implements SiteMapAdapter {
  readonly id = "sandbox";
  readonly displayName = "Local sandbox";
  readonly supportedHosts = ["127.0.0.1:4173"] as const;
  private overlay: MountedOverlay | null = null;
  private unsubscribe: Unsubscribe | null = null;

  matches(url: URL): boolean {
    return (
      url.origin === "http://127.0.0.1:4173" &&
      !url.pathname.startsWith("/adapters/") &&
      !url.pathname.startsWith("/engines/")
    );
  }

  async detectMap(): Promise<MapDetectionResult> {
    const container = document.querySelector<HTMLElement>(SANDBOX_MAP_SELECTOR);
    const mapFound = Boolean(
      container && container.getBoundingClientRect().width > 0,
    );
    return {
      container,
      mapFound,
      iframeStatus: "none",
      candidateCount: mapFound ? 1 : 0,
      warnings: mapFound ? [] : ["RouteNest could not find the sandbox map."],
    };
  }

  async inspectPage(): Promise<AdapterInspection> {
    const detection = await this.detectMap();
    return {
      siteId: this.id,
      supportedPage: true,
      pageKind: "map",
      mapFound: detection.mapFound,
      mapContainerFound: detection.mapFound,
      mapLibrary: "unknown",
      integrationMode: "synchronized-transparent-overlay",
      viewportSource: "sandbox-events",
      iframeStatus: "none",
      warnings: detection.warnings,
    };
  }

  async mountOverlay(options: OverlayMountContext): Promise<MountedOverlay> {
    this.overlay?.destroy();
    this.overlay = new SvgRouteOverlay(options);
    return this.overlay;
  }

  async getViewport(): Promise<MapViewport | null> {
    const map = document.querySelector<HTMLElement>(SANDBOX_MAP_SELECTOR);
    return map ? readSandboxViewport(map) : null;
  }

  async subscribeViewport(
    callback: (viewport: MapViewport) => void,
  ): Promise<Unsubscribe> {
    this.unsubscribe?.();
    const map = document.querySelector<HTMLElement>(SANDBOX_MAP_SELECTOR);
    if (!map) return () => undefined;
    let frame: number | null = null;
    const publish = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        const viewport = readSandboxViewport(map);
        if (viewport) callback(viewport);
      });
    };
    const observer = new MutationObserver(publish);
    observer.observe(map, {
      attributes: true,
      attributeFilter: [
        "data-center-longitude",
        "data-center-latitude",
        "data-zoom",
        "data-bearing",
        "data-pitch",
      ],
    });
    map.addEventListener("routenest:sandbox-viewport", publish);
    this.unsubscribe = () => {
      observer.disconnect();
      map.removeEventListener("routenest:sandbox-viewport", publish);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
    return this.unsubscribe;
  }

  async refreshDetection(): Promise<void> {
    await this.detectMap();
  }

  async destroy(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.overlay?.destroy();
    this.overlay = null;
  }
}
