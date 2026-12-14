import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveTicker, searchCompanies } from "@/lib/symbol";

type Row = { symbol: string; name: string; exchange: string };

// Fake FMP: maps "endpoint:query" to rows, and records every call so we can assert API usage.
function mockFmp(responses: Record<string, Row[]>) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      const endpoint = url.pathname.split("/").pop()!;
      const key = `${endpoint}:${url.searchParams.get("query")}`;
      calls.push(key);
      return new Response(JSON.stringify(responses[key] ?? []), { status: 200 });
    })
  );
  return calls;
}

beforeEach(() => {
  process.env.FMP_API_KEY = "test-key";
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("searchCompanies", () => {
  it("returns nothing for 1-character queries without calling the API", async () => {
    const calls = mockFmp({});
    expect(await searchCompanies("a")).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("ranks well-known companies first ('Micros' -> Microsoft, not Microsemi)", async () => {
    mockFmp({
      "search-name:Micros": [
        { symbol: "MSCC", name: "Microsemi Corp.", exchange: "NASDAQ" },
        { symbol: "MSFT", name: "Microsoft Corporation", exchange: "NASDAQ" },
      ],
    });
    const results = await searchCompanies("Micros");
    expect(results[0].symbol).toBe("MSFT");
  });

  it("filters ETFs/ETNs and foreign duplicate listings", async () => {
    mockFmp({
      "search-name:Rocket Lab": [
        { symbol: "RKLB", name: "Rocket Lab Corporation", exchange: "NASDAQ" },
        { symbol: "RKLB.NE", name: "Rocket Lab Corporation", exchange: "NEO" },
        { symbol: "ROKT", name: "Rocket Lab Space ETFs", exchange: "AMEX" },
        { symbol: "RCKT", name: "Rocket Space Cannabis ETNs", exchange: "AMEX" },
      ],
    });
    const symbols = (await searchCompanies("Rocket Lab")).map((m) => m.symbol);
    expect(symbols).toEqual(["RKLB"]);
  });

  it("only calls the ticker search when the input looks like a ticker", async () => {
    const calls = mockFmp({});
    await searchCompanies("Rocket Lab USA");
    expect(calls).toEqual(["search-name:Rocket Lab USA"]);

    const calls2 = mockFmp({});
    await searchCompanies("RKLB");
    expect(calls2.sort()).toEqual(["search-name:RKLB", "search-symbol:RKLB"]);
  });

  it("survives API failures", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    expect(await searchCompanies("Unknown Co")).toEqual([]);
  });
});

describe("resolveTicker", () => {
  it("resolves well-known names and brand aliases with no API call", async () => {
    const calls = mockFmp({});
    expect((await resolveTicker("Apple"))?.symbol).toBe("AAPL");
    expect((await resolveTicker("Google"))?.symbol).toBe("GOOGL");
    expect((await resolveTicker("Facebook"))?.symbol).toBe("META");
    expect((await resolveTicker("coca cola"))?.symbol).toBe("KO");
    expect((await resolveTicker("Ford"))?.symbol).toBe("F");
    expect(calls).toEqual([]);
  });

  it("returns null for private companies instead of a look-alike listing", async () => {
    mockFmp({
      "search-name:OpenAI": [{ symbol: "OAIW", name: "OpenAI Lab Ecosystem ETF", exchange: "AMEX" }],
      "search-name:Stripe": [{ symbol: "PNSTQ", name: "Pinstripes Holdings Inc.", exchange: "OTC" }],
      "search-name:SpaceX": [{ symbol: "SPCF", name: "ProShares - Ultra SpaceX", exchange: "AMEX" }],
    });
    expect(await resolveTicker("OpenAI")).toBeNull();
    expect(await resolveTicker("Stripe")).toBeNull();
    expect(await resolveTicker("SpaceX")).toBeNull();
  });

  it("prefers a company-name match over a ticker match", async () => {
    mockFmp({
      "search-name:Duolingo": [{ symbol: "DUOL", name: "Duolingo, Inc.", exchange: "NASDAQ" }],
    });
    expect((await resolveTicker("Duolingo"))?.symbol).toBe("DUOL");
  });

  it("rejects OTC-only matches", async () => {
    mockFmp({
      "search-name:Tinyco": [{ symbol: "TNYC", name: "Tinyco Holdings", exchange: "OTC" }],
    });
    expect(await resolveTicker("Tinyco")).toBeNull();
  });
});
