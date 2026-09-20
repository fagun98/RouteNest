import type { SiteMapAdapter, SupportedSiteId } from "./site-adapter";
import { activeTransparentMapCount } from "./shared/transparent-maplibre-overlay";
import { OpenRailwayMapAdapter } from "./openrailwaymap/openrailwaymap-adapter";
import { OpenStreetBrowserAdapter } from "./openstreetbrowser/openstreetbrowser-adapter";
import { OpenStreetMapAdapter } from "./openstreetmap/openstreetmap-adapter";
import { OsmappAdapter } from "./osmapp/osmapp-adapter";
import { WheelmapAdapter } from "./wheelmap/wheelmap-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();

vi.mock("maplibre-gl", () => ({
  default: {
    Map: class {
      constructor() {
        sources.clear();
      }
      once(_event: string, callback: () => void) {
        callback();
      }
      addSource(id: string) {
        sources.set(id, { setData: vi.fn() });
      }
      getSource(id: string) {
        return sources.get(id);
      }
      addLayer() {}
      jumpTo() {}
      resize() {}
      remove() {}
    },
  },
}));

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

const adapters: Array<{
  id: SupportedSiteId;
  create: () => SiteMapAdapter;
  url: string;
  className: string;
}> = [
  {
    id: "osmapp",
    create: () => new OsmappAdapter(),
    url: "https://osmapp.org/#12/51.4/-0.02",
    className: "maplibregl-map",
  },
  {
    id: "wheelmap",
    create: () => new WheelmapAdapter(),
    url: "https://wheelmap.org/",
    className: "leaflet-container",
  },
  {
    id: "openstreetbrowser",
    create: () => new OpenStreetBrowserAdapter(),
    url: "https://openstreetbrowser.org/#map=12/51.4/-0.02",
    className: "leaflet-container",
  },
  {
    id: "openstreetmap",
    create: () => new OpenStreetMapAdapter(),
    url: "https://www.openstreetmap.org/#map=12/51.4/-0.02",
    className: "leaflet-container",
  },
  {
    id: "openrailwaymap",
    create: () => new OpenRailwayMapAdapter(),
    url: "https://www.openrailwaymap.org/",
    className: "leaflet-container",
  },
];

function mountFixture(id: SupportedSiteId, className: string) {
  window.history.replaceState(null, "", `/adapters/${id}`);
  const container = document.createElement("div");
  container.className = className;
  container.dataset.routenestAdapterMap = "true";
  container.dataset.centerLongitude = "-0.025";
  container.dataset.centerLatitude = "51.408";
  container.dataset.zoom = "12";
  document.body.append(container);
  return container;
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 800,
    height: 600,
    top: 0,
    left: 0,
    right: 800,
    bottom: 600,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
});

afterEach(() => {
  document.documentElement
    .querySelector("#routenest-map-overlay-root")
    ?.remove();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

for (const definition of adapters) {
  describe(`${definition.id} adapter contract`, () => {
    it("matches its supported host and rejects an unrelated host", () => {
      const adapter = definition.create();
      expect(adapter.matches(new URL(definition.url))).toBe(true);
      expect(adapter.matches(new URL("https://example.com/map"))).toBe(false);
    });

    it("detects the sanitized fixture and reports its integration mode", async () => {
      mountFixture(definition.id, definition.className);
      const adapter = definition.create();
      const inspection = await adapter.inspectPage();
      expect(inspection).toMatchObject({
        siteId: definition.id,
        supportedPage: true,
        mapFound: true,
        integrationMode: "synchronized-transparent-overlay",
        viewportSource: "sanitized-fixture-events",
      });
      await adapter.destroy();
    });

    it("reports a missing map and falls back safely", async () => {
      window.history.replaceState(null, "", `/adapters/${definition.id}`);
      const adapter = definition.create();
      const inspection = await adapter.inspectPage();
      expect(inspection.mapFound).toBe(false);
      expect(inspection.warnings.join(" ")).toMatch(/could not find/i);
      await adapter.destroy();
    });

    it("mounts exactly one non-interactive overlay and cleans it up", async () => {
      const container = mountFixture(definition.id, definition.className);
      const adapter = definition.create();
      const viewport = await adapter.getViewport();
      expect(viewport).not.toBeNull();
      const context = {
        container,
        viewport: viewport!,
        state: { routes: [], selected: [], showStops: true },
      };
      await adapter.mountOverlay(context);
      await adapter.mountOverlay(context);
      expect(
        document.querySelectorAll("#routenest-map-overlay-root"),
      ).toHaveLength(1);
      expect(
        document.querySelector<HTMLElement>("#routenest-map-overlay-root")
          ?.style.pointerEvents,
      ).toBe("none");
      await adapter.destroy();
      expect(
        document.querySelectorAll("#routenest-map-overlay-root"),
      ).toHaveLength(0);
      expect(activeTransparentMapCount()).toBe(0);
    });
  });
}

describe("multi-site adapter leak audit", () => {
  it("mounts and destroys each adapter 25 times without retained roots or maps", async () => {
    for (const definition of adapters) {
      for (let cycle = 0; cycle < 25; cycle += 1) {
        document.body.replaceChildren();
        const container = mountFixture(definition.id, definition.className);
        const adapter = definition.create();
        const viewport = await adapter.getViewport();
        await adapter.mountOverlay({
          container,
          viewport: viewport!,
          state: { routes: [], selected: [], showStops: true },
        });
        await adapter.destroy();
      }
      expect(
        document.querySelectorAll("#routenest-map-overlay-root"),
      ).toHaveLength(0);
      expect(activeTransparentMapCount()).toBe(0);
    }
  });
});
