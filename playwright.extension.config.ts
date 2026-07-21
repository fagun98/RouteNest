import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/extension",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  timeout: 90_000,
  webServer: {
    command: "./scripts/npm-command.sh run extension:dev",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
