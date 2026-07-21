import {
  directionSchema,
  selectionStateSchema,
  type RouteDirection,
  type SelectionState,
} from "@routenest/contracts";

export const STORAGE_KEY = "routenest-bus-selection:v1";

export type UrlSelection = {
  lineIds: string[];
  directions: Record<string, RouteDirection>;
  enabled: Record<string, boolean>;
};

export function parseUrlSelection(search: string): UrlSelection | null {
  const params = new URLSearchParams(search);
  if (!params.has("routes")) return null;
  const lineIds = Array.from(
    new Set(
      (params.get("routes") ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value.length > 0 && value.length <= 32),
    ),
  ).slice(0, 10);
  const directions: Record<string, RouteDirection> = {};
  for (const item of (params.get("directions") ?? "").split(",")) {
    const [lineId, rawDirection] = item.split(":", 2);
    const direction = directionSchema.safeParse(rawDirection);
    if (lineIds.includes(lineId) && direction.success)
      directions[lineId] = direction.data;
  }
  const hidden = new Set(
    (params.get("hidden") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter((lineId) => lineIds.includes(lineId)),
  );
  return {
    lineIds,
    directions,
    enabled: Object.fromEntries(
      lineIds.map((lineId) => [lineId, !hidden.has(lineId)]),
    ),
  };
}

export function encodeUrlSelection(state: SelectionState): string {
  if (state.routes.length === 0) return "";
  const routes = state.routes
    .map((route) => encodeURIComponent(route.tflLineId))
    .join(",");
  const directions = state.routes
    .map((route) => `${encodeURIComponent(route.tflLineId)}:${route.direction}`)
    .join(",");
  const hidden = state.routes
    .filter((route) => !route.enabled)
    .map((route) => encodeURIComponent(route.tflLineId))
    .join(",");
  return `?routes=${routes}&directions=${directions}${hidden ? `&hidden=${hidden}` : ""}`;
}

export function readStoredSelection(
  storage: Pick<Storage, "getItem">,
): SelectionState | null {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = selectionStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
