"use client";

import type { RouteSearchResult } from "@routenest/contracts";
import { useQuery } from "@tanstack/react-query";
import { BusFront, Search } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { searchRoutes } from "@/lib/data";

type RouteSearchProps = {
  selectedLineIds: Set<string>;
  selectionFull: boolean;
  onAdd: (route: RouteSearchResult) => void;
};

export function RouteSearch({
  selectedLineIds,
  selectionFull,
  onAdd,
}: RouteSearchProps) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const listId = useId();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(query.trim());
      setActiveIndex(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const result = useQuery({
    queryKey: ["route-search", debounced.toLowerCase()],
    queryFn: () => searchRoutes(debounced),
    enabled: debounced.length > 0,
  });
  const routes = result.data ?? [];
  const open = focused && debounced.length > 0;

  function choose(route: RouteSearchResult) {
    if (!selectedLineIds.has(route.tflLineId) && !selectionFull) onAdd(route);
    setQuery("");
    setDebounced("");
  }

  return (
    <div className="route-search">
      <label htmlFor="route-search-input">Search bus routes</label>
      <div className="search-field">
        <Search aria-hidden="true" size={18} />
        <input
          id="route-search-input"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={open}
          aria-activedescendant={
            open && routes[activeIndex]
              ? `${listId}-${routes[activeIndex].tflLineId}`
              : undefined
          }
          placeholder="Search bus route, e.g. 356"
          value={query}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && routes.length) {
              event.preventDefault();
              setActiveIndex((index) => Math.min(index + 1, routes.length - 1));
            } else if (event.key === "ArrowUp" && routes.length) {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && routes[activeIndex]) {
              event.preventDefault();
              choose(routes[activeIndex]);
            } else if (event.key === "Escape") {
              setFocused(false);
            }
          }}
        />
        {result.isFetching ? (
          <span className="search-spinner" aria-label="Searching" />
        ) : null}
      </div>
      {open ? (
        <div className="search-results" id={listId} role="listbox">
          {result.isError ? (
            <p className="search-message">Unable to search bus routes</p>
          ) : null}
          {!result.isFetching && !result.isError && routes.length === 0 ? (
            <p className="search-message">Route not found</p>
          ) : null}
          {routes.map((route, index) => {
            const selected = selectedLineIds.has(route.tflLineId);
            const endpoint = route.endpoints[0];
            return (
              <button
                id={`${listId}-${route.tflLineId}`}
                key={route.id}
                role="option"
                aria-selected={index === activeIndex}
                className={
                  index === activeIndex
                    ? "search-result active"
                    : "search-result"
                }
                disabled={selected || selectionFull}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(route)}
              >
                <span className="route-roundel">
                  <BusFront size={16} />
                  {route.routeNumber}
                </span>
                <span className="search-result-copy">
                  <strong>
                    {route.isNightRoute
                      ? "Night route"
                      : `Route ${route.routeNumber}`}
                  </strong>
                  <small>
                    {endpoint
                      ? `${endpoint.origin ?? "Unknown"} → ${endpoint.destination ?? "Unknown"}`
                      : `${route.variantCount} variants`}
                  </small>
                </span>
                <span className="result-action">
                  {selected
                    ? "Selected"
                    : selectionFull
                      ? "Limit reached"
                      : "Add"}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
