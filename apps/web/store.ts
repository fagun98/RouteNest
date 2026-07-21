"use client";

import {
  selectionStateSchema,
  type RouteDirection,
  type RouteSearchResult,
  type SelectedRoute,
  type SelectionState,
} from "@routenest/contracts";
import { create } from "zustand";

type SelectionStore = SelectionState & {
  hydrated: boolean;
  hydrate: (routes: SelectedRoute[]) => void;
  add: (route: RouteSearchResult) => boolean;
  remove: (lineId: string) => void;
  clear: () => void;
  setEnabled: (lineId: string, enabled: boolean) => void;
  setDirection: (lineId: string, direction: RouteDirection) => void;
};

export const useSelectionStore = create<SelectionStore>((set, get) => ({
  version: 1,
  routes: [],
  hydrated: false,
  hydrate: (routes) =>
    set({
      routes: selectionStateSchema.parse({ version: 1, routes }).routes,
      hydrated: true,
    }),
  add: (route) => {
    const current = get().routes;
    if (
      current.some((item) => item.tflLineId === route.tflLineId) ||
      current.length >= 10
    )
      return false;
    set({
      routes: [
        ...current,
        {
          id: route.id,
          tflLineId: route.tflLineId,
          routeNumber: route.routeNumber,
          displayName: route.displayName,
          enabled: true,
          direction: "all",
        },
      ],
    });
    return true;
  },
  remove: (lineId) =>
    set((state) => ({
      routes: state.routes.filter((route) => route.tflLineId !== lineId),
    })),
  clear: () => set({ routes: [] }),
  setEnabled: (lineId, enabled) =>
    set((state) => ({
      routes: state.routes.map((route) =>
        route.tflLineId === lineId ? { ...route, enabled } : route,
      ),
    })),
  setDirection: (lineId, direction) =>
    set((state) => ({
      routes: state.routes.map((route) =>
        route.tflLineId === lineId ? { ...route, direction } : route,
      ),
    })),
}));
