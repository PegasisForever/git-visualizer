import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    render(
      <CommitList layout={layout} tips={tips} commitTicket={new Map()} repoUrl="https://github.com/w/s" />,
    );
    expect(screen.getByText("Tip commit")).toBeInTheDocument();
    expect(screen.getByText("Base commit")).toBeInTheDocument();
    expect(screen.getByText("WE-1")).toBeInTheDocument();
  });

  it("renders a zebra background row per node with alternating classes", () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-03T00:00:00Z", "Commit A"),
      c("b", ["c"], "2026-06-02T00:00:00Z", "Commit B"),
      c("c", ["gone"], "2026-06-01T00:00:00Z", "Commit C"),
    ]);
    const { container } = render(
      <CommitList layout={layout} tips={new Map()} commitTicket={new Map()} />,
    );
    expect(container.querySelectorAll(".bg-row").length).toBe(3);
    expect(container.querySelectorAll(".bg-row.odd").length).toBeGreaterThan(0);
  });

  it("selecting a commit highlights every row sharing its ticket", async () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z", "Commit A"),
      c("b", ["gone"], "2026-06-01T00:00:00Z", "Commit B"),
    ]);
    const commitTicket = new Map([
      ["a", "WE-1"],
      ["b", "WE-1"],
    ]);
    const { container } = render(
      <CommitList layout={layout} tips={new Map()} commitTicket={commitTicket} />,
    );

    await userEvent.click(screen.getByText("Commit A"));

    expect(container.querySelectorAll(".bg-row.sel").length).toBe(1);
    expect(container.querySelectorAll(".bg-row.hl").length).toBe(2);
  });

  it("clicking the selected row again deselects it", async () => {
    const layout = computeLayout([
      c("a", ["b"], "2026-06-02T00:00:00Z", "Commit A"),
      c("b", ["gone"], "2026-06-01T00:00:00Z", "Commit B"),
    ]);
    const commitTicket = new Map([
      ["a", "WE-1"],
      ["b", "WE-1"],
    ]);
    const { container } = render(
      <CommitList layout={layout} tips={new Map()} commitTicket={commitTicket} />,
    );

    await userEvent.click(screen.getByText("Commit A"));
    await userEvent.click(screen.getByText("Commit A"));

    expect(container.querySelectorAll(".bg-row.sel").length).toBe(0);
  });
});
