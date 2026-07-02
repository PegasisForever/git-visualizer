import { describe, it, expect } from "vitest";
import { computeLayout } from "./layout";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("computeLayout", () => {
  it("produces one node per commit and a positive lane count", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z"),
      c("b", ["gone"], "2026-06-01T00:00:00Z"),
    ]);
    expect(layout.nodes).toHaveLength(2);
    expect(layout.laneCount).toBeGreaterThan(0);
    expect(layout.edges.length).toBeGreaterThan(0);
  });
});
