import { describe, expect, it } from "vitest";
import { clientIp, rateLimit, tooManyRequests } from "@/lib/rate-limit";

describe("rateLimit", () => {
  it("allows up to the limit, then blocks with a retry time", () => {
    const key = `test-${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(rateLimit(key, 3, 60_000)).toBeNull();
    const retry = rateLimit(key, 3, 60_000);
    expect(retry).toBeGreaterThan(0);
    expect(retry).toBeLessThanOrEqual(60);
  });

  it("tracks each caller separately", () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    rateLimit(a, 1, 60_000);
    expect(rateLimit(a, 1, 60_000)).not.toBeNull();
    expect(rateLimit(b, 1, 60_000)).toBeNull();
  });

  it("resets after the window", async () => {
    const key = `w-${Math.random()}`;
    rateLimit(key, 1, 20);
    expect(rateLimit(key, 1, 20)).not.toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    expect(rateLimit(key, 1, 20)).toBeNull();
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for address", () => {
    const req = new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } });
    expect(clientIp(req)).toBe("1.2.3.4");
  });

  it("falls back to x-real-ip, then 'local'", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-real-ip": "5.6.7.8" } }))).toBe("5.6.7.8");
    expect(clientIp(new Request("http://x"))).toBe("local");
  });
});

describe("tooManyRequests", () => {
  it("returns a friendly 429 with Retry-After", async () => {
    const res = tooManyRequests(90);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("90");
    expect((await res.json()).error).toMatch(/2 minutes/);
  });
});
