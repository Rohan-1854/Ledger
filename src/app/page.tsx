"use client";

import { useState, useCallback, useMemo } from "react";
import ResearchFloor from "@/components/graph/ResearchFloor";
import { deriveNodeStatuses, type NodeOutputs, type PipelineNode, type Verdict } from "@/components/graph/pipeline";
import CaseFile from "@/components/memo/CaseFile";
import Hero from "@/components/layout/Hero";
import Footer from "@/components/layout/Footer";
import TrackRecord from "@/components/track-record/TrackRecord";

export type GraphState = {
  companyName: string;
  ticker: string;
  nodeOutputs: NodeOutputs;
  finalDecision: Verdict | null;
  error: string | null;
  isRunning: boolean;
};

const initialGraphState: GraphState = {
  companyName: "",
  ticker: "",
  nodeOutputs: {},
  finalDecision: null,
  error: null,
  isRunning: false,
};

export default function Home() {
  const [companyInput, setCompanyInput] = useState("");
  const [tickerInput, setTickerInput] = useState("");
  const [state, setState] = useState<GraphState>(initialGraphState);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const runResearch = useCallback(async () => {
    if (!companyInput.trim()) return;

    setState({
      ...initialGraphState,
      companyName: companyInput,
      ticker: tickerInput,
      isRunning: true,
    });

    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: companyInput,
          ticker: tickerInput || undefined,
        }),
      });

      if (!res.body) throw new Error("No response stream");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          if (!rawEvent.trim()) continue;

          const lines = rawEvent.split("\n");
          const eventLine = lines.find((l) => l.startsWith("event:"));
          const dataLine = lines.find((l) => l.startsWith("data:"));
          if (!eventLine || !dataLine) continue;

          const eventType = eventLine.replace("event:", "").trim();
          const data: unknown = JSON.parse(dataLine.replace("data:", "").trim());

          if (eventType === "node_update") {
            const { node, output } = data as { node: PipelineNode; output: unknown };
            setState((prev) => ({
              ...prev,
              nodeOutputs: { ...prev.nodeOutputs, [node]: output } as NodeOutputs,
            }));
          } else if (eventType === "complete") {
            setState((prev) => ({
              ...prev,
              finalDecision: data as Verdict,
              isRunning: false,
            }));
            setHistoryRefreshKey((k) => k + 1);
          } else if (eventType === "error") {
            const { message } = data as { message: string };
            setState((prev) => ({
              ...prev,
              error: message,
              isRunning: false,
            }));
          }
        }
      }
    } catch (err) {
      setState((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : "Something went wrong",
        isRunning: false,
      }));
    }
  }, [companyInput, tickerInput]);

  const hasStarted = state.isRunning || state.finalDecision || state.error;
  const nodeStatuses = useMemo(
    () => deriveNodeStatuses(state.nodeOutputs, state.isRunning),
    [state.nodeOutputs, state.isRunning]
  );

  return (
    <main className="flex-1 flex flex-col items-center px-6 py-10" style={{ background: "var(--ledger-bg)" }}>
      <div className="w-full max-w-5xl flex flex-col gap-8">
        <Hero />

        <div className="flex gap-3 items-end flex-wrap">
          <div className="flex flex-col gap-1 flex-1 min-w-[220px]">
            <label className="font-mono-data text-xs uppercase tracking-wide" style={{ color: "var(--ledger-text-muted)" }}>
              Company name
            </label>
            <input
              value={companyInput}
              onChange={(e) => setCompanyInput(e.target.value)}
              placeholder="e.g. Tesla"
              className="px-3 py-2 rounded-md outline-none font-mono-data text-sm"
              style={{
                background: "var(--ledger-panel)",
                border: "1px solid var(--ledger-hairline)",
                color: "var(--ledger-text)",
              }}
              disabled={state.isRunning}
            />
          </div>
          <div className="flex flex-col gap-1 w-40">
            <label className="font-mono-data text-xs uppercase tracking-wide" style={{ color: "var(--ledger-text-muted)" }}>
              Ticker (optional)
            </label>
            <input
              value={tickerInput}
              onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
              placeholder="TSLA"
              className="px-3 py-2 rounded-md outline-none font-mono-data text-sm"
              style={{
                background: "var(--ledger-panel)",
                border: "1px solid var(--ledger-hairline)",
                color: "var(--ledger-text)",
              }}
              disabled={state.isRunning}
            />
          </div>
          <button
            onClick={runResearch}
            disabled={state.isRunning || !companyInput.trim()}
            className="px-5 py-2 rounded-md font-mono-data text-sm font-medium disabled:opacity-40"
            style={{ background: "var(--ledger-invest)", color: "#FBF8F0" }}
          >
            {state.isRunning ? "Deliberating…" : "Run research"}
          </button>
        </div>

        {hasStarted && (
          <ResearchFloor
            nodeStatuses={nodeStatuses}
            nodeOutputs={state.nodeOutputs}
          />
        )}

        {state.error && (
          <div
            className="p-4 rounded-md font-mono-data text-sm"
            style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-pass)", color: "var(--ledger-pass)" }}
          >
            Error: {state.error}
          </div>
        )}

        {hasStarted && (
          <CaseFile
            companyName={state.companyName}
            ticker={state.ticker || undefined}
            nodeOutputs={state.nodeOutputs}
            finalDecision={state.finalDecision}
          />
        )}

        <TrackRecord refreshKey={historyRefreshKey} />

        <Footer />
      </div>
    </main>
  );
}
