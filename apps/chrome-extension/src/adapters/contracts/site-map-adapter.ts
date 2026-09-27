import type { RouteMapResponse, SelectedRoute } from "@routenest/contracts";
import type {
  AdapterInspection,
  AdapterPageKind,
  IntegrationMode,
  MapDetectionResult,
  MapLibrary,
} from "./adapter-detection";
import type {
  GeoBounds,
  MapViewport,
  Unsubscribe,
  ViewportBridge,
} from "./viewport-bridge";

export type SupportedSiteId =
  | "osmapp"
  | "wheelmap"
  | "openstreetbrowser"
  | "openstreetmap"
  | "openrailwaymap";

export type SiteId = SupportedSiteId | "generic" | "sandbox" | "rightmove";

export type OverlayRouteState = {
  routes: RouteMapResponse[];
  selected: SelectedRoute[];
  showStops: boolean;
};

export type OverlayMountContext = {
  container: HTMLElement;
  viewport: MapViewport;
  state: OverlayRouteState;
  project?: (
    positions: Array<[number, number]>,
  ) => Promise<Array<[number, number]> | null>;
};

export type OverlayDiagnostics = {
  overlayWidth: number;
  overlayHeight: number;
  hostWidth: number;
  hostHeight: number;
  activeObservers: number;
  activeListeners: number;
  mapInstanceCount?: number;
  routeCount?: number;
  stopCount?: number;
  renderMode?: "maplibre" | "svg-fallback" | "host-projection";
  lastViewportEvent?: number;
  pixelDrift?: number | null;
};

export type MountedOverlay = {
  updateState(state: OverlayRouteState): void;
  updateViewport(viewport: MapViewport): void;
  fitSelectedRoutes(): void;
  diagnostics(): OverlayDiagnostics;
  destroy(): void;
};

export type FitRouteResult = {
  fitted: boolean;
  reason?: string;
};

export interface SiteMapAdapter {
  readonly id: SiteId;
  readonly displayName: string;
  readonly supportedHosts: readonly string[];

  matches(url: URL): boolean;
  inspectPage(): Promise<AdapterInspection>;
  detectMap(): Promise<MapDetectionResult>;
  mountOverlay(context: OverlayMountContext): Promise<MountedOverlay>;
  getViewport(): Promise<MapViewport | null>;
  subscribeViewport(
    callback: (viewport: MapViewport) => void,
  ): Promise<Unsubscribe>;
  fitSelectedRoutes?(bounds: GeoBounds): Promise<FitRouteResult>;
  refreshDetection(): Promise<void>;
  destroy(): Promise<void>;
}

export type {
  AdapterInspection,
  AdapterPageKind,
  GeoBounds,
  IntegrationMode,
  MapDetectionResult,
  MapLibrary,
  MapViewport,
  Unsubscribe,
  ViewportBridge,
};

export type OverlayHandle = MountedOverlay;
export type OverlayMountOptions = OverlayMountContext;
