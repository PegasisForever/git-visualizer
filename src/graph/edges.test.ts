import { describe, it, expect } from "vitest";
import { computeEdges } from "./edges";
import { assignLanes } from "./lanes";
import { orderCommits } from "./order";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("computeEdges", () => {
  it("emits a boundary stub for out-of-window parents", () => {
    const { nodes } = assignLanes(orderCommits([c("only", ["gone"], "2026-06-01T00:00:00Z")]));
    const edges = computeEdges(nodes);
    expect(edges).toHaveLength(1);
    expect(edges[0].toRow).toBeNull();
  });

  it("colors a merge edge by the merged parent's lane", () => {
    const commits = [
      c("d0", ["d1", "fa"], "2026-06-10T00:00:00Z"),
      c("fa", ["d1"], "2026-06-09T00:00:00Z"),
      c("d1", ["base"], "2026-06-08T00:00:00Z"),
    ];
    const { nodes } = assignLanes(orderCommits(commits));
    const fa = nodes.find((n) => n.oid === "fa")!;
    const edges = computeEdges(nodes);
    const mergeEdge = edges.find((e) => e.fromRow === 0 && e.toRow === fa.row)!;
    expect(mergeEdge.color).toBe(fa.color);
  });
});
