import type {
  AdapterInspection,
  MapDetectionResult,
  MapViewport,
  MountedOverlay,
  OverlayMountContext,
  SiteMapAdapter,
  Unsubscribe,
} from "../contracts/site-map-adapter";
import { findLargestVisibleMap } from "../shared/container-tracker";
import { detectIframeStatus } from "../shared/iframe-detector";
import { detectMapLibrary } from "../shared/map-library-detector";
import { ProjectedRouteOverlay } from "@extension/overlay/projected-route-overlay";
import { PageMapBridge, type PageMapCapability } from "./page-map-bridge";

const SELECTORS = [
  "[data-routenest-engine-map-id]",
  ".leaflet-container",
  ".maplibregl-map",
  ".mapboxgl-map",
  ".gm-style",
  ".ol-viewport",
];

export class GenericMapAdapter implements SiteMapAdapter {
  readonly id = "generic" as const;
  readonly displayName = "Web map";
  readonly supportedHosts: readonly string[] = [];
  private bridge = new PageMapBridge();
  private selected: PageMapCapability | null = null;
  private detection: MapDetectionResult | null = null;
  private overlay: MountedOverlay | null = null;
  matches(url: URL) {
    return url.protocol === "https:" || url.protocol === "http:";
  }

  async detectMap(): Promise<MapDetectionResult> {
    const maps = await this.bridge.discover();
    // Prefer containers positively linked to an accessible page map instance.
    // Structural selectors are detection-only fallbacks and must not displace
    // an accessible container with a nested library element.
    const accessible = findLargestVisibleMap([
      "[data-routenest-engine-map-id]",
    ]);
    const found = accessible.container
      ? accessible
      : findLargestVisibleMap(SELECTORS);
    const id = found.container?.dataset.routenestEngineMapId;
    this.selected = maps.find((map) => map.id === id) ?? null;
    this.detection = {
      container: found.container,
      mapFound: Boolean(found.container),
      iframeStatus: detectIframeStatus(found.container),
      candidateCount: found.candidateCount,
      warnings: found.warnings,
    };
    return this.detection;
  }

  async inspectPage(): Promise<AdapterInspection> {
    const detection = await this.detectMap();
    const observed =
      this.selected?.engine ?? detectMapLibrary(detection.container);
    const capabilities = {
      instanceAccessible: Boolean(this.selected?.instanceAccessible),
      viewportReadable: Boolean(this.selected?.viewportReadable),
      projectionUsable: Boolean(this.selected?.projectionUsable),
    };
    const integrationMode =
      capabilities.viewportReadable && capabilities.projectionUsable
        ? "synchronized-transparent-overlay"
        : capabilities.viewportReadable
          ? "companion-map"
          : "companion-map";
    const warnings = [...detection.warnings];
    if (!detection.mapFound)
      warnings.push("No visible supported map was found.");
    else if (!capabilities.instanceAccessible)
      warnings.push(
        "The map library was recognized, but its public map instance is not accessible.",
      );
    else if (!capabilities.projectionUsable)
      warnings.push(
        "This map view cannot be aligned safely; routes are shown in the companion map.",
      );
    return {
      siteId: this.id,
      supportedPage: detection.mapFound,
      pageKind: detection.mapFound ? "map" : "unsupported",
      mapFound: detection.mapFound,
      mapContainerFound: detection.mapFound,
      mapLibrary: observed,
      integrationMode,
      viewportSource: capabilities.viewportReadable
        ? "public-host-api"
        : "unavailable",
      iframeStatus: detection.iframeStatus,
      warnings,
      capabilities,
    };
  }
  async getViewport(): Promise<MapViewport | null> {
    return this.selected ? this.bridge.viewport(this.selected.id) : null;
  }
  async mountOverlay(context: OverlayMountContext): Promise<MountedOverlay> {
    this.overlay?.destroy();
    if (!this.selected) throw new Error("Map instance unavailable");
    this.overlay = new ProjectedRouteOverlay({
      ...context,
      project: (positions) => this.bridge.project(this.selected!.id, positions),
    });
    return this.overlay;
  }
  async subscribeViewport(
    callback: (viewport: MapViewport) => void,
  ): Promise<Unsubscribe> {
    const id = this.selected?.id;
    if (!id) return () => undefined;
    return this.bridge.subscribe((nextId, viewport) => {
      if (nextId === id) callback(viewport);
    });
  }
  async refreshDetection() {
    await this.detectMap();
  }
  async destroy() {
    this.overlay?.destroy();
    this.overlay = null;
    this.bridge.destroy();
    this.selected = null;
    this.detection = null;
  }
}
