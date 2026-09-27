import { describe, expect, it } from "vitest";
import { createManifest } from "./manifest.config";

describe("multi-site manifest gates", () => {
  it("keeps every hosted site optional in a local production build", () => {
    const manifest = createManifest({ mode: "production", env: {} });
    expect(manifest.optional_host_permissions).toContain(
      "https://www.openstreetmap.org/*",
    );
    expect(manifest.optional_host_permissions).toContain(
      "https://openrailwaymap.app/*",
    );
    expect(manifest.optional_host_permissions).not.toContain("<all_urls>");
    expect(manifest.host_permissions).not.toContain(
      "https://www.openstreetmap.org/*",
    );
    expect(manifest.permissions).toContain("activeTab");
    expect(manifest.host_permissions).toContain(
      "https://tiles.openfreemap.org/*",
    );
    expect(
      (manifest.content_scripts ?? []).flatMap((entry) => entry.matches),
    ).toEqual(["http://127.0.0.1:4173/*", "http://127.0.0.1:4173/*"]);
  });

  it("blocks a store-ready build until every enabled adapter is cleared", () => {
    expect(() =>
      createManifest({
        mode: "production",
        env: { VITE_STORE_READY_BUILD: "true" },
      }),
    ).toThrow(/public release clearance is missing/);
  });

  it("allows a fully cleared store-ready adapter set", () => {
    const cleared = createManifest({
      mode: "production",
      env: {
        VITE_STORE_READY_BUILD: "true",
        VITE_OSMAPP_PUBLIC_RELEASE_CLEARED: "true",
        VITE_WHEELMAP_PUBLIC_RELEASE_CLEARED: "true",
        VITE_OPENSTREETBROWSER_PUBLIC_RELEASE_CLEARED: "true",
        VITE_OPENSTREETMAP_PUBLIC_RELEASE_CLEARED: "true",
        VITE_OPENRAILWAYMAP_PUBLIC_RELEASE_CLEARED: "true",
      },
    });
    expect(cleared.manifest_version).toBe(3);
  });
});
