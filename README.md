# Ledger — AI Investment Committee

An AI agent that takes a company name, researches it in real time, and decides whether to
INVEST, PASS, or WATCH — with fully cited, fact-grounded reasoning behind the call.



\*\*Live demo:\*\* https://ledger-rho-opal.vercel.app

\*\*GitHub repo:\*\* https://github.com/Rohan-1854/Ledger


## Overview

Ledger simulates a real investment committee rather than a single chatbot answering a question.
Given a company name (and optional ticker), it runs a 7-node LangGraph pipeline: a Data Collector
gathers live news, financials, and SEC filings; a Fact Extractor turns that raw research into a
numbered, verifiable Fact Sheet (numeric facts are computed directly from financial API data in
code — never hallucinated by the LLM); a Bull Analyst and Bear Analyst independently argue
opposing cases, citing fact IDs like \[F5] for every claim; a Risk Officer checks citation coverage
and flags weak arguments or thin data (looping the research back if needed, capped at 2 retries);
a Macro Strategist adds sector context; and a Chief Investment Officer synthesizes everything into
a final verdict with a computed (not guessed) confidence score. Every past verdict is persisted to
a database and shown in a Track Record dashboard.

## How to run it

Prerequisites: Node.js 18+, npm.

1. Clone/unzip the project and install dependencies:
npm install
2. Copy .env.example to .env.local and fill in your API keys:

   * GROQ\_API\_KEY        — free at https://console.groq.com
   * TAVILY\_API\_KEY      — free tier at https://tavily.com (1,000 searches/month)
   * FMP\_API\_KEY         — free tier at https://financialmodelingprep.com
   * DATABASE\_URL        — leave as file:./dev.db for local SQLite
   * GROQ\_MODEL          — optional; defaults to openai/gpt-oss-120b, falling back automatically
     if Groq retires a model
3. Set up the database (works for both the local file and a hosted Turso DB):
npm run db:migrate
4. Run the dev server:
npm run dev
(Both `dev` and `build` pass `--webpack` instead of using Turbopack, due to a known Windows-specific
Turbopack + Tailwind v4 / next/font bug that breaks glob and font resolution; Webpack avoids it
entirely with no functional downside at this project size.)
5. Open http://localhost:3000, type a company name (the ticker is looked up for you), and click
"Analyze."

### Deploying (Vercel + Turso)

