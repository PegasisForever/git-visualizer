import { describe, it, expect } from "vitest";
import { backfillAvatars } from "./avatars";
import type { CommitGraph, Commit } from "../api";

function c(name: string, avatarUrl: string | null, login: string | null = null): Commit {
  return {
    oid: name + "-oid",
    parents: [],
    committedDate: "2026-06-01T00:00:00Z",
    messageHeadline: name,
    author: { name, login, avatarUrl },
  };
}

function graphOf(commits: Commit[]): CommitGraph {
  return { commits, branches: [], pullRequests: [], defaultBranch: "" };
}

describe("backfillAvatars", () => {
  it("fills a missing avatar from a same-name commit", () => {
    const withAvatar = c("Roeland van Nieuwkerk", "https://x/rv.png", "roeland");
    const withoutAvatar = c("Roeland van Nieuwkerk", null);
    const result = backfillAvatars(graphOf([withAvatar, withoutAvatar]));
    expect(result.commits[0].author.avatarUrl).toBe("https://x/rv.png");
    expect(result.commits[1].author.avatarUrl).toBe("https://x/rv.png");
  });

  it("leaves a unique author with no avatar anywhere as null", () => {
    const lonely = c("Nobody Else", null);
    const result = backfillAvatars(graphOf([lonely]));
    expect(result.commits[0].author.avatarUrl).toBeNull();
  });

  it("leaves a commit that already has an avatar unchanged", () => {
    const own = c("Someone", "https://x/someone.png", "someone");
    const result = backfillAvatars(graphOf([own]));
    expect(result.commits[0].author.avatarUrl).toBe("https://x/someone.png");
    expect(result.commits[0]).toEqual(own);
  });
});
