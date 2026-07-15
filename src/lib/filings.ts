type SecHit = {
  _id?: string;
  _source?: {
    ciks?: string[];
    display_names?: string[];
    form?: string;
    file_type?: string;
    file_date?: string;
    adsh?: string;
  };
};

export type Filing = { title: string; url: string; snippet: string };

// Turn an EDGAR full-text-search hit into a link to the actual filing document.
// _id looks like "0001045810-15-000036:listofregistrantssubsidiar.htm"; combined with the
// CIK it maps to https://www.sec.gov/Archives/edgar/data/{cik}/{adshNoDashes}/{filename}.
function buildFilingUrl(hit: SecHit): string {
  const cik = hit._source?.ciks?.[0];
  const id = hit._id ?? "";
  const [adshRaw, filename] = id.split(":");
  const adsh = (hit._source?.adsh ?? adshRaw ?? "").replace(/-/g, "");
  if (cik && adsh && filename) {
    const cikNum = String(Number(cik)); // strip leading zeros
    return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${adsh}/${filename}`;
  }
  // Fallback: the company's filing list on EDGAR.
  if (cik) {
    return `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-K`;
  }
  return "https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany";
}

export async function getFilings(companyName: string): Promise<Filing[]> {
  try {
    const res = await fetch(
      `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(companyName)}&forms=10-K,10-Q`,
      { headers: { "User-Agent": "Ledger Research Agent contact@example.com" } }
    );

    if (!res.ok) return [];

    const data = await res.json();
    const hits: SecHit[] = data?.hits?.hits ?? [];

    const filings = hits.map((hit) => {
      const name = hit._source?.display_names?.[0] ?? companyName;
      const form = hit._source?.form ?? "Filing";
      const date = hit._source?.file_date ? ` (${hit._source.file_date})` : "";
      return {
        title: `${name} — ${form}${date}`,
        url: buildFilingUrl(hit),
        snippet: form,
      };
    });

    // Distinct filings only (full-text search can return several exhibits per filing).
    const seen = new Set<string>();
    return filings.filter((f) => (seen.has(f.url) ? false : (seen.add(f.url), true))).slice(0, 5);
  } catch (err) {
    console.error("SEC EDGAR fetch failed:", err);
    return [];
  }
}
