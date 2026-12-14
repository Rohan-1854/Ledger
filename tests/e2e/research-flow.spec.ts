import { test, expect, mockResearch, fulfillSse, SUCCESSFUL_RUN, sse, VERDICT, appAlert } from "./fixtures";

test.describe("research flow (recorded AI responses)", () => {
  test("runs a full committee and shows a plain-English verdict", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    let requestBody: Record<string, unknown> | null = null;
    await mockResearch(page, (route) => {
      requestBody = route.request().postDataJSON();
      return fulfillSse(route, SUCCESSFUL_RUN);
    });

    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();

    // The request carries the typed name; the ticker is left for the server to resolve.
    await expect.poll(() => requestBody).toEqual({ companyName: "Apple" });

    // Plain-language summary first
    const summary = page.getByText("The short version").locator("..");
    await expect(summary).toContainText("good opportunity right now");
    await expect(summary).toContainText(VERDICT.plainSummary);
    await expect(summary).toContainText("77% confidence");

    // Header shows the ticker the server looked up
    await expect(page.getByRole("heading", { name: "Apple (AAPL)" })).toBeVisible();

    // Bull / bear cases with clickable fact citations
    await expect(page.getByText("Bull case: reasons to invest")).toBeVisible();
    await expect(page.getByText("Bear case: reasons to be cautious")).toBeVisible();
    await expect(page.getByText("Valuation is stretched")).toBeVisible();
    // Tapping a citation reveals the fact and its source (works on touch and keyboard, not just hover)
    const citation = page.getByRole("button", { name: "Fact F1: show source" }).first();
    await citation.click();
    await expect(page.getByRole("note").filter({ hasText: "Market cap: $3.20T (source: FMP financial data)" })).toBeVisible();
    await page.getByRole("button", { name: "Fact F1: hide source" }).first().click();
    await expect(page.getByRole("note")).toHaveCount(0);

    // Fact sheet explains jargon
    await page.getByText(/Fact sheet \(4 verified facts\)/).click();
    await expect(page.getByText(/What this means: Price ÷ yearly profit/)).toBeVisible();

    // Catalysts, sources, PDF and share
    await expect(page.getByText("Next quarterly earnings report")).toBeVisible();
    await expect(page.getByRole("link", { name: "Example News" })).toHaveAttribute("href", "https://example.com/news");
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();

    await page.getByRole("button", { name: "Share link" }).click();
    await expect(page.getByRole("button", { name: /Link copied/ })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toMatch(/\/\?case=case_test_123$/);
  });

  test("example chips start a run immediately", async ({ page }) => {
    let body: Record<string, unknown> | null = null;
    await mockResearch(page, (route) => {
      body = route.request().postDataJSON();
      return fulfillSse(route, SUCCESSFUL_RUN);
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Nvidia", exact: true }).click();
    await expect.poll(() => body).toEqual({ companyName: "Nvidia", ticker: "NVDA" });
    await expect(page.getByText("The short version")).toBeVisible();
  });

  test("Enter in the search box submits", async ({ page }) => {
    let called = false;
    await mockResearch(page, (route) => {
      called = true;
      return fulfillSse(route, SUCCESSFUL_RUN);
    });
    await page.goto("/");
    const input = page.getByLabel("Which company are you curious about?");
    await input.fill("Some Private Startup");
    await input.press("Enter");
    await expect.poll(() => called).toBe(true);
  });

  test("shows progress, and Stop cancels a running analysis", async ({ page }) => {
    let release!: () => void;
    const hold = new Promise<void>((r) => (release = r));
    await mockResearch(page, async (route) => {
      await hold; // keep the request open like a long-running committee
      await fulfillSse(route, SUCCESSFUL_RUN).catch(() => {});
    });

    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();

    const status = page.getByRole("status");
    await expect(status).toContainText("Step 1 of 7");
    await expect(status).toContainText("Gathering the latest news");
    await expect(page.getByLabel("Which company are you curious about?")).toBeDisabled();

    // The page has scrolled to the results; the progress bar has its own Stop button.
    await page.getByRole("button", { name: "Stop analysis" }).click();
    await expect(appAlert(page)).toContainText("Stopped.");
    await expect(page.getByRole("button", { name: "Analyze" })).toBeEnabled();
    release();
  });

  test("a rate-limit error is explained and 'Try again' retries", async ({ page }) => {
    let calls = 0;
    await mockResearch(page, (route) => {
      calls++;
      if (calls === 1) {
        return route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({ error: "You're going a bit fast — please try again in about 5 minutes." }),
        });
      }
      return fulfillSse(route, SUCCESSFUL_RUN);
    });

    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();

    const alert = appAlert(page);
    await expect(alert).toContainText("going a bit fast");
    await alert.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("The short version")).toBeVisible();
    expect(calls).toBe(2);
  });

  test("a server-side pipeline error is shown to the user", async ({ page }) => {
    await mockResearch(page, (route) =>
      fulfillSse(route, sse([
        ["node_update", { node: "dataCollector", output: { newsResults: [], financialData: null, filingsData: [] } }],
        ["error", { message: "Our research providers are busy right now (usage limit reached). Please try again in a minute." }],
      ]))
    );
    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();
    await expect(appAlert(page)).toContainText("research providers are busy");
  });

  test("a connection that drops mid-run is reported, not left spinning", async ({ page }) => {
    await mockResearch(page, (route) =>
      fulfillSse(route, sse([["node_update", { node: "dataCollector", output: { newsResults: [] } }]]))
    );
    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();
    await expect(appAlert(page)).toContainText("connection dropped");
    await expect(page.getByRole("button", { name: "Analyze" })).toBeEnabled();
  });

  test("the verdict can be challenged", async ({ page }) => {
    await mockResearch(page, (route) => fulfillSse(route, SUCCESSFUL_RUN));
    let challengeBody: Record<string, unknown> | null = null;
    await page.route("**/api/challenge", (route) => {
      challengeBody = route.request().postDataJSON();
      return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          id: "ch_1",
          objection: "Too expensive?",
          revisedDecision: "WATCH",
          revisedThesis: "Fair point: the valuation [F2] warrants caution.",
          revisedConfidence: 70,
          createdAt: new Date().toISOString(),
        }),
      });
    });

    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();

    const objection = page.getByPlaceholder("Push back on the committee's reasoning…");
    await objection.fill("Too expensive?");
    await page.getByRole("button", { name: "Submit" }).click();

    await expect.poll(() => challengeBody).toEqual({ decisionId: "case_test_123", objection: "Too expensive?" });
    await expect(page.getByText("Fair point: the valuation")).toBeVisible();
    await expect(objection).toHaveValue("");
  });
});

test.describe("recent-results cache", () => {
  test("a cached verdict says so, and 'Run a fresh analysis' bypasses the cache", async ({ page }) => {
    const bodies: Record<string, unknown>[] = [];
    const cachedAt = new Date(Date.now() - 42 * 60_000).toISOString();
    await mockResearch(page, (route) => {
      const body = route.request().postDataJSON();
      bodies.push(body);
      const run = body.fresh
        ? SUCCESSFUL_RUN
        : SUCCESSFUL_RUN.replace(/"id":"case_test_123"/g, `"id":"case_test_123","cachedAt":"${cachedAt}"`);
      return fulfillSse(route, run);
    });

    await page.goto("/");
    await page.getByLabel("Which company are you curious about?").fill("Apple");
    await page.getByRole("button", { name: "Analyze" }).click();

    await expect(page.getByText("from 42 minutes ago")).toBeVisible();
    await page.getByRole("button", { name: "Run a fresh analysis" }).click();

    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies[1]).toEqual({ companyName: "Apple", fresh: true });
    await expect(page.getByText("The short version")).toBeVisible();
    await expect(page.getByText(/minutes ago, so it loaded instantly/)).toHaveCount(0);
  });
});
