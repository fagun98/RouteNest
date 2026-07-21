"use client";

import type {
  RouteSearchResult,
  SelectedRoute,
  SelectionState,
} from "@routenest/contracts";
import { useQuery } from "@tanstack/react-query";
import {
  BusFront,
  ChevronDown,
  ChevronUp,
  Database,
  Info,
  MapPinned,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { getRoutesByLineIds, getSyncStatus } from "@/lib/data";
import {
  encodeUrlSelection,
  parseUrlSelection,
  readStoredSelection,
  STORAGE_KEY,
} from "@/lib/url-state";
import { useSelectionStore } from "@/store";
import { RouteMap } from "./route-map";
import { RouteSearch } from "./route-search";
import { SelectedRoutes } from "./selected-routes";

function routeSelectionFromMap(
  route: Awaited<ReturnType<typeof getRoutesByLineIds>>[number],
  direction: SelectedRoute["direction"] = "all",
  enabled = true,
): SelectedRoute {
  return {
    id: route.route.id,
    tflLineId: route.route.tflLineId,
    routeNumber: route.route.routeNumber,
    displayName: route.route.displayName,
    enabled,
    direction,
  };
}

export function BusOverlayApp() {
  const {
    routes,
    hydrated,
    hydrate,
    add,
    remove,
    clear,
    setEnabled,
    setDirection,
  } = useSelectionStore();
  const hydrationStarted = useRef(false);
  const [hydrationError, setHydrationError] = useState<string | null>(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const lineIds = useMemo(
    () => routes.map((route) => route.tflLineId),
    [routes],
  );
  const selectedLineIds = useMemo(() => new Set(lineIds), [lineIds]);

  useEffect(() => {
    if (hydrationStarted.current) return;
    hydrationStarted.current = true;
    const urlState = parseUrlSelection(window.location.search);
    if (!urlState) {
      const stored = readStoredSelection(window.localStorage);
      hydrate(stored?.routes ?? []);
      return;
    }
    if (urlState.lineIds.length === 0) {
      hydrate([]);
      return;
    }
    void getRoutesByLineIds(urlState.lineIds)
      .then((items) => {
        const byLine = new Map(
          items.map((item) => [item.route.tflLineId, item]),
        );
        const selected = urlState.lineIds.flatMap((lineId) => {
          const item = byLine.get(lineId);
          return item
            ? [
                routeSelectionFromMap(
                  item,
                  urlState.directions[lineId] ?? "all",
                  urlState.enabled[lineId] ?? true,
                ),
              ]
            : [];
        });
        hydrate(selected);
      })
      .catch(() => {
        setHydrationError("Unable to restore routes from this URL");
        hydrate([]);
      });
  }, [hydrate]);

  useEffect(() => {
    if (!hydrated) return;
    const state: SelectionState = { version: 1, routes };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const query = encodeUrlSelection(state);
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query}`,
    );
  }, [hydrated, routes]);

  const routeData = useQuery({
    queryKey: ["selected-route-data", lineIds],
    queryFn: () => getRoutesByLineIds(lineIds),
    enabled: hydrated && lineIds.length > 0,
  });
  const syncStatus = useQuery({
    queryKey: ["sync-status"],
    queryFn: getSyncStatus,
  });

  function addRoute(route: RouteSearchResult) {
    add(route);
  }

  const lastRefresh = syncStatus.data?.lastSuccessfulSync
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(syncStatus.data.lastSuccessfulSync))
    : null;

  return (
    <main className="app-frame">
      <header className="app-header">
        <div className="brand-lockup">
          <span className="brand-mark">
            <MapPinned size={22} />
          </span>
          <div>
            <strong>
              Route<span>Nest</span>
            </strong>
            <small>London Bus Route Overlay</small>
          </div>
        </div>
        <div className="header-actions">
          <div className="data-freshness">
            <Database size={15} aria-hidden="true" />
            <span>
              {syncStatus.isLoading
                ? "Checking bus data…"
                : lastRefresh
                  ? `Refreshed ${lastRefresh}`
                  : "Bus data not synchronized"}
            </span>
          </div>
          {process.env.NODE_ENV !== "production" ? (
            <Link href="/diagnostics" className="header-link">
              Diagnostics
            </Link>
          ) : null}
          <button className="info-button" onClick={() => setShowInfo(true)}>
            <Info size={17} /> Data info
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside
          className={panelCollapsed ? "route-panel collapsed" : "route-panel"}
        >
          <button
            className="mobile-panel-toggle"
            aria-expanded={!panelCollapsed}
            onClick={() => setPanelCollapsed((value) => !value)}
          >
            <span>
              <BusFront size={18} /> Bus routes{" "}
              <b>{routes.length ? routes.length : ""}</b>
            </span>
            {panelCollapsed ? (
              <ChevronUp size={20} />
            ) : (
              <ChevronDown size={20} />
            )}
          </button>
          <div className="route-panel-content">
            <div className="panel-intro">
              <p className="eyebrow">London network</p>
              <h1>Bus Routes</h1>
              <p>Find a route, then choose which direction to highlight.</p>
            </div>
            <RouteSearch
              selectedLineIds={selectedLineIds}
              selectionFull={routes.length >= 10}
              onAdd={addRoute}
            />
            {!hydrated ? (
              <p className="panel-status">Restoring selected routes…</p>
            ) : null}
            {hydrationError ? (
              <p className="panel-error" role="alert">
                {hydrationError}
              </p>
            ) : null}
            {routeData.isError ? (
              <p className="panel-error" role="alert">
                Unable to load this route
              </p>
            ) : null}
            <SelectedRoutes
              routes={routes}
              onEnabled={setEnabled}
              onDirection={setDirection}
              onRemove={remove}
              onClear={clear}
            />
            <footer className="panel-footer">
              <span>Data provided by Transport for London</span>
              <small>RouteNest is not an official TfL product.</small>
            </footer>
          </div>
        </aside>
        <RouteMap routes={routeData.data ?? []} selected={routes} />
      </div>

      {showInfo ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowInfo(false)}
        >
          <section
            className="info-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="data-info-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="modal-icon">
              <BusFront size={22} />
            </div>
            <h2 id="data-info-title">About this bus data</h2>
            <p>
              Static route geometry and stop sequences are synchronized from the
              Transport for London Unified API. Live arrivals, positions,
              disruptions, and delays are not included.
            </p>
            <p>
              Lines marked as fallback geometry connect ordered stops and may
              not follow the exact road alignment.
            </p>
            <button
              className="primary-button"
              onClick={() => setShowInfo(false)}
            >
              Got it
            </button>
          </section>
        </div>
      ) : null}
    </main>
  );
}
