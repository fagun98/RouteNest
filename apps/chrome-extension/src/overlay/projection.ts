import type { Position } from "geojson";
import type { MapViewport } from "@extension/adapters/site-adapter";

const TILE_SIZE = 256;
const MAX_LATITUDE = 85.05112878;

function worldPoint([longitude, latitude]: Position, zoom: number) {
  const safeLatitude = Math.max(
    -MAX_LATITUDE,
    Math.min(MAX_LATITUDE, latitude),
  );
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((longitude + 180) / 360) * scale;
  const sine = Math.sin((safeLatitude * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function projectPosition(
  position: Position,
  viewport: MapViewport,
  width: number,
  height: number,
): [number, number] {
  const zoom = viewport.zoom ?? 10;
  const center = worldPoint(viewport.center, zoom);
  const point = worldPoint(position, zoom);
  const bearing = ((viewport.bearing ?? 0) * Math.PI) / 180;
  const deltaX = point.x - center.x;
  const deltaY = point.y - center.y;
  const rotatedX = deltaX * Math.cos(bearing) + deltaY * Math.sin(bearing);
  const rotatedY = -deltaX * Math.sin(bearing) + deltaY * Math.cos(bearing);
  return [width / 2 + rotatedX, height / 2 + rotatedY];
}

export function fitViewport(
  positions: Position[],
  width: number,
  height: number,
  padding = 32,
): MapViewport | null {
  if (positions.length === 0 || width <= padding * 2 || height <= padding * 2) {
    return null;
  }
  const longitudes = positions.map((position) => position[0]);
  const latitudes = positions.map((position) => position[1]);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);
  const south = Math.min(...latitudes);
  const north = Math.max(...latitudes);
  const center: [number, number] = [(west + east) / 2, (south + north) / 2];
  let zoom = 16;
  for (; zoom >= 3; zoom -= 0.25) {
    const viewport: MapViewport = {
      center,
      zoom,
      bearing: 0,
      pitch: 0,
      timestamp: Date.now(),
    };
    const southWest = projectPosition([west, south], viewport, width, height);
    const northEast = projectPosition([east, north], viewport, width, height);
    if (
      Math.abs(northEast[0] - southWest[0]) <= width - padding * 2 &&
      Math.abs(northEast[1] - southWest[1]) <= height - padding * 2
    ) {
      break;
    }
  }
  return {
    center,
    zoom,
    bearing: 0,
    pitch: 0,
    timestamp: Date.now(),
    bounds: { west, south, east, north },
  };
}
