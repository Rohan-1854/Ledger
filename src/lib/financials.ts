const FMP_BASE = "https://financialmodelingprep.com/stable";

export type FinancialProfile = {
  marketCap: number;
  price: number;
  range: string;
  beta: number;
  sector: string;
  industry: string;
};

export type FinancialRatios = {
  priceToEarningsRatioTTM: number;
  netProfitMarginTTM: number;
  debtToEquityRatioTTM: number;
  currentRatioTTM: number;
};

export type FinancialGrowth = {
  revenueGrowth: number;
  netIncomeGrowth: number;
  freeCashFlowGrowth: number;
};

export type FinancialData = {
  profile: FinancialProfile | null;
  ratios: FinancialRatios | null;
  growth: FinancialGrowth | null;
  /** Set when the provider failed (e.g. its daily limit), as opposed to the ticker having no data. */
  unavailable?: "limit" | "error";
};

// FMP's free tier allows ~250 requests/day and each lookup costs 3, so keep results for a few
// hours per server instance.
const CACHE_MS = 6 * 3600_000;
const cache = new Map<string, { at: number; data: FinancialData }>();

/** FMP reports errors (including "Limit Reach") as an object instead of the usual array. */
function fmpError(body: unknown): string | null {
  if (body && !Array.isArray(body) && typeof body === "object" && "Error Message" in body) {
    return String((body as Record<string, unknown>)["Error Message"]);
  }
  return null;
}

export async function getFinancials(ticker: string): Promise<FinancialData | null> {
  const key = process.env.FMP_API_KEY;
  if (!key || !ticker) return null;

  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;

  try {
    const urls = [
      `${FMP_BASE}/profile?symbol=${encodeURIComponent(ticker)}&apikey=${key}`,
      `${FMP_BASE}/ratios-ttm?symbol=${encodeURIComponent(ticker)}&apikey=${key}`,
      `${FMP_BASE}/financial-growth?symbol=${encodeURIComponent(ticker)}&apikey=${key}`,
    ];
    const [profile, ratios, growth] = await Promise.all(
      urls.map((u) => fetch(u, { signal: AbortSignal.timeout(10_000) }).then((r) => r.json()))
    );

    const error = fmpError(profile) ?? fmpError(ratios) ?? fmpError(growth);
    if (error) {
      console.error(`FMP unavailable for ${ticker}: ${error}`);
      return { profile: null, ratios: null, growth: null, unavailable: /limit/i.test(error) ? "limit" : "error" };
    }

    const data: FinancialData = {
      profile: Array.isArray(profile) ? profile[0] ?? null : null,
      ratios: Array.isArray(ratios) ? ratios[0] ?? null : null,
      growth: Array.isArray(growth) ? growth[0] ?? null : null,
    };
    cache.set(ticker, { at: Date.now(), data });
    return data;
  } catch (err) {
    console.error("FMP fetch failed:", err);
    return { profile: null, ratios: null, growth: null, unavailable: "error" };
  }
}