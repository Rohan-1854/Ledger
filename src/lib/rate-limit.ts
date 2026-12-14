// Small fixed-window, per-IP rate limiter. In-memory, so on serverless hosts it is
// best-effort (each warm instance keeps its own counts) — but it stops casual abuse
// from burning through the Groq / Tavily / FMP quotas on a public deployment.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "local";
}

/** Returns null if allowed, or the number of seconds until the caller may retry. */
export function rateLimit(key: string, limit: number, windowMs: number): number | null {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  if (bucket.count >= limit) return Math.ceil((bucket.resetAt - now) / 1000);
  bucket.count++;
  return null;
}

export function tooManyRequests(retryAfter: number): Response {
  const minutes = Math.max(1, Math.ceil(retryAfter / 60));
  return Response.json(
    { error: `You're going a bit fast — please try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.` },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}
