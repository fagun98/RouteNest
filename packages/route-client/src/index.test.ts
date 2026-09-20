import type { RouteClient } from "./index";
import { describe, expect, it, vi } from "vitest";
import {
  CachedRouteClient,
  createFixtureRouteClient,
  createSupabaseRouteClient,
} from "./index";

describe("route client", () => {
  it("searches the Phase 1 fixtures and preserves string line IDs", async () => {
    const client = createFixtureRouteClient();
    const rows = await client.searchRoutes("356");
    expect(rows[0]).toMatchObject({ tflLineId: "356", routeNumber: "356" });
    expect((await client.getRoutesByLineIds(["356"]))[0].variants).toHaveLength(
      2,
    );
  });

  it("calls only the public read RPC path and validates responses", async () => {
    const fetchImpl: typeof fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify([
            {
              id: "00000000-0000-4000-8000-000000000356",
              tfl_line_id: "356",
              route_number: "356",
              display_name: "356",
              is_night_route: false,
              variant_count: 2,
              directions: ["inbound", "outbound"],
              endpoints: [],
            },
          ]),
          { status: 200 },
        ),
    );
    const client = createSupabaseRouteClient({
      url: "https://example.supabase.co",
      publishableKey: "public-test-key",
      fetchImpl,
    });
    expect(await client.searchRoutes("356")).toHaveLength(1);
    expect(vi.mocked(fetchImpl).mock.calls[0][0]).toBe(
      "https://example.supabase.co/rest/v1/rpc/bus_overlay_search_routes",
    );
  });

  it("binds the default fetch implementation to the service-worker global", async () => {
    const fetchImpl = vi.fn(function (this: unknown) {
      if (this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(
        new Response(
          JSON.stringify([
            {
              id: "00000000-0000-4000-8000-000000000356",
              tfl_line_id: "356",
              route_number: "356",
              display_name: "356",
              is_night_route: false,
              variant_count: 2,
              directions: ["inbound", "outbound"],
              endpoints: [],
            },
          ]),
          { status: 200 },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchImpl);

    try {
      const client = createSupabaseRouteClient({
        url: "https://example.supabase.co",
        publishableKey: "public-test-key",
      });
      expect(await client.searchRoutes("356")).toHaveLength(1);
      expect(fetchImpl).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("deduplicates cached geometry requests", async () => {
    const fixture = createFixtureRouteClient();
    const spy = vi.spyOn(fixture, "getRoutesByLineIds");
    const values = new Map<string, unknown>();
    const storage = {
      async get(key: string) {
        return values.get(key);
      },
      async set(key: string, value: unknown) {
        values.set(key, value);
      },
    };
    const cached: RouteClient = new CachedRouteClient(fixture, storage);
    await Promise.all([
      cached.getRoutesByLineIds(["356"]),
      cached.getRoutesByLineIds(["356"]),
    ]);
    await cached.getRoutesByLineIds(["356"]);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
