import {
  directionSchema,
  routeMapResponseSchema,
  routeSearchResultSchema,
} from "@routenest/contracts";
import { z } from "zod";
import { extensionStateSchema } from "@extension/storage/state";

const integrationModeSchema = z.enum([
  "host-map-layer",
  "synchronized-overlay",
  "companion-map",
  "unsupported",
]);
const pageKindSchema = z.enum([
  "map",
  "search-results",
  "property-detail",
  "unsupported",
]);

export const tabStatusSchema = z.object({
  tabId: z.number().int().nonnegative().nullable(),
  siteId: z.string().nullable(),
  pageKind: pageKindSchema,
  supported: z.boolean(),
  mapFound: z.boolean(),
  integrationMode: integrationModeSchema,
  permissionGranted: z.boolean(),
  adapterEnabled: z.boolean(),
  warnings: z.array(z.string()),
  diagnostics: z
    .object({
      viewportSource: z.string(),
      overlayWidth: z.number().nonnegative(),
      overlayHeight: z.number().nonnegative(),
      hostWidth: z.number().nonnegative(),
      hostHeight: z.number().nonnegative(),
      activeObservers: z.number().int().nonnegative(),
      activeListeners: z.number().int().nonnegative(),
    })
    .optional(),
});

export type TabStatus = z.infer<typeof tabStatusSchema>;

const payloadSchemas = {
  PANEL_READY: z.object({}),
  GET_TAB_STATUS: z.object({ tabId: z.number().int().optional() }),
  REQUEST_SITE_PERMISSION: z.object({ granted: z.boolean() }),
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
