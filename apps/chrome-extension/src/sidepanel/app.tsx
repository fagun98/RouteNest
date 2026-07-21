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
import { CompanionMap } from "./companion-map";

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
    void sendRuntimeMessage("PANEL_READY", {})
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

  async function enableRightmove() {
    try {
      const granted = await chrome.permissions.request({
        origins: [RIGHTMOVE_ORIGIN_PATTERN],
      });
      await mutate(createMessage("REQUEST_SITE_PERMISSION", { granted }));
      if (!granted) {
        setError("Permission to run on Rightmove was not granted.");
      }
    } catch {
      setError("Permission to run on Rightmove was not granted.");
    }
  }

  const selectedIds = useMemo(
    () => new Set(state.routes.map((route) => route.tflLineId)),
    [state.routes],
  );
  const showCompanion =
    status.integrationMode === "companion-map" || status.siteId !== "sandbox";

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
          Local prototype — not affiliated with Rightmove.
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

      {status.siteId === "rightmove" &&
      !status.permissionGranted &&
      __ROUTENEST_FLAGS__.enableRightmoveAdapter ? (
        <section className="permission-card">
          <h2>Enable the local Rightmove prototype</h2>
          <p>
            RouteNest needs access to this page only to place the bus-route
            companion experience. It does not collect property listings.
          </p>
          <button className="primary-button" onClick={enableRightmove}>
            Enable RouteNest on Rightmove
          </button>
        </section>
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
          <button
            disabled={state.routes.length === 0}
            onClick={() =>
              void mutate(createMessage("FIT_SELECTED_ROUTES", {}))
            }
          >
            Fit routes
          </button>
        </div>
      </section>

      {showCompanion ? (
        <CompanionMap
          routes={routes}
          selected={state.routes}
          showStops={state.showStops}
        />
      ) : null}

      {error ? (
        <p className="panel-error" role="alert">
          {error}
        </p>
      ) : null}

      <footer>
        <strong>Data provided by Transport for London</strong>
        <span>RouteNest is not an official TfL product.</span>
      </footer>
    </main>
  );
}
