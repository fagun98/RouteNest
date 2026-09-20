import { fixtureRoutes, fixtureSearchResults } from "@routenest/route-client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMessage,
  parseMessage,
  type TabStatus,
} from "@extension/messaging/protocol";
import { defaultExtensionState } from "@extension/storage/state";
import { SidePanelApp } from "./app";

const status: TabStatus = {
  tabId: 1,
  siteId: "sandbox",
  pageKind: "map" as const,
  supported: true,
  mapFound: true,
  integrationMode: "synchronized-transparent-overlay" as const,
  permissionGranted: true,
  adapterEnabled: true,
  warnings: [],
};

describe("side panel", () => {
  let state = defaultExtensionState;
  let currentStatus: TabStatus = status;

  beforeEach(() => {
    state = defaultExtensionState;
    currentStatus = status;
    vi.stubGlobal("__ROUTENEST_BUILD_MODE__", "development");
    vi.stubGlobal("__ROUTENEST_FLAGS__", {
      enableSandboxAdapter: true,
      enableRightmoveAdapter: false,
      rightmovePermissionCleared: false,
    });
    const listeners = new Set<(value: unknown) => void>();
    vi.stubGlobal("chrome", {
      runtime: {
        onMessage: {
          addListener: (listener: (value: unknown) => void) =>
            listeners.add(listener),
          removeListener: (listener: (value: unknown) => void) =>
            listeners.delete(listener),
        },
        sendMessage: vi.fn(async (value: unknown) => {
          const message = parseMessage(value);
          if (message.type === "ROUTE_SEARCH_REQUEST") {
            return createMessage("ROUTE_SEARCH_RESULT", {
              query: message.payload.query,
              results: fixtureSearchResults.filter((route) =>
                route.routeNumber.includes(message.payload.query),
              ),
            });
          }
          if (message.type === "ROUTE_SELECTION_UPDATED") {
            state = {
              ...state,
              routes: [
                {
                  id: message.payload.route.id,
                  tflLineId: message.payload.route.tflLineId,
                  routeNumber: message.payload.route.routeNumber,
                  displayName: message.payload.route.displayName,
                  enabled: true,
                  direction: "all",
                },
              ],
            };
          }
          if (message.type === "ROUTE_VISIBILITY_UPDATED") {
            state = {
              ...state,
              routes: state.routes.map((route) => ({
                ...route,
                enabled: message.payload.visible,
              })),
            };
          }
          if (message.type === "ROUTE_DIRECTION_UPDATED") {
            state = {
              ...state,
              routes: state.routes.map((route) => ({
                ...route,
                direction: message.payload.direction,
              })),
            };
          }
          if (message.type === "STOP_VISIBILITY_UPDATED") {
            state = { ...state, showStops: message.payload.visible };
          }
          if (
            message.type === "ROUTE_REMOVE" ||
            message.type === "ROUTE_CLEAR"
          ) {
            state = defaultExtensionState;
          }
          return createMessage("STATE_UPDATED", {
            state,
            routes: state.routes.length ? fixtureRoutes : [],
            status: currentStatus,
          });
        }),
      },
      permissions: { request: vi.fn(async () => true) },
    });
  });

  it("searches, selects, hides, changes direction, and removes a route", async () => {
    const user = userEvent.setup();
    render(<SidePanelApp />);
    expect(screen.getByText("RouteNest")).toBeVisible();
    expect(
      screen.getByText(
        "Local prototype — not affiliated with the detected map site.",
      ),
    ).toBeVisible();
    expect(await screen.findByText("Local sandbox")).toBeVisible();
    await user.type(
      screen.getByPlaceholderText("Search bus route, e.g. 356"),
      "356",
    );
    expect(await screen.findByText("Route 356")).toBeVisible();
    await user.click(screen.getByRole("option", { name: /Route 356/ }));
    expect(await screen.findByTestId("route-card-356")).toBeVisible();
    await user.click(screen.getByLabelText("Hide route 356"));
    expect(await screen.findByLabelText("Show route 356")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Direction for route 356"), {
      target: { value: "outbound" },
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Direction for route 356")).toHaveValue(
        "outbound",
      ),
    );
    await user.click(screen.getByLabelText("Show stops"));
    await waitFor(() =>
      expect(screen.getByLabelText("Show stops")).not.toBeChecked(),
    );
    await user.click(screen.getByLabelText("Remove route 356"));
    expect(await screen.findByText("No routes selected")).toBeVisible();
  });

  it("clears selected routes", async () => {
    const user = userEvent.setup();
    render(<SidePanelApp />);
    await user.type(
      screen.getByPlaceholderText("Search bus route, e.g. 356"),
      "356",
    );
    await user.click(await screen.findByRole("option", { name: /Route 356/ }));
    await user.click(await screen.findByRole("button", { name: "Clear all" }));
    expect(await screen.findByText("No routes selected")).toBeVisible();
  });

  it("explains optional Rightmove permission and reports denial", async () => {
    const user = userEvent.setup();
    currentStatus = {
      ...status,
      siteId: "rightmove",
      permissionGranted: false,
      integrationMode: "companion-map",
      warnings: ["Written permission has not been supplied."],
    };
    vi.stubGlobal("__ROUTENEST_FLAGS__", {
      enableSandboxAdapter: true,
      enableRightmoveAdapter: true,
      rightmovePermissionCleared: false,
    });
    vi.mocked(chrome.permissions.request).mockResolvedValue(false);
    render(<SidePanelApp />);
    expect(
      await screen.findByText("Rightmove permission required"),
    ).toBeVisible();
    expect(
      screen.getByText(/does not collect searches or places/),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Enable RouteNest on this site" }),
    );
    expect(
      await screen.findByText("Access to this site was not granted."),
    ).toHaveAttribute("role", "alert");
  });

  it.each([
    "osmapp",
    "wheelmap",
    "openstreetbrowser",
    "openstreetmap",
    "openrailwaymap",
  ] as const)(
    "renders the shared companion fallback for %s",
    async (siteId) => {
      currentStatus = {
        ...status,
        siteId,
        integrationMode: "companion-map",
        mapFound: false,
        warnings: ["Showing routes in the companion map."],
      };
      render(<SidePanelApp />);
      expect(
        await screen.findByRole("heading", { name: "Companion map" }),
      ).toBeVisible();
    },
  );
});
