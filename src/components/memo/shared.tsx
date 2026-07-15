"use client";

import type { Fact } from "@/lib/committee";

export type { Fact };

export const STAMP_META: Record<string, { color: string; label: string }> = {
  INVEST: { color: "var(--ledger-invest)", label: "INVEST" },
  PASS: { color: "var(--ledger-pass)", label: "PASS" },
  WATCH: { color: "var(--ledger-watch)", label: "WATCH" },
};

export function RedactionBars({ widths }: { widths: number[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {widths.map((w, i) => (
        <div
          key={i}
          style={{ height: 12, width: `${w}%`, background: "var(--ledger-text)", borderRadius: 2, opacity: 0.85 }}
        />
      ))}
    </div>
  );
}

// `show` only ever transitions false -> true as pipeline data arrives, so a plain
// conditional render (no effect/state needed) is enough to get the fade-in.
export function Reveal({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <div style={{ opacity: show ? 1 : 0, transition: "opacity 0.7s ease" }}>
      {show ? children : null}
    </div>
  );
}

export function CitedText({ text, factMap }: { text: string; factMap: Record<string, Fact> }) {
  const parts = (text ?? "").split(/(\[F\d+\])/g);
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

export function factMapFrom(factSheet: Fact[]): Record<string, Fact> {
  const map: Record<string, Fact> = {};
  factSheet.forEach((f) => (map[f.id] = f));
  return map;
}

export function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}
