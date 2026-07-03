import { describe, it, expect } from "vitest";
import { countCrossings } from "./crossings";
import type { Layout } from "./types";

function layout(edges: Layout["edges"]): Layout {
  return { nodes: [], edges, laneCount: 4 };
}

describe("countCrossings", () => {
  it("counts a proper interior crossing (X shape)", () => {
    const l = layout([
      { fromRow: 0, fromLane: 0, toRow: 2, toLane: 2, color: "" },
      { fromRow: 0, fromLane: 2, toRow: 2, toLane: 0, color: "" },
    ]);
    expect(countCrossings(l)).toBe(1);
  });

  it("does not count parallel vertical rails", () => {
    const l = layout([
      { fromRow: 0, fromLane: 0, toRow: 3, toLane: 0, color: "" },
      { fromRow: 0, fromLane: 1, toRow: 3, toLane: 1, color: "" },
    ]);
    expect(countCrossings(l)).toBe(0);
  });

  it("does not count rails that merely share a node", () => {
    const l = layout([
      { fromRow: 0, fromLane: 1, toRow: 2, toLane: 0, color: "" }, // ends at (0,2)
      { fromRow: 2, fromLane: 0, toRow: 4, toLane: 0, color: "" }, // starts at (0,2)
    ]);
    expect(countCrossings(l)).toBe(0);
  });

  it("counts a diagonal crossing a vertical rail", () => {
    const l = layout([
      { fromRow: 0, fromLane: 1, toRow: 4, toLane: 1, color: "" }, // vertical on lane 1
      { fromRow: 1, fromLane: 0, toRow: 3, toLane: 2, color: "" }, // diagonal 0 -> 2 across lane 1
    ]);
    expect(countCrossings(l)).toBe(1);
  });

  it("ignores boundary stubs (toRow null)", () => {
    const l = layout([
      { fromRow: 0, fromLane: 0, toRow: null, toLane: null, color: "" },
      { fromRow: 1, fromLane: 0, toRow: 3, toLane: 0, color: "" },
    ]);
    expect(countCrossings(l)).toBe(0);
  });
});
