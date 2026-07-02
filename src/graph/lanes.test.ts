import { describe, it, expect } from "vitest";
import { assignLanes } from "./lanes";
import { orderCommits } from "./order";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

/**
 * Trunk d0<-d1<-d2 ; a feature f branches off d2 and merges into d1.
 *   d0 (merge of d1's... ) — keep it simple:
 *   d2 (oldest) <- d1 <- d0 (newest) on the trunk
 *   f1 branches from d2, merges into d0
 */
describe("assignLanes", () => {
  it("keeps the trunk on lane 0 and reuses freed lanes with new colors", () => {
    const commits = [
      c("d0", ["d1", "fa"], "2026-06-10T00:00:00Z"), // merge commit (2 parents)
      c("fa", ["d2"], "2026-06-09T00:00:00Z"),       // feature A tip, branched from d2
      c("d1", ["d2"], "2026-06-08T00:00:00Z"),
      c("d2", ["base"], "2026-06-07T00:00:00Z"),      // base is out of window
    ];
    const { nodes } = assignLanes(orderCommits(commits));
    const byOid = new Map(nodes.map((n) => [n.oid, n]));
    expect(byOid.get("d0")!.lane).toBe(0);
    expect(byOid.get("d1")!.lane).toBe(0);
    expect(byOid.get("d2")!.lane).toBe(0);
    expect(byOid.get("fa")!.lane).toBe(1); // feature took a second lane
    expect(byOid.get("d0")!.isMerge).toBe(true);
    // feature color differs from trunk color
    expect(byOid.get("fa")!.color).not.toBe(byOid.get("d0")!.color);
  });

  it("reuses a freed lane index with a distinct color", () => {
    const commits = [
      c("T0", ["T1"], "2026-06-10T00:00:00Z"),
      c("T1", ["T2"], "2026-06-09T00:00:00Z"),
      c("T2", ["T3"], "2026-06-07T00:00:00Z"),
      c("T3", ["T4"], "2026-06-05T00:00:00Z"),
      c("T4", ["gone"], "2026-06-03T00:00:00Z"),
      c("A0", ["goneA"], "2026-06-08T00:00:00Z"),
      c("B0", ["goneB"], "2026-06-06T00:00:00Z"),
    ];
    const { nodes, laneCount } = assignLanes(orderCommits(commits));
    const byOid = new Map(nodes.map((n) => [n.oid, n]));
    for (const t of ["T0", "T1", "T2", "T3", "T4"]) expect(byOid.get(t)!.lane).toBe(0);
    expect(byOid.get("A0")!.lane).toBe(1);
    expect(byOid.get("B0")!.lane).toBe(1); // reuse (compaction)
    expect(byOid.get("B0")!.color).not.toBe(byOid.get("A0")!.color); // distinct color
    expect(laneCount).toBe(2);
  });

  it("reserves lane 0 for the default branch even when a feature tip is newer", () => {
    const commits = [
      c("ft1", ["dv2"], "2026-06-10T00:00:00Z"), // feature tip — NEWEST (would grab lane 0 unseeded)
      c("dv1", ["dv2"], "2026-06-08T00:00:00Z"), // develop tip
      c("dv2", ["gone"], "2026-06-06T00:00:00Z"), // shared base (out-of-window parent)
    ];
    const ordered = orderCommits(commits);
    const { nodes } = assignLanes(ordered, "dv1"); // dv1 = default-branch (develop) tip
    const byOid = new Map(nodes.map((n) => [n.oid, n]));
    expect(byOid.get("dv1")!.lane).toBe(0);
    expect(byOid.get("dv2")!.lane).toBe(0);
    expect(byOid.get("ft1")!.lane).toBe(1); // feature pushed to lane 1
  });

  it("falls back to newest-tip-on-lane-0 when no default branch tip is given", () => {
    const commits = [
      c("ft1", ["dv2"], "2026-06-10T00:00:00Z"),
      c("dv1", ["dv2"], "2026-06-08T00:00:00Z"),
      c("dv2", ["gone"], "2026-06-06T00:00:00Z"),
    ];
    const { nodes } = assignLanes(orderCommits(commits));
    expect(nodes.find((n) => n.oid === "ft1")!.lane).toBe(0);
  });
});
