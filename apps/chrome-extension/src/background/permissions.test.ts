import { describe, expect, it } from "vitest";
import {
  canInjectRightmove,
  rightmovePageKind,
  sandboxMatches,
} from "./permissions";

describe("permission and URL logic", () => {
  it("matches only documented Rightmove rental URL kinds", () => {
    expect(
      rightmovePageKind(
        new URL("https://www.rightmove.co.uk/property-to-rent/map.html"),
      ),
    ).toBe("map");
    expect(
      rightmovePageKind(
        new URL("https://www.rightmove.co.uk/properties/123456"),
      ),
    ).toBe("property-detail");
    expect(
      rightmovePageKind(
        new URL("https://example.com/property-to-rent/map.html"),
      ),
    ).toBe("unsupported");
  });

  it("keeps the local sandbox exact and the production gate closed", () => {
    expect(sandboxMatches(new URL("http://127.0.0.1:4173/"))).toBe(true);
    expect(sandboxMatches(new URL("http://localhost:4173/"))).toBe(false);
    expect(
      canInjectRightmove({
        buildEnabled: true,
        runtimeEnabled: true,
        permissionGranted: true,
        production: true,
        permissionCleared: false,
      }),
    ).toBe(false);
  });
});
