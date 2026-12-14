// Company name -> stock ticker resolution, so people don't need to know tickers.
// Uses FMP's search endpoints and prefers primary US listings over foreign duplicates
// (e.g. "AAPL" on NASDAQ over "APC.DE" on XETRA).

const FMP_BASE = "https://financialmodelingprep.com/stable";
const US_EXCHANGES = new Set(["NASDAQ", "NYSE", "AMEX", "NYSE ARCA", "NYSEARCA"]);

export type SymbolMatch = {
  symbol: string;
  name: string;
  exchange: string;
};

type FmpSearchRow = {
  symbol?: string;
  name?: string;
  exchange?: string;
  exchangeShortName?: string;
};

async function fmpSearch(endpoint: "search-name" | "search-symbol", query: string): Promise<SymbolMatch[]> {
  const key = process.env.FMP_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch(
      `${FMP_BASE}/${endpoint}?query=${encodeURIComponent(query)}&limit=25&apikey=${key}`,
      { signal: AbortSignal.timeout(6000) }
    );
    if (!res.ok) return [];
    const rows: unknown = await res.json();
    if (!Array.isArray(rows)) return [];
    return (rows as FmpSearchRow[])
      .filter((r) => r.symbol && r.name)
      .map((r) => ({
        symbol: r.symbol!,
        name: r.name!,
        exchange: r.exchange ?? r.exchangeShortName ?? "",
      }));
  } catch {
    return [];
  }
}

// "The Coca-Cola Company" should match "coca" as well as "Coca-Cola Consolidated" does.
const normName = (name: string) => name.toLowerCase().replace(/^the\s+/, "");

function rank(matches: SymbolMatch[], query: string): SymbolMatch[] {
  const q = query.trim().toLowerCase();
  const score = (m: SymbolMatch) => {
    let s = 0;
    if (US_EXCHANGES.has(m.exchange.toUpperCase())) s += 100;
    if (!m.symbol.includes(".")) s += 20; // primary listings rarely carry a suffix
    if (m.symbol.toLowerCase() === q) s += 60;
    if (normName(m.name).startsWith(q)) s += 30;
    s -= normName(m.name).length / 100; // prefer "Apple Inc." over "Apple Hospitality REIT..."
    return s;
  };
  const seen = new Set<string>();
  return [...matches]
    .sort((a, b) => score(b) - score(a))
    .filter((m) => (seen.has(m.symbol) ? false : (seen.add(m.symbol), true)));
}

// Funds and ETFs often borrow famous names ("OpenAI Lab Ecosystem ETF"); they're never what
// someone means by a company.
const FUND_PATTERN = /\b(ETF|ETN|Fund|Index|Portfolio|ProShares|iShares|Direxion|SPDR|Leveraged|Ultra|[23]x)\b/i;

// Brand names people use that differ from the listed company's name.
const ALIASES: Record<string, string> = {
  google: "GOOGL",
  facebook: "META",
  instagram: "META",
  whatsapp: "META",
  youtube: "GOOGL",
  "coca cola": "KO",
  coke: "KO",
  walmart: "WMT",
  berkshire: "BRK-B",
};

/** Search for companies by name or ticker, best US match first. */
export async function searchCompanies(query: string, limit = 6): Promise<SymbolMatch[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const alias = ALIASES[q.toLowerCase()];
  const [byName, bySymbol, byAlias] = await Promise.all([
    fmpSearch("search-name", q),
    fmpSearch("search-symbol", q),
    alias ? fmpSearch("search-symbol", alias) : Promise.resolve([]),
  ]);
  const ranked = rank([...byName, ...bySymbol], q).filter((m) => !FUND_PATTERN.test(m.name));
  const aliasHit = byAlias.find((m) => m.symbol === alias);
  return (aliasHit ? [aliasHit, ...ranked.filter((m) => m.symbol !== alias)] : ranked).slice(0, limit);
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Best-guess ticker for a company name, or null for private / unknown companies. */
export async function resolveTicker(companyName: string): Promise<SymbolMatch | null> {
  const q = companyName.trim().toLowerCase();
  const alias = ALIASES[q];
  const candidates = await searchCompanies(companyName, 6);

  if (alias) {
    const hit = candidates.find((m) => m.symbol === alias);
    if (hit) return hit;
  }

  // Only major US exchanges: OTC listings are mostly foreign duplicates or tiny/bankrupt
  // shells that happen to share a word with the query ("Stripe" -> "Pinstripes").
  const listed = candidates.filter((m) => US_EXCHANGES.has(m.exchange.toUpperCase()));

  // People type names, so a name match wins over a ticker match ("Ford" is Ford Motor (F),
  // not Forward Industries (FORD)). The query must start a word in the name, otherwise private
  // companies ("OpenAI", "Stripe") would be matched to some unrelated listing.
  const startsWord = new RegExp(`(^|[\\s,.(-])${escapeRegex(q)}\\b`, "i");
  return (
    listed.find((m) => startsWord.test(normName(m.name))) ??
    listed.find((m) => m.symbol.toLowerCase() === q) ??
    null
  );
}
