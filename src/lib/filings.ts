export async function getFilings(companyName: string) {
  try {
    const url = `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(
      companyName
    )}&forms=10-K,10-Q&dateRange=custom&startdt=2024-01-01&enddt=2026-07-10`;

    const res = await fetch(
      `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(companyName)}&forms=10-K,10-Q`,
      { headers: { "User-Agent": "Ledger Research Agent contact@example.com" } }
    );

    if (!res.ok) return [];

    const data = await res.json();
    const hits = data?.hits?.hits ?? [];

    return hits.slice(0, 5).map((hit: any) => ({
      title: hit._source?.display_names?.[0] ?? companyName,
      url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany`,
      snippet: hit._source?.file_type ?? "Filing",
    }));
  } catch (err) {
    console.error("SEC EDGAR fetch failed:", err);
    return [];
  }
}