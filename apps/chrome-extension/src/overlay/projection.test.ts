import { describe, expect, it } from "vitest";
import { fitViewport, projectPosition } from "./projection";

describe("viewport projection", () => {
  it("places the viewport center in the overlay center", () => {
    expect(
      projectPosition(
        [-0.1278, 51.5074],
        {
          center: [-0.1278, 51.5074],
          zoom: 11,
          bearing: 0,
          pitch: 0,
          timestamp: 0,
        },
        800,
        600,
      ),
    ).toEqual([400, 300]);
  });

  it("fits route coordinates into a usable viewport", () => {
    const viewport = fitViewport(
      [
        [-0.17, 51.48],
        [-0.02, 51.56],
      ],
      800,
      600,
    );
    expect(viewport?.center[0]).toBeCloseTo(-0.095);
    expect(viewport?.zoom).toBeGreaterThan(8);
  });
});
