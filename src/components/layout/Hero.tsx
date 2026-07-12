"use client";

export default function Hero() {
  return (
    <div style={{ marginBottom: 8 }}>
      <p className="font-mono-data" style={{ fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--ledger-text-muted)", margin: 0 }}>
        Confidential research division
      </p>
      <h1 className="font-case" style={{ fontSize: 32, fontWeight: 500, color: "var(--ledger-text)", margin: "6px 0 10px" }}>
        Ledger convenes an investment committee for any company you name.
      </h1>
      <p style={{ fontSize: 15, lineHeight: 1.7, color: "var(--ledger-text-muted)", maxWidth: 640, margin: 0 }}>
        Six analysts debate in real time: a Bull and a Bear argue opposing cases from a verified fact
        sheet, a Risk Officer checks their citations, a Macro Strategist adds context, and a Chief
        Investment Officer delivers the final call. Every claim traces back to a source you can check.
      </p>
    </div>
  );
}
