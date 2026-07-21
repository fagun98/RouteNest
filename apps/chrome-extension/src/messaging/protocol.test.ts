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
});
