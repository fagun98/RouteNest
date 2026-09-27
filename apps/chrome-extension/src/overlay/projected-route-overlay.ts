import { buildRouteCollections } from "@routenest/route-rendering";
import type { LineString, MultiLineString, Position } from "geojson";
import type {
  MapViewport,
  OverlayDiagnostics,
  OverlayHandle,
  OverlayMountOptions,
  OverlayRouteState,
} from "@extension/adapters/site-adapter";
import { OVERLAY_ROOT_ID } from "@extension/adapters/shared/shadow-overlay-root";

function lines(geometry: LineString | MultiLineString): Position[][] {
  return geometry.type === "LineString"
    ? [geometry.coordinates]
    : geometry.coordinates;
}

export class ProjectedRouteOverlay implements OverlayHandle {
  private root = document.createElement("div");
  private canvas = document.createElement("canvas");
  private state: OverlayRouteState;
  private viewport: MapViewport;
  private observer: ResizeObserver;
  private frame: number | null = null;
  private generation = 0;
  private destroyed = false;
  private routeCount = 0;
  private stopCount = 0;

  constructor(private options: OverlayMountOptions) {
    if (!options.project) throw new Error("Host projection is required");
    this.state = options.state;
    this.viewport = options.viewport;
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
    style.textContent =
      ":host{all:initial}canvas{display:block;width:100%;height:100%}";
    this.canvas.dataset.routenestRouteOverlay = "true";
    shadow.append(style, this.canvas);
    document.documentElement.append(this.root);
    this.observer = new ResizeObserver(this.schedule);
    this.observer.observe(options.container);
    window.addEventListener("scroll", this.schedule, true);
    window.addEventListener("resize", this.schedule);
    this.schedule();
  }

  private readonly schedule = () => {
    if (this.destroyed || this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      void this.render();
    });
  };

  private transformedContainer(): boolean {
    for (
      let node: HTMLElement | null = this.options.container;
      node;
      node = node.parentElement
    ) {
      const transform = getComputedStyle(node).transform;
      if (transform && transform !== "none") return true;
    }
    return false;
  }

  private async render() {
    if (this.destroyed) return;
    const generation = ++this.generation;
    const rect = this.options.container.getBoundingClientRect();
    if (this.transformedContainer()) {
      this.root.style.display = "none";
      this.root.dataset.projectionValid = "false";
      this.root.dataset.fallbackReason = "transformed-container";
      return;
    }
    Object.assign(this.root.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${Math.max(0, rect.width)}px`,
      height: `${Math.max(0, rect.height)}px`,
      display: rect.width > 0 && rect.height > 0 ? "block" : "none",
    });
    const ratio = Math.min(3, Math.max(1, devicePixelRatio || 1));
    this.canvas.width = Math.round(rect.width * ratio);
    this.canvas.height = Math.round(rect.height * ratio);
    const collections = buildRouteCollections(
      this.state.routes,
      this.state.selected,
      this.state.showStops,
    );
    const flattened: Array<[number, number]> = [];
    const routeLines = collections.lines.features.flatMap((feature) =>
      lines(feature.geometry).map((positions) => {
        const start = flattened.length;
        flattened.push(
          ...positions.map((p) => [p[0], p[1]] as [number, number]),
        );
        return { feature, start, length: positions.length };
      }),
    );
    const stopStart = flattened.length;
    flattened.push(
      ...collections.stops.features.map(
        (f) =>
          [f.geometry.coordinates[0], f.geometry.coordinates[1]] as [
            number,
            number,
          ],
      ),
    );
    const projected = await this.options.project!(flattened);
    if (this.destroyed || generation !== this.generation) return;
    if (!projected || projected.length !== flattened.length) {
      this.root.style.display = "none";
      this.root.dataset.projectionValid = "false";
      return;
    }
    const context = this.canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    const stroke = (
      item: (typeof routeLines)[number],
      color: string,
      width: number,
      dashed: boolean,
    ) => {
      context.beginPath();
      projected
        .slice(item.start, item.start + item.length)
        .forEach(([x, y], i) =>
          i ? context.lineTo(x, y) : context.moveTo(x, y),
        );
      context.strokeStyle = color;
      context.lineWidth = width;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.setLineDash(dashed ? [8, 5] : []);
      context.stroke();
    };
    routeLines.forEach((item) =>
      stroke(item, "rgba(255,255,255,.94)", 7, false),
    );
    routeLines.forEach((item) =>
      stroke(
        item,
        item.feature.properties.color,
        4,
        item.feature.properties.direction === "outbound",
      ),
    );
    context.setLineDash([]);
    collections.stops.features.forEach((stop, index) => {
      const [x, y] = projected[stopStart + index];
      context.beginPath();
      context.arc(x, y, 4, 0, Math.PI * 2);
      context.fillStyle = "white";
      context.fill();
      context.strokeStyle = stop.properties.color;
      context.lineWidth = 2.5;
      context.stroke();
    });
    this.routeCount = collections.lines.features.length;
    this.stopCount = collections.stops.features.length;
    this.root.style.display = "block";
    this.root.dataset.projectionValid = "true";
    this.root.dataset.routeCount = String(this.routeCount);
    this.root.dataset.stopCount = String(this.stopCount);
    this.root.dataset.renderMode = "host-projection";
    this.root.dataset.renderVersion = String(Date.now());
  }

  updateState(state: OverlayRouteState) {
    this.state = state;
    this.schedule();
  }
  updateViewport(viewport: MapViewport) {
    this.viewport = viewport;
    this.root.dataset.viewport = String(
      viewport.sequence ?? viewport.timestamp,
    );
    this.schedule();
  }
  fitSelectedRoutes() {
    /* Generic integrations never control the host map. */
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
      activeListeners: this.destroyed ? 0 : 2,
      routeCount: this.routeCount,
      stopCount: this.stopCount,
      renderMode: "host-projection",
      lastViewportEvent: this.viewport.timestamp,
      pixelDrift: null,
    };
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.generation++;
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    window.removeEventListener("scroll", this.schedule, true);
    window.removeEventListener("resize", this.schedule);
    this.root.remove();
  }
}
