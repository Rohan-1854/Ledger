"use client";

import { useState } from "react";
import { CitedText, STAMP_META, factMapFrom, type Fact } from "./shared";
import ChallengeThread, { type ChallengeItem } from "./ChallengeThread";
import { downloadCaseFilePDF } from "@/lib/pdf/CaseFilePDF";

export type FullDecision = {
  id: string;
  companyName: string;
  ticker: string | null;
  decision: "INVEST" | "PASS" | "WATCH";
  confidence: number;
  thesis: string;
  bullCase: string;
  bearCase: string;
  riskFlags: string[];
  catalysts: string[];
  sources: { title: string; url: string }[];
  factSheet: Fact[];
  createdAt: string;
  challenges: ChallengeItem[];
};

export default function InvestmentMemo({ decision }: { decision: FullDecision }) {
  const [exporting, setExporting] = useState(false);
  const stamp = STAMP_META[decision.decision] ?? STAMP_META.WATCH;
  const factMap = factMapFrom(decision.factSheet);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadCaseFilePDF({
        companyName: decision.companyName,
        ticker: decision.ticker,
        decision: decision.decision,
        confidence: decision.confidence,
        thesis: decision.thesis,
        bullCase: decision.bullCase,
        bearCase: decision.bearCase,
        riskFlags: decision.riskFlags,
        catalysts: decision.catalysts,
        factSheet: decision.factSheet,
        sources: decision.sources,
        challenges: decision.challenges,
        generatedAt: new Date(decision.createdAt).toLocaleDateString(),
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div style={{ background: "var(--ledger-panel)" }}>
      <div className="flex items-center justify-between flex-wrap gap-2" style={{ borderBottom: "1px solid var(--ledger-hairline)", paddingBottom: 12, marginBottom: 18 }}>
        <div>
          <p className="font-mono-data" style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--ledger-text-muted)", textTransform: "uppercase", margin: 0 }}>
            Confidential case file &middot; {new Date(decision.createdAt).toLocaleDateString()}
          </p>
          <p className="font-case" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0", color: "var(--ledger-text)" }}>
            {decision.companyName}
            {decision.ticker ? ` (${decision.ticker})` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="font-mono-data text-xs px-3 py-1.5 rounded-md disabled:opacity-50"
            style={{ border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text-muted)", background: "var(--ledger-bg)" }}
          >
            {exporting ? "Preparing…" : "Download PDF"}
          </button>
          <div
            style={{
              transform: "rotate(-7deg)",
              border: `2.5px solid ${stamp.color}`,
              color: stamp.color,
              fontWeight: 600,
              fontSize: 15,
              padding: "4px 16px",
              borderRadius: 4,
              letterSpacing: "0.08em",
              fontFamily: "var(--font-plex-mono), monospace",
            }}
          >
            {stamp.label}
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
          Committee verdict &middot; {decision.confidence}% confidence
        </p>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
          <CitedText text={decision.thesis} factMap={factMap} />
        </p>
      </div>

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-invest)", marginBottom: 8 }}>
          Bull case
        </p>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
          <CitedText text={decision.bullCase} factMap={factMap} />
        </p>
      </div>

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-pass)", marginBottom: 8 }}>
          Bear case
        </p>
        <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
          <CitedText text={decision.bearCase} factMap={factMap} />
        </p>
      </div>

      {decision.riskFlags.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-watch)", marginBottom: 8 }}>
            Risk flags
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {decision.riskFlags.map((flag, i) => (
              <span
                key={i}
                className="font-mono-data"
                style={{ fontSize: 12, padding: "3px 10px", borderRadius: 4, border: "1px solid var(--ledger-hairline)", color: "var(--ledger-watch)", background: "var(--ledger-bg)" }}
              >
                {flag}
              </span>
            ))}
          </div>
        </div>
      )}

      {decision.catalysts.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
            Catalysts to watch
          </p>
          <ul style={{ fontSize: 14, color: "var(--ledger-text)", paddingLeft: 18, margin: 0 }}>
            {decision.catalysts.map((c, i) => (
              <li key={i} style={{ marginBottom: 4 }}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {decision.factSheet.length > 0 && (
        <details style={{ marginBottom: 16 }}>
          <summary className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", cursor: "pointer" }}>
            Fact sheet ({decision.factSheet.length} verified facts)
          </summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
            {decision.factSheet.map((f) => (
              <div key={f.id} style={{ fontSize: 12, color: "var(--ledger-text-muted)", display: "flex", gap: 8 }}>
                <span className="font-mono-data" style={{ color: "var(--ledger-text)", flexShrink: 0 }}>[{f.id}]</span>
                <span>{f.statement} <span style={{ opacity: 0.7 }}>({f.source})</span></span>
              </div>
            ))}
          </div>
        </details>
      )}

      {decision.sources.length > 0 && (
        <div style={{ marginBottom: 8 }}>
          <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
            Sources
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {decision.sources.slice(0, 8).map((s, i) => (
              <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "var(--ledger-text-muted)", textDecoration: "none" }}>
                {s.title}
              </a>
            ))}
          </div>
        </div>
      )}

      <ChallengeThread decisionId={decision.id} initialChallenges={decision.challenges} factMap={factMap} />
    </div>
  );
}
