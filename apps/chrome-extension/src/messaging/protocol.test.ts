import { describe, expect, it } from "vitest";
import { createMessage, parseMessage } from "./protocol";

describe("extension message protocol", () => {
  it("round-trips versioned typed messages", () => {
    const message = createMessage("ROUTE_VISIBILITY_UPDATED", {
      lineId: "356",
      visible: false,
    });
    expect(parseMessage(message)).toMatchObject({
      version: 1,
      type: "ROUTE_VISIBILITY_UPDATED",
      payload: { lineId: "356", visible: false },
    });
  });

  it("rejects invalid payloads at the boundary", () => {
    expect(() =>
      parseMessage({
        version: 1,
        messageId: "bad",
        type: "ROUTE_DIRECTION_UPDATED",
        timestamp: Date.now(),
        payload: { lineId: "356", direction: "sideways" },
      }),
    ).toThrow();
  });

  it("validates every multi-site lifecycle message", () => {
    const messages = [
      createMessage("SITE_DETECTED", {
        siteId: "osmapp",
        host: "osmapp.org",
      }),
      createMessage("SITE_PERMISSION_REQUIRED", {
        siteId: "osmapp",
        origins: ["https://osmapp.org/*"],
      }),
      createMessage("SITE_PERMISSION_GRANTED", { siteId: "osmapp" }),
      createMessage("SITE_PERMISSION_REMOVED", { siteId: "osmapp" }),
      createMessage("ADAPTER_INSPECTION", {
        status: {
          siteId: "osmapp",
          pageKind: "map",
          supported: true,
          mapFound: true,
          integrationMode: "url-synchronized-overlay",
          permissionGranted: true,
          adapterEnabled: true,
          warnings: [],
        },
      }),
      createMessage("MAP_CONTAINER_FOUND", { siteId: "osmapp" }),
      createMessage("MAP_CONTAINER_LOST", { siteId: "osmapp" }),
      createMessage("VIEWPORT_UPDATED", {
        center: [-0.025, 51.408],
        zoom: 12,
        timestamp: 1,
      }),
      createMessage("VIEWPORT_STALE", { siteId: "osmapp" }),
      createMessage("OVERLAY_MOUNTED", { siteId: "osmapp" }),
      createMessage("OVERLAY_DESTROYED", {
        siteId: "osmapp",
        reason: "navigation",
      }),
      createMessage("INTEGRATION_MODE_CHANGED", {
        siteId: "osmapp",
        mode: "url-synchronized-overlay",
      }),
      createMessage("COMPANION_MODE_ENABLED", { siteId: "osmapp" }),
      createMessage("SYNC_DRIFT_UPDATED", {
        siteId: "osmapp",
        pixels: 2.5,
      }),
    ];
    expect(messages.map((message) => parseMessage(message).type)).toEqual(
      messages.map((message) => message.type),
    );
  });
});
