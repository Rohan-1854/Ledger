"use client";

import { useState } from "react";
import { CitedText, STAMP_META, type Fact } from "./shared";

export type ChallengeItem = {
  id?: string;
  objection: string;
  revisedDecision: string;
  revisedThesis: string;
  revisedConfidence: number;
  createdAt?: string;
};

type Props = {
  decisionId: string | null;
  initialChallenges?: ChallengeItem[];
  factMap: Record<string, Fact>;
};

export default function ChallengeThread({ decisionId, initialChallenges = [], factMap }: Props) {
  const [challenges, setChallenges] = useState<ChallengeItem[]>(initialChallenges);
  const [objection, setObjection] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!decisionId || !objection.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decisionId, objection: objection.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "The committee couldn't process that.");
      setChallenges((prev) => [...prev, data]);
      setObjection("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ marginTop: 24, borderTop: "1px solid var(--ledger-hairline)", paddingTop: 18 }}>
      {challenges.map((c, i) => {
        const stamp = STAMP_META[c.revisedDecision] ?? STAMP_META.WATCH;
        return (
          <div
            key={c.id ?? i}
            style={{
              marginBottom: 16,
              paddingLeft: 14,
              borderLeft: `2px solid ${stamp.color}`,
              animation: "ledger-fade-up 0.4s ease",
            }}
          >
            <p className="font-mono-data" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ledger-text-muted)", marginBottom: 6 }}>
              Committee addendum &middot; objection raised
            </p>
            <p style={{ fontSize: 13, fontStyle: "italic", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
              &ldquo;{c.objection}&rdquo;
            </p>
            <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--ledger-text)" }}>
              <CitedText text={c.revisedThesis} factMap={factMap} />
            </p>
            <p className="font-mono-data" style={{ fontSize: 12, marginTop: 6, color: stamp.color }}>
              {c.revisedDecision} &middot; {c.revisedConfidence}% confidence
            </p>
          </div>
        );
      })}

      {decisionId ? (
        <div>
          <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ledger-text-muted)", marginBottom: 8 }}>
            Challenge the verdict
          </p>
          <div className="flex gap-2 flex-wrap">
            <input
              value={objection}
              onChange={(e) => setObjection(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="Push back on the committee's reasoning…"
              maxLength={600}
              disabled={submitting}
              className="px-3 py-2 rounded-md outline-none font-mono-data text-sm flex-1 min-w-[220px]"
              style={{ background: "var(--ledger-bg)", border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text)" }}
            />
            <button
              onClick={submit}
              disabled={submitting || !objection.trim()}
              className="px-4 py-2 rounded-md font-mono-data text-sm font-medium disabled:opacity-40"
              style={{ background: "var(--ledger-text)", color: "var(--ledger-panel)" }}
            >
              {submitting ? "Reconsidering…" : "Submit"}
            </button>
          </div>
          {error && (
            <p className="font-mono-data" style={{ fontSize: 11, color: "var(--ledger-pass)", marginTop: 6 }}>
              {error}
            </p>
          )}
        </div>
      ) : (
        <p className="font-mono-data" style={{ fontSize: 11, color: "var(--ledger-text-muted)" }}>
          This verdict couldn&apos;t be challenged (not saved to the record).
        </p>
      )}
    </div>
  );
}
