/* eslint-disable @typescript-eslint/no-explicit-any -- This MAIN-world bridge uses validated duck typing because host map libraries are not extension dependencies. */
/*
 * Runs in the page's MAIN world. It deliberately exposes only validated map
 * telemetry and coordinate projection. It has no chrome.* access and never
 * receives extension state, credentials, or privileged commands.
 */

type Point = [number, number];
type Engine =
  "leaflet" | "maplibre" | "mapbox-gl" | "google-maps" | "openlayers";
type PublicMap = Record<string, any>;

const SOURCE = "routenest-map-bridge-v1";
const MAX_POINTS = 20_000;
const candidates = new Map<
  string,
  {
    engine: Engine;
    map: PublicMap;
    container: HTMLElement;
    cleanup: () => void;
  }
>();
const handleIds = new WeakMap<object, string>();
const googleOverlays = new WeakMap<object, any>();
let nextId = 0;
let activeSession: string | null = null;

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function publicHandles(): PublicMap[] {
  const scope = window as unknown as Record<string, unknown>;
  const values: unknown[] = [];
  try {
    const registry = scope.__ROUTENEST_MAPS__;
    if (Array.isArray(registry)) values.push(...registry);
    else if (registry && typeof registry === "object")
      values.push(...Object.values(registry));
  } catch {
    /* hostile accessors are ignored */
  }
  for (const name of [
    "map",
    "mapInstance",
    "leafletMap",
    "maplibreMap",
    "googleMap",
    "olMap",
  ]) {
    try {
      if (scope[name]) values.push(scope[name]);
    } catch {
      /* ignore */
    }
  }
  return [...new Set(values)]
    .filter((value): value is PublicMap =>
      Boolean(value && typeof value === "object"),
    )
    .slice(0, 20);
}

function identify(map: PublicMap): Engine | null {
  if (
    typeof map.latLngToContainerPoint === "function" &&
    typeof map.getContainer === "function"
  )
    return "leaflet";
  if (
    typeof map.project === "function" &&
    typeof map.getCanvasContainer === "function"
  ) {
    return map.getContainer?.()?.classList?.contains("mapboxgl-map")
      ? "mapbox-gl"
      : "maplibre";
  }
  if (
    typeof map.getPixelFromCoordinate === "function" &&
    typeof map.getViewport === "function"
  )
    return "openlayers";
  if (typeof map.getDiv === "function" && typeof map.getCenter === "function")
    return "google-maps";
  return null;
}

function containerFor(map: PublicMap, engine: Engine): HTMLElement | null {
  const value =
    engine === "leaflet"
      ? map.getContainer?.()
      : engine === "openlayers"
        ? (map.getTargetElement?.() ?? map.getViewport?.()?.parentElement)
        : engine === "google-maps"
          ? map.getDiv?.()
          : map.getContainer?.();
  return value instanceof HTMLElement ? value : null;
}

function lngLat(value: any): Point | null {
  const lng =
    typeof value?.lng === "function"
      ? value.lng()
      : (value?.lng ?? value?.lon ?? value?.[0]);
  const lat =
    typeof value?.lat === "function" ? value.lat() : (value?.lat ?? value?.[1]);
  return finite(lng) &&
    finite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
    ? [lng, lat]
    : null;
}

function metersPerPixel(
  latitude: number,
  zoom: number,
  tileSize: number,
): number {
  return (
    (Math.cos((latitude * Math.PI) / 180) * 2 * Math.PI * 6378137) /
    (tileSize * 2 ** zoom)
  );
}

function fromWebMercator([x, y]: Point): Point {
  const longitude = (x / 20037508.342789244) * 180;
  const latitude =
    (Math.atan(Math.exp((y / 20037508.342789244) * Math.PI)) * 360) / Math.PI -
    90;
  return [longitude, latitude];
}

function toWebMercator([longitude, latitude]: Point): Point {
  const x = (longitude * 20037508.342789244) / 180;
  const safe = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const y =
    (Math.log(Math.tan(((90 + safe) * Math.PI) / 360)) / Math.PI) *
    20037508.342789244;
  return [x, y];
}

