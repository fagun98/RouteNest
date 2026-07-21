"use client";

import type { RouteMapResponse, SelectedRoute } from "@routenest/contracts";
import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiLineString,
  Point,
  Position,
} from "geojson";
import { Focus, LocateFixed } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type MapLike = import("maplibre-gl").Map;
type MapLibreModule = typeof import("maplibre-gl");

const palette = [
  "#e84c3d",
  "#0a7c86",
  "#7652a7",
  "#d48700",
  "#2274a5",
  "#b23a66",
  "#2d7d46",
  "#9b4d19",
  "#006d77",
  "#5f5aa2",
];

function colorFor(lineId: string): string {
  let hash = 0;
  for (const character of lineId)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}

const emptyLines: FeatureCollection<LineString | MultiLineString> = {
  type: "FeatureCollection",
  features: [],
};
const emptyStops: FeatureCollection<Point> = {
  type: "FeatureCollection",
  features: [],
};

const fixtureStyle = {
  version: 8 as const,
  sources: {},
  layers: [
    {
      id: "background",
      type: "background" as const,
      paint: { "background-color": "#d9e9e6" },
    },
  ],
};

function mapCollections(routes: RouteMapResponse[], selected: SelectedRoute[]) {
  const lines: Array<Feature<LineString | MultiLineString>> = [];
  const stops: Array<Feature<Point>> = [];
  for (const routeData of routes) {
    const selection = selected.find(
      (item) => item.tflLineId === routeData.route.tflLineId,
    );
    if (!selection?.enabled) continue;
    const color = colorFor(selection.tflLineId);
    for (const variant of routeData.variants) {
      if (
        selection.direction !== "all" &&
        variant.direction !== selection.direction
      )
        continue;
      lines.push({
        type: "Feature",
        id: variant.id,
        properties: {
          routeNumber: routeData.route.routeNumber,
          lineId: routeData.route.tflLineId,
          direction: variant.direction,
          color,
          geometrySource: variant.geometrySource,
        },
        geometry: variant.geometry,
      });
      for (const stop of variant.stops) {
        stops.push({
          type: "Feature",
          id: `${variant.id}-${stop.sequence}`,
          properties: {
            name: stop.name,
            routeNumber: routeData.route.routeNumber,
            lineId: routeData.route.tflLineId,
            direction: variant.direction,
            sequence: stop.sequence,
            stopLetter: stop.stopLetter,
            color,
          },
          geometry: {
            type: "Point",
            coordinates: [stop.longitude, stop.latitude],
          },
        });
      }
    }
  }
  return {
    lines: { type: "FeatureCollection", features: lines } as FeatureCollection<
      LineString | MultiLineString
    >,
    stops: {
      type: "FeatureCollection",
      features: stops,
    } as FeatureCollection<Point>,
  };
}

function linePositions(geometry: LineString | MultiLineString): Position[] {
  return geometry.type === "LineString"
    ? geometry.coordinates
    : geometry.coordinates.flat();
}

