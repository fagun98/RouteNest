import type {
  RouteDirection,
  RouteMapResponse,
  RouteSearchResult,
} from "@routenest/contracts";
import { colorForRoute } from "@routenest/route-rendering";
import { useEffect, useMemo, useState } from "react";
import {
  createMessage,
  parseMessage,
  sendRuntimeMessage,
  type RouteNestMessage,
  type TabStatus,
} from "@extension/messaging/protocol";
import {
  defaultExtensionState,
  type ExtensionState,
} from "@extension/storage/state";
import { RIGHTMOVE_ORIGIN_PATTERN } from "@extension/background/permissions";
import {
  adapterBuildEnabled,
  SITE_DISPLAY_NAMES,
  SITE_HOST_PERMISSIONS,
  SUPPORTED_SITE_IDS,
} from "@extension/adapters/shared/permission-gate";
import type { SiteId, SupportedSiteId } from "@extension/adapters/site-adapter";
import { CompanionMap, reliableCompanionViewport } from "./companion-map";

const unsupportedStatus: TabStatus = {
  tabId: null,
  siteId: null,
  pageKind: "unsupported",
  supported: false,
  mapFound: false,
  integrationMode: "unsupported",
  permissionGranted: false,
  adapterEnabled: false,
  warnings: ["Unsupported page"],
};

function statusLabel(status: TabStatus): string {
  if (status.siteId === "sandbox") return "Local sandbox";
  if (status.siteId === "rightmove" && !status.permissionGranted) {
    return "Rightmove permission required";
  }
  if (status.siteId === "rightmove" && status.pageKind === "search-results") {
    return "Open Rightmove Map view";
  }
  if (status.siteId === "rightmove" && status.mapFound) {
    return "Rightmove map detected";
  }
  if (status.siteId === "generic") {
    if (status.overlayMounted)
      return `${status.mapLibrary ?? "Map"} detected — Overlay active`;
    if (
      reliableCompanionViewport(status.viewport, "following") &&
      status.capabilities?.viewportReadable
    ) {
      return `${status.mapLibrary ?? "Map"} detected — Following website`;
    }
    return status.mapFound
      ? `${status.mapLibrary ?? "Map"} detected — Companion map mode`
      : "Scanning page for a compatible map";
  }
  if (
    status.siteId &&
    SUPPORTED_SITE_IDS.includes(status.siteId as SupportedSiteId)
  ) {
    const name = SITE_DISPLAY_NAMES[status.siteId as SupportedSiteId];
    if (!status.adapterEnabled && status.permissionGranted) {
      return "Adapter disabled";
    }
    if (!status.permissionGranted) return "Permission required";
    if (status.pageKind === "edit" || status.pageKind === "unsupported") {
      return "Unsupported page";
    }
    if (status.integrationMode === "companion-map") {
      return `${name} detected — Companion map mode`;
    }
    if (status.overlayMounted) return `${name} detected — Overlay active`;
    return `${name} detected — Connecting to map`;
  }
  if (status.integrationMode === "companion-map") return "Companion map mode";
  return status.supported ? "RouteNest ready" : "Unsupported page";
}

function endpointLabel(route: RouteMapResponse | undefined): string {
  const variant = route?.variants[0];
  if (!variant) return "Route data loading";
  return `${variant.origin ?? "Unknown"} → ${variant.destination ?? "Unknown"}`;
}

