// Company name -> stock ticker resolution, so people don't need to know tickers.
// Well-known companies are matched locally (src/lib/popular.ts); everything else goes to FMP's
// search endpoints, keeping only primary US listings (e.g. "AAPL" on NASDAQ, not "APC.DE").

import { POPULAR } from "./popular";

const FMP_BASE = "https://financialmodelingprep.com/stable";
const US_EXCHANGES = new Set(["NASDAQ", "NYSE", "AMEX", "NYSE ARCA", "NYSEARCA"]);

// Funds and ETFs often borrow famous names ("OpenAI Lab Ecosystem ETF"); they're never what
// someone means by a company.
const FUND_PATTERN =
  /\b(ETFs?|ETNs?|Funds?|Index|Portfolio|ProShares|iShares|Direxion|SPDR|Leveraged|Ultra|[23]x)\b/i;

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
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isUS = (m: SymbolMatch) => US_EXCHANGES.has(m.exchange.toUpperCase());

/** Does `q` start a word in `text`? ("micros" matches "Microsoft Corporation"). */
function startsWord(text: string, q: string): boolean {
  return new RegExp(`(^|[\\s,.(&-])${escapeRegex(q)}`, "i").test(text);
}

function popularMatches(q: string): SymbolMatch[] {
  const query = q.toLowerCase();
  const exact: SymbolMatch[] = [];
  const prefix: SymbolMatch[] = [];
  for (const c of POPULAR) {
    const names = [c.name, ...(c.aka ?? [])];
    const m = { symbol: c.symbol, name: c.name, exchange: c.exchange };
    if (c.symbol.toLowerCase() === query || names.some((n) => normName(n) === query)) exact.push(m);
    else if (names.some((n) => startsWord(normName(n), query))) prefix.push(m);
  }
  return [...exact, ...prefix];
}

function rank(matches: SymbolMatch[], query: string): SymbolMatch[] {
  const q = query.trim().toLowerCase();
  const score = (m: SymbolMatch) => {
    let s = 0;
    if (isUS(m)) s += 100;
    if (!m.symbol.includes(".")) s += 20; // primary listings rarely carry a suffix
    if (m.symbol.toLowerCase() === q) s += 60;
    if (normName(m.name).startsWith(q)) s += 30;
    s -= normName(m.name).length / 100;
    return s;
  };
  return [...matches].sort((a, b) => score(b) - score(a));
}

/** Search for companies by name or ticker, best match first. */
export async function searchCompanies(query: string, limit = 6): Promise<SymbolMatch[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const local = popularMatches(q);
  let remote: SymbolMatch[] = [];
  if (local.length < limit) {
    // The symbol search only helps when the input could be a ticker; skipping it otherwise
    // halves API usage.
    const looksLikeTicker = /^[A-Za-z.\-]{1,6}$/.test(q);
    const [byName, bySymbol] = await Promise.all([
      fmpSearch("search-name", q),
      looksLikeTicker ? fmpSearch("search-symbol", q) : Promise.resolve([]),
    ]);
    remote = rank([...byName, ...bySymbol], q).filter((m) => !FUND_PATTERN.test(m.name));
    // Hide foreign/OTC duplicates when a US listing of the same company exists.
    const usNames = new Set(remote.filter(isUS).map((m) => normName(m.name)));
    remote = remote.filter((m) => isUS(m) || !usNames.has(normName(m.name)));
    // Keep foreign listings only if nothing US-listed matched at all.
    if (remote.some(isUS)) remote = remote.filter(isUS);
  }

  const seen = new Set<string>();
  return [...local, ...remote]
    .filter((m) => (seen.has(m.symbol) ? false : (seen.add(m.symbol), true)))
    .slice(0, limit);
}

/** Best-guess ticker for a company name, or null for private / unknown companies. */
export async function resolveTicker(companyName: string): Promise<SymbolMatch | null> {
  const q = companyName.trim().toLowerCase();
  if (q.length < 2) return null;

  const [popular] = popularMatches(q);
  if (popular) return popular;

  const candidates = (await searchCompanies(companyName, 6)).filter(isUS);

  // People type names, so a name match wins over a ticker match ("Ford" is Ford Motor (F), not
  // Forward Industries (FORD)). The whole query must start a word in the name, otherwise
  // private companies ("OpenAI", "Stripe") would be matched to some unrelated listing.
  const wholeWord = new RegExp(`(^|[\\s,.(&-])${escapeRegex(q)}\\b`, "i");
  return (
    candidates.find((m) => wholeWord.test(normName(m.name))) ??
    candidates.find((m) => m.symbol.toLowerCase() === q) ??
    null
  );
}
