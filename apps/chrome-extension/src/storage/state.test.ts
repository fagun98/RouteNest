import { fixtureSearchResults } from "@routenest/route-client";
import { beforeEach, describe, expect, it } from "vitest";
import {
  defaultExtensionState,
  ExtensionStateStore,
  migrateExtensionState,
} from "./state";

describe("extension state", () => {
  const values = new Map<string, unknown>();
  const storage = {
    async get(key: string) {
      return values.get(key);
    },
    async set(key: string, value: unknown) {
      values.set(key, value);
    },
  };

  beforeEach(() => values.clear());

  it("migrates invalid and Phase 1 state safely", () => {
    expect(migrateExtensionState({ unsafe: true })).toEqual(
      defaultExtensionState,
    );
    expect(
      migrateExtensionState({
        version: 1,
        routes: [
          {
            id: fixtureSearchResults[0].id,
            tflLineId: "356",
            routeNumber: "356",
            displayName: "356",
            enabled: true,
            direction: "all",
          },
        ],
      }).routes,
    ).toHaveLength(1);
  });

  it("updates route visibility and direction independently", async () => {
    const store = new ExtensionStateStore(storage);
    await store.add(fixtureSearchResults[0]);
    await store.setVisible("356", false);
    const state = await store.setDirection("356", "outbound");
    expect(state.routes[0]).toMatchObject({
      enabled: false,
      direction: "outbound",
    });
  });
});
