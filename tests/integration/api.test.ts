// Integration tests for the HTTP API. They run against a live server:
//   TEST_URL=http://localhost:3000 npm run test:integration      (default: http://localhost:3123)
// The full AI pipeline test uses real Groq/Tavily/FMP quota, so it only runs with RUN_LLM=1.

import { beforeAll, describe, expect, it } from "vitest";

const BASE = process.env.TEST_URL ?? "http://localhost:3123";
const RUN_LLM = process.env.RUN_LLM === "1";

async function postJson(path: string, body: unknown, raw = false) {
  return fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

type SseEvent = { event: string; data: Record<string, unknown> };

async function readSse(res: Response): Promise<SseEvent[]> {
  const text = await res.text();
  return text
    .split("\n\n")
    .filter((chunk) => chunk.trim())
    .map((chunk) => {
      const lines = chunk.split("\n");
      const event = lines.find((l) => l.startsWith("event:"))!.slice(6).trim();
      const data = JSON.parse(lines.find((l) => l.startsWith("data:"))!.slice(5).trim());
      return { event, data };
    });
}

beforeAll(async () => {
  const res = await fetch(BASE).catch(() => null);
  if (!res?.ok) throw new Error(`Server not reachable at ${BASE}. Start it with: npm run build && npx next start -p 3123`);
});

describe("GET /", () => {
  it("serves the home page", async () => {
    const res = await fetch(BASE);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Which company are you curious about?");
  });
});

describe("GET /api/search", () => {
  it("returns no results for very short queries", async () => {
    const res = await fetch(`${BASE}/api/search?q=a`);
    expect(res.status).toBe(200);
    expect((await res.json()).results).toEqual([]);
  });

  it("finds well-known companies by partial name", async () => {
    const res = await fetch(`${BASE}/api/search?q=Micros`);
    const { results } = await res.json();
    expect(results[0]).toMatchObject({ symbol: "MSFT", exchange: "NASDAQ" });
  });

  it("finds companies by brand alias", async () => {
    const { results } = await (await fetch(`${BASE}/api/search?q=Facebook`)).json();
    expect(results[0].symbol).toBe("META");
  });
});

describe("POST /api/research validation", () => {
  it.each([
    ["empty company name", { companyName: "" }, /company name/i],
    ["missing company name", {}, /company name/i],
    ["over-long company name", { companyName: "x".repeat(81) }, /too long/i],
    ["malformed ticker", { companyName: "Apple", ticker: "bad ticker!" }, /ticker/i],
  ])("rejects %s with 400", async (_label, body, message) => {
    const res = await postJson("/api/research", body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(message);
  });

  it("rejects a non-JSON body with 400", async () => {
    const res = await postJson("/api/research", "not json", true);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/history", () => {
  it("returns decisions and stats in the expected shape", async () => {
    const res = await fetch(`${BASE}/api/history`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.decisions)).toBe(true);
    expect(data.stats).toMatchObject({ total: expect.any(Number), avgConfidence: expect.any(Number) });
    for (const d of data.decisions) {
      expect(["INVEST", "PASS", "WATCH"]).toContain(d.decision);
      expect(d.confidence).toBeGreaterThanOrEqual(0);
      expect(d.confidence).toBeLessThanOrEqual(100);
    }
  });

  it("returns 404 with a friendly message for an unknown case", async () => {
    const res = await fetch(`${BASE}/api/history/does-not-exist`);
    expect(res.status).toBe(404);
    expect((await res.json()).error).toMatch(/doesn't exist/);
  });

  it("returns a full case file for a known id", async () => {
    const { decisions } = await (await fetch(`${BASE}/api/history`)).json();
    if (!decisions.length) return; // empty database: nothing to look up
    const res = await fetch(`${BASE}/api/history/${decisions[0].id}`);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d).toMatchObject({ id: decisions[0].id, companyName: expect.any(String) });
    expect(Array.isArray(d.factSheet)).toBe(true);
    expect(Array.isArray(d.challenges)).toBe(true);
  });
});

describe("POST /api/challenge validation", () => {
  it("requires a decisionId", async () => {
    const res = await postJson("/api/challenge", { objection: "Too expensive" });
    expect(res.status).toBe(400);
  });

  it("requires a non-empty objection", async () => {
    const res = await postJson("/api/challenge", { decisionId: "x", objection: "   " });
    expect(res.status).toBe(400);
  });

  it("rejects objections over 600 characters", async () => {
    const res = await postJson("/api/challenge", { decisionId: "x", objection: "a".repeat(601) });
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown decision", async () => {
    const res = await postJson("/api/challenge", { decisionId: "does-not-exist", objection: "Why?" });
    expect(res.status).toBe(404);
  });
});

describe.runIf(RUN_LLM)("full committee run (uses real API quota)", () => {
  let decisionId: string;

  it(
    "streams every agent and a final verdict, with the ticker looked up automatically",
    async () => {
      // fresh: true bypasses the recent-results cache so the real pipeline runs.
      const res = await postJson("/api/research", { companyName: "Coca-Cola", fresh: true });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/event-stream");

      const events = await readSse(res);
      const nodes = events.filter((e) => e.event === "node_update").map((e) => e.data.node);
      for (const n of ["dataCollector", "factExtractor", "bullAgent", "bearAgent", "riskOfficer", "macroStrategist", "cio"]) {
        expect(nodes).toContain(n);
      }

      const complete = events.find((e) => e.event === "complete");
      expect(complete, JSON.stringify(events.find((e) => e.event === "error"))).toBeDefined();
      const v = complete!.data;
      expect(["INVEST", "PASS", "WATCH"]).toContain(v.decision);
      expect(v.ticker).toBe("KO");
      expect(typeof v.plainSummary).toBe("string");
      expect((v.plainSummary as string).length).toBeGreaterThan(40);
      expect(v.plainSummary).not.toMatch(/\[F\d+\]/); // no jargon citations in the plain summary
      expect(v.id).toEqual(expect.any(String)); // persisted to the database
      expect(v.cachedAt).toBeUndefined();
      decisionId = v.id as string;
    },
    180_000
  );

  it("serves a repeat request for the same company instantly from the cache", async () => {
    const started = Date.now();
    const res = await postJson("/api/research", { companyName: "The Coca-Cola Company" });
    const events = await readSse(res);
    const complete = events.find((e) => e.event === "complete")!.data;
    expect(complete.id).toBe(decisionId);
    expect(complete.cachedAt).toEqual(expect.any(String));
    expect(events.filter((e) => e.event === "node_update")).toHaveLength(7);
    expect(Date.now() - started).toBeLessThan(5_000); // no AI calls
  });

  it("persists the run so it appears in history", async () => {
    const d = await (await fetch(`${BASE}/api/history/${decisionId}`)).json();
    expect(d.ticker).toBe("KO");
    expect(d.plainSummary.length).toBeGreaterThan(40);
  });

  it(
    "lets the user challenge the verdict and stores the addendum",
    async () => {
      const res = await postJson("/api/challenge", {
        decisionId,
        objection: "Revenue is barely growing, so why pay this valuation?",
      });
      expect(res.status).toBe(200);
      const c = await res.json();
      expect(["INVEST", "PASS", "WATCH"]).toContain(c.revisedDecision);
      expect(c.revisedConfidence).toBeGreaterThanOrEqual(30);
      expect(c.revisedConfidence).toBeLessThanOrEqual(95);

      const d = await (await fetch(`${BASE}/api/history/${decisionId}`)).json();
      expect(d.challenges.map((x: { id: string }) => x.id)).toContain(c.id);
    },
    90_000
  );
});
