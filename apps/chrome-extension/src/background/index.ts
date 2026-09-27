import type { RouteMapResponse } from "@routenest/contracts";
import {
  CachedRouteClient,
  createFixtureRouteClient,
  createSupabaseRouteClient,
  type CacheStorage,
  type RouteClient,
} from "@routenest/route-client";
import {
  createMessage,
  parseMessage,
  type RouteNestMessage,
  type TabStatus,
} from "@extension/messaging/protocol";
import {
  canInjectRightmove,
  RIGHTMOVE_ORIGIN_PATTERN,
  rightmovePageKind,
  sandboxMatches,
} from "./permissions";
import {
  adapterBuildEnabled,
  SITE_DISPLAY_NAMES,
  SITE_HOST_PERMISSIONS,
  siteIdForUrl,
  SUPPORTED_SITE_IDS,
} from "@extension/adapters/shared/permission-gate";
import type { SupportedSiteId } from "@extension/adapters/site-adapter";
import {
  chromeStorageAdapter,
  ExtensionStateStore,
  type ExtensionState,
} from "@extension/storage/state";

const stateStore = new ExtensionStateStore(chromeStorageAdapter);
const routeCacheStorage: CacheStorage = chromeStorageAdapter;
const baseClient: RouteClient =
  __ROUTENEST_ROUTE_CONFIG__.dataSource === "supabase"
    ? createSupabaseRouteClient({
        url: __ROUTENEST_ROUTE_CONFIG__.supabaseUrl,
        publishableKey: __ROUTENEST_ROUTE_CONFIG__.supabasePublishableKey,
      })
    : createFixtureRouteClient();
const routeClient = new CachedRouteClient(baseClient, routeCacheStorage);
const tabStatuses = new Map<number, TabStatus>();

function debug(message: string) {
  if (__ROUTENEST_BUILD_MODE__ === "development") {
    console.debug(`[RouteNest:background] ${message}`);
  }
}

async function currentTab(): Promise<ChromeTab | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ?? null;
}

async function rightmovePermissionGranted(): Promise<boolean> {
  return chrome.permissions.contains({ origins: [RIGHTMOVE_ORIGIN_PATTERN] });
}

async function sitePermissionGranted(
  siteId: SupportedSiteId,
): Promise<boolean> {
  return chrome.permissions.contains({
    origins: [...SITE_HOST_PERMISSIONS[siteId]],
  });
}

function isLocalAdapterFixture(url: URL): boolean {
  return (
    url.origin === "http://127.0.0.1:4173" &&
    url.pathname.startsWith("/adapters/")
  );
}

function isInspectableWebUrl(url: URL): boolean {
  return url.protocol === "http:" || url.protocol === "https:";
}

function isRightmoveHost(url: URL): boolean {
  return (
    url.hostname === "rightmove.co.uk" ||
    url.hostname.endsWith(".rightmove.co.uk")
  );
}

async function injectBridgeAndContent(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["bridge.js"],
    world: "MAIN",
  });
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
    world: "ISOLATED",
  });
}

function hostedPageKind(siteId: SupportedSiteId, url: URL) {
  return siteId === "openstreetmap" && url.pathname.startsWith("/edit")
    ? ("edit" as const)
    : ("map" as const);
}

function hostedIntegrationMode(siteId: SupportedSiteId) {
  return siteId === "wheelmap" || siteId === "openrailwaymap"
    ? ("companion-map" as const)
    : ("url-synchronized-overlay" as const);
}

function hostedMapLibrary(siteId: SupportedSiteId) {
  return siteId === "osmapp" ? ("maplibre" as const) : ("leaflet" as const);
}

