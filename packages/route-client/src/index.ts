import {
  parseRpcSearchRows,
  routeMapResponseSchema,
  syncStatusSchema,
  type RouteMapResponse,
  type RouteSearchResult,
  type SyncStatus,
} from "@routenest/contracts";
import { z } from "zod";
import {
  fixtureRoutes,
  fixtureSearchResults,
  fixtureSyncStatus,
} from "./fixture-data";

export { fixtureRoutes, fixtureSearchResults, fixtureSyncStatus };

export interface RouteClient {
  searchRoutes(query: string): Promise<RouteSearchResult[]>;
  getRoutesByLineIds(lineIds: string[]): Promise<RouteMapResponse[]>;
  getSyncStatus(): Promise<SyncStatus>;
}

export type SupabaseRouteClientOptions = {
  url: string;
  publishableKey: string;
  fetchImpl?: typeof fetch;
};

function normalizedSupabaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "https:") {
    throw new Error("Supabase URL must use HTTPS");
  }
  return url.origin;
}

async function rpc(
  options: Required<SupabaseRouteClientOptions>,
  name: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const response = await options.fetchImpl(
    `${normalizedSupabaseUrl(options.url)}/rest/v1/rpc/${name}`,
    {
      method: "POST",
      headers: {
        apikey: options.publishableKey,
        Authorization: `Bearer ${options.publishableKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw new Error("Bus-route data could not be loaded");
  return response.json() as Promise<unknown>;
}

export function createSupabaseRouteClient(
  rawOptions: SupabaseRouteClientOptions,
): RouteClient {
  if (!rawOptions.publishableKey.trim()) {
    throw new Error("Supabase publishable configuration is missing");
  }
  const options: Required<SupabaseRouteClientOptions> = {
    ...rawOptions,
    url: normalizedSupabaseUrl(rawOptions.url),
    fetchImpl: rawOptions.fetchImpl ?? globalThis.fetch.bind(globalThis),
  };
  return {
    async searchRoutes(query) {
      const value = await rpc(options, "bus_overlay_search_routes", {
        search_text: query,
        limit_count: 25,
      });
      return parseRpcSearchRows(value);
    },
    async getRoutesByLineIds(lineIds) {
      const normalized = normalizeLineIds(lineIds);
      if (normalized.length === 0) return [];
      const value = await rpc(options, "bus_overlay_get_routes_by_line_ids", {
        tfl_line_ids: normalized,
      });
      return routeMapResponseSchema.array().parse(value);
    },
    async getSyncStatus() {
      return syncStatusSchema.parse(
        await rpc(options, "bus_overlay_get_sync_status", {}),
      );
    },
  };
}

function rankFixture(query: string, route: RouteSearchResult): number {
  const routeNumber = route.routeNumber.toLowerCase();
  if (routeNumber === query) return 0;
  if (routeNumber.startsWith(query)) return 1;
  return 2;
}

export function createFixtureRouteClient(): RouteClient {
  return {
    async searchRoutes(query) {
      const needle = query.trim().toLowerCase();
      if (!needle) return [];
      return fixtureSearchResults
        .filter((route) =>
          [
            route.routeNumber,
            route.tflLineId,
            route.displayName,
            ...route.endpoints.flatMap((endpoint) => [
              endpoint.origin ?? "",
              endpoint.destination ?? "",
            ]),
          ].some((value) => value.toLowerCase().includes(needle)),
        )
        .sort(
          (left, right) =>
            rankFixture(needle, left) - rankFixture(needle, right) ||
            left.routeNumber.localeCompare(right.routeNumber, undefined, {
              numeric: true,
            }),
        );
    },
    async getRoutesByLineIds(lineIds) {
      const normalized = normalizeLineIds(lineIds);
      return normalized.flatMap((lineId) => {
        const route = fixtureRoutes.find(
          (item) => item.route.tflLineId.toLowerCase() === lineId.toLowerCase(),
        );
        return route ? [routeMapResponseSchema.parse(route)] : [];
      });
    },
    async getSyncStatus() {
      return syncStatusSchema.parse(fixtureSyncStatus);
    },
  };
}

function normalizeLineIds(lineIds: string[]): string[] {
  const result = z.array(z.string().trim().min(1)).max(10).parse(lineIds);
  return [...new Set(result.map((value) => value.toLowerCase()))];
}

export type CacheStorage = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
};

const routeCacheSchema = z.object({
  version: z.literal(1),
  routes: z.record(z.string(), routeMapResponseSchema),
  searches: z.record(z.string(), z.array(z.string())),
  searchRows: z.record(z.string(), routeSearchResultArraySchema()),
});

function routeSearchResultArraySchema() {
  return z.array(
    z.object({
      id: z.string().uuid(),
      tflLineId: z.string(),
      routeNumber: z.string(),
      displayName: z.string(),
      isNightRoute: z.boolean(),
      variantCount: z.number().int().nonnegative(),
      directions: z.array(z.enum(["inbound", "outbound", "unknown"])),
      endpoints: z.array(
        z.object({
          direction: z.enum(["inbound", "outbound", "unknown"]),
          origin: z.string().nullable(),
          destination: z.string().nullable(),
        }),
      ),
    }),
  );
}

type RouteCacheRecord = z.infer<typeof routeCacheSchema>;

const emptyCache = (): RouteCacheRecord => ({
  version: 1,
  routes: {},
  searches: {},
  searchRows: {},
});

export class CachedRouteClient implements RouteClient {
  private memory: RouteCacheRecord | null = null;
  private readonly pendingRoutes = new Map<
    string,
    Promise<RouteMapResponse[]>
  >();

  constructor(
    private readonly client: RouteClient,
    private readonly storage: CacheStorage,
    private readonly storageKey = "routenest.route-cache.v1",
  ) {}

  private async read(): Promise<RouteCacheRecord> {
    if (this.memory) return this.memory;
    const parsed = routeCacheSchema.safeParse(
      await this.storage.get(this.storageKey),
    );
    this.memory = parsed.success ? parsed.data : emptyCache();
    return this.memory;
  }

  private async write(cache: RouteCacheRecord): Promise<void> {
    this.memory = cache;
    await this.storage.set(this.storageKey, cache);
  }

  async searchRoutes(query: string): Promise<RouteSearchResult[]> {
    const key = query.trim().toLowerCase();
    if (!key) return [];
    const cache = await this.read();
    if (cache.searchRows[key]) return cache.searchRows[key];
    const rows = await this.client.searchRoutes(query);
    cache.searchRows[key] = rows;
    cache.searches[key] = rows.map((row) => row.tflLineId);
    await this.write(cache);
    return rows;
  }

  async getRoutesByLineIds(lineIds: string[]): Promise<RouteMapResponse[]> {
    const normalized = normalizeLineIds(lineIds);
    const cache = await this.read();
    const missing = normalized.filter((lineId) => !cache.routes[lineId]);
    if (missing.length > 0) {
      const requestKey = [...missing].sort().join(",");
      let pending = this.pendingRoutes.get(requestKey);
      if (!pending) {
        pending = this.client.getRoutesByLineIds(missing);
        this.pendingRoutes.set(requestKey, pending);
      }
      try {
        for (const route of await pending) {
          cache.routes[route.route.tflLineId.toLowerCase()] = route;
        }
        await this.write(cache);
      } finally {
        this.pendingRoutes.delete(requestKey);
      }
    }
    return normalized.flatMap((lineId) =>
      cache.routes[lineId] ? [cache.routes[lineId]] : [],
    );
  }

  getSyncStatus(): Promise<SyncStatus> {
    return this.client.getSyncStatus();
  }
}
