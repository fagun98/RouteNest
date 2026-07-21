import {
  parseRpcSearchRows,
  routeMapResponseSchema,
  syncStatusSchema,
  type RouteMapResponse,
  type RouteSearchResult,
  type SyncStatus,
} from "@routenest/contracts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  fixtureRoutes,
  fixtureSearchResults,
  fixtureSyncStatus,
} from "./fixture-data";

let client: SupabaseClient | null = null;

export function usesFixtures(): boolean {
  return process.env.NEXT_PUBLIC_ROUTE_DATA_SOURCE === "fixture";
}

function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error("Supabase public configuration is missing");
  }
  client = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}

function fixtureSearch(query: string): RouteSearchResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return fixtureSearchResults
    .filter((route) =>
      [
        route.routeNumber,
        route.tflLineId,
        route.displayName,
        ...route.endpoints.flatMap((item) => [
          item.origin ?? "",
          item.destination ?? "",
        ]),
      ].some((value) => value.toLowerCase().includes(needle)),
    )
    .sort((left, right) => {
      const leftRank =
        left.routeNumber.toLowerCase() === needle
          ? 0
          : left.routeNumber.toLowerCase().startsWith(needle)
            ? 1
            : 2;
      const rightRank =
        right.routeNumber.toLowerCase() === needle
          ? 0
          : right.routeNumber.toLowerCase().startsWith(needle)
            ? 1
            : 2;
      return (
        leftRank - rightRank ||
        left.routeNumber.localeCompare(right.routeNumber, undefined, {
          numeric: true,
        })
      );
    });
}

export async function searchRoutes(
  query: string,
): Promise<RouteSearchResult[]> {
  if (usesFixtures()) return fixtureSearch(query);
  const { data, error } = await supabase().rpc("bus_overlay_search_routes", {
    search_text: query,
    limit_count: 25,
  });
  if (error) throw new Error("Unable to search bus routes");
  return parseRpcSearchRows(data);
}

export async function getRoutesByLineIds(
  lineIds: string[],
): Promise<RouteMapResponse[]> {
  if (lineIds.length === 0) return [];
  if (lineIds.length > 10) throw new Error("At most 10 routes can be selected");
  if (usesFixtures()) {
    return lineIds.flatMap((lineId) => {
      const route = fixtureRoutes.find(
        (item) => item.route.tflLineId.toLowerCase() === lineId.toLowerCase(),
      );
      return route ? [routeMapResponseSchema.parse(route)] : [];
    });
  }
  const { data, error } = await supabase().rpc(
    "bus_overlay_get_routes_by_line_ids",
    {
      tfl_line_ids: lineIds,
    },
  );
  if (error) throw new Error("Unable to load selected routes");
  return routeMapResponseSchema.array().parse(data);
}

export async function getSyncStatus(): Promise<SyncStatus> {
  if (usesFixtures()) return syncStatusSchema.parse(fixtureSyncStatus);
  const { data, error } = await supabase().rpc("bus_overlay_get_sync_status");
  if (error) throw new Error("Unable to load bus data status");
  return syncStatusSchema.parse(data);
}
