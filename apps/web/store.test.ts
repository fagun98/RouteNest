import { beforeEach, describe, expect, it } from "vitest";
import { fixtureSearchResults } from "./lib/fixture-data";
import { useSelectionStore } from "./store";

describe("selection store", () => {
  beforeEach(() =>
    useSelectionStore.setState({ version: 1, routes: [], hydrated: true }),
  );

  it("prevents duplicates and retains disabled routes", () => {
    expect(useSelectionStore.getState().add(fixtureSearchResults[0])).toBe(
      true,
    );
    expect(useSelectionStore.getState().add(fixtureSearchResults[0])).toBe(
      false,
    );
    useSelectionStore.getState().setEnabled("356", false);
    expect(useSelectionStore.getState().routes[0].enabled).toBe(false);
    expect(useSelectionStore.getState().routes).toHaveLength(1);
  });

  it("updates direction, removes, and clears independently", () => {
    useSelectionStore.getState().add(fixtureSearchResults[0]);
    useSelectionStore.getState().add(fixtureSearchResults[1]);
    useSelectionStore.getState().setDirection("24", "outbound");
    useSelectionStore.getState().remove("356");
    expect(useSelectionStore.getState().routes).toMatchObject([
      { tflLineId: "24", direction: "outbound" },
    ]);
    useSelectionStore.getState().clear();
    expect(useSelectionStore.getState().routes).toEqual([]);
  });
});
