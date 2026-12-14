import { test, expect, mockResearch, fulfillSse, SUCCESSFUL_RUN } from "./fixtures";

// Runs in both the desktop and the mobile (Pixel 7) Chrome projects.
test.describe("responsive layout", () => {
  test("nothing overflows sideways, before and after a run", async ({ page }) => {
    await mockResearch(page, (route) => fulfillSse(route, SUCCESSFUL_RUN));
    await page.goto("/");

    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(1);

    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();
    await expect(page.getByText("The short version")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(1);
  });

  test("the search box and Analyze button are usable", async ({ page }) => {
    await page.goto("/");
    const input = page.getByLabel("Which company are you curious about?");
    const box = await input.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(36); // comfortable tap target
    await input.fill("Tesla");
    await expect(page.getByRole("button", { name: "Analyze" })).toBeInViewport();
  });
});
