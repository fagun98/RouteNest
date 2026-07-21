import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "apps/web"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["apps/web/**/*.test.{ts,tsx}", "packages/contracts/**/*.test.ts"],
    coverage: {
      reporter: ["text", "json-summary"],
    },
  },
});
