import { fixtureRoutes } from "@routenest/route-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SvgRouteOverlay } from "./svg-route-overlay";

class ResizeObserverStub {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

describe("SVG route overlay", () => {
  afterEach(() => {
    document.documentElement
      .querySelectorAll("[data-routenest-overlay-root]")
      .forEach((element) => element.remove());
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("isolates rendering, preserves pointer input, and cleans up completely", () => {
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
    const container = document.createElement("div");
    vi.spyOn(container, "getBoundingClientRect").mockReturnValue({
      width: 800,
      height: 600,
      top: 20,
      left: 40,
      right: 840,
      bottom: 620,
      x: 40,
      y: 20,
      toJSON: () => ({}),
    });
    document.body.append(container);
    const overlay = new SvgRouteOverlay({
      container,
      viewport: {
        center: [-0.12, 51.5],
        zoom: 11,
        bearing: 0,
        pitch: 0,
        timestamp: 0,
        bounds: { west: -0.3, south: 51.35, east: 0.1, north: 51.65 },
      },
      state: {
        routes: fixtureRoutes,
        selected: [
          {
            id: fixtureRoutes[0].route.id,
            tflLineId: "356",
            routeNumber: "356",
            displayName: "356",
            enabled: true,
            direction: "all",
          },
        ],
        showStops: true,
      },
    });
    const root = document.documentElement.querySelector<HTMLElement>(
      "[data-routenest-overlay-root]",
    );
    expect(root?.style.pointerEvents).toBe("none");
    expect(root?.shadowRoot?.querySelectorAll("path").length).toBeGreaterThan(
      0,
    );
    expect(overlay.diagnostics()).toMatchObject({
      activeObservers: 1,
      activeListeners: 3,
    });

    overlay.destroy();
    overlay.destroy();
    expect(root?.isConnected).toBe(false);
    expect(overlay.diagnostics()).toMatchObject({
      activeObservers: 0,
      activeListeners: 0,
    });
    container.remove();
  });
});
