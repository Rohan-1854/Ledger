import { prisma } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const decision = await prisma.investmentDecision.findUnique({
    where: { id },
    include: { challenges: { orderBy: { createdAt: "asc" } } },
  });

  if (!decision) {
    return Response.json({ error: "Decision not found" }, { status: 404 });
  }

  return Response.json({
    id: decision.id,
    companyName: decision.companyName,
    ticker: decision.ticker,
    decision: decision.decision,
    confidence: decision.confidence,
    thesis: decision.thesis,
    bullCase: decision.bullCase,
    bearCase: decision.bearCase,
    riskFlags: JSON.parse(decision.riskFlags || "[]"),
    catalysts: JSON.parse(decision.catalysts || "[]"),
    sources: JSON.parse(decision.sources || "[]"),
    factSheet: JSON.parse(decision.factSheet || "[]"),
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
