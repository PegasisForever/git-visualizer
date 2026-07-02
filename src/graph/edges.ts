import type { CommitNode, GraphEdge } from "./types";

export function computeEdges(nodes: CommitNode[]): GraphEdge[] {
  const byOid = new Map(nodes.map((n) => [n.oid, n]));
  const edges: GraphEdge[] = [];

  for (const n of nodes) {
    let boundaryDrawn = false;
    n.commit.parents.forEach((p, idx) => {
      const pn = byOid.get(p);
      if (pn) {
        edges.push({
          fromRow: n.row,
          fromLane: n.lane,
          toRow: pn.row,
          toLane: pn.lane,
          color: idx === 0 ? n.color : pn.color,
        });
      } else if (!boundaryDrawn) {
        boundaryDrawn = true;
        edges.push({
          fromRow: n.row,
          fromLane: n.lane,
          toRow: null,
          toLane: null,
          color: n.color,
        });
      }
    });
  }
  return edges;
}
