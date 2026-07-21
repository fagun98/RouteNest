import type { RouteMapResponse, SelectedRoute } from "@routenest/contracts";

export type AdapterPageKind =
  "map" | "search-results" | "property-detail" | "unsupported";

export type IntegrationMode =
  "host-map-layer" | "synchronized-overlay" | "companion-map" | "unsupported";

export type AdapterDetectionResult = {
  supported: boolean;
  pageKind: AdapterPageKind;
  mapFound: boolean;
  integrationMode?: IntegrationMode;
  warnings: string[];
};

export type MapViewport = {
  center: [longitude: number, latitude: number];
  zoom?: number;
  bearing?: number;
  pitch?: number;
  bounds?: {
    west: number;
    south: number;
    east: number;
    north: number;
  };
};

export type OverlayRouteState = {
  routes: RouteMapResponse[];
  selected: SelectedRoute[];
  showStops: boolean;
};

export type OverlayMountOptions = {
  container: HTMLElement;
  viewport: MapViewport;
  state: OverlayRouteState;
};

export type OverlayHandle = {
  updateState(state: OverlayRouteState): void;
  updateViewport(viewport: MapViewport): void;
  fitSelectedRoutes(): void;
  diagnostics(): OverlayDiagnostics;
  destroy(): void;
};

export type OverlayDiagnostics = {
  overlayWidth: number;
  overlayHeight: number;
  hostWidth: number;
  hostHeight: number;
  activeObservers: number;
  activeListeners: number;
};

export interface SiteMapAdapter {
  readonly siteId: string;
  readonly displayName: string;

  matches(url: URL): boolean;
  detect(): Promise<AdapterDetectionResult>;
  mount(options: OverlayMountOptions): Promise<OverlayHandle>;
  getViewport(): Promise<MapViewport | null>;
  subscribeViewport(
    callback: (viewport: MapViewport) => void,
  ): Promise<() => void>;
  destroy(): Promise<void>;
}

export interface ViewportBridge {
  getCurrent(): Promise<MapViewport | null>;
  subscribe(callback: (viewport: MapViewport) => void): () => void;
  destroy(): void;
}
