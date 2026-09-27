import { fixtureRoutes } from "@routenest/route-client";
import type { SelectedRoute } from "@routenest/contracts";
import type { MapViewport } from "@extension/adapters/contracts/viewport-bridge";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompanionMap } from "./companion-map";

const mapMocks = vi.hoisted(() => {
  const instances: MockMap[] = [];
  const supported = vi.fn(() => true);

  class MockSource {
    setData = vi.fn();
  }

  class MockMap {
    options: Record<string, unknown>;
    sources = new Map<string, MockSource>();
    listeners = new Map<string, Set<(event?: unknown) => void>>();
    onceListeners = new Map<string, Set<(event?: unknown) => void>>();
    addLayer = vi.fn();
    addControl = vi.fn();
    easeTo = vi.fn();
    jumpTo = vi.fn();
    fitBounds = vi.fn();
    setStyle = vi.fn();
    remove = vi.fn();

    constructor(options: Record<string, unknown>) {
      this.options = options;
      instances.push(this);
    }

    addSource(id: string) {
      this.sources.set(id, new MockSource());
    }

    getSource(id: string) {
      return this.sources.get(id);
    }

    on(event: string, listener: (event?: unknown) => void) {
      const listeners = this.listeners.get(event) ?? new Set();
      listeners.add(listener);
      this.listeners.set(event, listeners);
    }

    once(event: string, listener: (event?: unknown) => void) {
      const listeners = this.onceListeners.get(event) ?? new Set();
      listeners.add(listener);
      this.onceListeners.set(event, listeners);
    }

    off(event: string, listener: (event?: unknown) => void) {
      this.listeners.get(event)?.delete(listener);
      this.onceListeners.get(event)?.delete(listener);
    }

    emit(event: string, value?: unknown) {
      for (const listener of this.listeners.get(event) ?? []) listener(value);
      const once = [...(this.onceListeners.get(event) ?? [])];
      this.onceListeners.delete(event);
      for (const listener of once) listener(value);
    }
  }

  class MockBounds {
    positions: Array<[number, number]> = [];
    extend(position: [number, number]) {
      this.positions.push(position);
      return this;
    }
  }

  return { instances, supported, MockMap, MockBounds };
});

vi.mock("maplibre-gl", () => ({
  default: {
    Map: mapMocks.MockMap,
    NavigationControl: class {},
    supported: mapMocks.supported,
  },
  LngLatBounds: mapMocks.MockBounds,
  setWorkerUrl: vi.fn(),
}));

const route = fixtureRoutes[0];
const selection: SelectedRoute = {
  id: route.route.id,
  tflLineId: route.route.tflLineId,
  routeNumber: route.route.routeNumber,
  displayName: route.route.displayName,
  enabled: true,
  direction: "all",
};

function viewport(overrides: Partial<MapViewport> = {}): MapViewport {
  return {
    center: [-0.1, 51.5],
    zoom: 12,
    bearing: 0,
    pitch: 0,
    metersPerPixel: 24,
    sourceQuality: "host-projection",
    timestamp: Date.now(),
    ...overrides,
  };
}

function latestMap() {
  const map = mapMocks.instances.at(-1);
  if (!map) throw new Error("MapLibre map was not constructed");
  return map;
}

