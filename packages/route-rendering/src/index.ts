import type { RouteMapResponse, SelectedRoute } from "@routenest/contracts";
import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiLineString,
  Point,
  Position,
} from "geojson";

export const ROUTE_PALETTE = [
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
] as const;

export function colorForRoute(lineId: string): string {
  let hash = 0;
  for (const character of lineId) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return ROUTE_PALETTE[hash % ROUTE_PALETTE.length];
}

export type RouteLineProperties = {
  routeNumber: string;
  lineId: string;
  direction: string;
  color: string;
  geometrySource: "tfl" | "constructed_from_stop_sequence";
};

export type RouteStopProperties = {
  name: string;
  routeNumber: string;
  lineId: string;
  direction: string;
  sequence: number;
  stopLetter: string | null;
  color: string;
};

export type RouteCollections = {
  lines: FeatureCollection<LineString | MultiLineString, RouteLineProperties>;
  stops: FeatureCollection<Point, RouteStopProperties>;
};

export const emptyRouteCollections: RouteCollections = {
  lines: { type: "FeatureCollection", features: [] },
  stops: { type: "FeatureCollection", features: [] },
};

export function buildRouteCollections(
  routes: RouteMapResponse[],
  selected: SelectedRoute[],
  showStops = true,
): RouteCollections {
  const lines: Array<
    Feature<LineString | MultiLineString, RouteLineProperties>
  > = [];
  const stops: Array<Feature<Point, RouteStopProperties>> = [];

  for (const routeData of routes) {
    const selection = selected.find(
      (item) => item.tflLineId === routeData.route.tflLineId,
    );
    if (!selection?.enabled) continue;
    const color = colorForRoute(selection.tflLineId);
    for (const variant of routeData.variants) {
      if (
        selection.direction !== "all" &&
        variant.direction !== selection.direction
      ) {
        continue;
      }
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
      if (!showStops) continue;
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
    lines: { type: "FeatureCollection", features: lines },
    stops: { type: "FeatureCollection", features: stops },
  };
}

export function linePositions(
  geometry: LineString | MultiLineString,
): Position[] {
  return geometry.type === "LineString"
    ? geometry.coordinates
    : geometry.coordinates.flat();
}

export function allLinePositions(collections: RouteCollections): Position[] {
  return collections.lines.features.flatMap((feature) =>
    linePositions(feature.geometry),
  );
}
