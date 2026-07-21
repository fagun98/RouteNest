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
  isSupportedUrl,
  RIGHTMOVE_ORIGIN_PATTERN,
  rightmovePageKind,
  sandboxMatches,
} from "./permissions";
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
      integrationMode: "synchronized-overlay",
      permissionGranted: true,
      adapterEnabled: __ROUTENEST_FLAGS__.enableSandboxAdapter,
      warnings: [],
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
        return isSupportedUrl(new URL(tab.url))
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

async function injectRightmoveIntoActiveTab(): Promise<void> {
  const tab = await currentTab();
  if (tab?.id === undefined || !tab.url) return;
  const url = new URL(tab.url);
  if (rightmovePageKind(url) === "unsupported") return;
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["content.js"],
  });
  debug("Rightmove content script initialized after permission grant");
}

async function handleMessage(
  message: RouteNestMessage,
  sender: ChromeMessageSender,
): Promise<RouteNestMessage> {
  switch (message.type) {
    case "PANEL_READY":
    case "GET_TAB_STATUS":
      return stateResponse();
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
      const state = await stateStore.setRightmoveRuntimeEnabled(
        message.payload.granted,
      );
      if (message.payload.granted) await injectRightmoveIntoActiveTab();
      await broadcastRouteData(state);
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
          enabled: message.payload.supported,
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
    } catch {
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
            enabled: isSupportedUrl(new URL(tab.url)),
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
    void chrome.sidePanel.setOptions({
      tabId,
      path: "sidepanel.html",
      enabled: isSupportedUrl(new URL(tab.url)),
    });
  } catch {
    // Browser-internal URLs are unsupported.
  }
});

chrome.tabs.onRemoved.addListener((tabId) => tabStatuses.delete(tabId));

chrome.permissions.onRemoved.addListener((permissions) => {
  if (!permissions.origins?.includes(RIGHTMOVE_ORIGIN_PATTERN)) return;
  void stateStore.setRightmoveRuntimeEnabled(false);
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
