import type { RouteMapResponse, SelectedRoute } from "@routenest/contracts";
import {
  allLinePositions,
  buildRouteCollections,
  type RouteCollections,
} from "@routenest/route-rendering";
import type { LineString, MultiLineString, Position } from "geojson";
import { useMemo } from "react";
import { fitViewport, projectPosition } from "@extension/overlay/projection";

const WIDTH = 340;
const HEIGHT = 210;

function geometryLines(geometry: LineString | MultiLineString): Position[][] {
  return geometry.type === "LineString"
    ? [geometry.coordinates]
    : geometry.coordinates;
}

function routePaths(collections: RouteCollections) {
  const viewport = fitViewport(
    allLinePositions(collections),
    WIDTH,
    HEIGHT,
    24,
  ) ?? {
    center: [-0.1278, 51.5074] as [number, number],
    zoom: 10.5,
    bearing: 0,
    pitch: 0,
    timestamp: 0,
  };
  return collections.lines.features.flatMap((feature) =>
    geometryLines(feature.geometry).map((line, index) => ({
      id: `${String(feature.id)}-${index}`,
      lineId: feature.properties.lineId,
      color: feature.properties.color,
      direction: feature.properties.direction,
      geometrySource: feature.properties.geometrySource,
      d: line
        .map((position, positionIndex) => {
          const [x, y] = projectPosition(position, viewport, WIDTH, HEIGHT);
          return `${positionIndex === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(" "),
    })),
  );
}

export function CompanionMap({
  routes,
  selected,
  showStops,
}: {
  routes: RouteMapResponse[];
  selected: SelectedRoute[];
  showStops: boolean;
}) {
  const collections = useMemo(
    () => buildRouteCollections(routes, selected, showStops),
    [routes, selected, showStops],
  );
  const paths = useMemo(() => routePaths(collections), [collections]);
  const viewport = useMemo(
    () =>
      fitViewport(allLinePositions(collections), WIDTH, HEIGHT, 24) ?? {
        center: [-0.1278, 51.5074] as [number, number],
        zoom: 10.5,
        bearing: 0,
        pitch: 0,
        timestamp: 0,
      },
    [collections],
  );

  return (
    <section className="companion-card" aria-labelledby="companion-heading">
      <div className="companion-heading">
        <div>
          <p className="eyebrow">Independent view</p>
          <h2 id="companion-heading">Companion map</h2>
        </div>
        <span>Not aligned to the property map</span>
      </div>
      <svg
        className="companion-map"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Selected London bus routes in an independent companion map"
        data-testid="companion-map"
      >
        <rect width={WIDTH} height={HEIGHT} rx="16" fill="#e9f2f0" />
        <path d="M0 55H340M0 105H340M0 155H340" stroke="#cfdfdc" />
        <path d="M85 0V210M170 0V210M255 0V210" stroke="#cfdfdc" />
        {paths.map((path) => (
          <g key={path.id}>
            <path d={path.d} className="companion-casing" />
            <path
              d={path.d}
              className={
                path.direction === "outbound"
                  ? "companion-line outbound"
                  : "companion-line"
              }
              stroke={path.color}
              data-line-id={path.lineId}
              data-geometry-source={path.geometrySource}
            />
          </g>
        ))}
        {collections.stops.features.map((stop) => {
          const [x, y] = projectPosition(
            stop.geometry.coordinates,
            viewport,
            WIDTH,
            HEIGHT,
          );
          return (
            <circle
              key={String(stop.id)}
              cx={x}
              cy={y}
              r="3.5"
              fill="#fff"
              stroke={stop.properties.color}
              strokeWidth="2"
              data-stop="true"
              data-line-id={stop.properties.lineId}
            />
          );
        })}
        {paths.length === 0 ? (
          <text x="170" y="108" textAnchor="middle" className="map-empty">
            Add a bus route to begin
          </text>
        ) : null}
      </svg>
    </section>
  );
}
