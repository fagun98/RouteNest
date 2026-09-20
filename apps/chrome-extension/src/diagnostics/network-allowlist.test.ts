import { describe, expect, it, vi } from "vitest";
import {
  extensionNetworkAllowlist,
  isAllowedExtensionNetworkUrl,
} from "./network-allowlist";

describe("extension network allowlist", () => {
  it("allows no hosted-site network calls in fixture mode", () => {
    vi.stubGlobal("__ROUTENEST_ROUTE_CONFIG__", {
      dataSource: "fixture",
      supabaseUrl: "",
      supabasePublishableKey: "",
    });
    expect(extensionNetworkAllowlist().size).toBe(0);
    expect(
      isAllowedExtensionNetworkUrl(
        new URL("https://openstreetmap.org/api/0.6/map"),
      ),
    ).toBe(false);
  });

  it("allows only the configured public RouteNest API origin", () => {
    vi.stubGlobal("__ROUTENEST_ROUTE_CONFIG__", {
      dataSource: "supabase",
      supabaseUrl: "https://public-route-data.example",
      supabasePublishableKey: "public-test-value",
    });
    expect(
      isAllowedExtensionNetworkUrl(
        new URL(
          "https://public-route-data.example/rest/v1/rpc/bus_overlay_search_routes",
        ),
      ),
    ).toBe(true);
    expect(
      isAllowedExtensionNetworkUrl(new URL("https://wheelmap.org/private")),
    ).toBe(false);
  });
});