async function fallbackStatus(tab: ChromeTab | null): Promise<TabStatus> {
  const tabId = tab?.id ?? null;
  const permissionGranted = await rightmovePermissionGranted();
  if (!tab?.url) {
    return {
      tabId,
      siteId: null,
      pageKind: "unsupported",
      supported: false,
      mapFound: false,
      integrationMode: "unsupported",
      permissionGranted,
      adapterEnabled: false,
      warnings: ["Unsupported page"],
    };
  }
  let url: URL;
  try {
    url = new URL(tab.url);
  } catch {
    return {
      tabId,
      siteId: null,
      pageKind: "unsupported",
      supported: false,
      mapFound: false,
      integrationMode: "unsupported",
      permissionGranted,
      adapterEnabled: false,
      warnings: ["Unsupported page"],
    };
  }
  if (sandboxMatches(url)) {
    return {
      tabId,
      siteId: "sandbox",
      pageKind: "map",
      supported: __ROUTENEST_FLAGS__.enableSandboxAdapter,
      mapFound: false,
      integrationMode: "synchronized-transparent-overlay",
      permissionGranted: true,
      adapterEnabled: __ROUTENEST_FLAGS__.enableSandboxAdapter,
      warnings: [],
    };
  }
  const hostedSiteId = siteIdForUrl(url);
  if (hostedSiteId) {
    const fixture = isLocalAdapterFixture(url);
    const permissionGranted = fixture
      ? true
      : await sitePermissionGranted(hostedSiteId);
    const buildEnabled = adapterBuildEnabled(hostedSiteId);
    const pageKind = hostedPageKind(hostedSiteId, url);
    const supported = pageKind === "map";
    return {
      tabId,
      siteId: hostedSiteId,
      host: url.hostname,
      pageKind,
      supported,
      mapFound: false,
      integrationMode: supported
        ? fixture
          ? "synchronized-transparent-overlay"
          : hostedIntegrationMode(hostedSiteId)
        : "unsupported",
      permissionGranted,
      adapterEnabled: buildEnabled && permissionGranted && supported,
      mapLibrary: hostedMapLibrary(hostedSiteId),
      viewportSource: fixture
        ? "sanitized-fixture-events"
        : hostedSiteId === "wheelmap" || hostedSiteId === "openrailwaymap"
          ? "unavailable-without-host-api"
          : "public-url-hash",
      iframeStatus: "unknown",
      overlayMounted: false,
      selectedRouteCount: (await stateStore.load()).routes.length,
      warnings: !buildEnabled
        ? [`${SITE_DISPLAY_NAMES[hostedSiteId]} adapter is disabled.`]
        : !permissionGranted
          ? [`Permission required for ${url.hostname}`]
          : !supported
            ? ["RouteNest is disabled on this page type."]
            : ["Connecting to map"],
    };
  }
  const pageKind = rightmovePageKind(url);
  if (pageKind !== "unsupported") {
    const state = await stateStore.load();
    const adapterEnabled = canInjectRightmove({
      buildEnabled: __ROUTENEST_FLAGS__.enableRightmoveAdapter,
      runtimeEnabled: state.rightmoveRuntimeEnabled,
      permissionGranted,
      production: __ROUTENEST_BUILD_MODE__ === "production",
      permissionCleared: __ROUTENEST_FLAGS__.rightmovePermissionCleared,
    });
    return {
      tabId,
      siteId: "rightmove",
      pageKind,
      supported: pageKind !== "property-detail",
      mapFound: false,
      integrationMode:
        pageKind === "property-detail" ? "unsupported" : "companion-map",
      permissionGranted,
      adapterEnabled,
      warnings: !__ROUTENEST_FLAGS__.enableRightmoveAdapter
        ? ["Rightmove adapter is disabled in this build."]
        : !permissionGranted
          ? ["Rightmove permission required"]
          : pageKind === "search-results"
            ? ["Open Rightmove Map view to display bus routes."]
            : [
                "Written permission has not been supplied; routes remain in the companion map.",
              ],
    };
  }
  if (isInspectableWebUrl(url)) {
    return {
      tabId,
      siteId: "generic",
      host: url.hostname,
      pageKind: "map",
      supported: true,
      mapFound: false,
      integrationMode: "companion-map",
      permissionGranted: false,
      adapterEnabled: false,
      mapLibrary: "unknown",
      viewportSource: "unavailable",
      warnings: ["Click RouteNest to scan this page for a compatible map."],
    };
  }
  return {
    tabId,
    siteId: null,
    pageKind: "unsupported",
    supported: false,
    mapFound: false,
    integrationMode: "unsupported",
    permissionGranted,
    adapterEnabled: false,
    warnings: ["Unsupported page"],
  };
}

async function statusForActiveTab(): Promise<TabStatus> {
  const tab = await currentTab();
  if (tab?.id !== undefined && tabStatuses.has(tab.id)) {
    const status = tabStatuses.get(tab.id)!;
    return {
      ...status,
      permissionGranted:
        status.siteId === "rightmove"
          ? await rightmovePermissionGranted()
          : status.siteId &&
              SUPPORTED_SITE_IDS.includes(status.siteId as SupportedSiteId)
            ? status.host === "127.0.0.1" || status.host === "localhost"
              ? true
              : await sitePermissionGranted(status.siteId as SupportedSiteId)
            : status.permissionGranted,
    };
  }
  return fallbackStatus(tab);
}

async function selectedRouteData(
  state: ExtensionState,
): Promise<RouteMapResponse[]> {
  return routeClient.getRoutesByLineIds(
    state.routes.map((route) => route.tflLineId),
  );
}

async function stateResponse(): Promise<RouteNestMessage> {
  const state = await stateStore.load();
  return createMessage("STATE_UPDATED", {
    state,
    routes: await selectedRouteData(state),
    status: await statusForActiveTab(),
  });
}

