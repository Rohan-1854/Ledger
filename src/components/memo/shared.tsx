"use client";

import { useState } from "react";
import { stripMarkdown, type Fact } from "@/lib/committee";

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
  const parts = stripMarkdown(text ?? "").split(/(\[F\d+\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const match = part.match(/^\[(F\d+)\]$/);
        if (match) return <CitationChip key={i} id={match[1]} fact={factMap[match[1]]} />;
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

/** A clickable [F#] chip: tap or press it to see the fact and its source (hover alone fails on phones). */
function CitationChip({ id, fact }: { id: string; fact?: Fact }) {
  const [open, setOpen] = useState(false);
  const detail = fact ? `${fact.statement} (source: ${fact.source})` : "This fact isn't in the fact sheet.";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Fact ${id}: ${open ? "hide" : "show"} source`}
        title={detail}
        className="font-mono-data"
        style={{
          fontSize: 11,
          padding: "1px 5px",
          borderRadius: 3,
          border: `1px solid ${open ? "var(--ledger-text)" : "var(--ledger-text-muted)"}`,
          color: open ? "var(--ledger-text)" : "var(--ledger-text-muted)",
          background: "transparent",
          cursor: "pointer",
          verticalAlign: "baseline",
        }}
      >
        {id}
      </button>
      {open && (
        <span
          role="note"
          className="block my-1.5 rounded-md px-3 py-2 text-[13px]"
          style={{ background: "var(--ledger-panel)", border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text-muted)" }}
        >
          <strong style={{ color: "var(--ledger-text)" }}>{id}:</strong> {detail}
        </span>
      )}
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

// ---------- Plain-English layer for non-investors ----------

const VERDICT_MEANING: Record<string, string> = {
  INVEST: "The committee thinks this looks like a good opportunity right now.",
  PASS: "The committee thinks the risks outweigh the upside right now.",
  WATCH: "The committee sees good and bad signals. Worth keeping an eye on, but not a clear yes yet.",
};

function confidenceMeaning(confidence: number): string {
  if (confidence >= 75) return "the research was thorough and there were few red flags";
  if (confidence >= 60) return "the research was reasonably solid, with some gaps or concerns";
  return "the data was limited or several concerns were flagged, so treat this as a rough read";
}

export function PlainSummary({
  decision,
  confidence,
  summary,
}: {
  decision: string;
  confidence: number;
  summary?: string;
}) {
  const stamp = STAMP_META[decision] ?? STAMP_META.WATCH;
  return (
    <div
      style={{
        background: "var(--ledger-bg)",
        border: `1px solid ${stamp.color}`,
        borderLeftWidth: 4,
        borderRadius: 6,
        padding: "14px 16px",
        marginBottom: 20,
      }}
    >
      <p className="font-mono-data" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: stamp.color, margin: "0 0 6px" }}>
        The short version
      </p>
      <p style={{ fontSize: 15, lineHeight: 1.6, color: "var(--ledger-text)", margin: 0, fontWeight: 500 }}>
        {VERDICT_MEANING[decision] ?? VERDICT_MEANING.WATCH}
      </p>
      {summary && (
        <p style={{ fontSize: 14, lineHeight: 1.65, color: "var(--ledger-text)", margin: "8px 0 0" }}>{summary}</p>
      )}
      <p style={{ fontSize: 12, lineHeight: 1.5, color: "var(--ledger-text-muted)", margin: "8px 0 0" }}>
        {confidence}% confidence: {confidenceMeaning(confidence)}. This is an AI research summary, not financial advice.
      </p>
    </div>
  );
}

// Everyday-language explanations for the numeric facts the Fact Extractor produces.
const GLOSSARY: { match: RegExp; text: string }[] = [
  { match: /^Market cap/i, text: "What the whole company is worth on the stock market (share price × number of shares)." },
  { match: /^Stock price/i, text: "Price of one share today. The 52-week range is the lowest and highest price over the past year." },
  { match: /^Beta/i, text: "How jumpy the stock is versus the overall market. 1 = moves with the market; 2 = swings about twice as much." },
  { match: /^P\/E/i, text: "Price ÷ yearly profit per share. Higher means investors are paying more for each $1 of profit (often ~15-25 is typical)." },
  { match: /^Net profit margin/i, text: "How many cents of profit the company keeps from each $1 of sales." },
  { match: /^Debt-to-equity/i, text: "How much the company has borrowed compared to what it owns. Higher means more debt risk." },
  { match: /^Current ratio/i, text: "Can it pay its short-term bills? Above 1 means it has more short-term assets than debts due." },
  { match: /^Revenue growth/i, text: "How much total sales grew (or shrank) compared to last year." },
  { match: /^Net income growth/i, text: "How much profit grew (or shrank) compared to last year." },
  { match: /^Free cash flow growth/i, text: "Change in cash left over after running the business and investing in it, versus last year." },
];

export function explainFact(statement: string): string | null {
  return GLOSSARY.find((g) => g.match.test(statement))?.text ?? null;
}

export function FactList({ factSheet }: { factSheet: Fact[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
      {factSheet.map((f) => {
        const help = explainFact(f.statement);
        return (
          <div key={f.id} style={{ fontSize: 12, color: "var(--ledger-text-muted)", display: "flex", gap: 8 }}>
            <span className="font-mono-data" style={{ color: "var(--ledger-text)", flexShrink: 0 }}>[{f.id}]</span>
            <span>
              {f.statement} <span style={{ opacity: 0.7 }}>({f.source})</span>
              {help && (
                <span style={{ display: "block", fontStyle: "italic", opacity: 0.85, marginTop: 2 }}>
                  What this means: {help}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ShareButton({ id }: { id: string | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!id) return null;
  const share = async () => {
    const url = `${window.location.origin}/?case=${encodeURIComponent(id)}`;
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
        await navigator.share({ title: "Ledger case file", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link:", url);
    }
  };
  return (
    <button
      onClick={share}
      className="font-mono-data text-xs px-3 py-1.5 rounded-md"
      style={{ border: "1px solid var(--ledger-hairline)", color: "var(--ledger-text-muted)", background: "var(--ledger-bg)" }}
    >
      {copied ? "Link copied ✓" : "Share link"}
    </button>
  );
}
