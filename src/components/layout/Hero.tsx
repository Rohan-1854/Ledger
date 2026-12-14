"use client";

import { useEffect, useState } from "react";
import ThemeToggle from "./ThemeToggle";

const ROSTER = [
  { role: "Data Collector", accent: "var(--ledger-text-muted)" },
  { role: "Fact Extractor", accent: "var(--ledger-watch)" },
  { role: "Bull Analyst", accent: "var(--ledger-invest)" },
  { role: "Bear Analyst", accent: "var(--ledger-pass)" },
  { role: "Risk Officer", accent: "var(--ledger-watch)" },
  { role: "Macro Strategist", accent: "var(--ledger-text-muted)" },
  { role: "Chief Investment Officer", accent: "var(--ledger-invest)" },
];

export default function Hero() {
  const [caseCount, setCaseCount] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/history")
      .then((res) => res.json())
      .then((data) => setCaseCount(data?.stats?.total ?? 0))
      .catch(() => setCaseCount(null));
  }, []);

  return (
    <div style={{ marginBottom: 8, animation: "ledger-fade-up 0.5s ease" }}>
      <div className="flex items-start justify-between gap-4" style={{ marginBottom: 6 }}>
        <p className="font-mono-data" style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--ledger-text-muted)", margin: 0 }}>
          Confidential research division
        </p>
        <ThemeToggle />
      </div>
      <h1 className="font-case text-2xl sm:text-[32px]" style={{ fontWeight: 500, color: "var(--ledger-text)", margin: "6px 0 10px" }}>
        Ledger convenes an investment committee for any company you name.
      </h1>
      <p style={{ fontSize: 15, lineHeight: 1.7, color: "var(--ledger-text-muted)", maxWidth: 640, margin: "0 0 16px" }}>
        Type any company and, in about a minute, a team of AI analysts researches it live, argues for
        and against it, and tells you in plain English whether it looks like a buy, a pass, or one to
        watch. Every claim links back to a source you can check. No finance background needed.
      </p>

      <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 4 }}>
        {ROSTER.map((r) => (
          <span
            key={r.role}
            className="font-mono-data"
            style={{
              fontSize: 10,
              padding: "3px 9px",
              borderRadius: 999,
              border: "1px solid var(--ledger-hairline)",
              color: r.accent,
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <span style={{ width: 5, height: 5, borderRadius: "50%", background: r.accent }} />
            {r.role}
          </span>
        ))}
        {caseCount !== null && caseCount > 0 && (
          <span className="font-mono-data" style={{ fontSize: 10, color: "var(--ledger-text-muted)", marginLeft: 4 }}>
            &middot; {caseCount} case{caseCount === 1 ? "" : "s"} reviewed to date
          </span>
        )}
      </div>
    </div>
  );
}
