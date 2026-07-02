import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({
  loadSettings: vi.fn(),
  discoverTokens: vi.fn(),
  saveSettings: vi.fn(),
  fetchCommitGraph: vi.fn(),
  fetchLinearTickets: vi.fn(),
  openExternal: vi.fn(),
}));
vi.mock("./api", () => api);

import App from "./App";

describe("App", () => {
  beforeEach(() => Object.values(api).forEach((f) => f.mockReset()));

  it("shows the commit list once settings exist and data loads", async () => {
    api.loadSettings.mockResolvedValue({ repo: "w/s", githubToken: "g", linearToken: "l", sinceDays: 30 });
    api.discoverTokens.mockResolvedValue({ githubToken: null, linearToken: null });
    api.fetchCommitGraph.mockResolvedValue({
      commits: [
        { oid: "a", parents: ["gone"], committedDate: "2026-06-30T10:00:00Z",
          messageHeadline: "Hello commit", author: { name: "Priya", login: "priya", avatarUrl: null } },
      ],
      branches: [{ name: "feature/we-1-x", tipOid: "a" }],
      pullRequests: [],
      defaultBranch: "develop",
    });
    api.fetchLinearTickets.mockResolvedValue([]);

    render(<App />);
    await waitFor(() => expect(screen.getByText("Hello commit")).toBeInTheDocument());
    expect(screen.getByText("WE-1")).toBeInTheDocument();
  });

  it("shows settings when none are stored", async () => {
    api.loadSettings.mockResolvedValue(null);
    api.discoverTokens.mockResolvedValue({ githubToken: "gho_x", linearToken: "lin_x" });
    render(<App />);
    await waitFor(() => expect(screen.getByRole("heading", { name: /settings/i })).toBeInTheDocument());
  });

  it("shows an error state with retry when the GitHub fetch fails", async () => {
    api.loadSettings.mockResolvedValue({ repo: "w/s", githubToken: "g", linearToken: "l", sinceDays: 30 });
    api.discoverTokens.mockResolvedValue({ githubToken: null, linearToken: null });
    api.fetchCommitGraph.mockRejectedValue(new Error("boom"));

    render(<App />);
    await waitFor(() => expect(screen.getByText(/Failed to load/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("still renders commits when the Linear fetch fails", async () => {
    api.loadSettings.mockResolvedValue({ repo: "w/s", githubToken: "g", linearToken: "l", sinceDays: 30 });
    api.discoverTokens.mockResolvedValue({ githubToken: null, linearToken: null });
    api.fetchCommitGraph.mockResolvedValue({
      commits: [
        { oid: "a", parents: ["gone"], committedDate: "2026-06-30T10:00:00Z",
          messageHeadline: "Hello commit", author: { name: "Priya", login: "priya", avatarUrl: null } },
      ],
      branches: [{ name: "feature/we-1-x", tipOid: "a" }],
      pullRequests: [],
      defaultBranch: "develop",
    });
    api.fetchLinearTickets.mockRejectedValue(new Error("linear down"));

    render(<App />);
    await waitFor(() => expect(screen.getByText("Hello commit")).toBeInTheDocument());
    expect(screen.getByText("WE-1")).toBeInTheDocument();
  });
});
