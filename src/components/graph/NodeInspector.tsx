"use client";

import type {
  PipelineNode,
  NodeOutputMap,
  DataCollectorOutput,
  FactExtractorOutput,
  BullOutput,
  BearOutput,
  RiskOfficerOutput,
  MacroOutput,
  CioOutput,
} from "./pipeline";

type Props = {
  nodeKey: PipelineNode;
  label: string;
  output: NodeOutputMap[PipelineNode];
  onClose: () => void;
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <p
        className="font-mono-data"
        style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ledger-text-muted)", marginBottom: 4 }}
      >
        {label}
      </p>
      <div style={{ fontSize: 12, lineHeight: 1.6, color: "var(--ledger-text)" }}>{children}</div>
    </div>
  );
}

function renderBody(nodeKey: PipelineNode, output: NodeOutputMap[PipelineNode]) {
  switch (nodeKey) {
    case "dataCollector": {
      const o = output as DataCollectorOutput;
      return (
        <>
          <Field label="News gathered">{o.newsResults?.length ?? 0} articles</Field>
          {o.newsResults?.length > 0 && (
            <Field label="Top headlines">
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {o.newsResults.slice(0, 5).map((n, i) => (
                  <li key={i} style={{ marginBottom: 4 }}>{n.title}</li>
                ))}
              </ul>
            </Field>
          )}
          <Field label="Financial data">{o.financialData?.profile ? "Found" : "Not available"}</Field>
          <Field label="SEC filings">{o.filingsData?.length ?? 0} matched</Field>
        </>
      );
    }
    case "factExtractor": {
      const o = output as FactExtractorOutput;
      return (
        <Field label={`Fact sheet (${o.factSheet?.length ?? 0})`}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(o.factSheet ?? []).map((f) => (
              <div key={f.id} style={{ display: "flex", gap: 6 }}>
                <span className="font-mono-data" style={{ flexShrink: 0 }}>[{f.id}]</span>
                <span style={{ color: "var(--ledger-text-muted)" }}>{f.statement}</span>
              </div>
            ))}
          </div>
        </Field>
      );
    }
    case "bullAgent":
      return <Field label="Bull case">{(output as BullOutput).bullCase}</Field>;
    case "bearAgent":
      return <Field label="Bear case">{(output as BearOutput).bearCase}</Field>;
    case "riskOfficer": {
      const o = output as RiskOfficerOutput;
      return (
        <>
          <Field label="Risk flags">
            {o.riskFlags?.length ? o.riskFlags.join(" · ") : "None raised"}
          </Field>
          {o.needsMoreResearch && <Field label="Verdict">Sent back for more research</Field>}
        </>
      );
    }
    case "macroStrategist":
      return <Field label="Macro context">{(output as MacroOutput).macroContext}</Field>;
    case "cio": {
      const o = output as CioOutput;
      return (
        <>
          <Field label="Decision">{o.decision} &middot; {o.confidence}% confidence</Field>
          <Field label="Thesis">{o.thesis}</Field>
          {o.catalysts?.length > 0 && (
            <Field label="Catalysts">
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {o.catalysts.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            </Field>
          )}
        </>
      );
    }
    default:
      return null;
  }
}

export default function NodeInspector({ nodeKey, label, output, onClose }: Props) {
  return (
    <div
      className="font-mono-data"
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        width: 320,
        maxWidth: "85%",
        background: "var(--ledger-panel)",
        borderLeft: "1px solid var(--ledger-hairline)",
        padding: 18,
        overflowY: "auto",
        boxShadow: "-8px 0 24px rgba(0,0,0,0.08)",
        animation: "ledger-slide-in 0.25s ease",
      }}
    >
      <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
        <p style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ledger-text-muted)", margin: 0 }}>
          {label}
        </p>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{ background: "none", border: "none", color: "var(--ledger-text-muted)", cursor: "pointer", fontSize: 16, lineHeight: 1 }}
        >
          &times;
        </button>
      </div>
      <div style={{ fontFamily: "var(--font-plex-sans), sans-serif" }}>{renderBody(nodeKey, output)}</div>
    </div>
  );
}
