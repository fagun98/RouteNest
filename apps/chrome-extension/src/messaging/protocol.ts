import {
  directionSchema,
  routeMapResponseSchema,
  routeSearchResultSchema,
} from "@routenest/contracts";
import { z } from "zod";
import { extensionStateSchema } from "@extension/storage/state";

const integrationModeSchema = z.enum([
  "native-host-layer",
  "synchronized-transparent-overlay",
  "url-synchronized-overlay",
  "manual-synchronized-overlay",
  "companion-map",
  "unsupported",
]);
const pageKindSchema = z.enum([
  "map",
  "search-results",
  "property-detail",
  "edit",
  "unsupported",
]);
const siteIdSchema = z.enum([
  "osmapp",
  "wheelmap",
  "openstreetbrowser",
  "openstreetmap",
  "openrailwaymap",
  "generic",
  "sandbox",
  "rightmove",
]);
const mapLibrarySchema = z.enum([
  "maplibre",
  "mapbox-gl",
  "leaflet",
  "google-maps",
  "openlayers",
  "unknown",
]);
const viewportSchema = z.object({
  center: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  zoom: z.number().min(0).max(30),
  bearing: z.number().min(-360).max(360),
  pitch: z.number().min(0).max(90),
  bounds: z
    .object({
      west: z.number(),
      south: z.number(),
      east: z.number(),
      north: z.number(),
    })
    .optional(),
  metersPerPixel: z.number().positive().max(100000).optional(),
  width: z.number().positive().max(20000).optional(),
  height: z.number().positive().max(20000).optional(),
  sequence: z.number().int().nonnegative().optional(),
  sourceQuality: z.enum(["host-projection", "url", "fixture"]).optional(),
  timestamp: z.number().int().nonnegative(),
});
const iframeStatusSchema = z.enum([
  "none",
  "same-origin",
  "cross-origin",
  "unknown",
]);

export const tabStatusSchema = z.object({
  tabId: z.number().int().nonnegative().nullable(),
  siteId: z.string().nullable(),
  host: z.string().optional(),
  pageKind: pageKindSchema,
  supported: z.boolean(),
  mapFound: z.boolean(),
  integrationMode: integrationModeSchema,
  permissionGranted: z.boolean(),
  adapterEnabled: z.boolean(),
  mapLibrary: mapLibrarySchema.optional(),
  viewportSource: z.string().optional(),
  iframeStatus: iframeStatusSchema.optional(),
  overlayMounted: z.boolean().optional(),
  selectedRouteCount: z.number().int().nonnegative().optional(),
  warnings: z.array(z.string()),
  viewport: viewportSchema.optional(),
  capabilities: z
    .object({
      instanceAccessible: z.boolean(),
      viewportReadable: z.boolean(),
      projectionUsable: z.boolean(),
    })
    .optional(),
  diagnostics: z
    .object({
      viewportSource: z.string(),
      overlayWidth: z.number().nonnegative(),
      overlayHeight: z.number().nonnegative(),
      hostWidth: z.number().nonnegative(),
      hostHeight: z.number().nonnegative(),
      activeObservers: z.number().int().nonnegative(),
      activeListeners: z.number().int().nonnegative(),
      mapInstanceCount: z.number().int().nonnegative().optional(),
      routeCount: z.number().int().nonnegative().optional(),
      stopCount: z.number().int().nonnegative().optional(),
      renderMode: z
        .enum(["maplibre", "svg-fallback", "host-projection"])
        .optional(),
      lastViewportEvent: z.number().nonnegative().optional(),
      pixelDrift: z.number().nullable().optional(),
    })
    .optional(),
});

export type TabStatus = z.infer<typeof tabStatusSchema>;

