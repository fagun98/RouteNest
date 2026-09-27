import "./styles.css";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Sandbox root is missing");

const adapterMatch = location.pathname.match(
  /^\/adapters\/(osmapp|wheelmap|openstreetbrowser|openstreetmap|openrailwaymap)(?:\/|$)/,
);
const adapterSite = adapterMatch?.[1] ?? null;
const engineMatch = location.pathname.match(
  /^\/engines\/(leaflet|maplibre|google-maps|openlayers)(?:\/|$)/,
);
const engine = engineMatch?.[1] ?? null;
const adapterLabels: Record<string, string> = {
  osmapp: "OsmAPP adapter",
  wheelmap: "Wheelmap adapter",
  openstreetbrowser: "OpenStreetBrowser adapter",
  openstreetmap: "OpenStreetMap adapter",
  openrailwaymap: "OpenRailwayMap adapter",
};
document.documentElement.dataset.routenestAdapterSite =
  adapterSite ?? "sandbox";

app.innerHTML = `
  <div class="simulator" data-routenest-simulator>
    <header>
      <div class="logo">MapNest <span>Sandbox</span></div>
      <nav aria-label="Sandbox navigation">
        <button data-action="spa">Simulate SPA navigation</button>
        <button data-action="narrow">Toggle narrow layout</button>
      </nav>
    </header>
    <main>
      <aside>
        <p class="eyebrow">Local test fixture</p>
        <h1>${adapterSite ? adapterLabels[adapterSite] : "Property-map simulator"}</h1>
        <p>
          A neutral RouteNest-owned page for testing map overlays${engine ? ` with a ${engine} API test double` : ""}. It contains no
          third-party property content or assets.
        </p>
        <div class="filters" aria-label="Decorative search controls">
          <label>Area <input value="Greater London" readonly /></label>
          <label>Mode <select><option>Map test</option></select></label>
        </div>
        <div class="fixture-cards" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
      </aside>
      <section class="map-shell" aria-label="Simulated property map">
        <div class="map-toolbar">
          <div>
            <button data-action="left" aria-label="Pan map left">←</button>
            <button data-action="right" aria-label="Pan map right">→</button>
            <button data-action="up" aria-label="Pan map up">↑</button>
            <button data-action="down" aria-label="Pan map down">↓</button>
            <button data-action="zoom-in" aria-label="Zoom map in">+</button>
            <button data-action="zoom-out" aria-label="Zoom map out">−</button>
          </div>
          <div>
            <button data-action="delay">Delayed mount</button>
            <button data-action="replace">Replace map</button>
            <button data-action="resize">Resize sidebar</button>
            <button data-action="fullscreen">Full screen</button>
          </div>
        </div>
        <div data-map-slot></div>
        <output aria-live="polite" data-status>Sandbox map ready</output>
      </section>
    </main>
  </div>
`;

const simulator = document.querySelector<HTMLElement>(
  "[data-routenest-simulator]",
)!;
const mapSlot = document.querySelector<HTMLElement>("[data-map-slot]")!;
const status = document.querySelector<HTMLOutputElement>("[data-status]")!;

function createMap() {
  const map = document.createElement("div");
  const libraryClass =
    engine === "leaflet"
      ? "leaflet-container"
      : engine === "maplibre"
        ? "maplibregl-map"
        : engine === "google-maps"
          ? "gm-style"
          : engine === "openlayers"
            ? "ol-viewport"
            : adapterSite === "osmapp"
              ? "maplibregl-map"
              : adapterSite
                ? "leaflet-container"
                : "";
  map.className = `simulated-map ${libraryClass}`.trim();
  if (adapterSite) {
    map.dataset.routenestAdapterMap = "true";
    map.dataset.adapterSite = adapterSite;
  } else {
    map.dataset.routenestSandboxMap = "true";
  }
  map.dataset.centerLongitude = "-0.1278";
  map.dataset.centerLatitude = "51.5074";
  map.dataset.zoom = "11";
  map.dataset.bearing = "0";
  map.dataset.pitch = "0";
  map.innerHTML = `
    <span class="waterway"></span>
    <span class="district district-a">North</span>
    <span class="district district-b">Central</span>
    <span class="district district-c">South</span>
    <span class="map-attribution">RouteNest local test grid</span>
  `;
  return map;
}

type ViewportListener = () => void;
const engineListeners = new Set<ViewportListener>();

function fixtureCenter(): [number, number] {
  const element = map();
  return [
    Number(element?.dataset.centerLongitude ?? -0.1278),
    Number(element?.dataset.centerLatitude ?? 51.5074),
  ];
}

function projectToContainer([longitude, latitude]: [number, number]) {
  const element = map();
  const [centerLongitude, centerLatitude] = fixtureCenter();
  const zoom = Number(element?.dataset.zoom ?? 11);
  const scale = (256 * 2 ** zoom) / 360;
  return {
    x:
      (element?.clientWidth ?? 800) / 2 + (longitude - centerLongitude) * scale,
    y: (element?.clientHeight ?? 600) / 2 - (latitude - centerLatitude) * scale,
  };
}

