import type {
  AdapterDetectionResult,
  MapViewport,
  OverlayHandle,
  OverlayMountOptions,
  SiteMapAdapter,
} from "../site-adapter";
import { SvgRouteOverlay } from "@extension/overlay/svg-route-overlay";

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
  return { center: [longitude, latitude], zoom, bearing, pitch };
}

export class SandboxAdapter implements SiteMapAdapter {
  readonly siteId = "sandbox";
  readonly displayName = "Local sandbox";
  private overlay: OverlayHandle | null = null;
  private unsubscribe: (() => void) | null = null;

  matches(url: URL): boolean {
    return url.origin === "http://127.0.0.1:4173";
  }

  async detect(): Promise<AdapterDetectionResult> {
    const map = document.querySelector<HTMLElement>(SANDBOX_MAP_SELECTOR);
    return {
      supported: true,
      pageKind: "map",
      mapFound: Boolean(map && map.getBoundingClientRect().width > 0),
      integrationMode: "synchronized-overlay",
      warnings: [],
    };
  }

  async mount(options: OverlayMountOptions): Promise<OverlayHandle> {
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
  ): Promise<() => void> {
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

  async destroy(): Promise<void> {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.overlay?.destroy();
    this.overlay = null;
  }
}
