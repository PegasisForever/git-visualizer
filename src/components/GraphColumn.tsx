import { ROW_HEIGHT } from "../constants";
import type { GraphEdge, Layout } from "../graph/types";

const LANE_GAP = 22;
const LANE_PAD = 18;

const laneX = (lane: number) => LANE_PAD + lane * LANE_GAP;
const rowY = (row: number) => row * ROW_HEIGHT + ROW_HEIGHT / 2;

function edgePath(e: GraphEdge): string {
  const x1 = laneX(e.fromLane);
  const y1 = rowY(e.fromRow);
  if (e.toRow === null || e.toLane === null) {
    // boundary stub: short downward fade
    return `M${x1},${y1} L${x1},${y1 + ROW_HEIGHT * 0.6}`;
  }
  const x2 = laneX(e.toLane);
  const y2 = rowY(e.toRow);
  if (x1 === x2) return `M${x1},${y1} L${x2},${y2}`;
  const midY = (y1 + y2) / 2;
  return `M${x1},${y1} C${x1},${midY} ${x2},${midY} ${x2},${y2}`;
}

export function GraphColumn({ layout }: { layout: Layout }) {
  const width = LANE_PAD + layout.laneCount * LANE_GAP;
  const height = layout.nodes.length * ROW_HEIGHT;
  return (
    <svg className="graph-col" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {/* Dots first, then lines — so the railroad lines paint on top of the dots. */}
      {layout.nodes.map((n) => (
        <circle
          key={n.oid}
          cx={laneX(n.lane)}
          cy={rowY(n.row)}
          r={n.isMerge ? 6.5 : 5}
          fill={n.isMerge ? "#ffffff" : n.color}
          stroke={n.color}
          strokeWidth={n.isMerge ? 2.5 : 1.5}
        />
      ))}
      {layout.edges.map((e, i) => (
        <path
          key={i}
          d={edgePath(e)}
          fill="none"
          stroke={e.color}
          strokeWidth={2.5}
          opacity={e.toRow === null ? 0.35 : 1}
        />
      ))}
    </svg>
  );
}
