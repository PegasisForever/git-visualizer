import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { GraphColumn } from "./GraphColumn";
import { computeLayout } from "../graph/layout";
import type { GraphCommit } from "../graph/types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("GraphColumn", () => {
  it("draws one circle per commit", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z"),
      c("b", ["gone"], "2026-06-01T00:00:00Z"),
    ]);
    const { container } = render(<GraphColumn layout={layout} />);
    expect(container.querySelectorAll("circle")).toHaveLength(2);
    // at least the a->b edge plus b's boundary stub
    expect(container.querySelectorAll("path").length).toBeGreaterThanOrEqual(2);
  });
});
