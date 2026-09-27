import type {
  MapLibrary,
  MapViewport,
  Unsubscribe,
} from "../contracts/site-map-adapter";

const SOURCE = "routenest-map-bridge-v1";
const TIMEOUT_MS = 1_500;

export type PageMapCapability = {
  id: string;
  engine: Exclude<MapLibrary, "unknown">;
  instanceAccessible: boolean;
  viewportReadable: boolean;
  projectionUsable: boolean;
};

function validViewport(value: unknown): value is MapViewport {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<MapViewport>;
  return Boolean(
    Array.isArray(v.center) &&
    v.center.length === 2 &&
    v.center.every(Number.isFinite) &&
    v.center[0] >= -180 &&
    v.center[0] <= 180 &&
    v.center[1] >= -90 &&
    v.center[1] <= 90 &&
    Number.isFinite(v.zoom) &&
    v.zoom! >= 0 &&
    v.zoom! <= 30 &&
    Number.isFinite(v.bearing) &&
    Number.isFinite(v.pitch) &&
    typeof v.timestamp === "number",
  );
}

export class PageMapBridge {
  private maps: PageMapCapability[] = [];
  private viewports = new Map<string, MapViewport>();
  private listeners = new Set<
    (id: string, viewport: MapViewport, projectionUsable: boolean) => void
  >();
  private pending = new Map<
    string,
    (points: Array<[number, number]> | null) => void
  >();
  private sequence = 0;
  private readonly session = `session-${crypto.randomUUID()}`;
  private lastSequence = new Map<string, number>();

  constructor() {
    window.addEventListener("message", this.onMessage);
  }

  private readonly onMessage = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (
      !data ||
      data.source !== SOURCE ||
      data.version !== 1 ||
      data.session !== this.session
    )
      return;
    if (data.type === "DISCOVERY" && Array.isArray(data.payload?.maps)) {
      this.maps = data.payload.maps
        .filter((map: unknown): map is PageMapCapability => {
          const item = map as Partial<PageMapCapability>;
          return Boolean(
            item &&
            typeof item.id === "string" &&
            [
              "leaflet",
              "maplibre",
              "mapbox-gl",
              "google-maps",
              "openlayers",
            ].includes(String(item.engine)) &&
            typeof item.instanceAccessible === "boolean" &&
            typeof item.viewportReadable === "boolean" &&
            typeof item.projectionUsable === "boolean",
          );
        })
        .slice(0, 20);
    }
    if (
      data.type === "VIEWPORT" &&
      typeof data.payload?.id === "string" &&
      validViewport(data.payload.viewport)
    ) {
      const sequence = data.payload.viewport.sequence ?? 0;
      if (sequence <= (this.lastSequence.get(data.payload.id) ?? -1)) return;
      this.lastSequence.set(data.payload.id, sequence);
      this.viewports.set(data.payload.id, data.payload.viewport);
      for (const listener of this.listeners)
        listener(
          data.payload.id,
          data.payload.viewport,
          data.payload.projectionUsable === true,
        );
    }
    if (data.type === "PROJECT_RESULT" && typeof data.requestId === "string") {
      const callback = this.pending.get(data.requestId);
      if (!callback) return;
      this.pending.delete(data.requestId);
      const points = data.payload?.points;
      callback(
        Array.isArray(points) &&
          points.every(
            (p: unknown) =>
              Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
          )
          ? points
          : null,
      );
    }
  };

  async discover(): Promise<PageMapCapability[]> {
    window.postMessage(
      {
        source: SOURCE,
        version: 1,
        session: this.session,
        type: "DISCOVER",
        payload: {},
      },
      location.origin,
    );
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    return [...this.maps];
  }

  viewport(id: string): MapViewport | null {
    return this.viewports.get(id) ?? null;
  }

  subscribe(
    callback: (
      id: string,
      viewport: MapViewport,
      projectionUsable: boolean,
    ) => void,
  ): Unsubscribe {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  project(
    id: string,
    positions: Array<[number, number]>,
  ): Promise<Array<[number, number]> | null> {
    if (
      positions.length > 20_000 ||
      this.pending.size >= 8 ||
      !positions.every(
        (p) =>
          p.length === 2 &&
          p.every(Number.isFinite) &&
          p[0] >= -180 &&
          p[0] <= 180 &&
          p[1] >= -90 &&
          p[1] <= 90,
      )
    )
      return Promise.resolve(null);
    const requestId = `projection-${Date.now()}-${++this.sequence}`;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(requestId);
        resolve(null);
      }, TIMEOUT_MS);
      this.pending.set(requestId, (points) => {
        window.clearTimeout(timer);
        resolve(points);
      });
      window.postMessage(
        {
          source: SOURCE,
          version: 1,
          session: this.session,
          type: "PROJECT",
          requestId,
          payload: { id, positions },
        },
        location.origin,
      );
    });
  }

  destroy() {
    window.removeEventListener("message", this.onMessage);
    for (const resolve of this.pending.values()) resolve(null);
    this.pending.clear();
    this.listeners.clear();
    this.maps = [];
    this.viewports.clear();
    this.lastSequence.clear();
  }
}
