import type { MapLibrary } from "../contracts/site-map-adapter";

export function detectMapLibrary(container: HTMLElement | null): MapLibrary {
  if (!container) return "unknown";
  if (container.matches(".gm-style") || container.querySelector(".gm-style")) {
    return "google-maps";
  }
  if (
    container.matches(".maplibregl-map") ||
    container.querySelector(".maplibregl-canvas-container")
  ) {
    return "maplibre";
  }
  if (
    container.matches(".mapboxgl-map") ||
    container.querySelector(".mapboxgl-canvas-container")
  ) {
    return "mapbox-gl";
  }
  if (
    container.matches(".leaflet-container") ||
    container.querySelector(".leaflet-map-pane")
  ) {
    return "leaflet";
  }
  if (
    container.matches(".ol-viewport") ||
    container.querySelector(".ol-layer")
  ) {
    return "openlayers";
  }
  return "unknown";
}