SQLite files don't persist on serverless hosts, so production uses a free hosted
[Turso](https://turso.tech) database (libSQL, SQLite-compatible):

1. `turso db create ledger` then `turso db show ledger --url` and `turso db tokens create ledger`
2. In Vercel → Project → Settings → Environment Variables, set `DATABASE_URL` (the `libsql://…`
   URL), `DATABASE_AUTH_TOKEN`, plus `GROQ_API_KEY`, `TAVILY_API_KEY`, `FMP_API_KEY`.
3. Create the tables once from your machine:
   `DATABASE_URL=libsql://… DATABASE_AUTH_TOKEN=… npm run db:migrate`
4. Redeploy.

If the database is unreachable, research still works; only the Track Record is hidden.

## How it works

Architecture: Next.js (App Router) for both frontend and backend, LangGraph.js for orchestration,
Groq (gpt-oss-120b by default, configurable) as the LLM, Tavily for web search, Financial Modeling Prep for fundamentals,
and SEC EDGAR's full-text search API for filings. Results stream to the browser via Server-Sent
Events so the UI updates node-by-node instead of waiting for the whole pipeline to finish.

Pipeline (see src/agents/graph.ts):
dataCollector -> factExtractor -> \[bullAgent, bearAgent] (parallel) -> riskOfficer
-> (loop back to dataCollector if data is thin, max 2 retries)
-> macroStrategist -> cio -> persisted to SQLite via Prisma

Frontend: a live React Flow diagram (src/components/graph/ResearchFloor.tsx) visualizes the
pipeline as it runs — each node shows a real idle/active/done state (derived from the graph's own
dependency edges), the in-flight node pulses, edges animate a "flow" toward it, and any finished
node can be clicked to open an inspector drawer showing that agent's raw output. A "Case File"
component (src/components/memo/CaseFile.tsx) presents the verdict as a progressively-declassified
document — each section starts redacted and reveals itself as that agent finishes, with the final
decision landing as a rubber-stamp badge.

Built for non-investors:
* **No ticker needed**: type "Coca-Cola" or "Google" and the company is looked up automatically
(src/lib/symbol.ts), with live autocomplete as you type. ETFs, OTC shells and look-alike names are
filtered out, and private companies (OpenAI, Stripe) correctly run on news alone.
* **"The short version"**: every verdict opens with a jargon-free summary and an explanation of
what the confidence score means. Each financial fact (P/E, beta, margins…) carries a one-line
"What this means" note.
* **Shareable links**: "Share link" copies a `/?case=<id>` URL that opens that case file for anyone.
* Plain progress messages ("Step 3 of 7: The skeptic is building the case against…"), a Stop
button, one-click example companies, and friendly, retryable error messages.

Reliability and safety:
* Per-IP rate limits on research, challenge and search, so a public deployment can't drain API quotas.
* Input validation; the LLM's verdict is coerced to INVEST/PASS/WATCH; one failing data source
no longer sinks the run.
* The Risk Officer also flags citations to fact IDs that don't exist in the Fact Sheet.
* Automatic Groq model fallback (a retired model previously broke every run).

Interactive features:
* **Download PDF** — any completed Case File exports to a styled PDF (src/lib/pdf/CaseFilePDF.tsx),
generated entirely client-side via @react-pdf/renderer (no server round-trip).
* **Challenge the verdict** — push back on the committee with an objection and the CIO reconsiders
it against the original Fact Sheet, revising the decision and confidence (or standing firm) and
appending a "Committee Addendum" (src/components/memo/ChallengeThread.tsx, src/app/api/challenge).
Each challenge is persisted and shown alongside the original verdict in the Track Record.
* **Track Record dashboard** — a decision-mix donut and a confidence-over-time chart (Recharts),
filter/search controls, and clickable rows that open a full historical Case File in a modal
(src/components/track-record/), including that run's persisted challenges and its own PDF export.
* **Dark mode** — a second "ink dossier" palette (not an inverted default) that follows the OS
preference by default and persists an explicit choice to localStorage.

## Key decisions \& trade-offs

* Adversarial Bull/Bear agents are kept fully independent (neither sees the other's output) to get
a purer adversarial signal, rather than letting Bear directly rebut Bull's specific points.
* Fact grounding: numeric facts (P/E, market cap, growth rates) are computed directly in code from
the FMP API response, never passed through the LLM — this was the single highest-value change
for trustworthiness, since it guarantees those numbers can't be hallucinated. Qualitative facts
are LLM-extracted but must cite which news article they came from.
* Confidence is computed, not LLM-guessed: it's a function of data completeness (do we have real
financials? enough news? filings?) minus a penalty per risk flag raised. This was a deliberate
choice to make the confidence score mean something concrete rather than being LLM vibes.
* The Risk Officer runs one fully deterministic (non-LLM) check — counting what fraction of Bull/
Bear sentences actually contain a fact citation via regex — as a cheap, reliable trust signal
that doesn't depend on the LLM grading itself.
* SQLite was chosen for simplicity within the 7-day window; it does not persist on serverless
hosts like Vercel between deployments (documented under "What I'd improve").
* Left out: user accounts/multi-tenancy (single-user tool by design), PDF export (planned but not
completed in the time available), and embedded database replication for production persistence.

## Example runs

**Tesla (TSLA)** — WATCH, 69% confidence. Bull case cited free cash flow growth of 73.7% \[F11] and
a healthy current ratio of 2.04 \[F8]; Bear case cited a P/E of 338.8x \[F5] and net income down
46.8% YoY \[F10]. Risk Officer flagged overvaluation and high volatility (beta 1.802). Full run
available in the chat transcript / terminal logs included with this submission.

**Palantir (PLTR)** — WATCH, 69% confidence. Bull case cited 56.2% YoY revenue growth \[F9] and a
43.7% net profit margin \[F6]; Bear case cited a P/E of 132.1x \[F5] and high beta volatility (1.562)
\[F3]. Catalysts flagged: Q2 2026 earnings, resolution of a London police contract dispute.

## What I would improve with more time

* Move the in-memory rate limiter to a shared store (e.g. Upstash Redis) so limits hold across
serverless instances.
* Cache/dedupe identical company requests within a short window to reduce redundant API calls.
* Stream the CIO's re-deliberation during a "Challenge" the same way the initial run streams,
rather than returning the revised verdict in a single response.

(PDF export of a Case File and the "Challenge the verdict" interaction were originally listed here
as future work — both are now implemented; see "How it works" above.)

## AI usage disclosure

This project was built in close collaboration with Claude (Anthropic), used throughout for
architecture design, debugging (including a Windows Turbopack/Tailwind bug and several Prisma 7
driver-adapter API changes), and iterative code review. Full chat transcript included per the
assignment's bonus criteria, where applicable.

