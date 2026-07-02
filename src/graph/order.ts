import type { GraphCommit } from "./types";

/**
 * Topological order where every commit appears before its parents (children on
 * top), choosing the newest committedDate among ready commits. Kahn's algorithm
 * over edges commit->parent, with in-degree = number of in-window children.
 */
export function orderCommits(commits: GraphCommit[]): GraphCommit[] {
  const byOid = new Map(commits.map((c) => [c.oid, c]));
  const indegree = new Map<string, number>();
  for (const c of commits) indegree.set(c.oid, 0);
  for (const c of commits) {
    for (const p of c.parents) {
      if (indegree.has(p)) indegree.set(p, (indegree.get(p) ?? 0) + 1);
    }
  }

  const ready: string[] = [];
  for (const [oid, deg] of indegree) if (deg === 0) ready.push(oid);

  const order: GraphCommit[] = [];
  while (ready.length > 0) {
    // pick newest committedDate, tie-break oid desc for determinism
    let bestIdx = 0;
    for (let i = 1; i < ready.length; i++) {
      const a = byOid.get(ready[i])!;
      const b = byOid.get(ready[bestIdx])!;
      if (a.committedDate > b.committedDate ||
          (a.committedDate === b.committedDate && a.oid > b.oid)) {
        bestIdx = i;
      }
    }
    const oid = ready.splice(bestIdx, 1)[0];
    const commit = byOid.get(oid)!;
    order.push(commit);
    for (const p of commit.parents) {
      if (!indegree.has(p)) continue;
      const deg = (indegree.get(p) ?? 0) - 1;
      indegree.set(p, deg);
      if (deg === 0) ready.push(p);
    }
  }
  return order;
}
