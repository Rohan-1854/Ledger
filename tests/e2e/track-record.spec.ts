import { test, expect, HISTORY, FULL_CASE } from "./fixtures";

test.describe("track record and shared links (recorded data)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/history", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify(HISTORY) })
    );
    await page.route("**/api/history/case_test_123", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify(FULL_CASE) })
    );
  });

  test("shows stats, filters and search", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("3 cases reviewed to date")).toBeVisible();
    await expect(page.getByText("Cases reviewed", { exact: true })).toBeVisible();

    const rows = page.getByRole("button", { name: /\((AAPL|TSLA|NFLX)\)/ });
    await expect(rows).toHaveCount(3);

    await page.getByRole("button", { name: "PASS", exact: true }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Tesla");

    await page.getByRole("button", { name: "ALL", exact: true }).click();
    await page.getByPlaceholder("Search company…").fill("netf");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Netflix");

    await page.getByPlaceholder("Search company…").fill("zzz");
    await expect(page.getByText("No cases match that filter.")).toBeVisible();
  });

  test("clicking a past case opens its full case file", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Apple \(AAPL\)/ }).click();
    const dialog = page.getByRole("dialog", { name: "Case file: Apple" });
    await expect(dialog.getByText("The short version")).toBeVisible();
    await expect(dialog.getByText("Valuation is stretched")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("a shared /?case= link opens the case and closing it cleans the URL", async ({ page }) => {
    await page.goto("/?case=case_test_123");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("The short version")).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Apple (AAPL)" })).toBeVisible();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
  });

  test("a broken shared link shows a friendly message", async ({ page }) => {
    await page.route("**/api/history/missing", (route) =>
      route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "This case file doesn't exist (it may have been removed)." }) })
    );
    await page.goto("/?case=missing");
    await expect(page.getByText("This case file doesn't exist")).toBeVisible();
  });

  test("the page still works when the database is down", async ({ page }) => {
    await page.unroute("**/api/history");
    await page.route("**/api/history", (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ decisions: [], stats: { total: 0, counts: {}, avgConfidence: 0 }, unavailable: true }),
      })
    );
    await page.goto("/");
    await expect(page.getByLabel("Which company are you curious about?")).toBeEnabled();
    await expect(page.getByText("Cases reviewed")).toHaveCount(0);
  });
});
