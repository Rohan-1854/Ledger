"use client";

import { useMemo, useState } from "react";
import ReactFlow, {
  Background,
  Node,
  Edge,
  Position,
  Handle,
  MarkerType,
  BaseEdge,
  EdgeProps,
  getSmoothStepPath,
} from "reactflow";
import "reactflow/dist/style.css";
import NodeInspector from "./NodeInspector";
import { PIPELINE_NODES, type NodeStatus, type PipelineNode, type NodeOutputs } from "./pipeline";

type Props = {
  nodeStatuses: Record<string, NodeStatus>;
  nodeOutputs: NodeOutputs;
};

type CommitteeNodeData = {
  key: PipelineNode;
  status: NodeStatus;
  onSelect?: () => void;
};

type FlowEdgeData = { flowing?: boolean };

const NODE_META: Record<PipelineNode, { label: string; role: string; accent: string }> = {
  dataCollector: { label: "Data Collector", role: "Research", accent: "var(--ledger-text-muted)" },
  factExtractor: { label: "Fact Extractor", role: "Verification", accent: "var(--ledger-watch)" },
  bullAgent: { label: "Bull Analyst", role: "Advocate", accent: "var(--ledger-invest)" },
  bearAgent: { label: "Bear Analyst", role: "Adversary", accent: "var(--ledger-pass)" },
  riskOfficer: { label: "Risk Officer", role: "Compliance", accent: "var(--ledger-watch)" },
  macroStrategist: { label: "Macro Strategist", role: "Context", accent: "var(--ledger-text-muted)" },
  cio: { label: "Chief Investment Officer", role: "Verdict", accent: "var(--ledger-invest)" },
};

function CommitteeNode({ data }: { data: CommitteeNodeData }) {
  const meta = NODE_META[data.key];
  const status: NodeStatus = data.status ?? "idle";
  const isDone = status === "done";
  const isActive = status === "active";

  return (
    <div
      className={isActive ? "ledger-node-active" : undefined}
      onClick={data.onSelect}
      style={
        {
          borderRadius: 8,
          padding: "12px 16px",
          fontFamily: "var(--font-plex-mono), monospace",
          minWidth: 190,
          cursor: isDone ? "pointer" : "default",
          background: "var(--ledger-panel)",
          border: `1px solid ${isDone || isActive ? meta.accent : "var(--ledger-hairline)"}`,
          boxShadow: isDone ? `0 0 0 1px ${meta.accent}33` : "none",
          transition: "border-color 0.4s ease, box-shadow 0.4s ease",
          "--pulse-glow": `color-mix(in srgb, ${meta.accent} 45%, transparent)`,
        } as React.CSSProperties
      }
    >
      <Handle type="target" position={Position.Top} style={{ background: "var(--ledger-hairline)" }} />
      <div className="flex items-center gap-2 mb-1">
        <span
          className="inline-block w-2 h-2 rounded-full"
          style={{ background: isDone || isActive ? meta.accent : "var(--ledger-hairline)" }}
        />
        <span className="text-xs uppercase tracking-wide" style={{ color: "var(--ledger-text-muted)" }}>
          {meta.role}
        </span>
        {isActive && (
          <span className="font-mono-data" style={{ fontSize: 9, color: meta.accent, marginLeft: "auto" }}>
            running&hellip;
          </span>
        )}
      </div>
      <div className="text-sm font-medium" style={{ color: "var(--ledger-text)" }}>
        {meta.label}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: "var(--ledger-hairline)" }} />
    </div>
  );
}

const nodeTypes = { committee: CommitteeNode };

function FlowEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, markerEnd, data }: EdgeProps<FlowEdgeData>) {
  const [path] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  return (
    <BaseEdge
      id={id}
      path={path}
      markerEnd={markerEnd}
      style={{
        ...style,
        ...(data?.flowing ? { strokeDasharray: "6 4", animation: "ledger-dash 0.6s linear infinite" } : {}),
      }}
    />
  );
}

const edgeTypes = { flow: FlowEdge };

const baseEdgeStyle = { stroke: "var(--ledger-hairline)", strokeWidth: 1.5 };
const activeEdgeStyle = { stroke: "var(--ledger-invest)", strokeWidth: 2 };

const positions: Record<PipelineNode, { x: number; y: number }> = {
  dataCollector: { x: 300, y: 0 },
  factExtractor: { x: 300, y: 120 },
  bullAgent: { x: 80, y: 250 },
  bearAgent: { x: 520, y: 250 },
  riskOfficer: { x: 300, y: 380 },
  macroStrategist: { x: 300, y: 510 },
  cio: { x: 300, y: 640 },
};

export default function ResearchFloor({ nodeStatuses, nodeOutputs }: Props) {
  const [selected, setSelected] = useState<PipelineNode | null>(null);

  const nodes: Node[] = useMemo(
    () =>
      PIPELINE_NODES.map((key) => ({
        id: key,
        type: "committee",
        position: positions[key],
        data: {
          key,
          status: nodeStatuses[key] ?? "idle",
          onSelect: nodeOutputs[key] ? () => setSelected(key) : undefined,
        },
      })),
    [nodeStatuses, nodeOutputs]
  );

  const edges: Edge[] = useMemo(() => {
    const done = (k: string) => !!nodeOutputs[k as PipelineNode];
    const flowing = (k: string) => nodeStatuses[k] === "active";
    const edgeFor = (id: string, source: string, target: string) => ({
      id,
      source,
      target,
      type: "flow",
      style: done(target) ? activeEdgeStyle : baseEdgeStyle,
      markerEnd: { type: MarkerType.ArrowClosed },
      data: { flowing: flowing(target) },
    });
    return [
      edgeFor("e1", "dataCollector", "factExtractor"),
      edgeFor("e2", "factExtractor", "bullAgent"),
      edgeFor("e3", "factExtractor", "bearAgent"),
      edgeFor("e4", "bullAgent", "riskOfficer"),
      edgeFor("e5", "bearAgent", "riskOfficer"),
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
      edgeFor("e7", "riskOfficer", "macroStrategist"),
      edgeFor("e8", "macroStrategist", "cio"),
    ];
  }, [nodeOutputs, nodeStatuses]);

  return (
    <div
      className="w-full h-[720px] rounded-lg overflow-hidden relative"
      style={{ background: "var(--ledger-bg)", border: "1px solid var(--ledger-hairline)" }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        zoomOnScroll={false}
        panOnDrag={true}
      >
        <Background color="var(--ledger-hairline)" gap={24} size={1} />
      </ReactFlow>
      {selected && nodeOutputs[selected] && (
        <NodeInspector
          nodeKey={selected}
          label={NODE_META[selected].label}
          output={nodeOutputs[selected]}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