async function sendRouteDataToTab(
  tabId: number,
  state: ExtensionState,
  routes: RouteMapResponse[],
) {
  try {
    await chrome.tabs.sendMessage(
      tabId,
      createMessage("ROUTE_DATA_UPDATED", { state, routes }, { tabId }),
    );
  } catch {
    // Unsupported tabs and pre-permission pages do not have a content script.
  }
}

async function broadcastRouteData(state: ExtensionState) {
  const routes = await selectedRouteData(state);
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.flatMap((tab) => {
      if (tab.id === undefined || !tab.url) return [];
      try {
        return isInspectableWebUrl(new URL(tab.url))
          ? [sendRouteDataToTab(tab.id, state, routes)]
          : [];
      } catch {
        return [];
      }
    }),
  );
}

async function mutateState(
  mutation: () => Promise<ExtensionState>,
): Promise<RouteNestMessage> {
  const state = await mutation();
  await broadcastRouteData(state);
  return stateResponse();
}

async function injectIntoActiveTab(
  siteId: SupportedSiteId | "rightmove",
): Promise<void> {
  const tab = await currentTab();
  if (tab?.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (
    siteId === "rightmove"
      ? rightmovePageKind(url) === "unsupported"
      : siteIdForUrl(url) !== siteId
  ) {
    return;
  }
  await injectBridgeAndContent(tab.id);
  debug(`${siteId} content script initialized after permission grant`);
}

async function injectAuthorizedTab(tabId: number, url: URL): Promise<void> {
  const siteId = siteIdForUrl(url);
  if (siteId && !isLocalAdapterFixture(url)) {
    if (
      !adapterBuildEnabled(siteId) ||
      !(await sitePermissionGranted(siteId))
    ) {
      return;
    }
    await injectBridgeAndContent(tabId);
    debug(`${siteId} content script restored on navigation`);
    return;
  }
  if (rightmovePageKind(url) !== "unsupported") {
    const state = await stateStore.load();
    const allowed = canInjectRightmove({
      buildEnabled: __ROUTENEST_FLAGS__.enableRightmoveAdapter,
      runtimeEnabled: state.rightmoveRuntimeEnabled,
      permissionGranted: await rightmovePermissionGranted(),
      production: __ROUTENEST_BUILD_MODE__ === "production",
      permissionCleared: __ROUTENEST_FLAGS__.rightmovePermissionCleared,
    });
    if (allowed) {
      await injectBridgeAndContent(tabId);
    }
  }
}

async function handleMessage(
  message: RouteNestMessage,
  sender: ChromeMessageSender,
): Promise<RouteNestMessage> {
  switch (message.type) {
    case "PANEL_READY":
    case "GET_TAB_STATUS":
      return stateResponse();
    case "ACTIVATE_CURRENT_TAB": {
      const tab = await currentTab();
      if (tab?.id === undefined || !tab.url) return stateResponse();
      const url = new URL(tab.url);
      if (isRightmoveHost(url)) {
        // Rightmove access is handled only by its existing explicit gate.
        return stateResponse();
      }
      const siteId = siteIdForUrl(url);
      if (siteId && !isLocalAdapterFixture(url)) {
        if (
          !adapterBuildEnabled(siteId) ||
          !(await sitePermissionGranted(siteId))
        )
          return stateResponse();
      }
      if (isInspectableWebUrl(url)) await injectBridgeAndContent(tab.id);
      return stateResponse();
    }
    case "PING": {
      const state = await stateStore.load();
      return createMessage(
        "ROUTE_DATA_UPDATED",
        { state, routes: await selectedRouteData(state) },
        { tabId: sender.tab?.id },
      );
    }
    case "ROUTE_SEARCH_REQUEST":
      return createMessage("ROUTE_SEARCH_RESULT", {
        query: message.payload.query,
        results: await routeClient.searchRoutes(message.payload.query),
      });
    case "ROUTE_SELECTION_UPDATED":
      return mutateState(() => stateStore.add(message.payload.route));
    case "ROUTE_VISIBILITY_UPDATED":
      return mutateState(() =>
        stateStore.setVisible(message.payload.lineId, message.payload.visible),
      );
    case "ROUTE_DIRECTION_UPDATED":
      return mutateState(() =>
        stateStore.setDirection(
          message.payload.lineId,
          message.payload.direction,
        ),
      );
    case "ROUTE_REMOVE":
      return mutateState(() => stateStore.remove(message.payload.lineId));
    case "ROUTE_CLEAR":
      return mutateState(() => stateStore.clear());
    case "STOP_VISIBILITY_UPDATED":
      return mutateState(() =>
        stateStore.setShowStops(message.payload.visible),
      );
    case "REQUEST_SITE_PERMISSION": {
      const state =
        message.payload.siteId === "rightmove"
          ? await stateStore.setRightmoveRuntimeEnabled(message.payload.granted)
          : await stateStore.load();
      if (message.payload.granted) {
        if (
          message.payload.siteId === "rightmove" ||
          SUPPORTED_SITE_IDS.includes(message.payload.siteId as SupportedSiteId)
        ) {
          await injectIntoActiveTab(
            message.payload.siteId as SupportedSiteId | "rightmove",
          );
        }
      }
      await broadcastRouteData(state);
      return stateResponse();
    }
    case "REMOVE_SITE_PERMISSION": {
      if (message.payload.siteId === "rightmove") {
        await stateStore.setRightmoveRuntimeEnabled(false);
      }
      return stateResponse();
    }
    case "FIT_SELECTED_ROUTES": {
      const tab = await currentTab();
      if (tab?.id !== undefined) {
        try {
          await chrome.tabs.sendMessage(
            tab.id,
            createMessage("FIT_SELECTED_ROUTES", {}, { tabId: tab.id }),
          );
        } catch {
          // Companion-map mode fits locally in the panel.
        }
      }
      return stateResponse();
    }
    case "ADAPTER_STATUS": {
      if (sender.tab?.id !== undefined) {
        tabStatuses.set(sender.tab.id, {
          ...message.payload,
          tabId: sender.tab.id,
        });
        await chrome.sidePanel.setOptions({
          tabId: sender.tab.id,
          path: "sidepanel.html",
          enabled:
            message.payload.siteId === "generic" ||
            message.payload.integrationMode === "companion-map" ||
            message.payload.supported,
        });
        void stateResponse()
          .then((nextState) => chrome.runtime.sendMessage(nextState))
          .catch(() => undefined);
      }
      return createMessage("PONG", {});
    }
    case "ADAPTER_ERROR":
      debug(`Adapter error: ${message.payload.code}`);
      return createMessage("PONG", {});
    default:
      return createMessage("PONG", {});
  }
}

chrome.runtime.onMessage.addListener((value, sender, sendResponse) => {
  void (async () => {
    try {
      sendResponse(await handleMessage(parseMessage(value), sender));
    } catch (error) {
      debug(
        `Request failed (${error instanceof Error ? error.name : "UnknownError"})`,
      );
      sendResponse(
        createMessage("ADAPTER_ERROR", {
          code: "REQUEST_FAILED",
          message: "RouteNest could not complete that request.",
        }),
      );
    }
  })();
  return true;
});

async function configurePanel() {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.flatMap((tab) => {
      if (tab.id === undefined || !tab.url) return [];
      try {
        return [
          chrome.sidePanel.setOptions({
            tabId: tab.id,
            path: "sidepanel.html",
            enabled: isInspectableWebUrl(new URL(tab.url)),
          }),
        ];
      } catch {
        return [];
      }
    }),
  );
}

