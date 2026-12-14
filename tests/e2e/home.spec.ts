import { test, expect } from "./fixtures";

test.describe("home page", () => {
  test("loads with the search box and plain-language intro", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Ledger/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("No finance background needed")).toBeVisible();
    await expect(page.getByLabel("Which company are you curious about?")).toBeVisible();
    await expect(page.getByText(/No investment advice/)).toBeVisible();
  });

  test("Analyze is disabled until a company is typed", async ({ page }) => {
    await page.goto("/");
    const analyze = page.getByRole("button", { name: "Analyze" });
    await expect(analyze).toBeDisabled();
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await expect(analyze).toBeEnabled();
    await page.getByLabel("Which company are you curious about?").fill("   ");
    await expect(analyze).toBeDisabled();
  });

  test("autocomplete suggests Microsoft first and supports the keyboard", async ({ page }) => {
    await page.goto("/");
    const input = page.getByLabel("Which company are you curious about?");
    await input.pressSequentially("Micros", { delay: 30 });
    const options = page.getByRole("option");
    await expect(options.first()).toContainText("Microsoft");
    await expect(options.first()).toContainText("MSFT");

    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(input).toHaveValue("Microsoft Corporation");
    await expect(page.getByRole("listbox")).toBeHidden();
  });

  test("Escape closes the suggestions", async ({ page }) => {
    await page.goto("/");
    const input = page.getByLabel("Which company are you curious about?");
    await input.pressSequentially("Nvid", { delay: 30 });
    await expect(page.getByRole("listbox")).toBeVisible();
    await input.press("Escape");
    await expect(page.getByRole("listbox")).toBeHidden();
  });

  test("'I know the ticker' reveals an uppercase ticker field", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel("Ticker")).toHaveCount(0);
    await page.getByRole("button", { name: "I know the ticker" }).click();
    const ticker = page.getByLabel("Ticker");
    await ticker.fill("brk.b");
    await expect(ticker).toHaveValue("BRK.B");
  });

  test("dark mode toggles and survives a reload", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: /Switch to (dark|light) mode/ });
    const startsDark = await html.evaluate((el) => el.classList.contains("dark"));

    await toggle.click();
    await expect(html).toHaveClass(startsDark ? /^(?!.*\bdark\b)/ : /\bdark\b/);

    await page.reload();
    await expect(html).toHaveClass(startsDark ? /^(?!.*\bdark\b)/ : /\bdark\b/);
  });
});
