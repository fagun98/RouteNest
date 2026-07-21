import {
  selectedRouteSchema,
  selectionStateSchema,
  type RouteDirection,
  type RouteSearchResult,
  type SelectedRoute,
} from "@routenest/contracts";
import { z } from "zod";

export const EXTENSION_STATE_KEY = "routenest.extension-state.v1";

export const extensionStateSchema = z.object({
  version: z.literal(1),
  routes: z.array(selectedRouteSchema).max(10),
  showStops: z.boolean(),
  rightmoveRuntimeEnabled: z.boolean(),
  panel: z.object({
    companionExpanded: z.boolean(),
  }),
});

export type ExtensionState = z.infer<typeof extensionStateSchema>;

export const defaultExtensionState: ExtensionState = {
  version: 1,
  routes: [],
  showStops: true,
  rightmoveRuntimeEnabled: false,
  panel: { companionExpanded: true },
};

export function migrateExtensionState(value: unknown): ExtensionState {
  const current = extensionStateSchema.safeParse(value);
  if (current.success) return current.data;
  const phaseOne = selectionStateSchema.safeParse(value);
  if (phaseOne.success) {
    return { ...defaultExtensionState, routes: phaseOne.data.routes };
  }
  return defaultExtensionState;
}

export type ExtensionStateStorage = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
};

export class ExtensionStateStore {
  private state: ExtensionState | null = null;

  constructor(private readonly storage: ExtensionStateStorage) {}

  async load(): Promise<ExtensionState> {
    if (!this.state) {
      this.state = migrateExtensionState(
        await this.storage.get(EXTENSION_STATE_KEY),
      );
    }
    return this.state;
  }

  private async commit(state: ExtensionState): Promise<ExtensionState> {
    this.state = extensionStateSchema.parse(state);
    await this.storage.set(EXTENSION_STATE_KEY, this.state);
    return this.state;
  }

  async add(route: RouteSearchResult): Promise<ExtensionState> {
    const state = await this.load();
    if (
      state.routes.some((item) => item.tflLineId === route.tflLineId) ||
      state.routes.length >= 10
    ) {
      return state;
    }
    const selected: SelectedRoute = {
      id: route.id,
      tflLineId: route.tflLineId,
      routeNumber: route.routeNumber,
      displayName: route.displayName,
      enabled: true,
      direction: "all",
    };
    return this.commit({ ...state, routes: [...state.routes, selected] });
  }

  async remove(lineId: string): Promise<ExtensionState> {
    const state = await this.load();
    return this.commit({
      ...state,
      routes: state.routes.filter((route) => route.tflLineId !== lineId),
    });
  }

  async clear(): Promise<ExtensionState> {
    const state = await this.load();
    return this.commit({ ...state, routes: [] });
  }

  async setVisible(lineId: string, enabled: boolean): Promise<ExtensionState> {
    const state = await this.load();
    return this.commit({
      ...state,
      routes: state.routes.map((route) =>
        route.tflLineId === lineId ? { ...route, enabled } : route,
      ),
    });
  }

  async setDirection(
    lineId: string,
    direction: RouteDirection,
  ): Promise<ExtensionState> {
    const state = await this.load();
    return this.commit({
      ...state,
      routes: state.routes.map((route) =>
        route.tflLineId === lineId ? { ...route, direction } : route,
      ),
    });
  }

  async setShowStops(showStops: boolean): Promise<ExtensionState> {
    const state = await this.load();
    return this.commit({ ...state, showStops });
  }

  async setRightmoveRuntimeEnabled(
    rightmoveRuntimeEnabled: boolean,
  ): Promise<ExtensionState> {
    const state = await this.load();
    return this.commit({ ...state, rightmoveRuntimeEnabled });
  }
}

export const chromeStorageAdapter: ExtensionStateStorage = {
  async get(key) {
    const result = await chrome.storage.local.get(key);
    return result[key];
  },
  async set(key, value) {
    await chrome.storage.local.set({ [key]: value });
  },
};