export function RouteMap({
  routes,
  selected,
}: {
  routes: RouteMapResponse[];
  selected: SelectedRoute[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLike | null>(null);
  const maplibreRef = useRef<MapLibreModule | null>(null);
  const manualMovementRef = useRef(false);
  const previousVisibleCount = useRef(0);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const collections = useMemo(
    () => mapCollections(routes, selected),
    [routes, selected],
  );

  const fitSelected = useCallback(() => {
    const map = mapRef.current;
    const maplibre = maplibreRef.current;
    const positions = collections.lines.features.flatMap((feature) =>
      linePositions(feature.geometry),
    );
    if (!map || !maplibre || positions.length === 0) return;
    const bounds = positions.reduce(
      (current, position) => current.extend(position as [number, number]),
      new maplibre.LngLatBounds(
        positions[0] as [number, number],
        positions[0] as [number, number],
      ),
    );
    map.fitBounds(bounds, { padding: 72, maxZoom: 14, duration: 700 });
  }, [collections.lines.features]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    void import("maplibre-gl").then((maplibre) => {
      if (cancelled || !containerRef.current) return;
      maplibreRef.current = maplibre;
      const map = new maplibre.Map({
        container: containerRef.current,
        style:
          process.env.NEXT_PUBLIC_ROUTE_DATA_SOURCE === "fixture"
            ? fixtureStyle
            : (process.env.NEXT_PUBLIC_MAP_STYLE_URL ??
              "https://tiles.openfreemap.org/styles/liberty"),
        center: [-0.1278, 51.5074],
        zoom: 10.5,
        attributionControl: {
          customAttribution: [
            "Data provided by Transport for London",
            '<a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>',
            '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>',
          ],
        },
      });
      mapRef.current = map;
      map.addControl(
        new maplibre.NavigationControl({ showCompass: true }),
        "bottom-right",
      );
      map.addControl(
        new maplibre.ScaleControl({ unit: "metric" }),
        "bottom-left",
      );
      if (maplibre.FullscreenControl)
        map.addControl(new maplibre.FullscreenControl(), "bottom-right");
      map.on("error", () => setMapError(true));
      map.on("dragstart", (event) => {
        if (event.originalEvent) manualMovementRef.current = true;
      });
      map.on("zoomstart", (event) => {
        if (event.originalEvent) manualMovementRef.current = true;
      });
      map.on("load", () => {
        map.addSource("selected-route-lines", {
          type: "geojson",
          data: emptyLines,
        });
        map.addSource("selected-route-stops", {
          type: "geojson",
          data: emptyStops,
        });
        map.addLayer({
          id: "selected-route-casing",
          type: "line",
          source: "selected-route-lines",
          paint: {
            "line-color": "#ffffff",
            "line-width": ["interpolate", ["linear"], ["zoom"], 9, 5, 14, 10],
            "line-opacity": 0.96,
          },
        });
        map.addLayer({
          id: "selected-route-lines",
          type: "line",
          source: "selected-route-lines",
          filter: ["!=", ["get", "direction"], "outbound"],
          paint: {
            "line-color": ["get", "color"],
            "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2.5, 14, 6],
            "line-opacity": 0.95,
          },
        });
        map.addLayer({
          id: "selected-route-outbound-lines",
          type: "line",
          source: "selected-route-lines",
          filter: ["==", ["get", "direction"], "outbound"],
          paint: {
            "line-color": ["get", "color"],
            "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2.5, 14, 6],
            "line-opacity": 0.95,
            "line-dasharray": [2, 1.4],
          },
        });
        if (map.getStyle().glyphs) {
          map.addLayer({
            id: "selected-route-labels",
            type: "symbol",
            source: "selected-route-lines",
            minzoom: 12,
            layout: {
              "symbol-placement": "line",
              "symbol-spacing": 360,
              "text-field": ["get", "routeNumber"],
              "text-size": 12,
            },
            paint: {
              "text-color": "#102f42",
              "text-halo-color": "#ffffff",
              "text-halo-width": 2,
            },
          });
        }
        map.addLayer({
          id: "selected-route-stops",
          type: "circle",
          source: "selected-route-stops",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              9,
              2,
              13,
              4.5,
              16,
              7,
            ],
            "circle-color": "#ffffff",
            "circle-stroke-color": ["get", "color"],
            "circle-stroke-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              9,
              1,
              15,
              2.5,
            ],
          },
        });
        map.on("click", "selected-route-stops", (event) => {
          const feature = event.features?.[0];
          if (!feature || feature.geometry.type !== "Point") return;
          const properties = feature.properties ?? {};
          const content = document.createElement("div");
          const heading = document.createElement("strong");
          heading.textContent = String(properties.name ?? "Bus stop");
          const details = document.createElement("div");
          const letter = properties.stopLetter
            ? ` · Stop ${String(properties.stopLetter)}`
            : "";
          details.textContent = `Route ${String(properties.routeNumber)} · ${String(properties.direction)} · Stop ${Number(properties.sequence) + 1}${letter}`;
          content.append(heading, details);
          new maplibre.Popup({ closeButton: true, offset: 10 })
            .setLngLat(feature.geometry.coordinates as [number, number])
            .setDOMContent(content)
            .addTo(map);
        });
        map.on("mouseenter", "selected-route-stops", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "selected-route-stops", () => {
          map.getCanvas().style.cursor = "";
        });
        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (
      map.getSource("selected-route-lines") as
        import("maplibre-gl").GeoJSONSource | undefined
    )?.setData(collections.lines);
    (
      map.getSource("selected-route-stops") as
        import("maplibre-gl").GeoJSONSource | undefined
    )?.setData(collections.stops);
    const visibleCount = collections.lines.features.length;
    if (
      previousVisibleCount.current === 0 &&
      visibleCount > 0 &&
      !manualMovementRef.current
    ) {
      window.requestAnimationFrame(fitSelected);
    }
    previousVisibleCount.current = visibleCount;
  }, [collections, fitSelected, ready]);

  const legend = selected.filter((route) => route.enabled);

  return (
    <section
      className="map-shell"
      aria-label="London bus route map"
      data-line-count={collections.lines.features.length}
    >
      <div className="map-canvas" ref={containerRef} data-testid="route-map" />
      <div className="map-actions">
        <button
          onClick={fitSelected}
          disabled={collections.lines.features.length === 0}
        >
          <Focus size={17} /> Fit selected routes
        </button>
        <button
          onClick={() =>
            mapRef.current?.easeTo({
              center: [-0.1278, 51.5074],
              zoom: 10.5,
              bearing: 0,
              pitch: 0,
              duration: 600,
            })
          }
        >
          <LocateFixed size={17} /> London
        </button>
      </div>
      {legend.length ? (
        <div className="map-legend" aria-label="Route legend">
          {legend.map((route) => (
            <span key={route.tflLineId}>
              <i style={{ backgroundColor: colorFor(route.tflLineId) }} />
              {route.routeNumber}
            </span>
          ))}
        </div>
      ) : null}
      {mapError ? (
        <div className="map-error" role="alert">
          Map style failed to load
        </div>
      ) : null}
    </section>
  );
}
