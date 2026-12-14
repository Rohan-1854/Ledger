import { prisma } from "@/lib/db";
import { askLLM } from "@/lib/clients";
import { formatFactSheet, safeJsonParse, clampConfidence, asDecision, stripMarkdown, type Fact } from "@/lib/committee";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const decisionId = body?.decisionId;
  const objection = body?.objection;

  if (!decisionId || typeof decisionId !== "string") {
    return Response.json({ error: "decisionId is required" }, { status: 400 });
  }
  if (!objection || typeof objection !== "string" || !objection.trim()) {
    return Response.json({ error: "objection is required" }, { status: 400 });
  }
  if (objection.length > 600) {
    return Response.json({ error: "objection is too long (max 600 characters)" }, { status: 400 });
  }

  const retryAfter = rateLimit(`challenge:${clientIp(req)}`, 10, 10 * 60 * 1000);
  if (retryAfter !== null) return tooManyRequests(retryAfter);

  const decision = await prisma.investmentDecision.findUnique({ where: { id: decisionId } });
  if (!decision) {
    return Response.json({ error: "Decision not found" }, { status: 404 });
  }

  const factSheet: Fact[] = safeJsonParse(decision.factSheet || "[]", [] as Fact[]);

  let raw: string;
  try {
  raw = await askLLM({
    system: `You are the Chief Investment Officer of an investment committee. You already issued a
verdict on this company. A user is now challenging that verdict with a specific objection.
Weigh the objection seriously against the original Fact Sheet, Bull case, and Bear case — but do
NOT invent new facts or numbers that aren't in the Fact Sheet below. If the objection has merit,
revise the decision and confidence accordingly; if it doesn't hold up, stand firm and explain why.
Respond ONLY in JSON with this exact shape:
{
  "standFirm": boolean,
  "decision": "INVEST" | "PASS" | "WATCH",
  "thesis": string (2-4 sentences addressing the objection directly, citing fact IDs like [F2] where relevant),
  "confidenceDelta": number (integer from -15 to 15; how much this objection should move the confidence score)
}`,
    user: `Company: ${decision.companyName}

Fact Sheet:
${formatFactSheet(factSheet)}

Original verdict: ${decision.decision} (${decision.confidence}% confidence)
Original thesis: ${decision.thesis}

Bull case:
${decision.bullCase}

Bear case:
${decision.bearCase}

User's objection:
${objection}`,
    jsonMode: true,
    temperature: 0.3,
  });
  } catch (err) {
    console.error("Challenge failed:", err);
    const limited = /rate.?limit|429|quota/i.test(err instanceof Error ? err.message : String(err));
    return Response.json(
      { error: limited ? "The AI is at its usage limit right now. Please try again later." : "The committee couldn't process that. Please try again." },
      { status: 503 }
    );
  }

  const parsed = safeJsonParse(raw, {
    standFirm: true,
    decision: decision.decision as "INVEST" | "PASS" | "WATCH",
    thesis: "The committee was unable to process this objection.",
    confidenceDelta: 0,
  });

  const delta = Math.max(-15, Math.min(15, Math.round(Number(parsed.confidenceDelta) || 0)));
  const revisedConfidence = clampConfidence(decision.confidence + delta);

  const challenge = await prisma.challenge.create({
    data: {
      decisionId: decision.id,
      objection,
      revisedDecision: asDecision(parsed.decision, asDecision(decision.decision)),
      revisedThesis: typeof parsed.thesis === "string" ? stripMarkdown(parsed.thesis) : "The committee was unable to process this objection.",
      revisedConfidence,
    },
  });

  return Response.json({
    id: challenge.id,
    objection: challenge.objection,
    revisedDecision: challenge.revisedDecision,
    revisedThesis: challenge.revisedThesis,
    revisedConfidence: challenge.revisedConfidence,
    createdAt: challenge.createdAt,
  });
}
