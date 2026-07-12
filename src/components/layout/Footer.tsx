"use client";

export default function Footer() {
  return (
    <footer style={{ borderTop: "1px solid var(--ledger-hairline)", marginTop: 24, paddingTop: 16, paddingBottom: 24 }}>
      <p className="font-mono-data" style={{ fontSize: 11, color: "var(--ledger-text-muted)", margin: 0, textAlign: "center" }}>
        Built with Next.js, LangGraph.js, Groq, Tavily, Financial Modeling Prep, and SEC EDGAR.
        No investment advice — for research and demonstration purposes only.
      </p>
    </footer>
  );
}
