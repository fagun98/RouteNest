import {
  expect,
  test,
  chromium,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { promises as fs } from "node:fs";
import path from "node:path";

const extensionPath = path.resolve(
  __dirname,
  "../../apps/chrome-extension/dist/chrome-mv3",
);

let context: BrowserContext;
let sandbox: Page;
let panel: Page;
const requestedHttpUrls: string[] = [];

async function bundledFiles(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...(await bundledFiles(absolute)));
    else results.push(absolute);
  }
  return results;
}

test.beforeAll(async ({}, testInfo) => {
  const userDataDir = testInfo.outputPath("extension-profile");
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });
  context.on("request", (request) => {
    if (/^https?:/.test(request.url())) requestedHttpUrls.push(request.url());
  });
  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker)
    serviceWorker = await context.waitForEvent("serviceworker");
  const extensionId = new URL(serviceWorker.url()).host;
  expect(
    await serviceWorker.evaluate(
      () => typeof chrome.sidePanel?.setOptions === "function",
    ),
  ).toBe(true);

  sandbox = await context.newPage();
  await sandbox.goto("http://127.0.0.1:4173/");
  panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  await sandbox.bringToFront();
  await sandbox.reload();
  await expect(panel.getByText("Local sandbox")).toBeVisible({
    timeout: 15_000,
  });
  await panel.bringToFront();
  const searchProbe = await panel.evaluate(async () => {
    try {
      return await chrome.runtime.sendMessage({
        version: 1,
        messageId: "e2e-search-probe",
        type: "ROUTE_SEARCH_REQUEST",
        payload: { query: "356" },
        timestamp: Date.now(),
      });
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  });
  expect(searchProbe).toMatchObject({ type: "ROUTE_SEARCH_RESULT" });
});

test.afterAll(async () => {
  await context?.close();
});

test("loads, synchronizes, persists, cleans up, and supports multiple routes", async () => {
  await expect(panel.getByText("Local sandbox")).toBeVisible();
  await panel.bringToFront();
  const search = panel.getByPlaceholder("Search bus route, e.g. 356");
  await search.fill("356");
  await panel.getByRole("option", { name: /Route 356/ }).click();

  const route356 = sandbox.locator('path[data-line-id="356"]');
  await expect(route356).toHaveCount(2);
  await expect(sandbox.locator('circle[data-line-id="356"]')).not.toHaveCount(
    0,
  );
  const pathBeforePan = await route356.first().getAttribute("d");

  await sandbox.getByRole("button", { name: "Pan map right" }).click();
  await expect
    .poll(() => route356.first().getAttribute("d"))
    .not.toBe(pathBeforePan);
  const pathBeforeZoom = await route356.first().getAttribute("d");
  await sandbox.getByRole("button", { name: "Zoom map in" }).click();
  await expect
    .poll(() => route356.first().getAttribute("d"))
    .not.toBe(pathBeforeZoom);

  await panel.bringToFront();
  await panel.getByLabel("Hide route 356").click();
  await expect(route356).toHaveCount(0);
  await panel.getByLabel("Show route 356").click();
  await expect(route356).toHaveCount(2);

  await panel.bringToFront();
  await search.fill("24");
  await panel.getByRole("option", { name: /^24 Route 24\b/ }).click();
  await expect(sandbox.locator('path[data-line-id="24"]')).toHaveCount(2);
  await panel.getByLabel("Remove route 24").click();
  await expect(sandbox.locator('path[data-line-id="24"]')).toHaveCount(0);

  await sandbox.getByRole("button", { name: "Replace map" }).click();
  await expect(sandbox.locator("[data-routenest-overlay-root]")).toHaveCount(1);
  await expect(route356).toHaveCount(2);

  await sandbox
    .getByRole("button", { name: "Simulate SPA navigation" })
    .click();
  await expect(sandbox.locator("[data-routenest-overlay-root]")).toHaveCount(1);
  await expect(route356).toHaveCount(2);

  await sandbox.reload();
  await expect(route356).toHaveCount(2);

  await panel.bringToFront();
  await panel.getByRole("button", { name: "Clear all" }).click();
  await expect(route356).toHaveCount(0);
  await expect(panel.getByText("No routes selected")).toBeVisible();
});

test("reattaches after delayed mounting and keeps the page interactive", async () => {
  await panel.bringToFront();
  const search = panel.getByPlaceholder("Search bus route, e.g. 356");
  await search.fill("356");
  await panel.getByRole("option", { name: /Route 356/ }).click();
  await sandbox.getByRole("button", { name: "Delayed mount" }).click();
  await expect(sandbox.getByText("Delayed map mounted")).toBeVisible();
  await expect(sandbox.locator('path[data-line-id="356"]')).toHaveCount(2);
  await sandbox.getByRole("button", { name: "Toggle narrow layout" }).click();
  await expect(
    sandbox.getByRole("button", { name: "Zoom map in" }),
  ).toBeEnabled();
});

test("keeps requests allowlisted and the unpacked build free of secret markers", async () => {
  const manifest = JSON.parse(
    await fs.readFile(path.join(extensionPath, "manifest.json"), "utf8"),
  ) as { host_permissions?: string[] };
  const allowedOrigins = new Set(
    (manifest.host_permissions ?? [])
      .filter((pattern) => pattern.startsWith("http"))
      .map((pattern) => new URL(pattern.replace(/\*$/, "")).origin),
  );
  for (const requestUrl of requestedHttpUrls) {
    expect(allowedOrigins.has(new URL(requestUrl).origin)).toBe(true);
  }

  const forbiddenMarkers = [
    "sb" + "_secret_",
    "service_role",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_DATABASE_URL",
    "TFL_PRIMARY_KEY",
    "TFL_SECONDARY_KEY",
  ];
  for (const file of await bundledFiles(extensionPath)) {
    if (!/\.(?:js|html|css|json|svg|txt)$/i.test(file)) continue;
    const contents = await fs.readFile(file, "utf8");
    for (const marker of forbiddenMarkers) {
      expect(contents.includes(marker)).toBe(false);
    }
  }
});
