import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/app/providers";
import { useSelectionStore } from "@/store";
import { BusOverlayApp } from "./bus-overlay-app";

vi.mock("./route-map", () => ({
  RouteMap: ({ selected }: { selected: unknown[] }) => (
    <div data-testid="mock-map">{selected.length} routes on map</div>
  ),
}));

describe("bus overlay app", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_ROUTE_DATA_SOURCE", "fixture");
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    useSelectionStore.setState({ version: 1, routes: [], hydrated: false });
  });

  it("searches, selects, toggles, changes direction, and removes a route", async () => {
    const user = userEvent.setup();
    render(
      <Providers>
        <BusOverlayApp />
      </Providers>,
    );
    expect(screen.getByText("London Bus Route Overlay")).toBeInTheDocument();
    const input = screen.getByPlaceholderText("Search bus route, e.g. 356");
    await user.type(input, "356");
    const option = await screen.findByRole("option");
    await user.click(option);
    expect(await screen.findByTestId("route-card-356")).toBeInTheDocument();
    expect(window.location.search).toContain("routes=356");
    await user.click(screen.getByLabelText("Hide route 356"));
    expect(screen.getByText("Hidden")).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText("Direction for route 356"),
      "inbound",
    );
    expect(screen.getByLabelText("Direction for route 356")).toHaveValue(
      "inbound",
    );
    await user.click(screen.getByLabelText("Remove route 356"));
    expect(screen.queryByTestId("route-card-356")).not.toBeInTheDocument();
  });

  it("restores URL state before local storage", async () => {
    window.localStorage.setItem(
      "routenest-bus-selection:v1",
      JSON.stringify({ version: 1, routes: [] }),
    );
    window.history.replaceState(null, "", "/?routes=24&directions=24:outbound");
    render(
      <Providers>
        <BusOverlayApp />
      </Providers>,
    );
    expect(await screen.findByTestId("route-card-24")).toBeInTheDocument();
    expect(screen.getByLabelText("Direction for route 24")).toHaveValue(
      "outbound",
    );
  });
});
