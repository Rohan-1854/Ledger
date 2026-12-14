import { searchCompanies } from "@/lib/symbol";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

// Company autocomplete: GET /api/search?q=nvid -> [{ symbol, name, exchange }]
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return Response.json({ results: [] });

  const retryAfter = rateLimit(`search:${clientIp(req)}`, 60, 60 * 1000);
  if (retryAfter !== null) return tooManyRequests(retryAfter);

  const results = await searchCompanies(q, 6);
  return Response.json({ results }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
