import type { MapViewport } from "../contracts/site-map-adapter";

function validViewport(
  zoom: number,
  latitude: number,
  longitude: number,
): MapViewport | null {
  if (
    !Number.isFinite(zoom) ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    zoom < 0 ||
    zoom > 24 ||
    latitude < -85.05112878 ||
    latitude > 85.05112878 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return {
    center: [longitude, latitude],
    zoom,
    bearing: 0,
    pitch: 0,
    timestamp: Date.now(),
  };
}

function parseTriplet(value: string): MapViewport | null {
  const [zoom, latitude, longitude] = value.split("/").map(Number);
  return validViewport(zoom, latitude, longitude);
}

export function parseOsmappViewport(url: URL): MapViewport | null {
  return parseTriplet(url.hash.replace(/^#/, "").split("?")[0]);
}

export function parseMapHashViewport(url: URL): MapViewport | null {
  const match = url.hash.match(/(?:^#|[&#])map=([^&]+)/);
  return match ? parseTriplet(match[1]) : null;
}

export function parseViewHashViewport(url: URL): MapViewport | null {
  const match = url.hash.match(/(?:^#|[&#])view=([^&]+)/);
  return match ? parseTriplet(match[1]) : null;
}

export function readFixtureViewport(
  element: HTMLElement | null,
): MapViewport | null {
  if (!element) return null;
  return validViewport(
    Number(element.dataset.zoom),
    Number(element.dataset.centerLatitude),
    Number(element.dataset.centerLongitude),
  );
}
