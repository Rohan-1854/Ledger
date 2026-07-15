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