const payloadSchemas = {
  PANEL_READY: z.object({}),
  ACTIVATE_CURRENT_TAB: z.object({}),
  GET_TAB_STATUS: z.object({ tabId: z.number().int().optional() }),
  REQUEST_SITE_PERMISSION: z.object({
    siteId: siteIdSchema,
    granted: z.boolean(),
  }),
  REMOVE_SITE_PERMISSION: z.object({ siteId: siteIdSchema }),
  SITE_DETECTED: z.object({ siteId: siteIdSchema, host: z.string() }),
  SITE_PERMISSION_REQUIRED: z.object({
    siteId: siteIdSchema,
    origins: z.array(z.string()),
  }),
  SITE_PERMISSION_GRANTED: z.object({ siteId: siteIdSchema }),
  SITE_PERMISSION_REMOVED: z.object({ siteId: siteIdSchema }),
  ADAPTER_INSPECTION: z.object({
    status: tabStatusSchema.omit({ tabId: true }),
  }),
  MAP_CONTAINER_FOUND: z.object({ siteId: siteIdSchema }),
  MAP_CONTAINER_LOST: z.object({ siteId: siteIdSchema }),
  VIEWPORT_UPDATED: z.object({
    center: z.tuple([z.number(), z.number()]),
    zoom: z.number(),
    timestamp: z.number().int().nonnegative(),
  }),
  VIEWPORT_STALE: z.object({ siteId: siteIdSchema }),
  OVERLAY_MOUNTED: z.object({ siteId: siteIdSchema }),
  OVERLAY_DESTROYED: z.object({ siteId: siteIdSchema, reason: z.string() }),
  INTEGRATION_MODE_CHANGED: z.object({
    siteId: siteIdSchema,
    mode: integrationModeSchema,
  }),
  COMPANION_MODE_ENABLED: z.object({ siteId: siteIdSchema }),
  SYNC_DRIFT_UPDATED: z.object({ siteId: siteIdSchema, pixels: z.number() }),
  ROUTE_SEARCH_REQUEST: z.object({ query: z.string().trim().max(80) }),
  ROUTE_SEARCH_RESULT: z.object({
    query: z.string(),
    results: z.array(routeSearchResultSchema),
  }),
  ROUTE_SELECTION_UPDATED: z.object({ route: routeSearchResultSchema }),
  ROUTE_DATA_UPDATED: z.object({
    state: extensionStateSchema,
    routes: z.array(routeMapResponseSchema),
  }),
  ROUTE_VISIBILITY_UPDATED: z.object({
    lineId: z.string().min(1),
    visible: z.boolean(),
  }),
  ROUTE_DIRECTION_UPDATED: z.object({
    lineId: z.string().min(1),
    direction: directionSchema,
  }),
  ROUTE_REMOVE: z.object({ lineId: z.string().min(1) }),
  ROUTE_CLEAR: z.object({}),
  STOP_VISIBILITY_UPDATED: z.object({ visible: z.boolean() }),
  OVERLAY_MOUNT: z.object({}),
  OVERLAY_UNMOUNT: z.object({ reason: z.string().max(200) }),
  ADAPTER_STATUS: tabStatusSchema.omit({ tabId: true }),
  ADAPTER_ERROR: z.object({
    code: z.string().min(1).max(80),
    message: z.string().min(1).max(240),
  }),
  FIT_SELECTED_ROUTES: z.object({}),
  STATE_UPDATED: z.object({
    state: extensionStateSchema,
    routes: z.array(routeMapResponseSchema),
    status: tabStatusSchema,
  }),
  PING: z.object({}),
  PONG: z.object({}),
} as const;

export type RouteNestMessageType = keyof typeof payloadSchemas;

type PayloadFor<T extends RouteNestMessageType> = z.infer<
  (typeof payloadSchemas)[T]
>;

export type RouteNestMessageFor<T extends RouteNestMessageType> = {
  version: 1;
  messageId: string;
  type: T;
  payload: PayloadFor<T>;
  timestamp: number;
  tabId?: number;
  siteId?: string;
};

export type RouteNestMessage = {
  [T in RouteNestMessageType]: RouteNestMessageFor<T>;
}[RouteNestMessageType];

const baseMessageSchema = z.object({
  version: z.literal(1),
  messageId: z.string().min(1).max(120),
  type: z.string(),
  payload: z.unknown(),
  timestamp: z.number().int().nonnegative(),
  tabId: z.number().int().nonnegative().optional(),
  siteId: z.string().min(1).max(80).optional(),
});

export function createMessage<T extends RouteNestMessageType>(
  type: T,
  payload: PayloadFor<T>,
  context: { tabId?: number; siteId?: string } = {},
): RouteNestMessageFor<T> {
  const messageId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `routenest-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return {
    version: 1,
    messageId,
    type,
    payload: payloadSchemas[type].parse(payload) as PayloadFor<T>,
    timestamp: Date.now(),
    ...context,
  };
}

export function parseMessage(value: unknown): RouteNestMessage {
  const base = baseMessageSchema.parse(value);
  if (!(base.type in payloadSchemas)) {
    throw new Error("Unsupported RouteNest message type");
  }
  const type = base.type as RouteNestMessageType;
  const payload = payloadSchemas[type].parse(base.payload);
  return { ...base, type, payload } as RouteNestMessage;
}

export async function sendRuntimeMessage<T extends RouteNestMessageType>(
  type: T,
  payload: PayloadFor<T>,
): Promise<RouteNestMessage> {
  return parseMessage(
    await chrome.runtime.sendMessage(createMessage(type, payload)),
  );
}