describe("CompanionMap", () => {
  beforeEach(() => {
    mapMocks.instances.length = 0;
    mapMocks.supported.mockReturnValue(true);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates one real street map and updates route data without resetting its camera", async () => {
    const { rerender, unmount } = render(
      <CompanionMap
        routes={[route]}
        selected={[selection]}
        showStops
        mode="independent"
      />,
    );
    const map = latestMap();
    expect(map.options.style).toBe(
      "https://tiles.openfreemap.org/styles/positron",
    );

    act(() => map.emit("load"));
    expect(map.sources.get("routenest-companion-routes")).toBeDefined();
    expect(map.sources.get("routenest-companion-stops")).toBeDefined();
    expect(map.addLayer).toHaveBeenCalledTimes(4);

    rerender(
      <CompanionMap
        routes={[route]}
        selected={[{ ...selection, enabled: false }]}
        showStops={false}
        mode="independent"
      />,
    );
    await waitFor(() =>
      expect(
        map.sources.get("routenest-companion-routes")?.setData,
      ).toHaveBeenCalled(),
    );
    expect(mapMocks.instances).toHaveLength(1);
    expect(map.jumpTo).not.toHaveBeenCalled();
    expect(map.easeTo).not.toHaveBeenCalled();

    unmount();
    expect(map.remove).toHaveBeenCalledOnce();
  });

  it("follows reliable host scale, pauses for user movement, and resumes on request", async () => {
    const user = userEvent.setup();
    const firstViewport = viewport();
    const { rerender } = render(
      <CompanionMap
        routes={[route]}
        selected={[selection]}
        showStops
        mode="following"
        hostViewport={firstViewport}
      />,
    );
    const map = latestMap();
    act(() => map.emit("load"));
    await waitFor(() => expect(map.easeTo).toHaveBeenCalledOnce());
    expect(screen.getByText("Following website")).toBeVisible();

    act(() => map.emit("movestart", { originalEvent: new Event("wheel") }));
    expect(await screen.findByText("Independent map")).toBeVisible();
    const callsBeforeUpdate = map.jumpTo.mock.calls.length;
    rerender(
      <CompanionMap
        routes={[route]}
        selected={[selection]}
        showStops
        mode="following"
        hostViewport={viewport({ center: [-0.2, 51.52], sequence: 2 })}
      />,
    );
    expect(map.jumpTo).toHaveBeenCalledTimes(callsBeforeUpdate);

    await user.click(screen.getByRole("button", { name: "Follow website" }));
    await waitFor(() => expect(map.easeTo).toHaveBeenCalledTimes(2));
    rerender(
      <CompanionMap
        routes={[route]}
        selected={[selection]}
        showStops
        mode="following"
        hostViewport={viewport({ center: [-0.21, 51.53], sequence: 3 })}
      />,
    );
    await waitFor(() => expect(map.jumpTo).toHaveBeenCalledOnce());
  });

  it("fits every selected variant and pauses website following", async () => {
    const user = userEvent.setup();
    render(
      <CompanionMap
        routes={[route]}
        selected={[selection]}
        showStops
        mode="following"
        hostViewport={viewport()}
      />,
    );
    const map = latestMap();
    act(() => map.emit("load"));
    await user.click(screen.getByRole("button", { name: "Fit routes" }));
    expect(map.fitBounds).toHaveBeenCalledOnce();
    const bounds = map.fitBounds.mock.calls[0][0] as InstanceType<
      typeof mapMocks.MockBounds
    >;
    expect(bounds.positions.length).toBeGreaterThan(1);
    expect(await screen.findByText("Independent map")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Follow website" }),
    ).toBeVisible();
  });

  it("rejects stale or unnormalized tracking data", () => {
    render(
      <CompanionMap
        routes={[]}
        selected={[]}
        showStops
        mode="following"
        hostViewport={viewport({
          metersPerPixel: undefined,
          timestamp: Date.now() - 120_000,
        })}
      />,
    );
    act(() => latestMap().emit("load"));
    expect(screen.getByText("Independent map")).toBeVisible();
    expect(latestMap().easeTo).not.toHaveBeenCalled();
  });

  it("shows honest load and WebGL failures without an SVG fallback", async () => {
    const { unmount } = render(
      <CompanionMap routes={[]} selected={[]} showStops mode="independent" />,
    );
    const map = latestMap();
    act(() => map.emit("error"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The street map could not load.",
    );
    expect(document.querySelector("svg")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry map" }));
    expect(map.setStyle).toHaveBeenCalledWith(
      "https://tiles.openfreemap.org/styles/positron",
    );
    unmount();

    mapMocks.supported.mockReturnValue(false);
    render(
      <CompanionMap routes={[]} selected={[]} showStops mode="independent" />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "WebGL is unavailable",
    );
  });
});