function viewport(
  entry: { engine: Engine; map: PublicMap; container: HTMLElement },
  sequence = 0,
) {
  const { engine, map, container } = entry;
  const rect = container.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return null;
  let center: Point | null = null;
  let zoom = 0;
  let bearing = 0;
  let pitch = 0;
  let bounds:
    { west: number; south: number; east: number; north: number } | undefined;
  try {
    if (engine === "openlayers") {
      const view = map.getView();
      const coordinate = view.getCenter();
      const projection = view.getProjection?.();
      const ol = (window as any).ol;
      const code = projection?.getCode?.();
      center =
        code === "EPSG:4326"
          ? lngLat(coordinate)
          : code === "EPSG:3857"
            ? lngLat(fromWebMercator(coordinate))
            : ol?.proj?.toLonLat
              ? lngLat(ol.proj.toLonLat(coordinate, projection))
              : null;
      zoom = Number(view.getZoom?.());
      bearing = (-Number(view.getRotation?.() ?? 0) * 180) / Math.PI;
    } else {
      center = lngLat(map.getCenter());
      zoom = Number(map.getZoom?.());
      bearing = Number(map.getBearing?.() ?? map.getHeading?.() ?? 0);
      pitch = Number(map.getPitch?.() ?? map.getTilt?.() ?? 0);
      const rawBounds = map.getBounds?.();
      const sw = lngLat(rawBounds?.getSouthWest?.());
      const ne = lngLat(rawBounds?.getNorthEast?.());
      if (sw && ne)
        bounds = { west: sw[0], south: sw[1], east: ne[0], north: ne[1] };
    }
  } catch {
    return null;
  }
  if (!center || !finite(zoom) || !finite(bearing) || !finite(pitch))
    return null;
  const tileSize = engine === "maplibre" || engine === "mapbox-gl" ? 512 : 256;
  let resolution = metersPerPixel(center[1], zoom, tileSize);
  if (engine === "openlayers") {
    const view = map.getView();
    const rawResolution = Number(view.getResolution?.());
    const code = view.getProjection?.()?.getCode?.();
    if (finite(rawResolution) && rawResolution > 0) {
      resolution =
        code === "EPSG:3857"
          ? rawResolution * Math.cos((center[1] * Math.PI) / 180)
          : code === "EPSG:4326"
            ? rawResolution * 111320 * Math.cos((center[1] * Math.PI) / 180)
            : resolution;
    }
  }
  return {
    center,
    zoom,
    bearing,
    pitch,
    bounds,
    metersPerPixel: resolution,
    width: rect.width,
    height: rect.height,
    sequence,
    sourceQuality: "host-projection" as const,
    timestamp: Date.now(),
  };
}

function projectionSupported(entry: {
  engine: Engine;
  map: PublicMap;
}): boolean {
  const { engine, map } = entry;
  try {
    if (engine === "google-maps" && Number(map.getTilt?.() ?? 0) !== 0)
      return false;
    const mapProjection = map.getProjection?.();
    if (
      (engine === "maplibre" || engine === "mapbox-gl") &&
      (Number(map.getPitch?.() ?? 0) !== 0 ||
        mapProjection?.name === "globe" ||
        mapProjection?.type === "globe" ||
        Boolean(map.getTerrain?.()))
    )
      return false;
    if (engine === "openlayers") {
      const projection = map.getView?.()?.getProjection?.();
      const code = projection?.getCode?.();
      if (
        code !== "EPSG:4326" &&
        code !== "EPSG:3857" &&
        !(window as any).ol?.proj?.fromLonLat
      )
        return false;
    }
    return true;
  } catch {
    return false;
  }
}

function post(type: string, payload: unknown, requestId?: string) {
  if (!activeSession) return;
  window.postMessage(
    {
      source: SOURCE,
      version: 1,
      session: activeSession,
      type,
      payload,
      requestId,
    },
    location.origin,
  );
}

function project(
  entry: { engine: Engine; map: PublicMap },
  positions: Point[],
): Point[] | null {
  if (!projectionSupported(entry)) return null;
  try {
    if (entry.engine === "leaflet")
      return positions.map(([lng, lat]) => {
        const p = entry.map.latLngToContainerPoint([lat, lng]);
        return [Number(p.x), Number(p.y)];
      });
    if (entry.engine === "maplibre" || entry.engine === "mapbox-gl")
      return positions.map((p) => {
        const q = entry.map.project(p);
        return [Number(q.x), Number(q.y)];
      });
    if (entry.engine === "openlayers") {
      const view = entry.map.getView();
      const projection = view.getProjection?.();
      const code = projection?.getCode?.();
      const ol = (window as any).ol;
      return positions.map((p) => {
        const coordinate =
          code === "EPSG:4326"
            ? p
            : code === "EPSG:3857"
              ? toWebMercator(p)
              : ol?.proj?.fromLonLat?.(p, projection);
        if (!coordinate) throw new Error("OpenLayers projection unavailable");
        const q = entry.map.getPixelFromCoordinate(coordinate);
        return [Number(q[0]), Number(q[1])];
      });
    }
    const overlay = googleOverlays.get(entry.map);
    const google = (window as any).google;
    if (!overlay || !google?.maps?.LatLng) return null;
    const p = overlay.getProjection?.();
    if (!p) return null;
    return positions.map(([lng, lat]) => {
      const q = p.fromLatLngToContainerPixel(new google.maps.LatLng(lat, lng));
      return [Number(q.x), Number(q.y)];
    });
  } catch {
    return null;
  }
}

