import { assignLanes } from "./lanes";
import { computeEdges } from "./edges";
import { orderCommits } from "./order";
import type { GraphCommit, Layout } from "./types";

export function computeLayout(commits: GraphCommit[]): Layout {
  const ordered = orderCommits(commits);
  const { nodes, laneCount } = assignLanes(ordered);
  const edges = computeEdges(nodes);
  return { nodes, edges, laneCount };
}
