import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RightmoveAdapter } from "./rightmove-adapter";
import { findRightmoveMap } from "./signatures";
import iframeFixture from "./fixtures/iframe-map.html?raw";
import mapFixture from "./fixtures/map.html?raw";
import missingFixture from "./fixtures/missing-map.html?raw";
import nestedFixture from "./fixtures/nested-map.html?raw";

describe("Rightmove adapter fixtures", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    window.history.replaceState(null, "", "/property-to-rent/map.html");
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 800,
      height: 600,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it("finds the semantic map signature without listing content", () => {
    document.body.innerHTML = mapFixture;
    expect(findRightmoveMap()).not.toBeNull();
  });

  it("finds a nested semantic container", () => {
    document.body.innerHTML = nestedFixture;
    expect(findRightmoveMap()?.dataset.testid).toBe("map");
  });

  it("uses the semantic outer container without inspecting an iframe", () => {
    document.body.innerHTML = iframeFixture;
    expect(findRightmoveMap()?.getAttribute("role")).toBe("region");
    expect(
      document.querySelector("iframe")?.contentDocument?.body.textContent,
    ).toBe("");
  });

  it("reports a missing map without broad DOM inspection", async () => {
    document.body.innerHTML = missingFixture;
    expect(findRightmoveMap()).toBeNull();
    await expect(new RightmoveAdapter().detect()).resolves.toMatchObject({
      supported: true,
      mapFound: false,
      integrationMode: "companion-map",
    });
  });

  it("detects a delayed map after the neutral fixture is mounted", async () => {
    document.body.innerHTML = missingFixture;
    expect(findRightmoveMap()).toBeNull();
    await Promise.resolve();
    document.body.insertAdjacentHTML("beforeend", mapFixture);
    expect(findRightmoveMap()).not.toBeNull();
  });

  it("detects a replacement map rather than retaining the removed node", () => {
    document.body.innerHTML = mapFixture;
    const first = findRightmoveMap();
    document.body.innerHTML = nestedFixture;
    const replacement = findRightmoveMap();
    expect(first?.isConnected).toBe(false);
    expect(replacement).not.toBe(first);
    expect(replacement?.isConnected).toBe(true);
  });

  it("reports companion mode when the map is present", async () => {
    document.body.innerHTML =
      '<div role="region" aria-label="Map" style="width:800px;height:600px"></div>';
    const result = await new RightmoveAdapter().detect();
    expect(result).toMatchObject({
      supported: true,
      pageKind: "map",
      mapFound: true,
      integrationMode: "companion-map",
    });
  });

  it("never mounts on property-detail pages", async () => {
    window.history.replaceState(null, "", "/properties/123456");
    const result = await new RightmoveAdapter().detect();
    expect(result).toMatchObject({
      supported: false,
      pageKind: "property-detail",
      integrationMode: "unsupported",
    });
  });

  it("rejects unsupported paths", () => {
    window.history.replaceState(null, "", "/sold-prices/");
    expect(new RightmoveAdapter().matches(new URL(window.location.href))).toBe(
      false,
    );
  });
});
