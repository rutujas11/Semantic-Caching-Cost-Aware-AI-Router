"use client";

import { motion } from "framer-motion";
import type { RequestLog } from "@/types";
import { isHit } from "@/lib/analytics/analytics";
import { OUTCOME_COLORS } from "@/components/charts/chart-theme";

type NodeId = "query" | "embed" | "cache" | "hit" | "analyzer" | "small" | "large";
type EdgeId = "q-e" | "e-c" | "c-hit" | "c-an" | "an-sm" | "an-lg";

const NODES: Record<NodeId, { x: number; y: number; label: string; sub: string; w?: number }> = {
  query: { x: 80, y: 160, label: "Incoming query", sub: "validated · rate-limited" },
  embed: { x: 250, y: 160, label: "Embedding", sub: "MiniLM-L6 · 384-d" },
  cache: { x: 420, y: 160, label: "Semantic cache", sub: "cosine ≥ threshold" },
  hit: { x: 620, y: 56, label: "Cached response", sub: "no inference" },
  analyzer: { x: 600, y: 230, label: "Complexity analyzer", sub: "score 0–100", w: 158 },
  small: { x: 800, y: 175, label: "Small AI", sub: "SIMPLE" },
  large: { x: 800, y: 285, label: "Large AI", sub: "COMPLEX" },
};

const EDGES: Record<EdgeId, { from: NodeId; to: NodeId; label?: string }> = {
  "q-e": { from: "query", to: "embed" },
  "e-c": { from: "embed", to: "cache" },
  "c-hit": { from: "cache", to: "hit", label: "HIT" },
  "c-an": { from: "cache", to: "analyzer", label: "MISS" },
  "an-sm": { from: "analyzer", to: "small" },
  "an-lg": { from: "analyzer", to: "large" },
};

const W = 136;
const H = 52;

function edgePath(id: EdgeId) {
  const { from, to } = EDGES[id];
  const a = NODES[from];
  const b = NODES[to];
  const x1 = a.x + (a.w ?? W) / 2;
  const x2 = b.x - (b.w ?? W) / 2;
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${x2} ${b.y}`;
}

export function activePath(log: RequestLog | null): { edges: EdgeId[]; nodes: NodeId[]; color: string } {
  if (!log) return { edges: [], nodes: [], color: OUTCOME_COLORS.cache };
  if (isHit(log)) return { edges: ["q-e", "e-c", "c-hit"], nodes: ["query", "embed", "cache", "hit"], color: OUTCOME_COLORS.cache };
  const tier = log.modelTier === "large" ? "large" : "small";
  return {
    edges: ["q-e", "e-c", "c-an", tier === "large" ? "an-lg" : "an-sm"],
    nodes: ["query", "embed", "cache", "analyzer", tier],
    color: tier === "large" ? OUTCOME_COLORS.large : OUTCOME_COLORS.small,
  };
}

export function RouteDiagram({ log }: { log: RequestLog | null }) {
  const path = activePath(log);
  const any = path.edges.length > 0;

  return (
    <svg viewBox="0 0 900 330" className="h-auto w-full" role="img" aria-label="Routing pipeline diagram">
      <defs>
        <filter id="node-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="8" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {(Object.keys(EDGES) as EdgeId[]).map((id) => {
        const active = path.edges.includes(id);
        const d = edgePath(id);
        const e = EDGES[id];
        const a = NODES[e.from];
        const b = NODES[e.to];
        return (
          <g key={id}>
            <path d={d} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth={1.5} />
            {active && (
              <>
                <path d={d} fill="none" stroke={path.color} strokeWidth={2} strokeOpacity={0.9} />
                <path d={d} fill="none" stroke="white" strokeOpacity={0.7} strokeWidth={2} strokeDasharray="4 20" className="animate-dash-flow" />
              </>
            )}
            {e.label && (
              <text
                x={(a.x + (a.w ?? W) / 2 + b.x - (b.w ?? W) / 2) / 2}
                y={(a.y + b.y) / 2 + (b.y < a.y ? -8 : 16)}
                textAnchor="middle"
                className="font-mono"
                fontSize={10}
                fill={active ? path.color : "#5d6779"}
                fontWeight={600}
              >
                {e.label}
              </text>
            )}
          </g>
        );
      })}

      {(Object.keys(NODES) as NodeId[]).map((id) => {
        const n = NODES[id];
        const w = n.w ?? W;
        const active = path.nodes.includes(id);
        const terminal = id === "hit" || id === "small" || id === "large";
        const tone = id === "hit" ? OUTCOME_COLORS.cache : id === "small" ? OUTCOME_COLORS.small : id === "large" ? OUTCOME_COLORS.large : "#4cf0c4";
        return (
          <motion.g
            key={id}
            initial={false}
            animate={{ opacity: !any || active ? 1 : 0.4 }}
            transition={{ duration: 0.3 }}
          >
            {active && <rect x={n.x - w / 2} y={n.y - H / 2} width={w} height={H} rx={12} fill={tone} opacity={0.15} filter="url(#node-glow)" />}
            <rect
              x={n.x - w / 2}
              y={n.y - H / 2}
              width={w}
              height={H}
              rx={12}
              fill="#0c111b"
              stroke={active ? tone : "rgba(255,255,255,0.09)"}
              strokeWidth={active ? 1.5 : 1}
            />
            {terminal && <rect x={n.x - w / 2 + 10} y={n.y - 4} width={4} height={8} rx={2} fill={tone} />}
            <text x={n.x + (terminal ? 6 : 0)} y={n.y - 3} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={active || !any ? "#e6ecf5" : "#8892a4"}>
              {n.label}
            </text>
            <text x={n.x + (terminal ? 6 : 0)} y={n.y + 13} textAnchor="middle" fontSize={9.5} className="font-mono" fill="#7d879a">
              {n.sub}
            </text>
          </motion.g>
        );
      })}
    </svg>
  );
}
