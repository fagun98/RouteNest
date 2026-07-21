import { z } from "zod";

export const directionSchema = z.enum(["all", "inbound", "outbound"]);
export type RouteDirection = z.infer<typeof directionSchema>;

const coordinateSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

export const lineGeometrySchema = z.union([
  z.object({
    type: z.literal("LineString"),
    coordinates: z.array(coordinateSchema).min(2),
  }),
  z.object({
    type: z.literal("MultiLineString"),
    coordinates: z.array(z.array(coordinateSchema).min(2)).min(1),
  }),
]);

export type LineGeometry = z.infer<typeof lineGeometrySchema>;

export const routeEndpointSchema = z.object({
  direction: z.enum(["inbound", "outbound", "unknown"]),
  origin: z.string().nullable(),
  destination: z.string().nullable(),
});

export const routeSearchResultSchema = z.object({
  id: z.string().uuid(),
  tflLineId: z.string().min(1),
  routeNumber: z.string().min(1),
  displayName: z.string().min(1),
  isNightRoute: z.boolean(),
  variantCount: z.number().int().nonnegative(),
  directions: z.array(z.enum(["inbound", "outbound", "unknown"])),
  endpoints: z.array(routeEndpointSchema),
});

export type RouteSearchResult = z.infer<typeof routeSearchResultSchema>;

export const routeStopSchema = z.object({
  id: z.string().uuid(),
  tflStopId: z.string().min(1),
  name: z.string().min(1),
  stopLetter: z.string().nullable(),
  towards: z.string().nullable().optional(),
  sequence: z.number().int().nonnegative(),
  latitude: z.number().min(49).max(53),
  longitude: z.number().min(-3).max(2),
});

export const routeVariantSchema = z.object({
  id: z.string().uuid(),
  direction: z.enum(["inbound", "outbound", "unknown"]),
  origin: z.string().nullable(),
  destination: z.string().nullable(),
  serviceType: z.string(),
  geometrySource: z.enum(["tfl", "constructed_from_stop_sequence"]),
  geometry: lineGeometrySchema,
  stops: z.array(routeStopSchema),
});

export const routeMapResponseSchema = z.object({
  route: z.object({
    id: z.string().uuid(),
    tflLineId: z.string().min(1),
    routeNumber: z.string().min(1),
    displayName: z.string().min(1),
    isNightRoute: z.boolean(),
    retrievedAt: z.string().datetime({ offset: true }),
  }),
  variants: z.array(routeVariantSchema),
});

export type RouteMapResponse = z.infer<typeof routeMapResponseSchema>;
export type RouteVariant = z.infer<typeof routeVariantSchema>;
export type RouteStop = z.infer<typeof routeStopSchema>;

export const syncStatusSchema = z.object({
  lastSuccessfulSync: z.string().datetime({ offset: true }).nullable(),
  activeRouteCount: z.number().int().nonnegative(),
  activeVariantCount: z.number().int().nonnegative(),
  stopCount: z.number().int().nonnegative(),
  dataAgeSeconds: z.number().int().nonnegative().nullable(),
  geometrySources: z.record(z.string(), z.number().int().nonnegative()),
  routesMissingTflGeometry: z.number().int().nonnegative(),
});

export type SyncStatus = z.infer<typeof syncStatusSchema>;

export const diagnosticsSchema = z.object({
  supabaseConfigured: z.boolean(),
  mapStyleConfigured: z.boolean(),
  mapStyleProvider: z.string(),
  cacheDirectoryPresent: z.boolean(),
  cacheEntryCount: z.number().int().nonnegative(),
  status: syncStatusSchema.nullable(),
});

export type Diagnostics = z.infer<typeof diagnosticsSchema>;

export const selectedRouteSchema = z.object({
  id: z.string().uuid(),
  tflLineId: z.string().min(1),
  routeNumber: z.string().min(1),
  displayName: z.string().min(1),
  enabled: z.boolean(),
  direction: directionSchema,
});

export const selectionStateSchema = z.object({
  version: z.literal(1),
  routes: z.array(selectedRouteSchema).max(10),
});

export type SelectedRoute = z.infer<typeof selectedRouteSchema>;
export type SelectionState = z.infer<typeof selectionStateSchema>;

export function parseRpcSearchRows(value: unknown): RouteSearchResult[] {
  const rows = z
    .array(
      z.object({
        id: z.string().uuid(),
        tfl_line_id: z.string(),
        route_number: z.string(),
        display_name: z.string(),
        is_night_route: z.boolean(),
        variant_count: z.coerce.number().int().nonnegative(),
        directions: z.array(z.string()),
        endpoints: z.array(routeEndpointSchema),
      }),
    )
    .parse(value);
  return rows.map((row) =>
    routeSearchResultSchema.parse({
      id: row.id,
      tflLineId: row.tfl_line_id,
      routeNumber: row.route_number,
      displayName: row.display_name,
      isNightRoute: row.is_night_route,
      variantCount: row.variant_count,
      directions: row.directions,
      endpoints: row.endpoints,
    }),
  );
}
