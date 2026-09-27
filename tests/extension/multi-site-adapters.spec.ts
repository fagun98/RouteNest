import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import path from "node:path";

const extensionPath = path.resolve(
  __dirname,
  "../../apps/chrome-extension/dist/chrome-mv3",
);

const sites = [
  ["osmapp", "OsmAPP"],
  ["wheelmap", "Wheelmap"],
  ["openstreetbrowser", "OpenStreetBrowser"],
  ["openstreetmap", "OpenStreetMap"],
  ["openrailwaymap", "OpenRailwayMap"],
] as const;

let context: BrowserContext;
let panel: Page;

async function selectRoute356() {
  await panel.bringToFront();
  const search = panel.getByPlaceholder("Search bus route, e.g. 356");
  await search.fill("356");
  await panel.getByRole("option", { name: /Route 356/ }).click();
}

test.beforeAll(async ({}, testInfo) => {
  context = await chromium.launchPersistentContext(
    testInfo.outputPath("multi-site-extension-profile"),
    {
      channel: "chromium",
      headless: true,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    },
  );
  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker)
    serviceWorker = await context.waitForEvent("serviceworker");
  const extensionId = new URL(serviceWorker.url()).host;
  panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
});

test.afterAll(async () => {
  await context?.close();
});

for (const [siteId, displayName] of sites) {
  test(`${siteId} fixture renders route 356, synchronizes, reattaches, and cleans up`, async () => {
    const fixture = await context.newPage();
    await fixture.goto(`http://127.0.0.1:4173/adapters/${siteId}`);
    await fixture.bringToFront();
    await fixture.reload();
    await expect(
      panel.getByText(new RegExp(`${displayName} detected`)),
    ).toBeVisible({
      timeout: 15_000,
    });

    await selectRoute356();
    const root = fixture.locator("#routenest-map-overlay-root");
    await expect(root).toHaveCount(1);
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBeGreaterThan(0);
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-stop-count")) ?? 0),
      )
      .toBeGreaterThan(0);

    const overlayVersion = () =>
      root.evaluate(
        (element) =>
          (element as HTMLElement).dataset.viewport ??
          (element as HTMLElement).dataset.renderVersion,
      );
    const beforePan = await overlayVersion();
    await fixture.getByRole("button", { name: "Pan map right" }).click();
    await expect.poll(overlayVersion).not.toBe(beforePan);
    const beforeZoom = await overlayVersion();
    await fixture.getByRole("button", { name: "Zoom map in" }).click();
    await expect.poll(overlayVersion).not.toBe(beforeZoom);

    const widthBeforeResize = (await root.boundingBox())?.width;
    await fixture.getByRole("button", { name: "Resize sidebar" }).click();
    await expect
      .poll(async () => (await root.boundingBox())?.width)
      .not.toBe(widthBeforeResize);

    await fixture.getByRole("button", { name: "Replace map" }).click();
    await expect(root).toHaveCount(1);
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBeGreaterThan(0);

    await fixture
      .getByRole("button", { name: "Simulate SPA navigation" })
      .click();
    await expect(root).toHaveCount(1);
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBeGreaterThan(0);

    await panel.bringToFront();
    await panel.getByLabel("Hide route 356").click();
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBe(0);
    await panel.getByLabel("Show route 356").click();
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBeGreaterThan(0);
    await panel.getByLabel("Remove route 356").click();
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBe(0);

    await fixture.goto("about:blank");
    await expect(fixture.locator("#routenest-map-overlay-root")).toHaveCount(0);
    await fixture.close();
  });
}

for (const [engineId, displayName] of [
  ["google-maps", "google-maps"],
  ["openlayers", "openlayers"],
] as const) {
  test(`${engineId} engine fixture uses the host projection and follows movement`, async () => {
    const fixture = await context.newPage();
    await fixture.goto(`http://127.0.0.1:4173/engines/${engineId}`);
    await fixture.bringToFront();
    await fixture.reload();
    await expect(
      panel.getByText(new RegExp(`${displayName} detected`, "i")),
    ).toBeVisible({ timeout: 15_000 });

    await selectRoute356();
    const root = fixture.locator("#routenest-map-overlay-root");
    await expect(root).toHaveCount(1);
    await expect(root).toHaveAttribute("data-projection-valid", "true");
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBeGreaterThan(0);

    const before = await root.getAttribute("data-viewport");
    await fixture.getByRole("button", { name: "Pan map right" }).click();
    await expect
      .poll(() => root.getAttribute("data-viewport"))
      .not.toBe(before);

    await panel.bringToFront();
    await panel.getByLabel("Remove route 356").click();
    await fixture.close();
  });
}

test("route selection crosses tabs while adapter runtime state remains tab-local", async () => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto("http://127.0.0.1:4173/adapters/osmapp");
  await second.goto("http://127.0.0.1:4173/adapters/openstreetmap");
  await second.bringToFront();
  await second.reload();
  await selectRoute356();

  for (const page of [first, second]) {
    const root = page.locator("#routenest-map-overlay-root");
    await expect(root).toHaveCount(1);
    await expect
      .poll(async () =>
        Number((await root.getAttribute("data-route-count")) ?? 0),
      )
      .toBeGreaterThan(0);
  }
  await first.close();
  await expect(second.locator("#routenest-map-overlay-root")).toHaveCount(1);
  await panel.bringToFront();
  await panel.getByRole("button", { name: "Clear all" }).click();
  await second.close();
});
