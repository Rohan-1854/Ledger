"use client";

import { useEffect, useState } from "react";

type Decision = {
  id: string;
  companyName: string;
  ticker: string | null;
  decision: "INVEST" | "PASS" | "WATCH";
  confidence: number;
  thesis: string;
  createdAt: string;
};

type Stats = {
  total: number;
  counts: Record<string, number>;
  avgConfidence: number;
};

const DECISION_COLOR: Record<string, string> = {
  INVEST: "var(--ledger-invest)",
  PASS: "var(--ledger-pass)",
  WATCH: "var(--ledger-watch)",
};

export default function TrackRecord({ refreshKey }: { refreshKey?: number }) {
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/history")
      .then((res) => res.json())
      .then((data) => {
        setDecisions(data.decisions ?? []);
        setStats(data.stats ?? null);
      })
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return null;
  if (!stats || stats.total === 0) return null;

  return (
    <div style={{ marginTop: 32 }}>
      <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ledger-text-muted)", marginBottom: 12 }}>
        Track record
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12, marginBottom: 20 }}>
        <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 12 }}>
          <p className="font-mono-data" style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--ledger-text)" }}>{stats.total}</p>
          <p style={{ fontSize: 12, color: "var(--ledger-text-muted)", margin: "2px 0 0" }}>Cases reviewed</p>
        </div>
        <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 12 }}>
          <p className="font-mono-data" style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--ledger-invest)" }}>{stats.counts.INVEST ?? 0}</p>
          <p style={{ fontSize: 12, color: "var(--ledger-text-muted)", margin: "2px 0 0" }}>Invest calls</p>
        </div>
        <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 12 }}>
          <p className="font-mono-data" style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--ledger-pass)" }}>{stats.counts.PASS ?? 0}</p>
          <p style={{ fontSize: 12, color: "var(--ledger-text-muted)", margin: "2px 0 0" }}>Pass calls</p>
        </div>
        <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 12 }}>
          <p className="font-mono-data" style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--ledger-watch)" }}>{stats.avgConfidence}%</p>
          <p style={{ fontSize: 12, color: "var(--ledger-text-muted)", margin: "2px 0 0" }}>Avg confidence</p>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {decisions.slice(0, 8).map((d) => (
          <div
            key={d.id}
            style={{
              background: "var(--ledger-panel)",
              border: "1px solid var(--ledger-hairline)",
              borderRadius: 8,
              padding: "10px 14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: 14, fontWeight: 500, color: "var(--ledger-text)", margin: 0 }}>
                {d.companyName}{d.ticker ? ` (${d.ticker})` : ""}
              </p>
              <p style={{ fontSize: 12, color: "var(--ledger-text-muted)", margin: "2px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {d.thesis}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
              <span className="font-mono-data" style={{ fontSize: 11, color: "var(--ledger-text-muted)" }}>{d.confidence}%</span>
              <span
                className="font-mono-data"
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: "3px 10px",
                  borderRadius: 4,
                  border: `1px solid ${DECISION_COLOR[d.decision]}`,
                  color: DECISION_COLOR[d.decision],
                }}
              >
                {d.decision}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
