import { describe, expect, it } from "vitest";
import {
  parseRpcSearchRows,
  routeMapResponseSchema,
  selectionStateSchema,
  syncStatusSchema,
} from "./index";

describe("public contracts", () => {
  it("maps Supabase search rows into camel-case contracts", () => {
    const result = parseRpcSearchRows([
      {
        id: "00000000-0000-4000-8000-000000000356",
        tfl_line_id: "356",
        route_number: "356",
        display_name: "356",
        is_night_route: false,
        variant_count: 2,
        directions: ["inbound", "outbound"],
        endpoints: [{ direction: "inbound", origin: "A", destination: "B" }],
      },
    ]);
    expect(result[0].tflLineId).toBe("356");
    expect(result[0].variantCount).toBe(2);
  });

  it("enforces the ten-route selection limit", () => {
    const routes = Array.from({ length: 11 }, (_, index) => ({
      id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      tflLineId: String(index),
      routeNumber: String(index),
      displayName: String(index),
      enabled: true,
      direction: "all",
    }));
    expect(selectionStateSchema.safeParse({ version: 1, routes }).success).toBe(
      false,
    );
  });

  it("rejects a map response without line geometry", () => {
    expect(
      routeMapResponseSchema.safeParse({ route: {}, variants: [] }).success,
    ).toBe(false);
  });

  it("accepts PostgreSQL timestamps with an explicit UTC offset", () => {
    const parsed = syncStatusSchema.parse({
      lastSuccessfulSync: "2026-07-21T21:13:01.156045+00:00",
      activeRouteCount: 676,
      activeVariantCount: 1401,
      stopCount: 19994,
      dataAgeSeconds: 30,
      geometrySources: { tfl: 199, constructed_from_stop_sequence: 1202 },
      routesMissingTflGeometry: 579,
    });
    expect(parsed.lastSuccessfulSync).toContain("+00:00");
    expect(
      routeMapResponseSchema.safeParse({
        route: {
          id: "00000000-0000-4000-8000-000000000356",
          tflLineId: "356",
          routeNumber: "356",
          displayName: "356",
          isNightRoute: false,
          retrievedAt: "2026-07-21T20:48:16.20048+00:00",
        },
        variants: [],
      }).success,
    ).toBe(true);
  });
});
