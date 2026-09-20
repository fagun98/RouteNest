import {
  allLinePositions,
  buildRouteCollections,
} from "@routenest/route-rendering";
import maplibregl, {
  type GeoJSONSource,
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
import type {
  MapViewport,
  MountedOverlay,
  OverlayDiagnostics,
  OverlayMountContext,
  OverlayRouteState,
} from "../contracts/site-map-adapter";
import { fitViewport } from "@extension/overlay/projection";
import { SvgRouteOverlay } from "@extension/overlay/svg-route-overlay";
import { createShadowOverlayRoot } from "./shadow-overlay-root";

const EMPTY_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [],
};

let activeMapInstances = 0;

export function activeTransparentMapCount(): number {
  return activeMapInstances;
}

export class TransparentMapLibreOverlay implements MountedOverlay {
  private state: OverlayRouteState;
  private viewport: MapViewport;
  private map: MapLibreMap | null = null;
  private fallback: SvgRouteOverlay | null = null;
  private readonly rootParts: ReturnType<typeof createShadowOverlayRoot> | null;
  private readonly resizeObserver: ResizeObserver | null;
  private frame: number | null = null;
  private destroyed = false;
  private loaded = false;
  private listenerCount = 0;

  constructor(private readonly context: OverlayMountContext) {
    this.state = context.state;
    this.viewport = context.viewport;
    let rootParts: ReturnType<typeof createShadowOverlayRoot> | null = null;
    let observer: ResizeObserver | null = null;
    try {
      rootParts = createShadowOverlayRoot(context.container);
      this.map = new maplibregl.Map({
        container: rootParts.mapContainer,
        style: EMPTY_STYLE,
        center: context.viewport.center,
        zoom: context.viewport.zoom,
        bearing: context.viewport.bearing,
        pitch: context.viewport.pitch,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
      });
      activeMapInstances += 1;
      this.map.once("load", () => {
        if (this.destroyed || !this.map) return;
        this.loaded = true;
        this.installLayers();
        this.render();
      });
      observer = new ResizeObserver(this.schedulePosition);
      observer.observe(context.container);
      window.addEventListener("scroll", this.schedulePosition, true);
      window.addEventListener("resize", this.schedulePosition);
      document.addEventListener("visibilitychange", this.schedulePosition);
      this.listenerCount = 3;
    } catch {
      rootParts?.root.remove();
      this.map?.remove();
      if (this.map) activeMapInstances = Math.max(0, activeMapInstances - 1);
      this.map = null;
      this.fallback = new SvgRouteOverlay(context);
    }
    this.rootParts = rootParts;
    this.resizeObserver = observer;
  }

  private installLayers() {
    if (!this.map || this.map.getSource("routenest-routes")) return;
    this.map.addSource("routenest-routes", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    this.map.addSource("routenest-stops", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    this.map.addLayer({
      id: "routenest-route-casing",
      type: "line",
      source: "routenest-routes",
      paint: { "line-color": "#ffffff", "line-width": 7, "line-opacity": 0.94 },
    });
    this.map.addLayer({
      id: "routenest-route-lines",
      type: "line",
      source: "routenest-routes",
      filter: ["!=", ["get", "direction"], "outbound"],
      paint: {
        "line-color": ["get", "color"],
        "line-width": 4,
        "line-opacity": 0.97,
      },
    });
    this.map.addLayer({
      id: "routenest-route-outbound",
      type: "line",
      source: "routenest-routes",
      filter: ["==", ["get", "direction"], "outbound"],
      paint: {
        "line-color": ["get", "color"],
        "line-width": 4,
        "line-opacity": 0.97,
        "line-dasharray": [2, 1.4],
      },
    });
    this.map.addLayer({
      id: "routenest-route-stops",
      type: "circle",
      source: "routenest-stops",
      paint: {
        "circle-radius": 4,
        "circle-color": "#ffffff",
        "circle-stroke-color": ["get", "color"],
        "circle-stroke-width": 2,
      },
    });
  }

  private render() {
    if (this.fallback) {
      this.fallback.updateState(this.state);
      return;
    }
    if (!this.loaded || !this.map || !this.rootParts) return;
    const collections = buildRouteCollections(
      this.state.routes,
      this.state.selected,
      this.state.showStops,
    );
    (this.map.getSource("routenest-routes") as GeoJSONSource).setData(
      collections.lines,
    );
    (this.map.getSource("routenest-stops") as GeoJSONSource).setData(
      collections.stops,
    );
    this.rootParts.root.dataset.routeCount = String(
      collections.lines.features.length,
    );
    this.rootParts.root.dataset.stopCount = String(
      collections.stops.features.length,
    );
    this.rootParts.root.dataset.renderMode = "maplibre";
    this.rootParts.root.dataset.renderVersion = String(Date.now());
  }

  private readonly schedulePosition = () => {
    if (this.destroyed || this.frame !== null) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = null;
      this.rootParts?.position();
      this.map?.resize();
    });
  };

