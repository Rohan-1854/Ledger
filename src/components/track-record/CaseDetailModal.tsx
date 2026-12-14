"use client";

import { useEffect, useState } from "react";
import InvestmentMemo, { type FullDecision } from "@/components/memo/InvestmentMemo";

export default function CaseDetailModal({ id, onClose }: { id: string; onClose: () => void }) {
  const [decision, setDecision] = useState<FullDecision | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/history/${id}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.error) setError(data.error);
        else setDecision(data);
      })
      .catch(() => !cancelled && setError("Failed to load case file."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(28,27,24,0.5)",
        zIndex: 50,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "5vh 16px",
        overflowY: "auto",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={decision ? `Case file: ${decision.companyName}` : "Case file"}
        className="rounded-lg w-full max-w-3xl p-6"
        style={{
          background: "var(--ledger-panel)",
          border: "1px solid var(--ledger-hairline)",
          position: "relative",
          animation: "ledger-fade-up 0.25s ease",
        }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          autoFocus
          className="font-mono-data"
          style={{ position: "absolute", top: 16, right: 16, background: "none", border: "none", color: "var(--ledger-text-muted)", cursor: "pointer", fontSize: 20, lineHeight: 1 }}
        >
          &times;
        </button>

        {loading && (
          <p className="font-mono-data" style={{ fontSize: 12, color: "var(--ledger-text-muted)" }}>
            Retrieving case file&hellip;
          </p>
        )}
        {error && (
          <p className="font-mono-data" style={{ fontSize: 12, color: "var(--ledger-pass)" }}>
            {error}
          </p>
        )}
        {decision && <InvestmentMemo decision={decision} />}
      </div>
    </div>
  );
}
