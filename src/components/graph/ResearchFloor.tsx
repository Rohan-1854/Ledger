"use client";

import { useMemo } from "react";
import ReactFlow, {
  Background,
  Node,
  Edge,
  Position,
  Handle,
  MarkerType,
} from "reactflow";
import "reactflow/dist/style.css";

type Props = {
  nodeStatuses: Record<string, string>;
  nodeOutputs: Record<string, any>;
};

const NODE_META: Record<string, { label: string; role: string; accent: string }> = {
  dataCollector: { label: "Data Collector", role: "Research", accent: "var(--ledger-text-muted)" },
  factExtractor: { label: "Fact Extractor", role: "Verification", accent: "var(--ledger-watch)" },
  bullAgent: { label: "Bull Analyst", role: "Advocate", accent: "var(--ledger-invest)" },
  bearAgent: { label: "Bear Analyst", role: "Adversary", accent: "var(--ledger-pass)" },
  riskOfficer: { label: "Risk Officer", role: "Compliance", accent: "var(--ledger-watch)" },
  macroStrategist: { label: "Macro Strategist", role: "Context", accent: "var(--ledger-text-muted)" },
  cio: { label: "Chief Investment Officer", role: "Verdict", accent: "var(--ledger-invest)" },
};

function CommitteeNode({ data }: { data: any }) {
  const meta = NODE_META[data.key];
  const isDone = !!data.output;

  return (
    <div
      className="rounded-lg px-4 py-3 font-mono-data min-w-[190px]"
      style={{
        background: "var(--ledger-panel)",
        border: `1px solid ${isDone ? meta.accent : "var(--ledger-hairline)"}`,
        boxShadow: isDone ? `0 0 0 1px ${meta.accent}33` : "none",
        transition: "border-color 0.4s ease, box-shadow 0.4s ease",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: "var(--ledger-hairline)" }} />
      <div className="flex items-center gap-2 mb-1">
        <span
          className="inline-block w-2 h-2 rounded-full"
          style={{
            background: isDone ? meta.accent : "var(--ledger-hairline)",
            boxShadow: "none",
          }}
        />
        <span className="text-xs uppercase tracking-wide" style={{ color: "var(--ledger-text-muted)" }}>
          {meta.role}
        </span>
      </div>
      <div className="text-sm font-medium" style={{ color: "var(--ledger-text)" }}>
        {meta.label}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: "var(--ledger-hairline)" }} />
    </div>
  );
}

const nodeTypes = { committee: CommitteeNode };

export default function ResearchFloor({ nodeStatuses, nodeOutputs }: Props) {
  const nodes: Node[] = useMemo(
    () => [
      { id: "dataCollector", type: "committee", position: { x: 300, y: 0 }, data: { key: "dataCollector", output: nodeOutputs.dataCollector } },
      { id: "factExtractor", type: "committee", position: { x: 300, y: 120 }, data: { key: "factExtractor", output: nodeOutputs.factExtractor } },
      { id: "bullAgent", type: "committee", position: { x: 80, y: 250 }, data: { key: "bullAgent", output: nodeOutputs.bullAgent } },
      { id: "bearAgent", type: "committee", position: { x: 520, y: 250 }, data: { key: "bearAgent", output: nodeOutputs.bearAgent } },
      { id: "riskOfficer", type: "committee", position: { x: 300, y: 380 }, data: { key: "riskOfficer", output: nodeOutputs.riskOfficer } },
      { id: "macroStrategist", type: "committee", position: { x: 300, y: 510 }, data: { key: "macroStrategist", output: nodeOutputs.macroStrategist } },
      { id: "cio", type: "committee", position: { x: 300, y: 640 }, data: { key: "cio", output: nodeOutputs.cio } },
    ],
    [nodeOutputs]
  );

  const baseEdgeStyle = { stroke: "var(--ledger-hairline)", strokeWidth: 1.5 };
  const activeEdgeStyle = { stroke: "var(--ledger-invest)", strokeWidth: 2 };

  const edges: Edge[] = useMemo(() => {
    const done = (k: string) => !!nodeOutputs[k];
    return [
      { id: "e1", source: "dataCollector", target: "factExtractor", style: done("factExtractor") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
      { id: "e2", source: "factExtractor", target: "bullAgent", style: done("bullAgent") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
      { id: "e3", source: "factExtractor", target: "bearAgent", style: done("bearAgent") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
      { id: "e4", source: "bullAgent", target: "riskOfficer", style: done("riskOfficer") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
      { id: "e5", source: "bearAgent", target: "riskOfficer", style: done("riskOfficer") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
      {
        id: "e6-loop",
        source: "riskOfficer",
        target: "dataCollector",
        style: { stroke: "var(--ledger-watch)", strokeWidth: 1.5, strokeDasharray: "4 3" },
        markerEnd: { type: MarkerType.ArrowClosed, color: "var(--ledger-watch)" },
        label: "needs more research",
        labelStyle: { fill: "var(--ledger-watch)", fontSize: 10 },
        type: "step",
      },
      { id: "e7", source: "riskOfficer", target: "macroStrategist", style: done("macroStrategist") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
      { id: "e8", source: "macroStrategist", target: "cio", style: done("cio") ? activeEdgeStyle : baseEdgeStyle, markerEnd: { type: MarkerType.ArrowClosed } },
    ];
  }, [nodeOutputs]);

  return (
    <div
      className="w-full h-[720px] rounded-lg overflow-hidden"
      style={{ background: "var(--ledger-bg)", border: "1px solid var(--ledger-hairline)" }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        zoomOnScroll={false}
        panOnDrag={true}
      >
        <Background color="var(--ledger-hairline)" gap={24} size={1} />
      </ReactFlow>
    </div>
  );
}
