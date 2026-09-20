import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(__dirname, "apps/web"),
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
    include: ["apps/web/**/*.test.{ts,tsx}", "packages/**/*.test.ts"],
    coverage: {
      reporter: ["text", "json-summary"],
    },
  },
});
