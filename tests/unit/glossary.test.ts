import { describe, expect, it } from "vitest";
import { explainFact } from "@/components/memo/shared";
import { deriveNodeStatuses } from "@/components/graph/pipeline";

describe("explainFact", () => {
  it("explains the numeric facts the pipeline produces", () => {
    for (const statement of [
      "Market cap: $3.2T",
      "Stock price: $190 (52-week range: 150-200)",
      "Beta (volatility vs market): 1.2",
      "P/E ratio (TTM): 30.1x",
      "Net profit margin (TTM): 25.0%",
      "Debt-to-equity ratio (TTM): 1.50",
      "Current ratio (TTM): 1.10",
      "Revenue growth (YoY): 5.0%",
      "Net income growth (YoY): 9.0%",
      "Free cash flow growth (YoY): 3.0%",
    ]) {
      expect(explainFact(statement), statement).toBeTruthy();
    }
  });

  it("returns null for qualitative news facts", () => {
    expect(explainFact("The company announced a new factory in Texas.")).toBeNull();
  });
});

describe("deriveNodeStatuses", () => {
  it("marks the first node active when a run starts", () => {
    const s = deriveNodeStatuses({}, true);
    expect(s.dataCollector).toBe("active");
    expect(s.factExtractor).toBe("idle");
  });

  it("runs bull and bear in parallel after the fact extractor", () => {
    const s = deriveNodeStatuses(
      { dataCollector: {} as never, factExtractor: { factSheet: [] } },
      true
    );
    expect(s.bullAgent).toBe("active");
    expect(s.bearAgent).toBe("active");
    expect(s.riskOfficer).toBe("idle");
  });

  it("shows nothing active when not running", () => {
    const s = deriveNodeStatuses({}, false);
    expect(Object.values(s).every((v) => v === "idle")).toBe(true);
  });
});
