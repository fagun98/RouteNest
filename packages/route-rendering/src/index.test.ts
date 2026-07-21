import type { SelectedRoute } from "@routenest/contracts";
import { fixtureRoutes } from "@routenest/route-client";
import { describe, expect, it } from "vitest";
import { buildRouteCollections, colorForRoute, ROUTE_PALETTE } from "./index";

const selected: SelectedRoute[] = [
  {
    id: "00000000-0000-4000-8000-000000000356",
    tflLineId: "356",
    routeNumber: "356",
    displayName: "356",
    enabled: true,
    direction: "inbound",
  },
];

describe("shared route rendering", () => {
  it("uses a stable deterministic color", () => {
    expect(colorForRoute("356")).toBe(colorForRoute("356"));
    expect(ROUTE_PALETTE).toContain(colorForRoute("356"));
  });

  it("filters variants and stop visibility without changing route data", () => {
    const visible = buildRouteCollections(fixtureRoutes, selected, true);
    const withoutStops = buildRouteCollections(fixtureRoutes, selected, false);
    expect(visible.lines.features).toHaveLength(1);
    expect(visible.lines.features[0].properties.direction).toBe("inbound");
    expect(visible.stops.features.length).toBeGreaterThan(0);
    expect(withoutStops.stops.features).toEqual([]);
  });
});
