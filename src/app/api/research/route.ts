import { buildLedgerGraph, type LedgerState } from "@/agents/graph";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL!,
});
const prisma = new PrismaClient({ adapter });


export async function POST(req: Request) {
  const { companyName, ticker } = await req.json();

  if (!companyName || typeof companyName !== "string") {
    return new Response(JSON.stringify({ error: "companyName is required" }), {
      status: 400,
    });
  }

  const graph = buildLedgerGraph();

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      function send(event: string, data: unknown) {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      }

      try {
        const initialState = {
          companyName,
          ticker: ticker || undefined,
        };

        let finalState: Partial<LedgerState> = {};

        // .stream() yields one chunk per node execution
        for await (const chunk of await graph.stream(initialState, {
          streamMode: "updates",
        })) {
          // chunk looks like { nodeName: { ...partial state updates... } }
          const nodeName = Object.keys(chunk)[0] as keyof typeof chunk;
	  const nodeOutput = chunk[nodeName] as Record<string, unknown>;

          send("node_update", { node: nodeName, output: nodeOutput });

          finalState = { ...finalState, ...nodeOutput };
        }

        // Persist the final decision to the DB
        if (finalState?.decision) {
  let savedId: string | null = null;
  try {
    const saved = await prisma.investmentDecision.create({
      data: {
        companyName,
        ticker: ticker || null,
        decision: finalState.decision,
        confidence: finalState.confidence ?? 0,
        thesis: finalState.thesis ?? "",
        bullCase: finalState.bullCase ?? "",
        bearCase: finalState.bearCase ?? "",
        riskFlags: JSON.stringify(finalState.riskFlags ?? []),
        catalysts: JSON.stringify(finalState.catalysts ?? []),
        sources: JSON.stringify(finalState.sources ?? []),
        factSheet: JSON.stringify(finalState.factSheet ?? []),
      },
    });
    savedId = saved.id;
  } catch (dbErr) {
    console.error("Failed to persist decision (non-fatal):", dbErr);
  }

  send("complete", { ...finalState, id: savedId });
} else {
  send("error", { message: "Graph did not produce a final decision." });
}
      } catch (err) {
        console.error("Graph execution failed:", err);
        send("error", { message: err instanceof Error ? err.message : "Unknown error" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}