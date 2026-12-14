import { describe, expect, it } from "vitest";
import {
  asDecision,
  citationCoverage,
  clampConfidence,
  computeConfidence,
  formatFactSheet,
  safeJsonParse,
  unknownCitations,
} from "@/lib/committee";

describe("citationCoverage", () => {
  it("returns 0 for empty text", () => {
    expect(citationCoverage("")).toBe(0);
  });

  it("counts the share of sentences that cite a fact", () => {
    const text = "Revenue grew 16% [F3]. Margins are strong [F6]. The brand is beloved by everyone.";
    expect(citationCoverage(text)).toBeCloseTo(2 / 3);
  });

  it("does not split sentences on decimal numbers", () => {
    // "338.8x" and "4.0%" must not be treated as sentence boundaries.
    const text = "The P/E of 338.8x is extreme [F5]. Growth of 4.0% is slow [F9].";
    expect(citationCoverage(text)).toBe(1);
  });
});

describe("unknownCitations", () => {
  const valid = new Set(["F1", "F2", "F9"]);

  it("finds cited IDs missing from the fact sheet", () => {
    expect(unknownCitations("A [F1] b [F9] c [F42] d [F42]", valid)).toEqual(["F42"]);
  });

  it("returns nothing when every citation resolves", () => {
    expect(unknownCitations("Fine [F1][F2].", valid)).toEqual([]);
  });

  it("handles empty text", () => {
    expect(unknownCitations("", valid)).toEqual([]);
  });
});

describe("confidence", () => {
  it("rewards complete data and penalises risk flags", () => {
    expect(computeConfidence(1, 0)).toBe(85);
    expect(computeConfidence(1, 4)).toBe(69);
    expect(computeConfidence(0, 0)).toBe(50);
  });

  it("caps the risk-flag penalty at 25 points", () => {
    expect(computeConfidence(1, 100)).toBe(60);
  });

  it("clamps to the 30-95 range and rounds", () => {
    expect(clampConfidence(5)).toBe(30);
    expect(clampConfidence(120)).toBe(95);
    expect(clampConfidence(61.6)).toBe(62);
  });
});

describe("asDecision", () => {
  it("normalises valid decisions", () => {
    expect(asDecision("INVEST")).toBe("INVEST");
    expect(asDecision(" pass ")).toBe("PASS");
  });

  it("falls back for invalid LLM output", () => {
    expect(asDecision("BUY")).toBe("WATCH");
    expect(asDecision(undefined)).toBe("WATCH");
    expect(asDecision(42, "PASS")).toBe("PASS");
  });
});

describe("safeJsonParse", () => {
  it("parses valid JSON", () => {
    expect(safeJsonParse('{"a":1}', {})).toEqual({ a: 1 });
  });

  it("returns the fallback for invalid JSON", () => {
    expect(safeJsonParse("not json", { ok: false })).toEqual({ ok: false });
  });
});

describe("formatFactSheet", () => {
  it("formats facts with IDs and sources", () => {
    expect(formatFactSheet([{ id: "F1", statement: "Market cap: $1T", source: "FMP" }])).toBe(
      "[F1] Market cap: $1T (source: FMP)"
    );
  });

  it("handles an empty sheet", () => {
    expect(formatFactSheet([])).toBe("No facts available.");
  });
});

describe("stripMarkdown", () => {
  it("removes bold markers and headings but keeps citations", async () => {
    const { stripMarkdown } = await import("@/lib/committee");
    expect(stripMarkdown("Microsoft is a **bull-case play** [F7].")).toBe("Microsoft is a bull-case play [F7].");
    expect(stripMarkdown("## Summary\nText")).toBe("Summary\nText");
  });
});
