export type Fact = { id: string; statement: string; source: string };

export function formatFactSheet(facts: Fact[]): string {
  if (!facts.length) return "No facts available.";
  return facts.map((f) => `[${f.id}] ${f.statement} (source: ${f.source})`).join("\n");
}

// Split only on sentence-ending punctuation followed by whitespace + a capital letter,
// so decimal numbers like "4.0%" or "338.8x" don't get mistaken for sentence boundaries.
export function citationCoverage(text: string): number {
  if (!text) return 0;
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])/).filter((s) => s.trim().length > 10);
  if (sentences.length === 0) return 1;
  const citedSentences = sentences.filter((s) => /\[F\d+\]/.test(s));
  return citedSentences.length / sentences.length;
}

/** Fact IDs cited in `text` (e.g. "[F12]") that aren't in the Fact Sheet. */
export function unknownCitations(text: string, validIds: Set<string>): string[] {
  const cited = [...(text ?? "").matchAll(/\[(F\d+)\]/g)].map((m) => m[1]);
  return [...new Set(cited.filter((id) => !validIds.has(id)))];
}

export function computeConfidence(dataCompleteness: number, riskFlagCount: number): number {
  const base = 50 + dataCompleteness * 35;
  const penalty = Math.min(riskFlagCount * 4, 25);
  return clampConfidence(base - penalty);
}

export function clampConfidence(value: number): number {
  return Math.round(Math.max(30, Math.min(95, value)));
}

export function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const DECISIONS = ["INVEST", "PASS", "WATCH"] as const;
export type DecisionValue = (typeof DECISIONS)[number];

/** Coerce an LLM-produced decision into a valid enum value. */
export function asDecision(value: unknown, fallback: DecisionValue = "WATCH"): DecisionValue {
  const v = typeof value === "string" ? value.trim().toUpperCase() : "";
  return (DECISIONS as readonly string[]).includes(v) ? (v as DecisionValue) : fallback;
}

/** Fact-sheet note used when the financial data provider is down or out of quota. */
export const FINANCIALS_UNAVAILABLE_NOTE =
  "Financial figures are temporarily unavailable from our data provider, so this analysis relies on news only.";

/** Remove Markdown emphasis/heading markers that some models add despite instructions. */
export function stripMarkdown(text: string): string {
  return (text ?? "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/^#{1,6}\s+/gm, "");
}
