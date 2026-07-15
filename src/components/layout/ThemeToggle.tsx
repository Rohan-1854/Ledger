"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  // Always starts false on both server and client (nothing sets the .dark class before
  // this mounts), so there's no hydration mismatch to guard against here.
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("ledger-theme");
    const initial = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", initial);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the initial theme can only be known after reading localStorage/matchMedia, which requires an effect
    setDark(initial);
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("ledger-theme", next ? "dark" : "light");
  };

  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="font-mono-data"
      style={{
        width: 30,
        height: 30,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 6,
        border: "1px solid var(--ledger-hairline)",
        background: "var(--ledger-panel)",
        color: "var(--ledger-text-muted)",
        cursor: "pointer",
        flexShrink: 0,
      }}
    >
      {dark ? <Sun size={14} /> : <Moon size={14} />}
    </button>
  );
}
