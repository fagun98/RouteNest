import { expect, test } from "@playwright/test";

test("select, hide, re-enable, direct, persist, and clear routes", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("London Bus Route Overlay")).toBeVisible();
  const search = page.getByPlaceholder("Search bus route, e.g. 356");
  await search.fill("356");
  await page.getByRole("listbox").getByRole("option").click();
  await expect(page.getByTestId("route-card-356")).toBeVisible();
  expect(new URL(page.url()).search).toBe("?routes=356&directions=356:all");
  await expect(
    page.locator('[aria-label="London bus route map"]'),
  ).toHaveAttribute("data-line-count", "2");

  await page.getByLabel("Hide route 356").click();
  await expect(
    page.locator('[aria-label="London bus route map"]'),
  ).toHaveAttribute("data-line-count", "0");
  await page.reload();
  await expect(page.getByLabel("Show route 356")).toBeVisible();
  await expect(
    page.locator('[aria-label="London bus route map"]'),
  ).toHaveAttribute("data-line-count", "0");
  await page.getByLabel("Show route 356").click();
  await expect(
    page.locator('[aria-label="London bus route map"]'),
  ).toHaveAttribute("data-line-count", "2");

  await page.getByLabel("Direction for route 356").selectOption("inbound");
  await expect(
    page.locator('[aria-label="London bus route map"]'),
  ).toHaveAttribute("data-line-count", "1");
  await page.reload();
  await expect(page.getByTestId("route-card-356")).toBeVisible();
  await expect(page.getByLabel("Direction for route 356")).toHaveValue(
    "inbound",
  );

  await search.fill("24");
  await page.getByRole("option", { name: /^24 Route 24\b/ }).click();
  await expect(page.getByTestId("route-card-24")).toBeVisible();
  await page.getByLabel("Remove route 356").click();
  await expect(page.getByTestId("route-card-24")).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(page.getByText("No routes selected")).toBeVisible();
});

test("shared URL restores selection", async ({ page }) => {
  await page.goto("/?routes=356,24&directions=356:all,24:outbound");
  await expect(page.getByTestId("route-card-356")).toBeVisible();
  await expect(page.getByTestId("route-card-24")).toBeVisible();
  await expect(page.getByLabel("Direction for route 24")).toHaveValue(
    "outbound",
  );
});

test("mobile panel is collapsible", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "mobile-only assertion");
  await page.goto("/");
  const toggle = page.getByRole("button", { name: /Bus routes/ });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});
