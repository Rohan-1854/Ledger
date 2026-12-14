import { test, expect } from "./fixtures";

// The one test that runs the REAL committee end to end (Groq + Tavily + FMP + database).
// It uses API quota, so it only runs with RUN_LLM=1.
test.describe("live committee run", () => {
  test.skip(process.env.RUN_LLM !== "1", "set RUN_LLM=1 to run against the real AI pipeline");
  test.setTimeout(180_000);

  test("a normal user types a company name and gets a saved, shareable verdict", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Netflix");
    await page.getByRole("button", { name: "Analyze" }).click();

    await expect(page.getByRole("status")).toBeVisible();
    await expect(page.getByText("The short version")).toBeVisible({ timeout: 150_000 });

    await expect(page.getByRole("heading", { name: "Netflix (NFLX)" })).toBeVisible();
    await expect(page.getByText(/\d+% confidence:/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Share link" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Analyze/ })).toBeEnabled();

    // The run was saved: it shows up in the track record.
    await expect(page.getByRole("button", { name: /Netflix \(NFLX\)/ }).first()).toBeVisible({ timeout: 15_000 });
  });
});
