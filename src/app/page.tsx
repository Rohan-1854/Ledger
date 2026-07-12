"use client";

import { useState, useCallback } from "react";
import ResearchFloor from "@/components/graph/ResearchFloor";
import CaseFile from "@/components/memo/CaseFile";
import Hero from "@/components/layout/Hero";
import Footer from "@/components/layout/Footer";
import TrackRecord from "@/components/track-record/TrackRecord";

export type NodeStatus = "idle" | "active" | "done";

export type GraphState = {
  companyName: string;
  ticker: string;
  nodeStatuses: Record<string, NodeStatus>;
  nodeOutputs: Record<string, any>;
  finalDecision: any | null;
  error: string | null;
  isRunning: boolean;
};

const initialGraphState: GraphState = {
  companyName: "",
  ticker: "",
  nodeStatuses: {},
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
          const data = JSON.parse(dataLine.replace("data:", "").trim());

          if (eventType === "node_update") {
            setState((prev) => ({
              ...prev,
              nodeStatuses: { ...prev.nodeStatuses, [data.node]: "done" },
              nodeOutputs: { ...prev.nodeOutputs, [data.node]: data.output },
            }));
          } else if (eventType === "complete") {
            setState((prev) => ({
              ...prev,
              finalDecision: data,
              isRunning: false,
            }));
            setHistoryRefreshKey((k) => k + 1);
          } else if (eventType === "error") {
            setState((prev) => ({
              ...prev,
              error: data.message,
              isRunning: false,
            }));
          }
        }
      }
    } catch (err: any) {
      setState((prev) => ({
        ...prev,
        error: err?.message ?? "Something went wrong",
        isRunning: false,
      }));
    }
  }, [companyInput, tickerInput]);

  const hasStarted = state.isRunning || state.finalDecision || state.error;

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
            nodeStatuses={state.nodeStatuses}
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
