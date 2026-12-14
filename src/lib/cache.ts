// Reuse a recent committee verdict for the same company instead of re-running the whole
// pipeline. Groq's free tier allows ~100 requests/day per model and a run costs 6+ calls, so
// popular companies (asked about over and over) would otherwise exhaust the quota for everyone.

import { prisma } from "./db";
import { POPULAR } from "./popular";
import { safeJsonParse } from "./committee";

export const CACHE_HOURS = 6;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/[,.]|\b(inc|corp|corporation|company|co|ltd|plc|holdings)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Ticker for an exact well-known name, alias or symbol ("Google" -> GOOGL); never a prefix guess. */
function exactPopularTicker(companyName: string): string | undefined {
  const q = norm(companyName);
  return POPULAR.find(
    (c) => c.symbol.toLowerCase() === q || [c.name, ...(c.aka ?? [])].some((n) => norm(n) === q)
  )?.symbol;
}

type CachedDecision = Awaited<ReturnType<typeof prisma.investmentDecision.findFirst>>;

export async function findRecentDecision(companyName: string, ticker?: string): Promise<NonNullable<CachedDecision> | null> {
  const keyTicker = ticker || exactPopularTicker(companyName);
  const since = new Date(Date.now() - CACHE_HOURS * 3600_000);

  try {
    const recent = await prisma.investmentDecision.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return (
      recent.find(
        (d) =>
          (keyTicker && d.ticker === keyTicker) ||
          norm(d.companyName) === norm(companyName)
      ) ?? null
    );
  } catch {
    return null; // DB unavailable: just run the pipeline
  }
}

/** Rebuild the stream events a live run would have produced, from a stored decision. */
export function replayEvents(d: NonNullable<CachedDecision>): [string, unknown][] {
  const factSheet = safeJsonParse(d.factSheet || "[]", []);
  const riskFlags = safeJsonParse(d.riskFlags || "[]", [] as string[]);
  const catalysts = safeJsonParse(d.catalysts || "[]", [] as string[]);
  const sources = safeJsonParse(d.sources || "[]", []);
  const verdict = {
    decision: d.decision,
    confidence: d.confidence,
    thesis: d.thesis,
    plainSummary: d.plainSummary,
    catalysts,
    sources,
  };
  const nodes: [string, unknown][] = [
    ["dataCollector", { ticker: d.ticker ?? undefined, newsResults: [], financialData: null, filingsData: [], needsMoreResearch: false }],
    ["factExtractor", { factSheet }],
    ["bullAgent", { bullCase: d.bullCase }],
    ["bearAgent", { bearCase: d.bearCase }],
    ["riskOfficer", { riskFlags, needsMoreResearch: false, researchLoopCount: 1 }],
    ["macroStrategist", { macroContext: "" }],
    ["cio", verdict],
  ];
  return [
    ...nodes.map(([node, output]) => ["node_update", { node, output }] as [string, unknown]),
    [
      "complete",
      {
        ...verdict,
        factSheet,
        riskFlags,
        bullCase: d.bullCase,
        bearCase: d.bearCase,
        ticker: d.ticker,
        id: d.id,
        cachedAt: d.createdAt,
      },
    ],
  ];
}