export function SidePanelApp() {
  const [state, setState] = useState<ExtensionState>(defaultExtensionState);
  const [routes, setRoutes] = useState<RouteMapResponse[]>([]);
  const [status, setStatus] = useState<TabStatus>(unsupportedStatus);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RouteSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyMessage(message: RouteNestMessage) {
    if (message.type === "STATE_UPDATED") {
      setState(message.payload.state);
      setRoutes(message.payload.routes);
      setStatus(message.payload.status);
      setReady(true);
      setError(null);
    }
  }

  useEffect(() => {
    let mounted = true;
    const listener = (value: unknown) => {
      try {
        const message = parseMessage(value);
        if (mounted) applyMessage(message);
      } catch {
        // Other extensions cannot call this internal listener.
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    void sendRuntimeMessage("ACTIVATE_CURRENT_TAB", {})
      .then(() => sendRuntimeMessage("PANEL_READY", {}))
      .then((message) => mounted && applyMessage(message))
      .catch(() => mounted && setError("RouteNest could not start."));
    return () => {
      mounted = false;
      chrome.runtime.onMessage.removeListener(listener);
    };
  }, []);

  useEffect(() => {
    const normalized = query.trim();
    if (!normalized) return;
    const timer = window.setTimeout(() => {
      setSearching(true);
      void sendRuntimeMessage("ROUTE_SEARCH_REQUEST", { query: normalized })
        .then((message) => {
          if (message.type !== "ROUTE_SEARCH_RESULT") {
            throw new Error("Unexpected response");
          }
          setResults(message.payload.results);
          setError(null);
        })
        .catch(() => setError("Bus-route data could not be loaded."))
        .finally(() => setSearching(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function mutate(message: RouteNestMessage) {
    try {
      applyMessage(parseMessage(await chrome.runtime.sendMessage(message)));
    } catch {
      setError("RouteNest could not save that change.");
    }
  }

  async function enableSite() {
    const siteId = status.siteId;
    const hosted =
      siteId && SUPPORTED_SITE_IDS.includes(siteId as SupportedSiteId)
        ? (siteId as SupportedSiteId)
        : null;
    const origins =
      siteId === "rightmove"
        ? [RIGHTMOVE_ORIGIN_PATTERN]
        : hosted
          ? [...SITE_HOST_PERMISSIONS[hosted]]
          : [];
    if (!siteId || origins.length === 0) return;
    try {
      const granted = await chrome.permissions.request({ origins });
      await mutate(
        createMessage("REQUEST_SITE_PERMISSION", {
          siteId: siteId as SiteId,
          granted,
        }),
      );
      if (!granted) {
        setError(`Access to ${status.host ?? "this site"} was not granted.`);
      }
    } catch {
      setError(`Access to ${status.host ?? "this site"} was not granted.`);
    }
  }

  async function removeSiteAccess() {
    const siteId = status.siteId;
    const hosted =
      siteId && SUPPORTED_SITE_IDS.includes(siteId as SupportedSiteId)
        ? (siteId as SupportedSiteId)
        : null;
    const origins =
      siteId === "rightmove"
        ? [RIGHTMOVE_ORIGIN_PATTERN]
        : hosted
          ? [...SITE_HOST_PERMISSIONS[hosted]]
          : [];
    if (!siteId || origins.length === 0) return;
    try {
      await chrome.permissions.remove({ origins });
      await mutate(
        createMessage("REMOVE_SITE_PERMISSION", { siteId: siteId as SiteId }),
      );
    } catch {
      setError("RouteNest could not remove site access.");
    }
  }

  const selectedIds = useMemo(
    () => new Set(state.routes.map((route) => route.tflLineId)),
    [state.routes],
  );
  const showCompanion = status.integrationMode === "companion-map";
  const permissionSite =
    (status.siteId === "rightmove" &&
      __ROUTENEST_FLAGS__.enableRightmoveAdapter) ||
    Boolean(
      status.siteId &&
      SUPPORTED_SITE_IDS.includes(status.siteId as SupportedSiteId) &&
      adapterBuildEnabled(status.siteId as SupportedSiteId),
    );
  const safeDiagnostics = {
    adapterId: status.siteId,
    pageKind: status.pageKind,
    mapLibrary: status.mapLibrary ?? "unknown",
    container: status.diagnostics
      ? {
          width: status.diagnostics.hostWidth,
          height: status.diagnostics.hostHeight,
        }
      : null,
    iframeStatus: status.iframeStatus ?? "unknown",
    integrationMode: status.integrationMode,
    viewportSource: status.viewportSource ?? "unavailable",
    overlayMounted: status.overlayMounted ?? false,
    selectedRouteCount: status.selectedRouteCount ?? state.routes.length,
    lastViewportEvent: status.diagnostics?.lastViewportEvent ?? null,
    pixelDrift: status.diagnostics?.pixelDrift ?? null,
    observerCount: status.diagnostics?.activeObservers ?? 0,
    listenerCount: status.diagnostics?.activeListeners ?? 0,
    cacheStatus: "managed-by-route-client",
    lastError: error,
    fallbackReason:
      status.integrationMode === "companion-map"
        ? (status.warnings[0] ?? null)
        : null,
  };

  return (
    <main className="panel-shell">
      <header className="panel-header">
        <div className="brand-mark" aria-hidden="true">
          RN
        </div>
        <div>
          <strong>RouteNest</strong>
          <span>London Bus Routes</span>
        </div>
      </header>

      {__ROUTENEST_BUILD_MODE__ === "development" ? (
        <p className="prototype-banner">
          Local prototype — not affiliated with the detected map site.
        </p>
      ) : null}

      <section className="status-card" aria-live="polite">
        <span
          className={status.supported ? "status-dot ready" : "status-dot"}
          aria-hidden="true"
        />
        <div>
          <strong>{ready ? statusLabel(status) : "Connecting to page…"}</strong>
          {status.warnings[0] ? <small>{status.warnings[0]}</small> : null}
        </div>
      </section>

      {permissionSite && !status.permissionGranted ? (
        <section className="permission-card">
          <h2>Enable RouteNest on {status.host ?? "this site"}</h2>
          <p>
            RouteNest uses access only to display your selected bus routes over
            this map. It does not collect searches or places.
          </p>
          <button className="primary-button" onClick={enableSite}>
            Enable RouteNest on this site
          </button>
        </section>
      ) : null}

      {permissionSite &&
      status.permissionGranted &&
      status.host !== "127.0.0.1" ? (
        <button className="text-button" onClick={removeSiteAccess}>
          Remove access to {status.host ?? "this site"}
        </button>
      ) : null}

      <section className="search-section" aria-labelledby="search-heading">
        <label id="search-heading" htmlFor="route-search">
          Search bus routes
        </label>
        <div className="search-field">
          <span aria-hidden="true">⌕</span>
          <input
            id="route-search"
            value={query}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              if (!nextQuery.trim()) {
                setResults([]);
                setSearching(false);
              }
            }}
            placeholder="Search bus route, e.g. 356"
            autoComplete="off"
          />
          {searching ? <span role="status">Searching…</span> : null}
        </div>
        {query.trim() ? (
          <div className="search-results" role="listbox">
            {!searching && results.length === 0 ? <p>Route not found</p> : null}
            {results.map((route) => {
              const selected = selectedIds.has(route.tflLineId);
              const endpoint = route.endpoints[0];
              return (
                <button
                  key={route.id}
                  role="option"
                  aria-selected={selected}
                  disabled={selected || state.routes.length >= 10}
                  onClick={() => {
                    void mutate(
                      createMessage("ROUTE_SELECTION_UPDATED", { route }),
                    );
                    setQuery("");
                    setResults([]);
                  }}
                >
                  <span
                    className="route-chip"
                    style={{ background: colorForRoute(route.tflLineId) }}
                  >
                    {route.routeNumber}
                  </span>
                  <span>
                    <strong>Route {route.routeNumber}</strong>
                    <small>
                      {endpoint
                        ? `${endpoint.origin ?? "Unknown"} → ${endpoint.destination ?? "Unknown"}`
                        : `${route.variantCount} variants`}
                    </small>
                  </span>
                  <b>{selected ? "Selected" : "Add"}</b>
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="selected-section" aria-labelledby="selected-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Map layers</p>
            <h2 id="selected-heading">
              Selected routes <span>{state.routes.length}/10</span>
            </h2>
          </div>
          {state.routes.length ? (
            <button
              className="text-button"
              onClick={() => void mutate(createMessage("ROUTE_CLEAR", {}))}
            >
              Clear all
            </button>
          ) : null}
        </div>

        {state.routes.length === 0 ? (
          <div className="empty-state">
            <strong>No routes selected</strong>
            <p>Search above to add a London bus route.</p>
          </div>
        ) : (
          <div className="selected-list">
            {state.routes.map((route) => {
              const data = routes.find(
                (item) => item.route.tflLineId === route.tflLineId,
              );
              return (
                <article
                  key={route.tflLineId}
                  className={route.enabled ? "route-card" : "route-card hidden"}
                  data-testid={`route-card-${route.tflLineId}`}
                >
                  <div className="route-card-main">
                    <button
                      className="visibility-button"
                      aria-label={`${route.enabled ? "Hide" : "Show"} route ${route.routeNumber}`}
                      aria-pressed={route.enabled}
                      onClick={() =>
                        void mutate(
                          createMessage("ROUTE_VISIBILITY_UPDATED", {
                            lineId: route.tflLineId,
                            visible: !route.enabled,
                          }),
                        )
                      }
                    >
                      {route.enabled ? "●" : "○"}
                    </button>
                    <span
                      className="route-chip"
                      style={{ background: colorForRoute(route.tflLineId) }}
                    >
                      {route.routeNumber}
                    </span>
                    <span className="route-copy">
                      <strong>Route {route.displayName}</strong>
                      <small>{endpointLabel(data)}</small>
                    </span>
                    <button
                      className="remove-button"
                      aria-label={`Remove route ${route.routeNumber}`}
                      onClick={() =>
                        void mutate(
                          createMessage("ROUTE_REMOVE", {
                            lineId: route.tflLineId,
                          }),
                        )
                      }
                    >
                      ×
                    </button>
                  </div>
                  <label>
                    Direction
                    <select
                      aria-label={`Direction for route ${route.routeNumber}`}
                      value={route.direction}
                      onChange={(event) =>
                        void mutate(
                          createMessage("ROUTE_DIRECTION_UPDATED", {
                            lineId: route.tflLineId,
                            direction: event.target.value as RouteDirection,
                          }),
                        )
                      }
                    >
                      <option value="all">All variants</option>
                      <option value="inbound">Inbound only</option>
                      <option value="outbound">Outbound only</option>
                    </select>
                  </label>
                </article>
              );
            })}
          </div>
        )}

        <div className="route-actions">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={state.showStops}
              onChange={(event) =>
                void mutate(
                  createMessage("STOP_VISIBILITY_UPDATED", {
                    visible: event.target.checked,
                  }),
                )
              }
            />
            Show stops
          </label>
          {!showCompanion ? (
            <button
              disabled={state.routes.length === 0}
              onClick={() =>
                void mutate(createMessage("FIT_SELECTED_ROUTES", {}))
              }
            >
              Fit routes
            </button>
          ) : null}
        </div>
      </section>

      {showCompanion ? (
        <CompanionMap
          routes={routes}
          selected={state.routes}
          showStops={state.showStops}
          hostViewport={status.viewport}
          mode={
            status.capabilities?.viewportReadable ? "following" : "independent"
          }
        />
      ) : null}

      {error ? (
        <p className="panel-error" role="alert">
          {error}
        </p>
      ) : null}

      {__ROUTENEST_BUILD_MODE__ === "development" ? (
        <details className="diagnostics-card">
          <summary>Adapter diagnostics</summary>
          <pre>{JSON.stringify(safeDiagnostics, null, 2)}</pre>
          <button
            onClick={() => {
              void navigator.clipboard
                ?.writeText(JSON.stringify(safeDiagnostics, null, 2))
                .catch(() => setError("Diagnostics could not be copied."));
            }}
          >
            Copy safe diagnostics
          </button>
        </details>
      ) : null}

      <footer>
        <strong>Data provided by Transport for London</strong>
        <span>RouteNest is not an official TfL product.</span>
      </footer>
    </main>
  );
}
