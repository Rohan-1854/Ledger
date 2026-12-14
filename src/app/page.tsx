"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import ResearchFloor from "@/components/graph/ResearchFloor";
import {
  deriveNodeStatuses,
  PIPELINE_NODES,
  type NodeOutputs,
  type PipelineNode,
  type Verdict,
} from "@/components/graph/pipeline";
import CaseFile from "@/components/memo/CaseFile";
import Hero from "@/components/layout/Hero";
import Footer from "@/components/layout/Footer";
import CompanySearch from "@/components/layout/CompanySearch";
import TrackRecord from "@/components/track-record/TrackRecord";
import CaseDetailModal from "@/components/track-record/CaseDetailModal";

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

// What each agent is doing, in everyday words, for the progress line.
const STEP_LABEL: Record<PipelineNode, string> = {
  dataCollector: "Gathering the latest news, financials and filings…",
  factExtractor: "Pulling out verifiable facts…",
  bullAgent: "The optimist is building the case to invest…",
  bearAgent: "The skeptic is building the case against…",
  riskOfficer: "Checking that every claim is backed by a fact…",
  macroStrategist: "Adding big-picture industry context…",
  cio: "The chief investment officer is making the final call…",
};

function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "moments ago";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"} ago`;
}

export default function Home() {
  const [state, setState] = useState<GraphState>(initialGraphState);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [sharedCaseId, setSharedCaseId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  // Open a case shared via a link like /?case=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("case");
    if (id) setSharedCaseId(id);
  }, []);

  const closeSharedCase = useCallback(() => {
    setSharedCaseId(null);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setState((prev) => ({ ...prev, isRunning: false, error: prev.finalDecision ? null : "Stopped." }));
  }, []);

  const runResearch = useCallback(async (companyName: string, ticker: string, fresh = false) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setState({ ...initialGraphState, companyName, ticker, isRunning: true });
    setTimeout(() => {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      resultRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }, 50);

    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName, ticker: ticker || undefined, ...(fresh ? { fresh: true } : {}) }),
        signal: ctrl.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `The server responded with an error (${res.status}).`);
      }
      if (!res.body) throw new Error("No response stream");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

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
          let data: unknown;
          try {
            data = JSON.parse(dataLine.slice("data:".length).trim());
          } catch {
            continue;
          }

          if (eventType === "node_update") {
            const { node, output } = data as { node: PipelineNode; output: unknown };
            setState((prev) => ({
              ...prev,
              nodeOutputs: { ...prev.nodeOutputs, [node]: output } as NodeOutputs,
            }));
          } else if (eventType === "complete") {
            finished = true;
            setState((prev) => ({ ...prev, finalDecision: data as Verdict, isRunning: false }));
            setHistoryRefreshKey((k) => k + 1);
          } else if (eventType === "error") {
            finished = true;
            const { message } = data as { message: string };
            setState((prev) => ({ ...prev, error: message, isRunning: false }));
          }
        }
      }

      if (!finished) {
        throw new Error("The connection dropped before the committee finished. Please try again.");
      }
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setState((prev) => ({
        ...prev,
        error: err instanceof Error && err.message !== "Failed to fetch"
          ? err.message
          : "Couldn't reach the server. Check your internet connection and try again.",
        isRunning: false,
      }));
    }
  }, []);

  const hasStarted = state.isRunning || state.finalDecision || state.error;
  const nodeStatuses = useMemo(
    () => deriveNodeStatuses(state.nodeOutputs, state.isRunning),
    [state.nodeOutputs, state.isRunning]
  );

  const doneCount = PIPELINE_NODES.filter((n) => nodeStatuses[n] === "done").length;
  const activeNodes = PIPELINE_NODES.filter((n) => nodeStatuses[n] === "active");
  const progressText = activeNodes.length ? STEP_LABEL[activeNodes[activeNodes.length - 1]] : "Starting…";

  return (
    <main className="flex-1 flex flex-col items-center px-4 sm:px-6 py-10" style={{ background: "var(--ledger-bg)" }}>
      <div className="w-full max-w-5xl flex flex-col gap-8">
        <Hero />

        <CompanySearch isRunning={state.isRunning} onRun={runResearch} onCancel={cancel} />

        <div ref={resultRef} style={{ scrollMarginTop: 16 }} />

        {state.isRunning && (
          <div role="status" aria-live="polite" className="flex flex-col gap-2">
            <div className="flex justify-between items-center gap-3 flex-wrap font-mono-data" style={{ fontSize: 12, color: "var(--ledger-text-muted)" }}>
              <span>{progressText}</span>
              <span className="flex items-center gap-3">
                Step {Math.min(doneCount + 1, PIPELINE_NODES.length)} of {PIPELINE_NODES.length} &middot; usually under a minute
                {/* The page scrolls to the results when a run starts, taking the search bar's Stop
                    button off-screen, so offer one right here too. */}
                <button
                  type="button"
                  onClick={cancel}
                  aria-label="Stop analysis"
                  className="px-2.5 py-1 rounded-md"
                  style={{ border: "1px solid var(--ledger-pass)", color: "var(--ledger-pass)", background: "transparent", fontSize: 11 }}
                >
                  Stop
                </button>
              </span>
            </div>
            <div style={{ height: 3, borderRadius: 2, background: "var(--ledger-hairline)", overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${Math.max(4, (doneCount / PIPELINE_NODES.length) * 100)}%`,
                  background: "var(--ledger-invest)",
                  transition: "width 0.6s ease",
                }}
              />
            </div>
          </div>
        )}

        {hasStarted && <ResearchFloor nodeStatuses={nodeStatuses} nodeOutputs={state.nodeOutputs} />}

        {state.error && (
          <div
            role="alert"
            className="p-4 rounded-md text-sm flex items-center justify-between gap-3 flex-wrap"
            style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-pass)", color: "var(--ledger-pass)" }}
          >
            <span>{state.error}</span>
            {state.companyName && (
              <button
                onClick={() => runResearch(state.companyName, state.ticker)}
                className="font-mono-data text-xs px-3 py-1.5 rounded-md"
                style={{ border: "1px solid var(--ledger-pass)", color: "var(--ledger-pass)", background: "transparent" }}
              >
                Try again
              </button>
            )}
          </div>
        )}

        {state.finalDecision?.cachedAt && (
          <div
            className="flex items-center justify-between gap-3 flex-wrap rounded-md px-4 py-2.5 text-sm"
            style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text-muted)" }}
          >
            <span>
              Showing the committee&apos;s analysis from {timeAgo(state.finalDecision.cachedAt)}, so it loaded instantly.
            </span>
            <button
              onClick={() => runResearch(state.companyName, state.ticker, true)}
              className="font-mono-data text-xs px-3 py-1.5 rounded-md"
              style={{ border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text)", background: "var(--ledger-bg)" }}
            >
              Run a fresh analysis
            </button>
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

      {sharedCaseId && <CaseDetailModal id={sharedCaseId} onClose={closeSharedCase} />}
    </main>
  );
}
