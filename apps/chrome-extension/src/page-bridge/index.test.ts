import { afterEach, describe, expect, it, vi } from "vitest";

const SOURCE = "routenest-map-bridge-v1";

function bridgeMessage(
  session: string,
  type: string,
  payload: Record<string, unknown> = {},
  requestId?: string,
) {
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { source: SOURCE, version: 1, session, type, payload, requestId },
      origin: location.origin,
      source: window,
    }),
  );
}

async function response(type: string): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const listener = (event: MessageEvent) => {
      if (event.data?.source !== SOURCE || event.data?.type !== type) return;
      window.removeEventListener("message", listener);
      resolve(event.data as Record<string, unknown>);
    };
    window.addEventListener("message", listener);
  });
}

async function loadBridge() {
  vi.resetModules();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(window, "postMessage").mockImplementation((message: unknown) => {
    queueMicrotask(() =>
      window.dispatchEvent(
        new MessageEvent("message", {
          data: message,
          origin: location.origin,
          source: window,
        }),
      ),
    );
  });
  await import("./index");
}

afterEach(() => {
  const scope = window as typeof window & {
    map?: unknown;
    google?: unknown;
    olMap?: unknown;
    __routeNestPageBridgeCleanup?: () => void;
  };
  scope.__routeNestPageBridgeCleanup?.();
  delete scope.__routeNestPageBridgeCleanup;
  delete scope.map;
  delete scope.google;
  delete scope.olMap;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("page map bridge", () => {
  it("discovers and projects through an accessible Google Maps instance", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    vi.spyOn(container, "getBoundingClientRect").mockReturnValue({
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
    class OverlayView {
      setMap() {}
      getProjection() {
        return {
          fromLatLngToContainerPixel: (point: {
            lng(): number;
            lat(): number;
          }) => ({
            x: point.lng() * 2,
            y: point.lat() * -2,
          }),
        };
      }
    }
    class LatLng {
      constructor(
        private latitude: number,
        private longitude: number,
      ) {}
      lng() {
        return this.longitude;
      }
      lat() {
        return this.latitude;
      }
    }
    const listeners: Array<() => void> = [];
    (window as typeof window & { google: unknown; map: unknown }).google = {
      maps: { OverlayView, LatLng },
    };
    (window as typeof window & { map: unknown }).map = {
      getDiv: () => container,
      getCenter: () => ({ lng: () => -0.1, lat: () => 51.5 }),
      getZoom: () => 12,
      getHeading: () => 0,
      getTilt: () => 0,
      addListener: (_name: string, callback: () => void) => {
        listeners.push(callback);
        return { remove: () => undefined };
      },
    };
    await loadBridge();
    const session = "google-test";
    const discoveryPromise = response("DISCOVERY");
    bridgeMessage(session, "DISCOVER");
    const discovery = await discoveryPromise;
    const maps = (
      discovery.payload as { maps: Array<{ id: string; engine: string }> }
    ).maps;
    expect(maps).toMatchObject([{ engine: "google-maps" }]);

    const projectionPromise = response("PROJECT_RESULT");
    bridgeMessage(
      session,
      "PROJECT",
      { id: maps[0].id, positions: [[-0.1, 51.5]] },
      "google-projection",
    );
    const projection = await projectionPromise;
    expect(projection.payload).toEqual({ points: [[-0.2, -103]] });
  });

  it("uses standard EPSG:3857 conversion for OpenLayers without a global ol namespace", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    vi.spyOn(container, "getBoundingClientRect").mockReturnValue({
      width: 640,
      height: 480,
      top: 0,
      left: 0,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    const view = {
      getCenter: () => [0, 0],
      getZoom: () => 10,
      getRotation: () => 0,
      getResolution: () => 100,
      getProjection: () => ({ getCode: () => "EPSG:3857" }),
      on: () => undefined,
      un: () => undefined,
    };
    (window as typeof window & { olMap: unknown }).olMap = {
      getPixelFromCoordinate: ([x, y]: [number, number]) => [
        x / 1000,
        y / 1000,
      ],
      getViewport: () => container,
      getTargetElement: () => container,
      getView: () => view,
      on: () => undefined,
      un: () => undefined,
    };
    await loadBridge();
    const session = "openlayers-test";
    const discoveryPromise = response("DISCOVERY");
    bridgeMessage(session, "DISCOVER");
    const discovery = await discoveryPromise;
    const maps = (
      discovery.payload as { maps: Array<{ id: string; engine: string }> }
    ).maps;
    expect(maps).toMatchObject([{ engine: "openlayers" }]);

    const projectionPromise = response("PROJECT_RESULT");
    bridgeMessage(
      session,
      "PROJECT",
      { id: maps[0].id, positions: [[1, 0]] },
      "ol-projection",
    );
    const projection = await projectionPromise;
    const points = (projection.payload as { points: Array<[number, number]> })
      .points;
    expect(points[0][0]).toBeCloseTo(111.319, 2);
    expect(points[0][1]).toBeCloseTo(0, 5);
  });
});
