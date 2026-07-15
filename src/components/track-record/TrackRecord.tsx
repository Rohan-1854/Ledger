"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, TrendingUp, TrendingDown, Gauge, type LucideIcon } from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import CaseDetailModal from "./CaseDetailModal";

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

// recharts needs literal color values, not CSS var() strings.
const DECISION_HEX: Record<string, string> = {
  INVEST: "#2F6B4F",
  PASS: "#8A3B2B",
  WATCH: "#8A5A1E",
};

// Uses setTimeout rather than requestAnimationFrame so the animation still completes
// on backgrounded/inactive tabs, where rAF callbacks can be suspended indefinitely.
function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout>;
    const start = Date.now();
    const step = () => {
      if (cancelled) return;
      const progress = Math.min((Date.now() - start) / duration, 1);
      setValue(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) timeoutId = setTimeout(step, 16);
    };
    timeoutId = setTimeout(step, 16);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [target, duration]);
  return value;
}

function StatTile({ icon: Icon, value, label, color }: { icon: LucideIcon; value: number | string; label: string; color: string }) {
  const isNumber = typeof value === "number";
  const animated = useCountUp(isNumber ? value : 0);
  return (
    <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 14 }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
        <Icon size={14} color={color} strokeWidth={2} />
      </div>
      <p className="font-mono-data" style={{ fontSize: 22, fontWeight: 600, margin: 0, color }}>
        {isNumber ? animated : value}
        {typeof value === "number" && label.toLowerCase().includes("confidence") ? "%" : ""}
      </p>
      <p style={{ fontSize: 12, color: "var(--ledger-text-muted)", margin: "2px 0 0" }}>{label}</p>
    </div>
  );
}

type Filter = "ALL" | "INVEST" | "PASS" | "WATCH";

export default function TrackRecord({ refreshKey }: { refreshKey?: number }) {
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/history");
        const data = await res.json();
        if (cancelled) return;
        setDecisions(data.decisions ?? []);
        setStats(data.stats ?? null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filtered = useMemo(() => {
    return decisions.filter((d) => {
      if (filter !== "ALL" && d.decision !== filter) return false;
      if (search.trim() && !d.companyName.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [decisions, filter, search]);

  const donutData = useMemo(() => {
    if (!stats) return [];
    return (["INVEST", "PASS", "WATCH"] as const)
      .map((k) => ({ name: k, value: stats.counts[k] ?? 0 }))
      .filter((d) => d.value > 0);
  }, [stats]);

  const trendData = useMemo(() => {
    return [...decisions]
      .reverse()
      .map((d, i) => ({ index: i + 1, confidence: d.confidence, decision: d.decision, name: d.companyName }));
  }, [decisions]);

  if (loading) return null;
  if (!stats || stats.total === 0) return null;

  return (
    <div style={{ marginTop: 32 }}>
      <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ledger-text-muted)", marginBottom: 12 }}>
        Track record
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 12, marginBottom: 20 }}>
        <StatTile icon={FileText} value={stats.total} label="Cases reviewed" color="var(--ledger-text)" />
        <StatTile icon={TrendingUp} value={stats.counts.INVEST ?? 0} label="Invest calls" color="var(--ledger-invest)" />
        <StatTile icon={TrendingDown} value={stats.counts.PASS ?? 0} label="Pass calls" color="var(--ledger-pass)" />
        <StatTile icon={Gauge} value={stats.avgConfidence} label="Avg confidence" color="var(--ledger-watch)" />
      </div>

      {(donutData.length > 0 || trendData.length > 1) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginBottom: 20 }}>
          {donutData.length > 0 && (
            <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 12 }}>
              <p className="font-mono-data" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 4 }}>
                Decision mix
              </p>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={donutData} dataKey="value" nameKey="name" innerRadius={40} outerRadius={65} paddingAngle={3}>
                    {donutData.map((d) => (
                      <Cell key={d.name} fill={DECISION_HEX[d.name]} stroke="var(--ledger-panel)" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", fontSize: 12, fontFamily: "var(--font-plex-mono), monospace" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          {trendData.length > 1 && (
            <div style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", borderRadius: 8, padding: 12 }}>
              <p className="font-mono-data" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 4 }}>
                Confidence over time
              </p>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={trendData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="var(--ledger-hairline)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="index" hide />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "var(--ledger-text-muted)" }} width={30} />
                  <Tooltip
                    contentStyle={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", fontSize: 12, fontFamily: "var(--font-plex-mono), monospace" }}
                    labelFormatter={() => ""}
                    formatter={(value, _name, item) => [`${value}%`, item?.payload?.name]}
                  />
                  <Line type="monotone" dataKey="confidence" stroke="var(--ledger-watch)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 flex-wrap items-center" style={{ marginBottom: 12 }}>
        {(["ALL", "INVEST", "PASS", "WATCH"] as Filter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className="font-mono-data text-xs px-3 py-1 rounded-md"
            style={{
              border: `1px solid ${filter === f ? (DECISION_COLOR[f] ?? "var(--ledger-text)") : "var(--ledger-hairline)"}`,
              color: filter === f ? (DECISION_COLOR[f] ?? "var(--ledger-text)") : "var(--ledger-text-muted)",
              background: "var(--ledger-bg)",
            }}
          >
            {f}
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company…"
          className="px-3 py-1 rounded-md outline-none font-mono-data text-xs"
          style={{ background: "var(--ledger-bg)", border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text)", marginLeft: "auto" }}
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {filtered.slice(0, 8).map((d) => (
          <button
            key={d.id}
            onClick={() => setSelectedId(d.id)}
            style={{
              background: "var(--ledger-panel)",
              border: "1px solid var(--ledger-hairline)",
              borderRadius: 8,
              padding: "10px 14px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              textAlign: "left",
              cursor: "pointer",
              width: "100%",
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
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="font-mono-data" style={{ fontSize: 12, color: "var(--ledger-text-muted)" }}>
            No cases match that filter.
          </p>
        )}
      </div>

      {selectedId && <CaseDetailModal id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
