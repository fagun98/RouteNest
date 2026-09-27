import type { RouteMapResponse, SelectedRoute } from "@routenest/contracts";
import {
  allLinePositions,
  buildRouteCollections,
  type RouteCollections,
} from "@routenest/route-rendering";
import type { MapViewport } from "@extension/adapters/contracts/viewport-bridge";
import maplibregl, {
  LngLatBounds,
  setWorkerUrl,
  type GeoJSONSource,
  type Map as MapLibreMap,
  type RequestParameters,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const LONDON_CENTER: [number, number] = [-0.1278, 51.5074];
const LONDON_ZOOM = 10.5;
const MAX_VIEWPORT_AGE_MS = 60_000;
const EARTH_CIRCUMFERENCE_METRES = 2 * Math.PI * 6_378_137;
const ROUTES_SOURCE = "routenest-companion-routes";
const STOPS_SOURCE = "routenest-companion-stops";

type CompanionMode = "following" | "independent";

export type CompanionMapProps = {
  routes: RouteMapResponse[];
  selected: SelectedRoute[];
  showStops: boolean;
  hostViewport?: MapViewport;
  mode?: CompanionMode;
};

function allowedMapRequest(url: string): RequestParameters {
  try {
    const resource = new URL(url);
    if (
      resource.protocol === "https:" &&
      (resource.hostname === "openfreemap.org" ||
        resource.hostname.endsWith(".openfreemap.org"))
    ) {
      return { url };
    }
  } catch {
    if (url.startsWith("data:")) return { url };
  }
  return { url: "data:application/octet-stream;base64," };
}

function normalizedZoom(viewport: MapViewport): number | null {
  const metresPerPixel = viewport.metersPerPixel;
  const latitude = viewport.center[1];
  if (
    !Number.isFinite(metresPerPixel) ||
    !metresPerPixel ||
    metresPerPixel <= 0 ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) >= 90
  ) {
    return null;
  }
  const zoom = Math.log2(
    (Math.cos((latitude * Math.PI) / 180) * EARTH_CIRCUMFERENCE_METRES) /
      (512 * metresPerPixel),
  );
  return Number.isFinite(zoom) ? Math.max(0, Math.min(24, zoom)) : null;
}

export function reliableCompanionViewport(
  viewport: MapViewport | undefined,
  mode: CompanionMode,
): viewport is MapViewport {
  if (!viewport || mode !== "following" || viewport.pitch !== 0) return false;
  if (
    viewport.sourceQuality !== "host-projection" &&
    viewport.sourceQuality !== "fixture"
  ) {
    return false;
  }
  if (
    !viewport.center.every(Number.isFinite) ||
    viewport.center[0] < -180 ||
    viewport.center[0] > 180 ||
    viewport.center[1] < -90 ||
    viewport.center[1] > 90 ||
    normalizedZoom(viewport) === null
  ) {
    return false;
  }
  return (
    viewport.timestamp > 0 &&
    viewport.timestamp <= Date.now() + 5_000 &&
    Date.now() - viewport.timestamp <= MAX_VIEWPORT_AGE_MS
  );
}

function installRouteLayers(map: MapLibreMap, collections: RouteCollections) {
  if (!map.getSource(ROUTES_SOURCE)) {
    map.addSource(ROUTES_SOURCE, { type: "geojson", data: collections.lines });
    map.addSource(STOPS_SOURCE, { type: "geojson", data: collections.stops });
    map.addLayer({
      id: "routenest-companion-casing",
      type: "line",
      source: ROUTES_SOURCE,
      paint: {
        "line-color": "#ffffff",
        "line-width": 7,
        "line-opacity": 0.94,
      },
    });
    map.addLayer({
      id: "routenest-companion-lines",
      type: "line",
      source: ROUTES_SOURCE,
      filter: ["!=", ["get", "direction"], "outbound"],
      paint: {
        "line-color": ["get", "color"],
        "line-width": 4,
        "line-opacity": 0.97,
      },
    });
    map.addLayer({
      id: "routenest-companion-outbound",
      type: "line",
      source: ROUTES_SOURCE,
      filter: ["==", ["get", "direction"], "outbound"],
      paint: {
        "line-color": ["get", "color"],
        "line-width": 4,
        "line-opacity": 0.97,
        "line-dasharray": [2, 1.4],
      },
    });
    map.addLayer({
      id: "routenest-companion-stops",
      type: "circle",
      source: STOPS_SOURCE,
      paint: {
        "circle-radius": 4,
        "circle-color": "#ffffff",
        "circle-stroke-color": ["get", "color"],
        "circle-stroke-width": 2,
      },
    });
    return;
  }
  (map.getSource(ROUTES_SOURCE) as GeoJSONSource).setData(collections.lines);
  (map.getSource(STOPS_SOURCE) as GeoJSONSource).setData(collections.stops);
}

function routeBounds(collections: RouteCollections): LngLatBounds | null {
  const positions = allLinePositions(collections);
  if (positions.length === 0) return null;
  const bounds = new LngLatBounds();
  for (const position of positions) bounds.extend([position[0], position[1]]);
  return bounds;
}

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

