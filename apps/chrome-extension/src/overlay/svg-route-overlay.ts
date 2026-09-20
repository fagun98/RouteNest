import {
  allLinePositions,
  buildRouteCollections,
  type RouteCollections,
} from "@routenest/route-rendering";
import type { LineString, MultiLineString, Position } from "geojson";
import type {
  MapViewport,
  OverlayDiagnostics,
  OverlayHandle,
  OverlayMountOptions,
  OverlayRouteState,
} from "@extension/adapters/site-adapter";
import { fitViewport, projectPosition } from "./projection";
import { OVERLAY_ROOT_ID } from "@extension/adapters/shared/shadow-overlay-root";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function geometryLines(geometry: LineString | MultiLineString): Position[][] {
  return geometry.type === "LineString"
    ? [geometry.coordinates]
    : geometry.coordinates;
}

export class SvgRouteOverlay implements OverlayHandle {
  private readonly root: HTMLDivElement;
  private readonly svg: SVGSVGElement;
  private readonly resizeObserver: ResizeObserver;
  private state: OverlayRouteState;
  private viewport: MapViewport;
  private frame: number | null = null;
  private destroyed = false;
  private listenerCount = 0;

  constructor(private readonly options: OverlayMountOptions) {
    this.state = options.state;
    this.viewport = options.viewport;
    this.root = document.createElement("div");
    document.getElementById(OVERLAY_ROOT_ID)?.remove();
    this.root.id = OVERLAY_ROOT_ID;
    this.root.dataset.routenestOverlayRoot = "true";
    this.root.setAttribute("aria-hidden", "true");
    Object.assign(this.root.style, {
      position: "fixed",
      pointerEvents: "none",
      overflow: "hidden",
      zIndex: "450",
      contain: "strict",
    });
    const shadow = this.root.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      svg { display: block; width: 100%; height: 100%; overflow: hidden; }
      path { vector-effect: non-scaling-stroke; fill: none; stroke-linecap: round; stroke-linejoin: round; }
      .route-casing { stroke: #fff; stroke-width: 7; opacity: .94; }
      .route-line { stroke-width: 4; opacity: .96; }
      .route-line.outbound { stroke-dasharray: 8 5; }
      circle { fill: #fff; stroke-width: 2.5; vector-effect: non-scaling-stroke; }
    `;
    this.svg = document.createElementNS(SVG_NAMESPACE, "svg");
    this.svg.dataset.routenestRouteOverlay = "true";
    shadow.append(style, this.svg);
    document.documentElement.append(this.root);

    this.resizeObserver = new ResizeObserver(() => this.scheduleRender());
    this.resizeObserver.observe(options.container);
    window.addEventListener("scroll", this.scheduleRender, true);
    window.addEventListener("resize", this.scheduleRender);
    document.addEventListener("visibilitychange", this.scheduleRender);
    this.listenerCount = 3;
    this.render();
  }

  private readonly scheduleRender = () => {
    if (this.destroyed || this.frame !== null) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = null;
      this.render();
    });
  };

  private positionRoot(): { width: number; height: number } {
    const rect = this.options.container.getBoundingClientRect();
    Object.assign(this.root.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${Math.max(0, rect.width)}px`,
      height: `${Math.max(0, rect.height)}px`,
      display: rect.width > 0 && rect.height > 0 ? "block" : "none",
    });
    this.svg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);
    return { width: rect.width, height: rect.height };
  }

  private pathData(
    positions: Position[],
    width: number,
    height: number,
  ): string {
    return positions
      .map((position, index) => {
        const [x, y] = projectPosition(position, this.viewport, width, height);
        return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(" ");
  }

  private renderCollections(
    collections: RouteCollections,
    width: number,
    height: number,
  ) {
    const fragment = document.createDocumentFragment();
    for (const feature of collections.lines.features) {
      for (const positions of geometryLines(feature.geometry)) {
        const pathData = this.pathData(positions, width, height);
        const casing = document.createElementNS(SVG_NAMESPACE, "path");
        casing.setAttribute("d", pathData);
        casing.setAttribute("class", "route-casing");
        const line = document.createElementNS(SVG_NAMESPACE, "path");
        line.setAttribute("d", pathData);
        line.setAttribute(
          "class",
          `route-line ${feature.properties.direction === "outbound" ? "outbound" : "inbound"}`,
        );
        line.setAttribute("stroke", feature.properties.color);
        line.dataset.lineId = feature.properties.lineId;
        line.dataset.geometrySource = feature.properties.geometrySource;
        fragment.append(casing, line);
      }
    }
    for (const stop of collections.stops.features) {
      const [x, y] = projectPosition(
        stop.geometry.coordinates,
        this.viewport,
        width,
        height,
      );
      const circle = document.createElementNS(SVG_NAMESPACE, "circle");
      circle.setAttribute("cx", x.toFixed(2));
      circle.setAttribute("cy", y.toFixed(2));
      circle.setAttribute("r", "4");
      circle.setAttribute("stroke", stop.properties.color);
      circle.dataset.lineId = stop.properties.lineId;
      circle.dataset.stop = "true";
      fragment.append(circle);
    }
    this.svg.replaceChildren(fragment);
  }

  private render() {
    if (this.destroyed) return;
    const { width, height } = this.positionRoot();
    const collections = buildRouteCollections(
      this.state.routes,
      this.state.selected,
      this.state.showStops,
    );
    this.renderCollections(collections, width, height);
    this.root.dataset.routeCount = String(collections.lines.features.length);
    this.root.dataset.stopCount = String(collections.stops.features.length);
    this.root.dataset.renderMode = "svg-fallback";
    this.root.dataset.renderVersion = String(Date.now());
  }

  updateState(state: OverlayRouteState): void {
    this.state = state;
    this.scheduleRender();
  }

  updateViewport(viewport: MapViewport): void {
    this.viewport = viewport;
    this.scheduleRender();
  }

  fitSelectedRoutes(): void {
    const rect = this.options.container.getBoundingClientRect();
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
    if (!fitted) return;
    this.options.container.dataset.centerLongitude = String(fitted.center[0]);
    this.options.container.dataset.centerLatitude = String(fitted.center[1]);
    this.options.container.dataset.zoom = String(fitted.zoom ?? 10);
    this.options.container.dispatchEvent(
      new CustomEvent("routenest:sandbox-viewport", {
        bubbles: true,
        detail: fitted,
      }),
    );
    this.options.container.dispatchEvent(
      new CustomEvent("routenest:fixture-viewport", { bubbles: true }),
    );
  }

  diagnostics(): OverlayDiagnostics {
    const host = this.options.container.getBoundingClientRect();
    const overlay = this.root.getBoundingClientRect();
    return {
      overlayWidth: overlay.width,
      overlayHeight: overlay.height,
      hostWidth: host.width,
      hostHeight: host.height,
      activeObservers: this.destroyed ? 0 : 1,
      activeListeners: this.destroyed ? 0 : this.listenerCount,
      routeCount: Number(this.root.dataset.routeCount ?? 0),
      stopCount: Number(this.root.dataset.stopCount ?? 0),
      renderMode: "svg-fallback",
      lastViewportEvent: this.viewport.timestamp,
      pixelDrift: null,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    window.removeEventListener("scroll", this.scheduleRender, true);
    window.removeEventListener("resize", this.scheduleRender);
    document.removeEventListener("visibilitychange", this.scheduleRender);
    this.listenerCount = 0;
    this.root.remove();
  }
}
