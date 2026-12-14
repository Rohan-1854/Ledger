import { prisma } from "@/lib/db";

export async function GET() {
  let decisions;
  try {
    decisions = await prisma.investmentDecision.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  } catch (err) {
    // Don't break the page if the database is unreachable or not set up yet:
    // the research itself still works, only the Track Record is hidden.
    console.error("History unavailable:", err);
    return Response.json({
      decisions: [],
      stats: { total: 0, counts: { INVEST: 0, PASS: 0, WATCH: 0 }, avgConfidence: 0 },
      unavailable: true,
    });
  }

  const total = decisions.length;
  const counts: Record<string, number> = { INVEST: 0, PASS: 0, WATCH: 0 };
  let confidenceSum = 0;

  for (const d of decisions) {
    counts[d.decision] = (counts[d.decision] ?? 0) + 1;
    confidenceSum += d.confidence;
  }

  const avgConfidence = total > 0 ? Math.round(confidenceSum / total) : 0;

  return Response.json({
    decisions: decisions.map((d) => ({
      id: d.id,
      companyName: d.companyName,
      ticker: d.ticker,
      decision: d.decision,
      confidence: d.confidence,
      thesis: d.thesis,
      plainSummary: d.plainSummary,
      createdAt: d.createdAt,
    })),
    stats: { total, counts, avgConfidence },
  });
}
