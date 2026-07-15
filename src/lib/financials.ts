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
};

export async function getFinancials(ticker: string): Promise<FinancialData | null> {
  const key = process.env.FMP_API_KEY;
  if (!key || !ticker) return null;

  try {
    const [profileRes, ratiosRes, growthRes] = await Promise.all([
      fetch(`${FMP_BASE}/profile?symbol=${ticker}&apikey=${key}`),
      fetch(`${FMP_BASE}/ratios-ttm?symbol=${ticker}&apikey=${key}`),
      fetch(`${FMP_BASE}/financial-growth?symbol=${ticker}&apikey=${key}`),
    ]);

    const [profile, ratios, growth] = await Promise.all([
      profileRes.json(),
      ratiosRes.json(),
      growthRes.json(),
    ]);

    return {
      profile: Array.isArray(profile) ? profile[0] ?? null : null,
      ratios: Array.isArray(ratios) ? ratios[0] ?? null : null,
      growth: Array.isArray(growth) ? growth[0] ?? null : null,
    };
  } catch (err) {
    console.error("FMP fetch failed:", err);
    return null;
  }
}