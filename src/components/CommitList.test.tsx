import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { CommitList } from "./CommitList";
import { computeLayout } from "../graph/layout";
import type { GraphCommit } from "../graph/types";
import type { TipInfo } from "../graph/model";

function c(oid: string, parents: string[], date: string, msg: string): GraphCommit {
  return { oid, parents, committedDate: date, messageHeadline: msg,
    author: { name: "Priya", login: "priya", avatarUrl: null } };
}

describe("CommitList", () => {
  it("renders a tag on the branch tip and a row per commit", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z", "Tip commit"),
      c("b", ["gone"], "2026-06-01T00:00:00Z", "Base commit"),
    ]);
    const tips = new Map<string, TipInfo>([
      ["a", { ticketKey: "WE-1", ticket: null, pr: null }],
    ]);
    render(<CommitList layout={layout} tips={tips} repoUrl="https://github.com/w/s" />);
    expect(screen.getByText("Tip commit")).toBeInTheDocument();
    expect(screen.getByText("Base commit")).toBeInTheDocument();
    expect(screen.getByText("WE-1")).toBeInTheDocument();
  });
});
