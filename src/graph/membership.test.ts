import { describe, it, expect } from "vitest";
import { computeCommitTickets } from "./membership";
import type { GraphCommit } from "./types";
import type { Branch, PullRequest } from "../api";

function c(oid: string, parents: string[]): GraphCommit {
  return {
    oid,
    parents,
    committedDate: "2026-06-01T00:00:00Z",
    messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null },
  };
}

describe("computeCommitTickets", () => {
  it("assigns open feature branch commits to their ticket, excluding trunk", () => {
    const commits: GraphCommit[] = [
      c("d0", ["d1"]),
      c("d1", ["d2"]),
      c("d2", ["gone"]),
      c("f2", ["f1"]),
      c("f1", ["d2"]),
    ];
    const branches: Branch[] = [
      { name: "develop", tipOid: "d0" },
      { name: "feature/we-1-x", tipOid: "f2" },
    ];
    const result = computeCommitTickets(commits, branches, []);
    expect(result.get("f1")).toBe("WE-1");
    expect(result.get("f2")).toBe("WE-1");
    expect(result.has("d0")).toBe(false);
    expect(result.has("d1")).toBe(false);
    expect(result.has("d2")).toBe(false);
  });

  it("assigns merged PR commits to their ticket via the merge commit's parents", () => {
    const commits: GraphCommit[] = [
      c("d0", ["d1"]),
      c("d1", ["gone"]),
      c("g0", ["d1"]),
      c("g1", ["g0"]),
      c("m", ["d0", "g1"]),
    ];
    const branches: Branch[] = [{ name: "develop", tipOid: "m" }];
    const pullRequests: PullRequest[] = [
      { number: 9, url: "u", state: "MERGED", headRefName: "feature/we-2-x", mergeCommitOid: "m" },
    ];
    const result = computeCommitTickets(commits, branches, pullRequests);
    expect(result.get("m")).toBe("WE-2");
    expect(result.get("g0")).toBe("WE-2");
    expect(result.get("g1")).toBe("WE-2");
    expect(result.has("d0")).toBe(false);
    expect(result.has("d1")).toBe(false);
  });

  it("maps trunk-only commits (no feature branches, no merged PRs with keys) to nothing", () => {
    const commits: GraphCommit[] = [
      c("d0", ["d1"]),
      c("d1", ["d2"]),
      c("d2", ["gone"]),
    ];
    const branches: Branch[] = [{ name: "develop", tipOid: "d0" }];
    const result = computeCommitTickets(commits, branches, []);
    expect(result.size).toBe(0);
  });
});
