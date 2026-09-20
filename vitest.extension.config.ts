import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  define: {
    __ROUTENEST_BUILD_MODE__: JSON.stringify("development"),
    __ROUTENEST_FLAGS__: JSON.stringify({
      enableSandboxAdapter: true,
      enableRightmoveAdapter: false,
      rightmovePermissionCleared: false,
      enableOsmappAdapter: true,
      enableWheelmapAdapter: true,
      enableOpenStreetBrowserAdapter: true,
      enableOpenStreetMapAdapter: true,
      enableOpenRailwayMapAdapter: true,
      osmappPublicReleaseCleared: false,
      wheelmapPublicReleaseCleared: false,
      openStreetBrowserPublicReleaseCleared: false,
      openStreetMapPublicReleaseCleared: false,
      openRailwayMapPublicReleaseCleared: false,
      storeReadyBuild: false,
    }),
    __ROUTENEST_ROUTE_CONFIG__: JSON.stringify({
      dataSource: "fixture",
      supabaseUrl: "",
      supabasePublishableKey: "",
    }),
  },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@extension": path.resolve(__dirname, "apps/chrome-extension/src"),
      "@routenest/contracts": path.resolve(
        __dirname,
        "packages/contracts/src/index.ts",
      ),
      "@routenest/route-client": path.resolve(
        __dirname,
        "packages/route-client/src/index.ts",
      ),
      "@routenest/route-rendering": path.resolve(
        __dirname,
        "packages/route-rendering/src/index.ts",
      ),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: [
      "apps/chrome-extension/**/*.test.{ts,tsx}",
      "packages/route-client/**/*.test.ts",
      "packages/route-rendering/**/*.test.ts",
    ],
    coverage: { reporter: ["text", "json-summary"] },
  },
});
