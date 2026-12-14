"use client";

import { useEffect, useRef, useState } from "react";

type Match = { symbol: string; name: string; exchange: string };

const EXAMPLES = [
  { name: "Apple", ticker: "AAPL" },
  { name: "Nvidia", ticker: "NVDA" },
  { name: "Tesla", ticker: "TSLA" },
  { name: "Coca-Cola", ticker: "KO" },
  { name: "OpenAI", ticker: "" },
];

type Props = {
  isRunning: boolean;
  onRun: (companyName: string, ticker: string) => void;
  onCancel: () => void;
};

const inputStyle = {
  background: "var(--ledger-panel)",
  border: "1px solid var(--ledger-hairline)",
  color: "var(--ledger-text)",
} as const;

export default function CompanySearch({ isRunning, onRun, onCancel }: Props) {
  const [company, setCompany] = useState("");
  const [ticker, setTicker] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [showTicker, setShowTicker] = useState(false);
  const skipNextSearch = useRef(false);
  // Hide stale suggestions once the input is too short to search.
  const visibleMatches = company.trim().length >= 2 ? matches : [];

  // Debounced autocomplete against /api/search.
  useEffect(() => {
    if (skipNextSearch.current) {
      skipNextSearch.current = false;
      return;
    }
    const q = company.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = await res.json();
        setMatches(data.results ?? []);
        setHighlight(-1);
      } catch {
        /* aborted or offline: autocomplete is optional */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [company]);

  const pick = (m: Match) => {
    skipNextSearch.current = true;
    setCompany(m.name);
    setTicker(m.symbol);
    setOpen(false);
    setMatches([]);
  };

  const submit = (name = company, tick = ticker) => {
    if (!name.trim() || isRunning) return;
    setOpen(false);
    onRun(name.trim(), tick.trim());
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || visibleMatches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, visibleMatches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, -1));
    } else if (e.key === "Enter" && highlight >= 0) {
      e.preventDefault();
      pick(visibleMatches[highlight]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-3 items-end flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-1 flex-1 min-w-[220px]" style={{ position: "relative" }}>
          <label
            htmlFor="company-input"
            className="font-mono-data text-xs uppercase tracking-wide"
            style={{ color: "var(--ledger-text-muted)" }}
          >
            Which company are you curious about?
          </label>
          <input
            id="company-input"
            value={company}
            onChange={(e) => {
              setCompany(e.target.value);
              setTicker(""); // typed a new name: let the server re-resolve the ticker
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKeyDown}
            placeholder="Type a company name, e.g. Apple"
            autoComplete="off"
            maxLength={80}
            role="combobox"
            aria-expanded={open && visibleMatches.length > 0}
            aria-controls="company-suggestions"
            className="px-3 py-2.5 rounded-md outline-none text-base"
            style={inputStyle}
            disabled={isRunning}
          />
          {open && visibleMatches.length > 0 && !isRunning && (
            <ul
              id="company-suggestions"
              role="listbox"
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                marginTop: 4,
                zIndex: 20,
                listStyle: "none",
                padding: 4,
                borderRadius: 6,
                background: "var(--ledger-panel)",
                border: "1px solid var(--ledger-hairline)",
                boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
              }}
            >
              {visibleMatches.map((m, i) => (
                <li
                  key={m.symbol}
                  role="option"
                  aria-selected={i === highlight}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(m);
                  }}
                  onMouseEnter={() => setHighlight(i)}
                  style={{
                    padding: "8px 10px",
                    borderRadius: 4,
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    background: i === highlight ? "var(--ledger-bg)" : "transparent",
                  }}
                >
                  <span style={{ fontSize: 14, color: "var(--ledger-text)" }}>{m.name}</span>
                  <span className="font-mono-data" style={{ fontSize: 12, color: "var(--ledger-text-muted)", flexShrink: 0 }}>
                    {m.symbol} &middot; {m.exchange}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {showTicker && (
          <div className="flex flex-col gap-1 w-32">
            <label
              htmlFor="ticker-input"
              className="font-mono-data text-xs uppercase tracking-wide"
              style={{ color: "var(--ledger-text-muted)" }}
            >
              Ticker
            </label>
            <input
              id="ticker-input"
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="Auto"
              maxLength={12}
              className="px-3 py-2.5 rounded-md outline-none font-mono-data text-sm"
              style={inputStyle}
              disabled={isRunning}
            />
          </div>
        )}

        {isRunning ? (
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-md font-mono-data text-sm font-medium"
            style={{ border: "1px solid var(--ledger-pass)", color: "var(--ledger-pass)", background: "transparent" }}
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!company.trim()}
            className="px-5 py-2.5 rounded-md font-mono-data text-sm font-medium disabled:opacity-40"
            style={{ background: "var(--ledger-invest)", color: "#FBF8F0" }}
          >
            Analyze
          </button>
        )}
      </form>

      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono-data" style={{ fontSize: 11, color: "var(--ledger-text-muted)" }}>
          Try:
        </span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex.name}
            type="button"
            disabled={isRunning}
            onClick={() => {
              skipNextSearch.current = true;
              setCompany(ex.name);
              setTicker(ex.ticker);
              submit(ex.name, ex.ticker);
            }}
            className="font-mono-data disabled:opacity-40"
            style={{
              fontSize: 12,
              padding: "3px 10px",
              borderRadius: 999,
              border: "1px solid var(--ledger-hairline)",
              color: "var(--ledger-text)",
              background: "var(--ledger-panel)",
              cursor: "pointer",
            }}
          >
            {ex.name}
          </button>
        ))}
        {!showTicker && (
          <button
            type="button"
            onClick={() => setShowTicker(true)}
            className="font-mono-data"
            style={{ fontSize: 11, color: "var(--ledger-text-muted)", background: "none", border: "none", textDecoration: "underline", cursor: "pointer", marginLeft: "auto" }}
          >
            I know the ticker
          </button>
        )}
      </div>
    </div>
  );
}
