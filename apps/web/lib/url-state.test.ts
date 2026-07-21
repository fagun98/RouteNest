import { describe, expect, it } from "vitest";
import {
  encodeUrlSelection,
  parseUrlSelection,
  readStoredSelection,
} from "./url-state";

describe("selection URL state", () => {
  it("parses readable TfL line IDs and directions", () => {
    expect(
      parseUrlSelection("?routes=356,24&directions=356:all,24:outbound"),
    ).toEqual({
      lineIds: ["356", "24"],
      directions: { "356": "all", "24": "outbound" },
      enabled: { "356": true, "24": true },
    });
  });

  it("encodes selected routes without UUIDs", () => {
    const query = encodeUrlSelection({
      version: 1,
      routes: [
        {
          id: "00000000-0000-4000-8000-000000000356",
          tflLineId: "356",
          routeNumber: "356",
          displayName: "356",
          enabled: true,
          direction: "inbound",
        },
      ],
    });
    expect(query).toBe("?routes=356&directions=356:inbound");
    expect(query).not.toContain("00000000");
  });

  it("round-trips hidden route visibility", () => {
    const state = {
      version: 1 as const,
      routes: [
        {
          id: "00000000-0000-4000-8000-000000000356",
          tflLineId: "356",
          routeNumber: "356",
          displayName: "356",
          enabled: false,
          direction: "all" as const,
        },
      ],
    };
    const query = encodeUrlSelection(state);
    expect(query).toBe("?routes=356&directions=356:all&hidden=356");
    expect(parseUrlSelection(query)?.enabled).toEqual({ "356": false });
  });

  it("ignores malformed local storage", () => {
    expect(readStoredSelection({ getItem: () => "not-json" })).toBeNull();
  });
});
