import react from "@vitejs/plugin-react";
import { promises as fs } from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv, type PluginOption } from "vite";
import { createManifest } from "./manifest.config";

const appRoot = __dirname;
const workspaceRoot = path.resolve(appRoot, "../..");
const outputDirectory = path.join(appRoot, "dist/chrome-mv3");

function manifestWriter(
  mode: "development" | "production",
  env: Record<string, string>,
): PluginOption {
  return {
    name: "routenest-manifest-writer",
    async closeBundle() {
      const manifest = createManifest({ mode, env });
      await fs.writeFile(
        path.join(outputDirectory, "manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
        "utf8",
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const target = process.env.ROUTENEST_BUILD_TARGET ?? "panel";
  const buildMode = mode === "production" ? "production" : "development";
  const rootEnv = loadEnv(mode, workspaceRoot, "");
  const appEnv = loadEnv(mode, appRoot, "");
  const env: Record<string, string> = {
    ...rootEnv,
    ...appEnv,
    VITE_SUPABASE_URL:
      appEnv.VITE_SUPABASE_URL || rootEnv.NEXT_PUBLIC_SUPABASE_URL || "",
    VITE_SUPABASE_PUBLISHABLE_KEY:
      appEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
      rootEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      "",
  };
  const routeDataSource = env.VITE_ROUTE_DATA_SOURCE || "supabase";
  const define = {
    __ROUTENEST_BUILD_MODE__: JSON.stringify(buildMode),
    __ROUTENEST_FLAGS__: JSON.stringify({
      enableSandboxAdapter: env.VITE_ENABLE_SANDBOX_ADAPTER !== "false",
      enableRightmoveAdapter: env.VITE_ENABLE_RIGHTMOVE_ADAPTER === "true",
      rightmovePermissionCleared:
        env.VITE_RIGHTMOVE_PERMISSION_CLEARED === "true",
      enableOsmappAdapter: env.VITE_ENABLE_OSMAPP_ADAPTER !== "false",
      enableWheelmapAdapter: env.VITE_ENABLE_WHEELMAP_ADAPTER !== "false",
      enableOpenStreetBrowserAdapter:
        env.VITE_ENABLE_OPENSTREETBROWSER_ADAPTER !== "false",
      enableOpenStreetMapAdapter:
        env.VITE_ENABLE_OPENSTREETMAP_ADAPTER !== "false",
      enableOpenRailwayMapAdapter:
        env.VITE_ENABLE_OPENRAILWAYMAP_ADAPTER !== "false",
      osmappPublicReleaseCleared:
        env.VITE_OSMAPP_PUBLIC_RELEASE_CLEARED === "true",
      wheelmapPublicReleaseCleared:
        env.VITE_WHEELMAP_PUBLIC_RELEASE_CLEARED === "true",
      openStreetBrowserPublicReleaseCleared:
        env.VITE_OPENSTREETBROWSER_PUBLIC_RELEASE_CLEARED === "true",
      openStreetMapPublicReleaseCleared:
        env.VITE_OPENSTREETMAP_PUBLIC_RELEASE_CLEARED === "true",
      openRailwayMapPublicReleaseCleared:
        env.VITE_OPENRAILWAYMAP_PUBLIC_RELEASE_CLEARED === "true",
      storeReadyBuild: env.VITE_STORE_READY_BUILD === "true",
    }),
    __ROUTENEST_ROUTE_CONFIG__: JSON.stringify({
      dataSource: routeDataSource,
      supabaseUrl: env.VITE_SUPABASE_URL,
      supabasePublishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    }),
  };
  const resolve = {
    alias: {
      "@extension": path.resolve(appRoot, "src"),
      "@routenest/contracts": path.resolve(
        workspaceRoot,
        "packages/contracts/src/index.ts",
      ),
      "@routenest/route-client": path.resolve(
        workspaceRoot,
        "packages/route-client/src/index.ts",
      ),
      "@routenest/route-rendering": path.resolve(
        workspaceRoot,
        "packages/route-rendering/src/index.ts",
      ),
    },
  };

  if (target === "content") {
    return {
      root: appRoot,
      publicDir: false,
      define,
      resolve,
      build: {
        outDir: outputDirectory,
        emptyOutDir: false,
        sourcemap: buildMode === "development",
        minify: buildMode === "production",
        lib: {
          entry: path.join(appRoot, "src/content/index.ts"),
          formats: ["iife"],
          name: "RouteNestContent",
          fileName: () => "content.js",
        },
      },
    };
  }

  if (target === "bridge") {
    return {
      root: appRoot,
      publicDir: false,
      define,
      resolve,
      build: {
        outDir: outputDirectory,
        emptyOutDir: false,
        sourcemap: buildMode === "development",
        minify: buildMode === "production",
        lib: {
          entry: path.join(appRoot, "src/page-bridge/index.ts"),
          formats: ["iife"],
          name: "RouteNestPageBridge",
          fileName: () => "bridge.js",
        },
      },
    };
  }

  if (target === "background") {
    return {
      root: appRoot,
      publicDir: false,
      define,
      resolve,
      plugins: [manifestWriter(buildMode, env)],
      build: {
        outDir: outputDirectory,
        emptyOutDir: false,
        sourcemap: buildMode === "development",
        minify: buildMode === "production",
        lib: {
          entry: path.join(appRoot, "src/background/index.ts"),
          formats: ["es"],
          fileName: () => "background.js",
        },
      },
    };
  }

  return {
    root: appRoot,
    publicDir: path.join(appRoot, "public"),
    define,
    resolve,
    plugins: [react()],
    build: {
      outDir: outputDirectory,
      emptyOutDir: true,
      sourcemap: buildMode === "development",
      minify: buildMode === "production",
      rollupOptions: {
        input: path.join(appRoot, "sidepanel.html"),
      },
    },
  };
});
