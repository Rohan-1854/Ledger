import { buildLedgerGraph, type LedgerState } from "@/agents/graph";
import { prisma } from "@/lib/db";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { findRecentDecision, replayEvents } from "@/lib/cache";

// A full committee run (7 agents, several LLM calls) typically takes 20-60s.
export const maxDuration = 120;

const REQUIRED_ENV = ["GROQ_API_KEY", "TAVILY_API_KEY"] as const;

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/every Groq model|requests per day|\(RPD\)/i.test(msg)) {
    return "Today's free AI capacity has been used up. Please try again later (it resets within 24 hours). Companies analyzed in the last few hours still load instantly.";
  }
  if (/rate.?limit|429|quota/i.test(msg)) {
    return "Our research providers are busy right now (usage limit reached). Please try again in a minute.";
  }
  if (/401|invalid.*api.*key|unauthorized/i.test(msg)) {
    return "The server's API keys are missing or invalid. If you run this app, check .env.local.";
  }
  if (/timeout|ETIMEDOUT|ECONNRESET|fetch failed/i.test(msg)) {
    return "A research source took too long to respond. Please try again.";
  }
  return "Something went wrong while the committee was deliberating. Please try again.";
}

export async function POST(req: Request) {
  const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
  if (missing.length) {
    return Response.json(
      { error: `Server is not configured: missing ${missing.join(", ")}. See .env.example.` },
      { status: 500 }
    );
  }

  const body = await req.json().catch(() => null);
  const companyName = typeof body?.companyName === "string" ? body.companyName.trim() : "";
  const rawTicker = typeof body?.ticker === "string" ? body.ticker.trim().toUpperCase() : "";

  if (!companyName) {
    return Response.json({ error: "Please enter a company name." }, { status: 400 });
  }
  if (companyName.length > 80) {
    return Response.json({ error: "That company name is too long (max 80 characters)." }, { status: 400 });
  }
  if (rawTicker && !/^[A-Z0-9.\-]{1,12}$/.test(rawTicker)) {
    return Response.json({ error: "That ticker doesn't look right (e.g. AAPL, BRK.B)." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const sseHeaders = {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  };

  // Same company analyzed recently? Replay that verdict instantly: no AI calls, no quota used.
  if (body?.fresh !== true) {
    const cached = await findRecentDecision(companyName, rawTicker || undefined);
    if (cached) {
      const payload = replayEvents(cached)
        .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        .join("");
      return new Response(encoder.encode(payload), { headers: sseHeaders });
    }
  }

  const retryAfter = rateLimit(`research:${clientIp(req)}`, 6, 10 * 60 * 1000);
  if (retryAfter !== null) return tooManyRequests(retryAfter);

  const graph = buildLedgerGraph();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      function send(event: string, data: unknown) {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true; // client went away
        }
      }

      try {
        let finalState: Partial<LedgerState> = {};

        // .stream() yields one chunk per node execution: { nodeName: { ...partial state... } }
        for await (const chunk of await graph.stream(
          { companyName, ticker: rawTicker || undefined },
          { streamMode: "updates", signal: req.signal }
        )) {
          const nodeName = Object.keys(chunk)[0] as keyof typeof chunk;
          const nodeOutput = chunk[nodeName] as Record<string, unknown>;
          send("node_update", { node: nodeName, output: nodeOutput });
          finalState = { ...finalState, ...nodeOutput };
        }

        if (!finalState.decision) {
          send("error", { message: "The committee couldn't reach a decision. Please try again." });
          return;
        }

        const ticker = finalState.ticker || rawTicker || null;
        let savedId: string | null = null;
        try {
          const saved = await prisma.investmentDecision.create({
            data: {
              companyName,
              ticker,
              decision: finalState.decision,
              confidence: finalState.confidence ?? 0,
              thesis: finalState.thesis ?? "",
              plainSummary: finalState.plainSummary ?? "",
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

        send("complete", { ...finalState, ticker, id: savedId });
      } catch (err) {
        if (req.signal.aborted) return; // user cancelled
        console.error("Graph execution failed:", err);
        send("error", { message: friendlyError(err) });
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {}
        }
      }
    },
  });

  return new Response(stream, { headers: sseHeaders });
}
