import type { Branch, PullRequest } from "../api";
import type { GraphCommit } from "./types";
import { parseTicketKey } from "./ticket";

const BASE_NAMES = new Set(["develop", "main", "master"]);

// BFS over parents, staying within the in-window commit set.
function reachable(startOid: string, parentsByOid: Map<string, string[]>): Set<string> {
  const seen = new Set<string>();
  const stack = [startOid];
  while (stack.length) {
    const oid = stack.pop()!;
    if (seen.has(oid) || !parentsByOid.has(oid)) continue;
    seen.add(oid);
    for (const p of parentsByOid.get(oid)!) stack.push(p);
  }
  return seen;
}

export function computeCommitTickets(
  commits: GraphCommit[],
  branches: Branch[],
  pullRequests: PullRequest[],
  pattern?: RegExp,
): Map<string, string> {
  const parentsByOid = new Map(commits.map((c) => [c.oid, c.parents]));
  const result = new Map<string, string>();
  const assign = (oid: string, key: string) => {
    if (parentsByOid.has(oid) && !result.has(oid)) result.set(oid, key); // first-wins, in-window only
  };

  // Base = union of develop/main/master histories (trunk commits to exclude).
  const baseReachable = new Set<string>();
  for (const b of branches) {
    if (BASE_NAMES.has(b.name)) {
      for (const oid of reachable(b.tipOid, parentsByOid)) baseReachable.add(oid);
    }
  }

  // Open feature branches: commits reachable from tip but NOT from the base trunk.
  for (const b of branches) {
    if (BASE_NAMES.has(b.name)) continue;
    const key = parseTicketKey(b.name, pattern);
    if (!key) continue;
    for (const oid of reachable(b.tipOid, parentsByOid)) {
      if (!baseReachable.has(oid)) assign(oid, key);
    }
  }

  // Merged PRs: the branch is usually deleted, so use the merge commit's own parents
  // [base = parents[0], head = parents[1]]. The merge commit itself belongs to the ticket.
  for (const p of pullRequests) {
    if (p.state !== "MERGED" || !p.mergeCommitOid) continue;
    const key = parseTicketKey(p.headRefName, pattern);
    if (!key) continue;
    const mcParents = parentsByOid.get(p.mergeCommitOid);
    if (!mcParents) continue; // merge commit outside the window
    assign(p.mergeCommitOid, key);
    if (mcParents.length >= 2) {
      const base = reachable(mcParents[0], parentsByOid);
      for (const oid of reachable(mcParents[1], parentsByOid)) {
        if (!base.has(oid)) assign(oid, key);
      }
    }
  }

  return result;
}
