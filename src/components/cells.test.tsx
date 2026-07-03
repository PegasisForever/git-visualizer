import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { TagCell } from "./TagCell";
import { CommitCell } from "./CommitCell";
import type { Commit } from "../api";

describe("TagCell", () => {
  it("shows ticket and PR state", () => {
    render(<TagCell tip={{
      ticketKey: "WE-598",
      ticket: { identifier: "WE-598", title: "Risk profiles", url: "u", state: "Done" },
      pr: { number: 1240, url: "p", state: "MERGED", headRefName: "x", mergeCommitOid: null },
    }} />);
    expect(screen.getByText("WE-598")).toBeInTheDocument();
    expect(screen.getByText(/#1240/)).toBeInTheDocument();
    expect(screen.getByText(/Merged/i)).toBeInTheDocument();
    expect(screen.getByText("Risk profiles")).toBeInTheDocument();
  });

  it("shows 'No PR yet' when a ticket branch has no PR", () => {
    render(<TagCell tip={{ ticketKey: "WE-609", ticket: null, pr: null }} />);
    expect(screen.getByText("WE-609")).toBeInTheDocument();
    expect(screen.getByText(/No PR yet/i)).toBeInTheDocument();
  });

  it("shows an OPEN PR badge with the correct label and class", () => {
    render(<TagCell tip={{
      ticketKey: "WE-2",
      ticket: { identifier: "WE-2", title: "T", url: "u", state: "Todo" },
      pr: { number: 42, url: "p", state: "OPEN", headRefName: "x", mergeCommitOid: null },
    }} />);
    const prBadge = screen.getByText(/#42/);
    expect(prBadge).toHaveTextContent(/Open/);
    expect(prBadge).toHaveClass("b-pr-open");
  });

  it("shows a disabled, unlinked Linear badge when there is no resolved ticket", () => {
    render(<TagCell tip={{ ticketKey: "WE-3", ticket: null, pr: null }} />);
    const linearBadge = screen.getByRole("button", { name: "WE-3" });
    expect(linearBadge).toBeDisabled();
    expect(linearBadge).toHaveClass("b-unlinked");
  });
});

describe("CommitCell", () => {
  it("renders message, author and a formatted timestamp", () => {
    const commit: Commit = {
      oid: "abcdef1234", parents: [], committedDate: "2026-06-30T16:42:00Z",
      messageHeadline: "Rename risk profiles",
      author: { name: "Priya", login: "priya", avatarUrl: null },
      additions: 42, deletions: 10,
    };
    render(<CommitCell commit={commit} />);
    expect(screen.getByText("Rename risk profiles")).toBeInTheDocument();
    expect(screen.getByText(/Priya/)).toBeInTheDocument();
    expect(screen.getByText(/abcdef1/)).toBeInTheDocument(); // short oid
    expect(screen.getByText(/2026-06-30/)).toBeInTheDocument();
    expect(screen.getByText("+42")).toBeInTheDocument();
    expect(screen.getByText(/10/)).toBeInTheDocument(); // deletions
  });
});