  updateState(state: OverlayRouteState): void {
    this.state = state;
    this.render();
  }

  updateViewport(viewport: MapViewport): void {
    this.viewport = viewport;
    if (this.fallback) {
      this.fallback.updateViewport(viewport);
      return;
    }
    this.map?.jumpTo({
      center: viewport.center,
      zoom: viewport.zoom,
      bearing: viewport.bearing,
      pitch: viewport.pitch,
    });
    if (this.rootParts) {
      this.rootParts.root.dataset.viewport = [
        viewport.zoom,
        viewport.center[1],
        viewport.center[0],
      ].join("/");
      this.rootParts.root.dataset.lastViewportEvent = String(
        viewport.timestamp,
      );
    }
  }

  fitSelectedRoutes(): void {
    if (this.fallback) {
      this.fallback.fitSelectedRoutes();
      return;
    }
    const rect = this.context.container.getBoundingClientRect();
    const collections = buildRouteCollections(
      this.state.routes,
      this.state.selected,
      this.state.showStops,
    );
    const fitted = fitViewport(
      allLinePositions(collections),
      rect.width,
      rect.height,
    );
    if (!fitted || !this.context.container.dataset.routenestAdapterMap) return;
    this.context.container.dataset.centerLongitude = String(fitted.center[0]);
    this.context.container.dataset.centerLatitude = String(fitted.center[1]);
    this.context.container.dataset.zoom = String(fitted.zoom);
    this.context.container.dispatchEvent(
      new CustomEvent("routenest:fixture-viewport", { bubbles: true }),
    );
  }

  diagnostics(): OverlayDiagnostics {
    if (this.fallback) {
      return {
        ...this.fallback.diagnostics(),
        mapInstanceCount: activeMapInstances,
        renderMode: "svg-fallback",
      };
    }
    const host = this.context.container.getBoundingClientRect();
    const overlay = this.rootParts?.root.getBoundingClientRect();
    return {
      overlayWidth: overlay?.width ?? 0,
      overlayHeight: overlay?.height ?? 0,
      hostWidth: host.width,
      hostHeight: host.height,
      activeObservers: this.destroyed ? 0 : 1,
      activeListeners: this.destroyed ? 0 : this.listenerCount,
      mapInstanceCount: activeMapInstances,
      routeCount: Number(this.rootParts?.root.dataset.routeCount ?? 0),
      stopCount: Number(this.rootParts?.root.dataset.stopCount ?? 0),
      renderMode: "maplibre",
      lastViewportEvent: this.viewport.timestamp,
      pixelDrift: null,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.fallback?.destroy();
    this.fallback = null;
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.resizeObserver?.disconnect();
    window.removeEventListener("scroll", this.schedulePosition, true);
    window.removeEventListener("resize", this.schedulePosition);
    document.removeEventListener("visibilitychange", this.schedulePosition);
    if (this.map) {
      this.map.remove();
      activeMapInstances = Math.max(0, activeMapInstances - 1);
    }
    this.map = null;
    this.listenerCount = 0;
    this.rootParts?.root.remove();
  }
}
