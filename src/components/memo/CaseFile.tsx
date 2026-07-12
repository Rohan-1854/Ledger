"use client";

import { useEffect, useState } from "react";

type Fact = { id: string; statement: string; source: string };

type Props = {
  companyName: string;
  nodeOutputs: Record<string, any>;
  finalDecision: any | null;
};

const STAMP_META: Record<string, { color: string; label: string }> = {
  INVEST: { color: "var(--ledger-invest)", label: "INVEST" },
  PASS: { color: "var(--ledger-pass)", label: "PASS" },
  WATCH: { color: "var(--ledger-watch)", label: "WATCH" },
};

function RedactionBars({ widths }: { widths: number[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {widths.map((w, i) => (
        <div
          key={i}
          style={{
            height: 12,
            width: `${w}%`,
            background: "var(--ledger-text)",
            borderRadius: 2,
            opacity: 0.85,
          }}
        />
      ))}
    </div>
  );
}

function Reveal({ show, children }: { show: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(show);
  useEffect(() => {
    if (show) setMounted(true);
  }, [show]);
  return (
    <div style={{ opacity: mounted && show ? 1 : 0, transition: "opacity 0.7s ease", minHeight: mounted ? undefined : 0 }}>
      {mounted ? children : null}
    </div>
  );
}

function CitedText({ text, factMap }: { text: string; factMap: Record<string, Fact> }) {
  const parts = text.split(/(\[F\d+\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const match = part.match(/^\[(F\d+)\]$/);
        if (match) {
          const fact = factMap[match[1]];
          return (
            <span
              key={i}
              title={fact ? `${fact.statement} (source: ${fact.source})` : "Fact not found"}
              className="font-mono-data"
              style={{
                fontSize: 11,
                padding: "1px 5px",
                borderRadius: 3,
                border: "1px solid var(--ledger-text-muted)",
                color: "var(--ledger-text-muted)",
                cursor: "help",
              }}
            >
              {match[1]}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

export default function CaseFile({ companyName, nodeOutputs, finalDecision }: Props) {
  const factSheet: Fact[] = nodeOutputs.factExtractor?.factSheet ?? [];
  const factMap: Record<string, Fact> = {};
  factSheet.forEach((f) => (factMap[f.id] = f));

  const bullText = nodeOutputs.bullAgent?.bullCase as string | undefined;
  const bearText = nodeOutputs.bearAgent?.bearCase as string | undefined;
  const riskFlags = nodeOutputs.riskOfficer?.riskFlags as string[] | undefined;
  const stamp = finalDecision ? STAMP_META[finalDecision.decision] ?? STAMP_META.WATCH : null;

  const entryNumber = String(Math.abs(hashCode(companyName)) % 9000 + 1000);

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
          <p className="font-case" style={{ fontSize: 22, fontWeight: 500, margin: "4px 0 0", color: "var(--ledger-text)" }}>
            {companyName}
          </p>
        </div>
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

      <div style={{ marginBottom: 20 }}>
        <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-invest)", marginBottom: 8 }}>
          Bull case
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
          Bear case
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

      {finalDecision?.catalysts?.length > 0 && (
        <Reveal show={true}>
          <div style={{ marginBottom: 20 }}>
            <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
              Catalysts to watch
            </p>
            <ul style={{ fontSize: 14, color: "var(--ledger-text)", paddingLeft: 18, margin: 0 }}>
              {finalDecision.catalysts.map((c: string, i: number) => (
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
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
              {factSheet.map((f) => (
                <div key={f.id} style={{ fontSize: 12, color: "var(--ledger-text-muted)", display: "flex", gap: 8 }}>
                  <span className="font-mono-data" style={{ color: "var(--ledger-text)", flexShrink: 0 }}>[{f.id}]</span>
                  <span>{f.statement} <span style={{ opacity: 0.7 }}>({f.source})</span></span>
                </div>
              ))}
            </div>
          </details>
        </Reveal>
      )}

      {finalDecision?.sources?.length > 0 && (
        <Reveal show={true}>
          <div>
            <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
              Sources
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {finalDecision.sources.slice(0, 8).map((s: { title: string; url: string }, i: number) => {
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
    </div>
  );
}

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}
