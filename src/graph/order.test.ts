import { describe, it, expect } from "vitest";
import { orderCommits } from "./order";
import type { GraphCommit } from "./types";

function c(oid: string, parents: string[], date: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: oid,
    author: { name: "x", login: null, avatarUrl: null } };
}

describe("orderCommits", () => {
  it("puts children before parents, newest first", () => {
    // c1 -> c0 (c1 is newer child of c0). Input deliberately out of order.
    const ordered = orderCommits([
      c("c0", ["cX"], "2026-06-01T00:00:00Z"),
      c("c1", ["c0"], "2026-06-02T00:00:00Z"),
    ]);
    expect(ordered.map((c) => c.oid)).toEqual(["c1", "c0"]);
  });

  it("prefers the newest available tip when multiple are ready", () => {
    const ordered = orderCommits([
      c("trunk", ["base"], "2026-06-10T00:00:00Z"),
      c("feat", ["trunk"], "2026-06-05T00:00:00Z"), // older tip
    ]);
    // 'feat' is a child of 'trunk' so must come before it despite older date
    expect(ordered.map((c) => c.oid)).toEqual(["feat", "trunk"]);
  });
});