export function CompanionMap({
  routes,
  selected,
  showStops,
  hostViewport,
  mode = "independent",
}: CompanionMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const collections = useMemo(
    () => buildRouteCollections(routes, selected, showStops),
    [routes, selected, showStops],
  );
  const collectionsRef = useRef(collections);
  const mapLibreSupported = (
    maplibregl as unknown as { supported?: () => boolean }
  ).supported;
  const [webglUnavailable] = useState(() =>
    Boolean(mapLibreSupported && !mapLibreSupported()),
  );
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(
    webglUnavailable
      ? "This device cannot display the interactive map (WebGL is unavailable)."
      : null,
  );
  const [followPaused, setFollowPaused] = useState(false);
  const canFollow = reliableCompanionViewport(hostViewport, mode);
  const shouldFollow = canFollow && !followPaused;
  const wasFollowingRef = useRef(false);

  useEffect(() => {
    collectionsRef.current = collections;
  }, [collections]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: MapLibreMap | null = null;
    let disposed = false;
    try {
      if (webglUnavailable) return;
      setWorkerUrl(
        typeof chrome === "undefined"
          ? "maplibre-gl-csp-worker.js"
          : chrome.runtime.getURL("maplibre-gl-csp-worker.js"),
      );
      map = new maplibregl.Map({
        container,
        style: STYLE_URL,
        center: LONDON_CENTER,
        zoom: LONDON_ZOOM,
        bearing: 0,
        pitch: 0,
        attributionControl: { compact: true },
        transformRequest: allowedMapRequest,
      });
      mapRef.current = map;
      map.addControl(
        new maplibregl.NavigationControl({ showCompass: true }),
        "top-right",
      );

      const onLoad = () => {
        if (disposed || !map) return;
        installRouteLayers(map, collectionsRef.current);
        setMapReady(true);
        setMapError(null);
      };
      const onError = () => {
        if (!disposed) setMapError("The street map could not load.");
      };
      const onUserMove = (event: unknown) => {
        if ((event as { originalEvent?: unknown }).originalEvent) {
          setFollowPaused(true);
        }
      };
      map.once("load", onLoad);
      map.on("error", onError);
      map.on("movestart", onUserMove);

      return () => {
        disposed = true;
        map?.off("error", onError);
        map?.off("movestart", onUserMove);
        map?.remove();
        if (mapRef.current === map) mapRef.current = null;
      };
    } catch {
      map?.remove();
      mapRef.current = null;
      queueMicrotask(() =>
        setMapError("This device cannot display the interactive map."),
      );
    }
  }, [webglUnavailable]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    installRouteLayers(map, collections);
  }, [collections, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !shouldFollow || !hostViewport) {
      wasFollowingRef.current = false;
      return;
    }
    const zoom = normalizedZoom(hostViewport);
    if (zoom === null) return;
    const camera = {
      center: hostViewport.center,
      zoom,
      bearing: hostViewport.bearing,
      pitch: 0,
    };
    if (!wasFollowingRef.current && !prefersReducedMotion()) {
      map.easeTo({ ...camera, duration: 250, essential: false });
    } else {
      map.jumpTo(camera);
    }
    wasFollowingRef.current = true;
  }, [hostViewport, mapReady, shouldFollow]);

  const fitRoutes = () => {
    const map = mapRef.current;
    const bounds = routeBounds(collections);
    if (!map || !bounds) return;
    setFollowPaused(true);
    map.fitBounds(bounds, {
      padding: 28,
      maxZoom: 16,
      duration: prefersReducedMotion() ? 0 : 300,
    });
  };

  const resumeFollowing = () => {
    setFollowPaused(false);
    wasFollowingRef.current = false;
  };

  const retryMap = () => {
    const map = mapRef.current;
    if (!map) return;
    setMapReady(false);
    setMapError(null);
    map.once("style.load", () => {
      installRouteLayers(map, collectionsRef.current);
      setMapReady(true);
    });
    map.setStyle(STYLE_URL);
  };

  const status = shouldFollow ? "Following website" : "Independent map";

  return (
    <section className="companion-card" aria-labelledby="companion-heading">
      <div className="companion-heading">
        <div>
          <p className="eyebrow">{status}</p>
          <h2 id="companion-heading">Companion map</h2>
        </div>
        <span>
          {shouldFollow
            ? "Moves with the website map"
            : "Explore selected routes separately"}
        </span>
      </div>
      <div className="companion-map-frame">
        <div
          ref={containerRef}
          className="companion-map"
          role="region"
          aria-label="Interactive street map showing selected London bus routes"
          data-testid="companion-map"
        />
        {!mapReady && !mapError ? (
          <div className="companion-map-message" role="status">
            Loading street map…
          </div>
        ) : null}
        {mapError ? (
          <div
            className="companion-map-message companion-map-error"
            role="alert"
          >
            <span>{mapError}</span>
            {mapError === "The street map could not load." ? (
              <button type="button" onClick={retryMap}>
                Retry map
              </button>
            ) : null}
          </div>
        ) : null}
        {mapReady && collections.lines.features.length === 0 ? (
          <div className="companion-map-empty">Add a bus route to begin</div>
        ) : null}
      </div>
      <div className="companion-map-actions">
        <button
          type="button"
          onClick={fitRoutes}
          disabled={!mapReady || collections.lines.features.length === 0}
        >
          Fit routes
        </button>
        {canFollow && !shouldFollow ? (
          <button type="button" onClick={resumeFollowing}>
            Follow website
          </button>
        ) : null}
      </div>
      {collections.lines.features.some(
        (feature) =>
          feature.properties.geometrySource ===
          "constructed_from_stop_sequence",
      ) ? (
        <p className="companion-map-note">
          Some lines connect ordered stops and may not follow the road exactly.
        </p>
      ) : null}
    </section>
  );
}