function installEngineDouble() {
  if (!engine) return;
  const scope = window as typeof window & {
    map?: unknown;
    olMap?: unknown;
    google?: unknown;
  };
  const element = map()!;
  const on = (_event: string, callback: ViewportListener) => {
    engineListeners.add(callback);
    return { remove: () => engineListeners.delete(callback) };
  };
  if (engine === "leaflet") {
    scope.map = {
      getContainer: () => element,
      getCenter: () => ({ lng: fixtureCenter()[0], lat: fixtureCenter()[1] }),
      getZoom: () => Number(element.dataset.zoom),
      latLngToContainerPoint: ([latitude, longitude]: [number, number]) =>
        projectToContainer([longitude, latitude]),
      on,
      off: (_event: string, callback: ViewportListener) =>
        engineListeners.delete(callback),
    };
  } else if (engine === "maplibre") {
    scope.map = {
      getContainer: () => element,
      getCanvasContainer: () => element,
      getCenter: () => ({ lng: fixtureCenter()[0], lat: fixtureCenter()[1] }),
      getZoom: () => Number(element.dataset.zoom),
      getBearing: () => 0,
      getPitch: () => 0,
      getProjection: () => ({ type: "mercator" }),
      getTerrain: () => null,
      project: projectToContainer,
      on,
      off: (_event: string, callback: ViewportListener) =>
        engineListeners.delete(callback),
    };
  } else if (engine === "openlayers") {
    const view = {
      getCenter: () => fixtureCenter(),
      getZoom: () => Number(element.dataset.zoom),
      getRotation: () => 0,
      getResolution: () => 0.01,
      getProjection: () => ({ getCode: () => "EPSG:4326" }),
      on,
      un: (_event: string, callback: ViewportListener) =>
        engineListeners.delete(callback),
    };
    scope.olMap = {
      getTargetElement: () => element,
      getViewport: () => element,
      getView: () => view,
      getPixelFromCoordinate: (coordinate: [number, number]) => {
        const point = projectToContainer(coordinate);
        return [point.x, point.y];
      },
      on,
      un: (_event: string, callback: ViewportListener) =>
        engineListeners.delete(callback),
    };
  } else {
    class LatLng {
      constructor(
        private latitude: number,
        private longitude: number,
      ) {}
      lat() {
        return this.latitude;
      }
      lng() {
        return this.longitude;
      }
    }
    class OverlayView {
      setMap() {}
      getProjection() {
        return {
          fromLatLngToContainerPixel: (point: LatLng) =>
            projectToContainer([point.lng(), point.lat()]),
        };
      }
    }
    scope.google = { maps: { LatLng, OverlayView } };
    scope.map = {
      getDiv: () => element,
      getCenter: () => ({
        lng: () => fixtureCenter()[0],
        lat: () => fixtureCenter()[1],
      }),
      getZoom: () => Number(element.dataset.zoom),
      getHeading: () => 0,
      getTilt: () => 0,
      addListener: on,
    };
  }
}

function map(): HTMLElement | null {
  return mapSlot.querySelector<HTMLElement>(
    "[data-routenest-adapter-map], [data-routenest-sandbox-map]",
  );
}

function publishViewport(element: HTMLElement) {
  element.dispatchEvent(
    new CustomEvent("routenest:sandbox-viewport", { bubbles: true }),
  );
  for (const listener of engineListeners) listener();
  element.dispatchEvent(
    new CustomEvent("routenest:fixture-viewport", { bubbles: true }),
  );
}

function changeViewport(
  longitudeDelta: number,
  latitudeDelta: number,
  zoomDelta = 0,
) {
  const element = map();
  if (!element) return;
  element.dataset.centerLongitude = String(
    Number(element.dataset.centerLongitude) + longitudeDelta,
  );
  element.dataset.centerLatitude = String(
    Number(element.dataset.centerLatitude) + latitudeDelta,
  );
  element.dataset.zoom = String(
    Math.max(4, Math.min(18, Number(element.dataset.zoom) + zoomDelta)),
  );
  publishViewport(element);
  status.value = `Viewport ${element.dataset.centerLongitude}, ${element.dataset.centerLatitude} at zoom ${element.dataset.zoom}`;
}

mapSlot.replaceChildren(createMap());
installEngineDouble();

simulator.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>(
    "button[data-action]",
  );
  if (!button) return;
  switch (button.dataset.action) {
    case "left":
      changeViewport(-0.02, 0);
      break;
    case "right":
      changeViewport(0.02, 0);
      break;
    case "up":
      changeViewport(0, 0.012);
      break;
    case "down":
      changeViewport(0, -0.012);
      break;
    case "zoom-in":
      changeViewport(0, 0, 1);
      break;
    case "zoom-out":
      changeViewport(0, 0, -1);
      break;
    case "replace":
      mapSlot.replaceChildren(createMap());
      status.value = "Map container replaced";
      break;
    case "delay":
      mapSlot.replaceChildren();
      status.value = "Map mount delayed";
      window.setTimeout(() => {
        mapSlot.replaceChildren(createMap());
        status.value = "Delayed map mounted";
      }, 700);
      break;
    case "resize":
      simulator.classList.toggle("wide-sidebar");
      status.value = "Sidebar resized";
      break;
    case "fullscreen":
      simulator.classList.toggle("map-fullscreen");
      status.value = "Full-screen mode toggled";
      break;
    case "narrow":
      simulator.classList.toggle("forced-narrow");
      status.value = "Narrow layout toggled";
      break;
    case "spa":
      history.pushState(
        {},
        "",
        adapterSite
          ? `/adapters/${adapterSite}/map/${Date.now()}`
          : `/map/${Date.now()}`,
      );
      mapSlot.replaceChildren(createMap());
      window.dispatchEvent(new CustomEvent("routenest:navigation"));
      status.value = "SPA navigation simulated";
      break;
  }
});
