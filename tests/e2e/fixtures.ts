import { test as base, expect, type Page, type Route } from "@playwright/test";

// ---------- Recorded committee run, replayed instead of calling the real AI ----------

export const FACT_SHEET = [
  { id: "F1", statement: "Market cap: $3.20T", source: "FMP financial data" },
  { id: "F2", statement: "P/E ratio (TTM): 30.1x", source: "FMP financial data" },
  { id: "F3", statement: "Revenue growth (YoY): 6.0%", source: "FMP financial data" },
  { id: "F4", statement: "The company opened a new chip plant in Arizona.", source: "Example News" },
];

export const VERDICT = {
  id: "case_test_123",
  ticker: "AAPL",
  decision: "INVEST",
  confidence: 77,
  thesis: "Strong profits [F1] and steady growth [F3] outweigh a rich valuation [F2].",
  plainSummary:
    "Apple makes iPhones and Macs and earns a lot of money. Sales keep growing slowly, but the stock is already pricey.",
  catalysts: ["Next quarterly earnings report", "New product launch event"],
  sources: [{ title: "Example News", url: "https://example.com/news" }],
};

const NODE_OUTPUTS: [string, Record<string, unknown>][] = [
  ["dataCollector", { ticker: "AAPL", newsResults: [], financialData: null, filingsData: [], needsMoreResearch: false }],
  ["factExtractor", { factSheet: FACT_SHEET }],
  ["bullAgent", { bullCase: "Huge scale [F1] and growth [F3] make this compelling." }],
  ["bearAgent", { bearCase: "A P/E of 30x [F2] leaves little room for error." }],
  ["riskOfficer", { riskFlags: ["Valuation is stretched"], needsMoreResearch: false, researchLoopCount: 1 }],
  ["macroStrategist", { macroContext: "Consumer tech demand is stable." }],
  ["cio", { ...VERDICT, id: undefined }],
];

export function sse(events: [string, unknown][]): string {
  return events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("");
}

export const SUCCESSFUL_RUN = sse([
  ...NODE_OUTPUTS.map(([node, output]) => ["node_update", { node, output }] as [string, unknown]),
  ["complete", { ...Object.assign({}, ...NODE_OUTPUTS.map(([, o]) => o)), ...VERDICT }],
]);

export const FULL_CASE = {
  ...VERDICT,
  companyName: "Apple",
  bullCase: "Huge scale [F1] and growth [F3] make this compelling.",
  bearCase: "A P/E of 30x [F2] leaves little room for error.",
  riskFlags: ["Valuation is stretched"],
  factSheet: FACT_SHEET,
  createdAt: "2026-12-01T10:00:00.000Z",
  challenges: [],
};

export const HISTORY = {
  decisions: [
    { id: "case_test_123", companyName: "Apple", ticker: "AAPL", decision: "INVEST", confidence: 77, thesis: "Strong profits.", createdAt: "2026-12-01T10:00:00.000Z" },
    { id: "case_test_456", companyName: "Tesla", ticker: "TSLA", decision: "PASS", confidence: 58, thesis: "Too expensive.", createdAt: "2026-11-30T10:00:00.000Z" },
    { id: "case_test_789", companyName: "Netflix", ticker: "NFLX", decision: "WATCH", confidence: 66, thesis: "Mixed signals.", createdAt: "2026-11-29T10:00:00.000Z" },
  ],
  stats: { total: 3, counts: { INVEST: 1, PASS: 1, WATCH: 1 }, avgConfidence: 67 },
};

export async function mockResearch(page: Page, handler: (route: Route) => Promise<void> | void) {
  await page.route("**/api/research", handler);
}

export const fulfillSse = (route: Route, body: string) =>
  route.fulfill({ status: 200, headers: { "Content-Type": "text/event-stream" }, body });

// ---------- Fixture: fail any test that logs a console error or throws on the page ----------

export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
      page.on("console", (msg) => {
        if (msg.type() !== "error") return;
        const text = msg.text();
        // Expected: responses we deliberately mock as HTTP errors.
        if (/Failed to load resource: the server responded with a status of (4\d\d|5\d\d)/.test(text)) return;
        errors.push(text);
      });
      await use(errors);
      expect(errors, "unexpected console errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The app's own error banner (Next.js also renders an empty role="alert" route announcer). */
export const appAlert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');