function subscribe(
  id: string,
  entry: { engine: Engine; map: PublicMap; container: HTMLElement },
) {
  let sequence = 0;
  const publish = () => {
    const next = viewport(entry, ++sequence);
    if (next)
      post("VIEWPORT", {
        id,
        viewport: next,
        projectionUsable: projectionSupported(entry),
      });
  };
  const removers: Array<() => void> = [];
  try {
    if (entry.engine === "google-maps") {
      const google = (window as any).google;
      if (google?.maps?.OverlayView && !googleOverlays.has(entry.map)) {
        const overlay = new google.maps.OverlayView();
        overlay.onAdd = () => undefined;
        overlay.draw = publish;
        overlay.onRemove = () => undefined;
        overlay.setMap(entry.map);
        googleOverlays.set(entry.map, overlay);
        removers.push(() => {
          overlay.setMap(null);
          googleOverlays.delete(entry.map);
        });
      }
      for (const event of [
        "bounds_changed",
        "heading_changed",
        "tilt_changed",
        "idle",
      ]) {
        const listener = entry.map.addListener?.(event, publish);
        if (listener) removers.push(() => listener.remove?.());
      }
    } else if (entry.engine === "openlayers") {
      const view = entry.map.getView();
      for (const event of [
        "change:center",
        "change:resolution",
        "change:rotation",
      ]) {
        view.on?.(event, publish);
        removers.push(() => view.un?.(event, publish));
      }
      entry.map.on?.("moveend", publish);
      removers.push(() => entry.map.un?.("moveend", publish));
    } else {
      for (const event of [
        "move",
        "zoom",
        "rotate",
        "pitch",
        "resize",
        "moveend",
      ]) {
        entry.map.on?.(event, publish);
        removers.push(() => entry.map.off?.(event, publish));
      }
    }
  } catch {
    /* capability response remains truthful */
  }
  const observer = new ResizeObserver(publish);
  observer.observe(entry.container);
  removers.push(() => observer.disconnect());
  publish();
  return () => removers.forEach((remove) => remove());
}

function discover() {
  const seen = new Set<string>();
  for (const map of publicHandles()) {
    const engine = identify(map);
    if (!engine) continue;
    const container = containerFor(map, engine);
    if (!container || !container.isConnected) continue;
    const id = handleIds.get(map) ?? `map-${++nextId}`;
    handleIds.set(map, id);
    seen.add(id);
    container.dataset.routenestEngineMapId = id;
    if (candidates.has(id)) continue;
    const entry: {
      engine: Engine;
      map: PublicMap;
      container: HTMLElement;
      cleanup: () => void;
    } = {
      engine,
      map,
      container,
      cleanup: () => undefined,
    };
    entry.cleanup = subscribe(id, entry);
    candidates.set(id, entry);
  }
  for (const [id, entry] of candidates) {
    if (seen.has(id) && entry.container.isConnected) continue;
    entry.cleanup();
    entry.container.removeAttribute("data-routenest-engine-map-id");
    candidates.delete(id);
  }
  post("DISCOVERY", {
    maps: [...candidates].map(([id, entry]) => ({
      id,
      engine: entry.engine,
      instanceAccessible: true,
      viewportReadable: Boolean(viewport(entry)),
      projectionUsable: projectionSupported(entry),
    })),
  });
}

const onMessage = (event: MessageEvent) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const data = event.data;
  if (
    !data ||
    data.source !== SOURCE ||
    data.version !== 1 ||
    typeof data.type !== "string" ||
    typeof data.session !== "string" ||
    data.session.length > 100
  )
    return;
  if (data.type === "DISCOVER") {
    activeSession = data.session;
    discover();
  }
  if (data.session !== activeSession) return;
  if (data.type === "PROJECT" && typeof data.requestId === "string") {
    const entry = candidates.get(data.payload?.id);
    const positions = data.payload?.positions;
    const valid =
      Array.isArray(positions) &&
      positions.length <= MAX_POINTS &&
      positions.every(
        (p: unknown) =>
          Array.isArray(p) &&
          p.length === 2 &&
          finite(p[0]) &&
          finite(p[1]) &&
          p[0] >= -180 &&
          p[0] <= 180 &&
          p[1] >= -90 &&
          p[1] <= 90,
      );
    post(
      "PROJECT_RESULT",
      { points: entry && valid ? project(entry, positions) : null },
      data.requestId,
    );
  }
};

const previousCleanup = (window as any).__routeNestPageBridgeCleanup;
if (typeof previousCleanup === "function") previousCleanup();
window.addEventListener("message", onMessage);
const cleanup = () => {
  window.removeEventListener("message", onMessage);
  for (const entry of candidates.values()) entry.cleanup();
  candidates.clear();
  activeSession = null;
};
(window as any).__routeNestPageBridgeCleanup = cleanup;
window.addEventListener("pagehide", cleanup, { once: true });

export {};
