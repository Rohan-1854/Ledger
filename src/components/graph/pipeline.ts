import type { Fact } from "@/lib/committee";
import type { FinancialData } from "@/lib/financials";

export type NewsItem = { title: string; url: string; content: string };
export type FilingItem = { title: string; url: string; snippet: string };
export type SourceItem = { title: string; url: string };

export type DataCollectorOutput = {
  ticker?: string;
  newsResults: NewsItem[];
  financialData: FinancialData | null;
  filingsData: FilingItem[];
  needsMoreResearch: boolean;
};
export type FactExtractorOutput = { factSheet: Fact[] };
export type BullOutput = { bullCase: string };
export type BearOutput = { bearCase: string };
export type RiskOfficerOutput = { riskFlags: string[]; needsMoreResearch: boolean; researchLoopCount: number };
export type MacroOutput = { macroContext: string };
export type CioOutput = {
  decision: "INVEST" | "PASS" | "WATCH";
  confidence: number;
  thesis: string;
  plainSummary?: string;
  catalysts: string[];
  sources: SourceItem[];
};

export type NodeOutputMap = {
  dataCollector: DataCollectorOutput;
  factExtractor: FactExtractorOutput;
  bullAgent: BullOutput;
  bearAgent: BearOutput;
  riskOfficer: RiskOfficerOutput;
  macroStrategist: MacroOutput;
  cio: CioOutput;
};

export type NodeOutputs = Partial<NodeOutputMap>;
export type Verdict = CioOutput & { id: string | null; ticker?: string | null; cachedAt?: string };

export const PIPELINE_NODES = [
  "dataCollector",
  "factExtractor",
  "bullAgent",
  "bearAgent",
  "riskOfficer",
  "macroStrategist",
  "cio",
] as const;

export type PipelineNode = (typeof PIPELINE_NODES)[number];

// Mirrors the real edges in src/agents/graph.ts (ignoring the riskOfficer -> dataCollector
// retry loop, which we don't attempt to model client-side).
export const DEPENDS_ON: Record<PipelineNode, PipelineNode[]> = {
  dataCollector: [],
  factExtractor: ["dataCollector"],
  bullAgent: ["factExtractor"],
  bearAgent: ["factExtractor"],
  riskOfficer: ["bullAgent", "bearAgent"],
  macroStrategist: ["riskOfficer"],
  cio: ["macroStrategist"],
};

export type NodeStatus = "idle" | "active" | "done";

export function deriveNodeStatuses(
  nodeOutputs: NodeOutputs,
  isRunning: boolean
): Record<PipelineNode, NodeStatus> {
  const statuses = {} as Record<PipelineNode, NodeStatus>;
  for (const node of PIPELINE_NODES) {
    if (nodeOutputs[node]) {
      statuses[node] = "done";
    } else if (isRunning && DEPENDS_ON[node].every((dep) => !!nodeOutputs[dep])) {
      statuses[node] = "active";
    } else {
      statuses[node] = "idle";
    }
  }
  return statuses;
}
