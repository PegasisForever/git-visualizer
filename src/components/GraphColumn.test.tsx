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

  it("renders a hollow circle for a merge commit and a bezier for a cross-lane edge", () => {
    const layout = computeLayout([
      c("d0", ["d1", "fa"], "2026-06-10T00:00:00Z"),
      c("fa", ["d1"], "2026-06-09T00:00:00Z"),
      c("d1", ["base"], "2026-06-08T00:00:00Z"),
    ]);
    const { container } = render(<GraphColumn layout={layout} />);
    // merge commit → hollow circle (component fills merge nodes white: fill="#ffffff")
    const circles = [...container.querySelectorAll("circle")];
    const hollow = circles.filter((el) => el.getAttribute("fill") === "#ffffff");
    expect(hollow.length).toBeGreaterThanOrEqual(1);
    // cross-lane edge → cubic bezier path (contains "C")
    const beziers = [...container.querySelectorAll("path")].filter((el) => (el.getAttribute("d") ?? "").includes("C"));
    expect(beziers.length).toBeGreaterThanOrEqual(1);
  });

  it("paints lines on top of dots (all circles before all paths in document order)", () => {
    const layout = computeLayout([
      c("d0", ["d1", "fa"], "2026-06-10T00:00:00Z"),
      c("fa", ["d1"], "2026-06-09T00:00:00Z"),
      c("d1", ["base"], "2026-06-08T00:00:00Z"),
    ]);
    const { container } = render(<GraphColumn layout={layout} />);
    const svg = container.querySelector("svg")!;
    const kinds = [...svg.children].map((el) => el.tagName.toLowerCase());
    const lastCircle = kinds.lastIndexOf("circle");
    const firstPath = kinds.indexOf("path");
    expect(lastCircle).toBeGreaterThanOrEqual(0);
    expect(firstPath).toBeGreaterThanOrEqual(0);
    // SVG paints in document order, so paths (lines) after circles (dots) => lines on top.
    expect(lastCircle).toBeLessThan(firstPath);
  });
});