chrome.runtime.onInstalled.addListener(() => void configurePanel());
chrome.runtime.onStartup.addListener(() => void configurePanel());

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== "complete") return;
  tabStatuses.delete(tabId);
  if (!tab.url) return;
  try {
    if (changeInfo.status === "complete") {
      void injectAuthorizedTab(tabId, new URL(tab.url)).catch(() => undefined);
    }
    void chrome.sidePanel.setOptions({
      tabId,
      path: "sidepanel.html",
      enabled: isInspectableWebUrl(new URL(tab.url)),
    });
  } catch {
    // Browser-internal URLs are unsupported.
  }
});

chrome.tabs.onRemoved.addListener((tabId) => tabStatuses.delete(tabId));

chrome.permissions.onRemoved.addListener((permissions) => {
  const removedOrigins = permissions.origins ?? [];
  const rightmoveRemoved = removedOrigins.includes(RIGHTMOVE_ORIGIN_PATTERN);
  const hostedRemoved = SUPPORTED_SITE_IDS.some((siteId) =>
    SITE_HOST_PERMISSIONS[siteId].some((origin) =>
      removedOrigins.includes(origin),
    ),
  );
  if (!rightmoveRemoved && !hostedRemoved) return;
  if (rightmoveRemoved) void stateStore.setRightmoveRuntimeEnabled(false);
  void (async () => {
    const tabs = await chrome.tabs.query({});
    await Promise.all(
      tabs.flatMap((tab) =>
        tab.id === undefined
          ? []
          : [
              chrome.tabs
                .sendMessage(
                  tab.id,
                  createMessage("OVERLAY_UNMOUNT", {
                    reason: "permission-revoked",
                  }),
                )
                .catch(() => undefined),
            ],
      ),
    );
  })();
});

void configurePanel();
