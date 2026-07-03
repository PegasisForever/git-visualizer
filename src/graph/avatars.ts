import type { CommitGraph, Commit } from "../api";

export function backfillAvatars(graph: CommitGraph): CommitGraph {
  const byName = new Map<string, string>();
  for (const c of graph.commits) {
    if (c.author.avatarUrl && !byName.has(c.author.name)) {
      byName.set(c.author.name, c.author.avatarUrl);
    }
  }
  const commits: Commit[] = graph.commits.map((c) =>
    c.author.avatarUrl
      ? c
      : { ...c, author: { ...c.author, avatarUrl: byName.get(c.author.name) ?? null } },
  );
  return { ...graph, commits };
}
