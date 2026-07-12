"use client";

type Fact = { id: string; statement: string; source: string };

type Props = {
  companyName: string;
  decision: {
    decision: "INVEST" | "PASS" | "WATCH";
    confidence: number;
    thesis: string;
    bullCase?: string;
    bearCase?: string;
    riskFlags?: string[];
    catalysts?: string[];
    sources?: { title: string; url: string }[];
    factSheet?: Fact[];
  };
};

const DECISION_META: Record<string, { color: string; label: string }> = {
  INVEST: { color: "var(--ledger-invest)", label: "INVEST" },
  PASS: { color: "var(--ledger-pass)", label: "PASS" },
  WATCH: { color: "var(--ledger-watch)", label: "WATCH" },
};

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
              className="font-mono-data text-xs px-1 py-0.5 rounded cursor-help"
              style={{
                background: "var(--ledger-hairline)",
                color: "var(--ledger-invest)",
                border: "1px solid var(--ledger-invest)",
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

export default function InvestmentMemo({ companyName, decision }: Props) {
  const meta = DECISION_META[decision.decision] ?? DECISION_META.WATCH;
  const factMap: Record<string, Fact> = {};
  (decision.factSheet ?? []).forEach((f) => {
    factMap[f.id] = f;
  });

  return (
    <div
      className="rounded-lg p-6 flex flex-col gap-5"
      style={{ background: "var(--ledger-panel)", border: `1px solid ${meta.color}` }}
    >
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="font-mono-data text-xs uppercase tracking-widest" style={{ color: "var(--ledger-text-muted)" }}>
            Investment Committee Memo
          </div>
          <h2 className="text-xl font-semibold mt-1" style={{ color: "var(--ledger-text)" }}>
            {companyName}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <div
            className="font-mono-data text-sm font-semibold px-3 py-1.5 rounded-md"
            style={{ background: `${meta.color}22`, color: meta.color, border: `1px solid ${meta.color}` }}
          >
            {meta.label}
          </div>
          <div className="font-mono-data text-xs" style={{ color: "var(--ledger-text-muted)" }}>
            {decision.confidence}% confidence
          </div>
        </div>
      </div>

      <p className="text-sm leading-relaxed" style={{ color: "var(--ledger-text)" }}>
        <CitedText text={decision.thesis} factMap={factMap} />
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {decision.bullCase && (
          <div className="rounded-md p-3" style={{ border: "1px solid var(--ledger-hairline)" }}>
            <div className="font-mono-data text-xs uppercase tracking-wide mb-1" style={{ color: "var(--ledger-invest)" }}>
              Bull case
            </div>
            <p className="text-sm" style={{ color: "var(--ledger-text-muted)" }}>
              <CitedText text={decision.bullCase} factMap={factMap} />
            </p>
          </div>
        )}
        {decision.bearCase && (
          <div className="rounded-md p-3" style={{ border: "1px solid var(--ledger-hairline)" }}>
            <div className="font-mono-data text-xs uppercase tracking-wide mb-1" style={{ color: "var(--ledger-pass)" }}>
              Bear case
            </div>
            <p className="text-sm" style={{ color: "var(--ledger-text-muted)" }}>
              <CitedText text={decision.bearCase} factMap={factMap} />
            </p>
          </div>
        )}
      </div>

      {decision.riskFlags && decision.riskFlags.length > 0 && (
        <div>
          <div className="font-mono-data text-xs uppercase tracking-wide mb-2" style={{ color: "var(--ledger-watch)" }}>
            Risk flags
          </div>
          <div className="flex flex-wrap gap-2">
            {decision.riskFlags.map((flag, i) => (
              <span
                key={i}
                className="text-xs px-2 py-1 rounded font-mono-data"
                style={{ background: "var(--ledger-bg)", color: "var(--ledger-watch)", border: "1px solid var(--ledger-hairline)" }}
              >
                {flag}
              </span>
            ))}
          </div>
        </div>
      )}

      {decision.catalysts && decision.catalysts.length > 0 && (
        <div>
          <div className="font-mono-data text-xs uppercase tracking-wide mb-2" style={{ color: "var(--ledger-text-muted)" }}>
            Catalysts to watch
          </div>
          <ul className="text-sm flex flex-col gap-1" style={{ color: "var(--ledger-text)" }}>
            {decision.catalysts.map((c, i) => (
              <li key={i}>- {c}</li>
            ))}
          </ul>
        </div>
      )}

      {decision.factSheet && decision.factSheet.length > 0 && (
        <div>
          <div className="font-mono-data text-xs uppercase tracking-wide mb-2" style={{ color: "var(--ledger-text-muted)" }}>
            Fact sheet ({decision.factSheet.length} verified facts)
          </div>
          <div className="flex flex-col gap-1.5">
            {decision.factSheet.map((f) => (
              <div key={f.id} className="text-xs flex gap-2" style={{ color: "var(--ledger-text-muted)" }}>
                <span
                  className="font-mono-data flex-shrink-0"
                  style={{ color: "var(--ledger-invest)" }}
                >
                  [{f.id}]
                </span>
                <span>
                  {f.statement}{" "}
                  <span style={{ opacity: 0.6 }}>({f.source})</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {decision.sources && decision.sources.length > 0 && (
        <div>
          <div className="font-mono-data text-xs uppercase tracking-wide mb-2" style={{ color: "var(--ledger-text-muted)" }}>
            Sources
          </div>
          <div className="flex flex-col gap-1">
            {decision.sources.slice(0, 8).map((s, i) => {
              return (
                <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="text-xs hover:underline truncate" style={{ color: "var(--ledger-text-muted)" }}>
                  {s.title}
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
