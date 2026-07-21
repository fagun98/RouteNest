"use client";

import type { RouteDirection, SelectedRoute } from "@routenest/contracts";
import { Eye, EyeOff, Trash2 } from "lucide-react";

type SelectedRoutesProps = {
  routes: SelectedRoute[];
  onEnabled: (lineId: string, enabled: boolean) => void;
  onDirection: (lineId: string, direction: RouteDirection) => void;
  onRemove: (lineId: string) => void;
  onClear: () => void;
};

export function SelectedRoutes({
  routes,
  onEnabled,
  onDirection,
  onRemove,
  onClear,
}: SelectedRoutesProps) {
  return (
    <section className="selected-section" aria-labelledby="selected-heading">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Map layers</p>
          <h2 id="selected-heading">
            Selected routes <span>{routes.length}/10</span>
          </h2>
        </div>
        {routes.length ? (
          <button className="text-button" onClick={onClear}>
            Clear all
          </button>
        ) : null}
      </div>
      {routes.length === 0 ? (
        <div className="empty-selection">
          <span className="empty-route-line" />
          <strong>No routes selected</strong>
          <p>Search above to add a London bus route to the map.</p>
        </div>
      ) : (
        <div className="selected-list">
          {routes.map((route) => (
            <article
              className={
                route.enabled ? "selected-card" : "selected-card disabled"
              }
              key={route.tflLineId}
              data-testid={`route-card-${route.tflLineId}`}
            >
              <div className="selected-card-main">
                <button
                  className="visibility-button"
                  aria-label={`${route.enabled ? "Hide" : "Show"} route ${route.routeNumber}`}
                  aria-pressed={route.enabled}
                  onClick={() => onEnabled(route.tflLineId, !route.enabled)}
                >
                  {route.enabled ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
                <div className="selected-number">{route.routeNumber}</div>
                <div className="selected-copy">
                  <strong>Route {route.displayName}</strong>
                  <span>{route.enabled ? "Visible on map" : "Hidden"}</span>
                </div>
                <button
                  className="remove-button"
                  aria-label={`Remove route ${route.routeNumber}`}
                  onClick={() => onRemove(route.tflLineId)}
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <label>
                Direction
                <select
                  aria-label={`Direction for route ${route.routeNumber}`}
                  value={route.direction}
                  onChange={(event) =>
                    onDirection(
                      route.tflLineId,
                      event.target.value as RouteDirection,
                    )
                  }
                >
                  <option value="all">All variants</option>
                  <option value="inbound">Inbound only</option>
                  <option value="outbound">Outbound only</option>
                </select>
              </label>
            </article>
          ))}
        </div>
      )}
      {routes.length > 6 ? (
        <p className="readability-warning">
          Many overlays can reduce map readability.
        </p>
      ) : null}
    </section>
  );
}
