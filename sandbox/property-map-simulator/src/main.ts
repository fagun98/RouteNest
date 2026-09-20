import "./styles.css";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Sandbox root is missing");

const adapterMatch = location.pathname.match(
  /^\/adapters\/(osmapp|wheelmap|openstreetbrowser|openstreetmap|openrailwaymap)(?:\/|$)/,
);
const adapterSite = adapterMatch?.[1] ?? null;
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
          A neutral RouteNest-owned page for testing map overlays. It contains no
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
    adapterSite === "osmapp"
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

function map(): HTMLElement | null {
  return mapSlot.querySelector<HTMLElement>(
    "[data-routenest-adapter-map], [data-routenest-sandbox-map]",
  );
}

function publishViewport(element: HTMLElement) {
  element.dispatchEvent(
    new CustomEvent("routenest:sandbox-viewport", { bubbles: true }),
  );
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
