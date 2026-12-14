import { StateGraph, Annotation, END, START } from "@langchain/langgraph";
import { askLLM, tavilyClient } from "@/lib/clients";
import { getFinancials, type FinancialData } from "@/lib/financials";
import { getFilings } from "@/lib/filings";
import { formatFactSheet, citationCoverage, unknownCitations, computeConfidence, safeJsonParse, asDecision, FINANCIALS_UNAVAILABLE_NOTE, stripMarkdown } from "@/lib/committee";
import { resolveTicker } from "@/lib/symbol";

// ---------- State Definition ----------
const LedgerAnnotation = Annotation.Root({
  companyName: Annotation<string>,
  ticker: Annotation<string | undefined>,

  newsResults: Annotation<{ title: string; url: string; content: string }[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  financialData: Annotation<FinancialData | null>({ reducer: (_, next) => next, default: () => null }),
  filingsData: Annotation<{ title: string; url: string; snippet: string }[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),

  factSheet: Annotation<{ id: string; statement: string; source: string }[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),

  bullCase: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  bearCase: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  riskFlags: Annotation<string[]>({ reducer: (_, next) => next, default: () => [] }),
  macroContext: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),

  needsMoreResearch: Annotation<boolean>({ reducer: (_, next) => next, default: () => false }),
  researchLoopCount: Annotation<number>({ reducer: (_, next) => next, default: () => 0 }),

  decision: Annotation<"INVEST" | "PASS" | "WATCH" | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  confidence: Annotation<number>({ reducer: (_, next) => next, default: () => 0 }),
  thesis: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  plainSummary: Annotation<string>({ reducer: (_, next) => next, default: () => "" }),
  catalysts: Annotation<string[]>({ reducer: (_, next) => next, default: () => [] }),
  sources: Annotation<{ title: string; url: string }[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
});

export type LedgerState = typeof LedgerAnnotation.State;
type State = LedgerState;

// ---------- Node 1: Data Collector ----------
async function dataCollector(state: State) {
  const query = state.needsMoreResearch
    ? `${state.companyName} latest earnings risks controversy ${new Date().getFullYear()}`
    : `${state.companyName} investment overview news`;

  // Most people don't know tickers: look one up from the company name on the first pass.
  // Private companies simply won't match, and the pipeline continues on news alone.
  let ticker = state.ticker;
  if (!ticker && state.researchLoopCount === 0) {
    ticker = (await resolveTicker(state.companyName))?.symbol;
  }

  // Each source fails independently: one flaky API shouldn't sink the whole run.
  const [newsRes, financials, filings] = await Promise.all([
    tavilyClient.search(query, { max_results: 6, include_raw_content: false }).catch((err: unknown) => {
      console.error("Tavily search failed:", err);
      return null;
    }),
    ticker ? getFinancials(ticker) : Promise.resolve(null),
    getFilings(state.companyName),
  ]);

  const newsResults = (newsRes?.results ?? []).map((r: { title: string; url: string; content?: string }) => ({
    title: r.title,
    url: r.url,
    content: r.content?.slice(0, 500) ?? "",
  }));

  return {
    ticker,
    newsResults: dedupeByUrl([...state.newsResults, ...newsResults]),
    // Keep earlier good data if a retry pass couldn't fetch it.
    financialData: financials?.profile ? financials : state.financialData ?? financials,
    filingsData: dedupeByUrl([...state.filingsData, ...filings]),
    needsMoreResearch: false,
  };
}

// ---------- Node 2: Fact Extractor ----------
// Numeric facts come straight from FMP data in code (zero LLM involvement, cannot be hallucinated).
// Qualitative facts are extracted by the LLM but must be traceable to a specific news source.
async function factExtractor(state: State) {
  const facts: { id: string; statement: string; source: string }[] = [];
  let counter = 1;

  const fd = state.financialData;
  if (fd?.profile) {
    facts.push({ id: `F${counter++}`, statement: `Market cap: $${formatNumber(fd.profile.marketCap)}`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Stock price: $${fd.profile.price} (52-week range: ${fd.profile.range})`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Beta (volatility vs market): ${fd.profile.beta}`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Sector: ${fd.profile.sector}, Industry: ${fd.profile.industry}`, source: "FMP financial data" });
  }
  if (fd?.ratios) {
    facts.push({ id: `F${counter++}`, statement: `P/E ratio (TTM): ${fd.ratios.priceToEarningsRatioTTM?.toFixed(1)}x`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Net profit margin (TTM): ${(fd.ratios.netProfitMarginTTM * 100).toFixed(1)}%`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Debt-to-equity ratio (TTM): ${fd.ratios.debtToEquityRatioTTM?.toFixed(2)}`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Current ratio (TTM): ${fd.ratios.currentRatioTTM?.toFixed(2)}`, source: "FMP financial data" });
  }
  if (fd?.growth) {
    facts.push({ id: `F${counter++}`, statement: `Revenue growth (YoY): ${(fd.growth.revenueGrowth * 100).toFixed(1)}%`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Net income growth (YoY): ${(fd.growth.netIncomeGrowth * 100).toFixed(1)}%`, source: "FMP financial data" });
    facts.push({ id: `F${counter++}`, statement: `Free cash flow growth (YoY): ${(fd.growth.freeCashFlowGrowth * 100).toFixed(1)}%`, source: "FMP financial data" });
  }

  if (!fd?.profile) {
    const statement = fd?.unavailable
      ? FINANCIALS_UNAVAILABLE_NOTE
      : state.ticker
        ? `No financial figures were found for ticker ${state.ticker}.`
        : "No verified financial data: this looks like a private company, so the analysis relies on news.";
    facts.push({ id: `F${counter++}`, statement, source: "System note" });
  }

  const newsForExtraction = state.newsResults
    .slice(0, 6)
    .map((n, i) => `[${i}] ${n.title}: ${n.content}`)
    .join("\n");

  const raw = await askLLM({
    system: `Extract up to 6 concrete, verifiable factual claims from the news snippets below.
Respond ONLY in JSON: { "facts": [{ "statement": string, "sourceIndex": number }] }
Each "statement" must be a short, neutral factual claim (not an opinion). 
"sourceIndex" must match the [N] index of the news item it came from.
Do NOT invent facts not present in the text. Do NOT include opinions or predictions, only stated facts.`,
    user: newsForExtraction || "No news available.",
    jsonMode: true,
    temperature: 0.1,
  });

  const parsed = safeJsonParse<{ facts: { statement: string; sourceIndex: number }[] }>(raw, { facts: [] });

  for (const f of parsed.facts ?? []) {
    const sourceItem = state.newsResults[f.sourceIndex];
    if (sourceItem) {
      facts.push({ id: `F${counter++}`, statement: f.statement, source: sourceItem.title });
    }
  }

  return { factSheet: facts };
}

// ---------- Node 3: Bull Agent ----------
async function bullAgent(state: State) {
  const factSheetText = formatFactSheet(state.factSheet);
  const output = await askLLM({
    system: `You are an aggressive but rigorous bull-case equity analyst on an investment committee.
Build the STRONGEST possible case FOR investing, using ONLY the numbered Fact Sheet provided below.
Every claim you make MUST cite a fact ID in brackets, e.g. "Revenue grew 16% [F3]."
Do NOT introduce any number, statistic, or claim that is not in the Fact Sheet.
Do not mention risks. Keep it to 150-200 words. Write plain text: no Markdown, no ** or # characters.`,
    user: `Company: ${state.companyName}\n\nFact Sheet:\n${factSheetText}`,
    temperature: 0.4,
  });
  return { bullCase: stripMarkdown(output) };
}

// ---------- Node 4: Bear Agent ----------
async function bearAgent(state: State) {
  const factSheetText = formatFactSheet(state.factSheet);
  const output = await askLLM({
    system: `You are a skeptical, adversarial short-seller analyst on an investment committee.
Build the STRONGEST possible case AGAINST investing, using ONLY the numbered Fact Sheet provided below.
Every claim you make MUST cite a fact ID in brackets, e.g. "P/E of 338x [F5] signals overvaluation."
Do NOT introduce any number, statistic, or claim that is not in the Fact Sheet.
Do not mention positives. Keep it to 150-200 words. Write plain text: no Markdown, no ** or # characters.`,
    user: `Company: ${state.companyName}\n\nFact Sheet:\n${factSheetText}`,
    temperature: 0.4,
  });
  return { bearCase: stripMarkdown(output) };
}

// ---------- Node 5: Risk Officer ----------
async function riskOfficer(state: State) {
  const bullCitationRatio = citationCoverage(state.bullCase);
  const bearCitationRatio = citationCoverage(state.bearCase);

  const raw = await askLLM({
    system: `You are the Risk & Compliance Officer on an investment committee. Review the research quality below.
Respond ONLY in JSON: { "flags": string[], "dataIsThin": boolean }.
"flags" = specific weaknesses, gaps, or red flags in the data or arguments (max 4, short phrases).
"dataIsThin" = true ONLY if research is genuinely insufficient (e.g. no financials AND no recent news) to make a real decision.`,
    user: `Company: ${state.companyName}\n\nFact Sheet:\n${formatFactSheet(state.factSheet)}\n\nBull case:\n${state.bullCase}\n\nBear case:\n${state.bearCase}`,
    jsonMode: true,
    temperature: 0.2,
  });

  const parsed = safeJsonParse(raw, { flags: [] as string[], dataIsThin: false });
  const flags = (Array.isArray(parsed.flags) ? parsed.flags : []).slice(0, 4);

  // Deterministic check that every cited [F#] actually exists in the Fact Sheet.
  const validIds = new Set(state.factSheet.map((f) => f.id));
  const phantom = [
    ...new Set([...unknownCitations(state.bullCase, validIds), ...unknownCitations(state.bearCase, validIds)]),
  ];
  if (phantom.length) flags.push(`Cites facts that don't exist: ${phantom.join(", ")}`);

  if (bullCitationRatio < 0.5) flags.push("Bull case has weak fact-sheet citation coverage");
  if (bearCitationRatio < 0.5) flags.push("Bear case has weak fact-sheet citation coverage");

  return {
    riskFlags: flags,
    // At most one extra research pass: each pass costs 4 more LLM calls against a small daily quota.
    needsMoreResearch: !!parsed.dataIsThin && state.researchLoopCount < 1,
    researchLoopCount: state.researchLoopCount + 1,
  };
}

// ---------- Node 6: Macro Strategist ----------
async function macroStrategist(state: State) {
  const output = await askLLM({
    system: `You are a macro strategist on an investment committee. In 2-3 sentences, add sector-level
or macroeconomic context relevant to this company's industry (rates, regulation, sector trends, competitive landscape)
that the bull/bear analysts wouldn't have considered in isolation. This is general context, not required to cite fact IDs.`,
    user: `Company: ${state.companyName}\n\nBull case:\n${state.bullCase}\n\nBear case:\n${state.bearCase}`,
    temperature: 0.4,
  });
  return { macroContext: stripMarkdown(output) };
}

// ---------- Node 7: CIO Synthesis ----------
async function cio(state: State) {
  const dataCompleteness = computeDataCompleteness(state);

  const raw = await askLLM({
    system: `You are the Chief Investment Officer making the final call. Weigh the bull case, bear case,
risk flags, and macro context. Respond ONLY in JSON with this exact shape:
{
  "decision": "INVEST" | "PASS" | "WATCH",
  "thesis": string (3-4 sentences, your own synthesized reasoning, citing fact IDs like [F2] where relevant),
  "catalysts": string[] (max 3, specific near-term events/triggers that would move this decision),
  "plainSummary": string (2-3 short sentences for someone who has never invested: what the company does,
    the main reason for the verdict, and the biggest risk. No jargon, no fact IDs, no ratios; explain any
    number in everyday words, e.g. "the stock is priced very high compared to the profit it makes")
}
Do not include a confidence number, it will be computed separately.
Today's date is ${new Date().toISOString().slice(0, 10)}: catalysts must be upcoming events, never past ones.`,
    user: `Company: ${state.companyName}

Fact Sheet:
${formatFactSheet(state.factSheet)}

Bull case:
${state.bullCase}

Bear case:
${state.bearCase}

Risk flags:
${state.riskFlags.join(", ") || "None identified"}

Macro context:
${state.macroContext}`,
    jsonMode: true,
    temperature: 0.3,
  });

  const parsed = safeJsonParse(raw, {
    decision: "WATCH" as const,
    thesis: "Insufficient data to reach a confident synthesis.",
    catalysts: [] as string[],
    plainSummary: "",
  });

  const confidence = computeConfidence(dataCompleteness, state.riskFlags.length);

  const sources = dedupeByUrl([
    ...state.newsResults.map((n) => ({ title: n.title, url: n.url })),
    ...state.filingsData.map((f) => ({ title: f.title, url: f.url })),
  ]);

  return {
    decision: asDecision(parsed.decision),
    confidence,
    thesis: typeof parsed.thesis === "string" ? stripMarkdown(parsed.thesis) : "",
    plainSummary: typeof parsed.plainSummary === "string" ? stripMarkdown(parsed.plainSummary) : "",
    catalysts: (Array.isArray(parsed.catalysts) ? parsed.catalysts : []).slice(0, 3).map((c: unknown) => stripMarkdown(String(c))),
    sources,
  };
}

// ---------- Helpers ----------
function computeDataCompleteness(state: State): number {
  let score = 0;
  if (state.financialData?.profile) score += 0.4;
  if (state.financialData?.ratios) score += 0.2;
  if (state.newsResults.length >= 4) score += 0.25;
  if (state.filingsData.length >= 1) score += 0.15;
  return Math.min(score, 1);
}

function formatNumber(n: number): string {
  if (!n) return "N/A";
  if (n >= 1e12) return (n / 1e12).toFixed(2) + "T";
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  return n.toString();
}

function dedupeByUrl<T extends { url: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

// ---------- Conditional Edge ----------
function routeAfterRiskOfficer(state: State): "dataCollector" | "macroStrategist" {
  return state.needsMoreResearch ? "dataCollector" : "macroStrategist";
}

// ---------- Build the Graph ----------
export function buildLedgerGraph() {
  const graph = new StateGraph(LedgerAnnotation)
    .addNode("dataCollector", dataCollector)
    .addNode("factExtractor", factExtractor)
    .addNode("bullAgent", bullAgent)
    .addNode("bearAgent", bearAgent)
    .addNode("riskOfficer", riskOfficer)
    .addNode("macroStrategist", macroStrategist)
    .addNode("cio", cio)

    .addEdge(START, "dataCollector")
    .addEdge("dataCollector", "factExtractor")
    .addEdge("factExtractor", "bullAgent")
    .addEdge("factExtractor", "bearAgent")
    .addEdge("bullAgent", "riskOfficer")
    .addEdge("bearAgent", "riskOfficer")
    .addConditionalEdges("riskOfficer", routeAfterRiskOfficer, {
      dataCollector: "dataCollector",
      macroStrategist: "macroStrategist",
    })
    .addEdge("macroStrategist", "cio")
    .addEdge("cio", END);

  return graph.compile();
}
