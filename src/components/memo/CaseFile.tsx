"use client";

import { useState } from "react";
import { CitedText, Reveal, RedactionBars, STAMP_META, factMapFrom, hashCode, PlainSummary, FactList, ShareButton, type Fact } from "./shared";
import ChallengeThread from "./ChallengeThread";
import { downloadCaseFilePDF } from "@/lib/pdf/CaseFilePDF";
import type { NodeOutputs, Verdict } from "@/components/graph/pipeline";

type Props = {
  companyName: string;
  ticker?: string;
  nodeOutputs: NodeOutputs;
  finalDecision: Verdict | null;
};

export default function CaseFile({ companyName, ticker: tickerProp, nodeOutputs, finalDecision }: Props) {
  const [exporting, setExporting] = useState(false);
  // The server may look up the ticker from the company name, so prefer what it found.
  const ticker = finalDecision?.ticker || nodeOutputs.dataCollector?.ticker || tickerProp || undefined;
  const factSheet: Fact[] = nodeOutputs.factExtractor?.factSheet ?? [];
  const factMap = factMapFrom(factSheet);

  const bullText = nodeOutputs.bullAgent?.bullCase as string | undefined;
  const bearText = nodeOutputs.bearAgent?.bearCase as string | undefined;
  const riskFlags = nodeOutputs.riskOfficer?.riskFlags as string[] | undefined;
  const stamp = finalDecision ? STAMP_META[finalDecision.decision] ?? STAMP_META.WATCH : null;

  const entryNumber = String(Math.abs(hashCode(companyName)) % 9000 + 1000);

  const handleExport = async () => {
    if (!finalDecision || exporting) return;
    setExporting(true);
    try {
      await downloadCaseFilePDF({
        companyName,
        ticker,
        decision: finalDecision.decision,
        confidence: finalDecision.confidence,
        thesis: finalDecision.thesis,
        plainSummary: finalDecision.plainSummary,
        bullCase: bullText ?? "",
        bearCase: bearText ?? "",
        riskFlags: riskFlags ?? [],
        catalysts: finalDecision.catalysts ?? [],
        factSheet,
        sources: finalDecision.sources ?? [],
        generatedAt: new Date().toLocaleDateString(),
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="rounded-lg p-6"
      style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", position: "relative" }}
    >
      <div className="flex items-center justify-between flex-wrap gap-2" style={{ borderBottom: "1px solid var(--ledger-hairline)", paddingBottom: 12, marginBottom: 18 }}>
        <div>
          <p className="font-mono-data" style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--ledger-text-muted)", textTransform: "uppercase", margin: 0 }}>
            Confidential case file &middot; Entry No. {entryNumber}
          </p>
          <h2 className="font-case" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0", color: "var(--ledger-text)" }}>
            {companyName}
            {ticker ? ` (${ticker})` : ""}
          </h2>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {finalDecision && <ShareButton id={finalDecision.id} />}
          {finalDecision && (
            <button
              onClick={handleExport}
              disabled={exporting}
              className="font-mono-data text-xs px-3 py-1.5 rounded-md disabled:opacity-50"
              style={{ border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text-muted)", background: "var(--ledger-bg)" }}
            >
              {exporting ? "Preparing…" : "Download PDF"}
            </button>
          )}
          {stamp && (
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
          )}
        </div>
      </div>

      {finalDecision && (
        <Reveal show={true}>
          <PlainSummary
            decision={finalDecision.decision}
            confidence={finalDecision.confidence}
            summary={finalDecision.plainSummary}
          />
        </Reveal>
      )}

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-invest)", marginBottom: 8 }}>
          Bull case: reasons to invest
        </p>
        {bullText ? (
          <Reveal show={!!bullText}>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
              <CitedText text={bullText} factMap={factMap} />
            </p>
          </Reveal>
        ) : (
          <RedactionBars widths={[88, 95, 60]} />
        )}
      </div>

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-pass)", marginBottom: 8 }}>
          Bear case: reasons to be cautious
        </p>
        {bearText ? (
          <Reveal show={!!bearText}>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
              <CitedText text={bearText} factMap={factMap} />
            </p>
          </Reveal>
        ) : (
          <RedactionBars widths={[92, 70, 84]} />
        )}
      </div>

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-watch)", marginBottom: 8 }}>
          Risk flags
        </p>
        {riskFlags ? (
          <Reveal show={!!riskFlags}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {riskFlags.map((flag, i) => (
                <span
                  key={i}
                  className="font-mono-data"
                  style={{ fontSize: 12, padding: "3px 10px", borderRadius: 4, border: "1px solid var(--ledger-hairline)", color: "var(--ledger-watch)", background: "var(--ledger-bg)" }}
                >
                  {flag}
                </span>
              ))}
            </div>
          </Reveal>
        ) : (
          <RedactionBars widths={[45]} />
        )}
      </div>

      <div style={{ marginBottom: finalDecision ? 20 : 0 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
          Committee verdict
        </p>
        {finalDecision ? (
          <Reveal show={!!finalDecision}>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
              <CitedText text={finalDecision.thesis} factMap={factMap} />
            </p>
            <p className="font-mono-data" style={{ fontSize: 12, marginTop: 8, color: "var(--ledger-text-muted)" }}>
              {finalDecision.confidence}% confidence
            </p>
          </Reveal>
        ) : (
          <RedactionBars widths={[80, 96, 55]} />
        )}
      </div>

      {(finalDecision?.catalysts?.length ?? 0) > 0 && (
        <Reveal show={true}>
          <div style={{ marginBottom: 20 }}>
            <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
              Catalysts to watch
            </p>
            <ul style={{ fontSize: 14, color: "var(--ledger-text)", paddingLeft: 18, margin: 0 }}>
              {finalDecision!.catalysts.map((c, i) => (
                <li key={i} style={{ marginBottom: 4 }}>{c}</li>
              ))}
            </ul>
          </div>
        </Reveal>
      )}

      {factSheet.length > 0 && (
        <Reveal show={true}>
          <details style={{ marginBottom: 16 }}>
            <summary className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", cursor: "pointer" }}>
              Fact sheet ({factSheet.length} verified facts)
            </summary>
            <FactList factSheet={factSheet} />
          </details>
        </Reveal>
      )}

      {(finalDecision?.sources?.length ?? 0) > 0 && (
        <Reveal show={true}>
          <div>
            <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
              Sources
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {finalDecision!.sources.slice(0, 8).map((s, i) => {
                return (
                  <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "var(--ledger-text-muted)", textDecoration: "none" }}>
                    {s.title}
                  </a>
                );
              })}
            </div>
          </div>
        </Reveal>
      )}

      {finalDecision && (
        <Reveal show={true}>
          <ChallengeThread decisionId={finalDecision.id ?? null} factMap={factMap} />
        </Reveal>
      )}
    </div>
  );
}
