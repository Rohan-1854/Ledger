import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/db", () => ({ prisma: { investmentDecision: { findMany } } }));

const { findRecentDecision, replayEvents } = await import("@/lib/cache");

const decision = (over: Record<string, unknown> = {}) => ({
  id: "d1",
  companyName: "Coca-Cola",
  ticker: "KO",
  decision: "INVEST",
  confidence: 69,
  thesis: "Strong [F1].",
  plainSummary: "Makes drinks.",
  bullCase: "Bull [F1].",
  bearCase: "Bear [F2].",
  riskFlags: '["Valuation"]',
  catalysts: '["Earnings"]',
  sources: '[{"title":"News","url":"https://x"}]',
  factSheet: '[{"id":"F1","statement":"s","source":"src"}]',
  createdAt: new Date("2026-12-14T10:00:00Z"),
  ...over,
});

beforeEach(() => {
  findMany.mockReset();
});

describe("findRecentDecision", () => {
  it("only looks at the last 6 hours", async () => {
    findMany.mockResolvedValue([]);
    await findRecentDecision("Apple");
    const since: Date = findMany.mock.calls[0][0].where.createdAt.gte;
    expect(Date.now() - since.getTime()).toBeCloseTo(6 * 3600_000, -4);
  });

  it("matches the same company despite different spelling", async () => {
    findMany.mockResolvedValue([decision()]);
    expect((await findRecentDecision("coca-cola"))?.id).toBe("d1");
    expect((await findRecentDecision("The Coca-Cola Company"))?.id).toBe("d1");
  });

  it("matches by ticker, including well-known brand names", async () => {
    findMany.mockResolvedValue([decision({ id: "g", companyName: "Alphabet", ticker: "GOOGL" })]);
    expect((await findRecentDecision("Google"))?.id).toBe("g");
    expect((await findRecentDecision("Whatever", "GOOGL"))?.id).toBe("g");
  });

  it("never matches on a partial name guess", async () => {
    findMany.mockResolvedValue([decision({ companyName: "Microsoft", ticker: "MSFT" })]);
    expect(await findRecentDecision("Micro")).toBeNull();
  });

  it("returns null when the database is unavailable", async () => {
    findMany.mockImplementation(async () => {
      throw new Error("db down");
    });
    expect(await findRecentDecision("Apple")).toBeNull();
  });
});

describe("replayEvents", () => {
  it("rebuilds every pipeline step plus a complete event with cache info", () => {
    const events = replayEvents(decision() as never);
    const nodes = events.filter(([e]) => e === "node_update").map(([, d]) => (d as { node: string }).node);
    expect(nodes).toEqual(["dataCollector", "factExtractor", "bullAgent", "bearAgent", "riskOfficer", "macroStrategist", "cio"]);

    const [type, complete] = events.at(-1)!;
    expect(type).toBe("complete");
    expect(complete).toMatchObject({
      id: "d1",
      ticker: "KO",
      decision: "INVEST",
      plainSummary: "Makes drinks.",
      riskFlags: ["Valuation"],
      factSheet: [{ id: "F1" }],
      cachedAt: new Date("2026-12-14T10:00:00Z"),
    });
  });
});
