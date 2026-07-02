import { describe, it, expect, vi, beforeEach } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => invoke(...a) }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));

import { fetchCommitGraph, saveSettings } from "./api";

describe("api wrappers", () => {
  beforeEach(() => invoke.mockReset());

  it("calls fetch_commit_graph with the right args", async () => {
    invoke.mockResolvedValue({ commits: [], branches: [], pullRequests: [] });
    await fetchCommitGraph("wealthstack/stack", "2026-06-01T00:00:00Z", "gho_x");
    expect(invoke).toHaveBeenCalledWith("fetch_commit_graph", {
      repo: "wealthstack/stack",
      since: "2026-06-01T00:00:00Z",
      githubToken: "gho_x",
    });
  });

  it("passes settings under a 'settings' key", async () => {
    invoke.mockResolvedValue(null);
    await saveSettings({ repo: "a/b", githubToken: "g", linearToken: "l", sinceDays: 30 });
    expect(invoke).toHaveBeenCalledWith("save_settings", {
      settings: { repo: "a/b", githubToken: "g", linearToken: "l", sinceDays: 30 },
    });
  });
});
