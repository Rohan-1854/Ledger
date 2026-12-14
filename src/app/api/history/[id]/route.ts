import { prisma } from "@/lib/db";
import { safeJsonParse } from "@/lib/committee";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let decision;
  try {
    decision = await prisma.investmentDecision.findUnique({
      where: { id },
      include: { challenges: { orderBy: { createdAt: "asc" } } },
    });
  } catch (err) {
    console.error("History lookup failed:", err);
    return Response.json({ error: "Case files are temporarily unavailable." }, { status: 503 });
  }

  if (!decision) {
    return Response.json({ error: "This case file doesn't exist (it may have been removed)." }, { status: 404 });
  }

  return Response.json({
    id: decision.id,
    companyName: decision.companyName,
    ticker: decision.ticker,
    decision: decision.decision,
    confidence: decision.confidence,
    thesis: decision.thesis,
    plainSummary: decision.plainSummary,
    bullCase: decision.bullCase,
    bearCase: decision.bearCase,
    riskFlags: safeJsonParse(decision.riskFlags || "[]", []),
    catalysts: safeJsonParse(decision.catalysts || "[]", []),
    sources: safeJsonParse(decision.sources || "[]", []),
    factSheet: safeJsonParse(decision.factSheet || "[]", []),
    createdAt: decision.createdAt,
    challenges: decision.challenges.map((c) => ({
      id: c.id,
      objection: c.objection,
      revisedDecision: c.revisedDecision,
      revisedThesis: c.revisedThesis,
      revisedConfidence: c.revisedConfidence,
      createdAt: c.createdAt,
    })),
  });
}
