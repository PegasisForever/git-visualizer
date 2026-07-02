import type { Branch, PullRequest, LinearTicket } from "../api";
import { parseTicketKey } from "./ticket";

export interface TipInfo {
  ticketKey: string | null;
  ticket: LinearTicket | null;
  pr: PullRequest | null;
}

export function ticketKeysFromBranches(branches: Branch[], pattern?: RegExp): string[] {
  const keys = new Set<string>();
  for (const b of branches) {
    const key = parseTicketKey(b.name, pattern);
    if (key) keys.add(key);
  }
  return [...keys];
}

export function ticketKeysFromPullRequests(pullRequests: PullRequest[], pattern?: RegExp): string[] {
  const keys = new Set<string>();
  for (const p of pullRequests) {
    const key = parseTicketKey(p.headRefName, pattern);
    if (key) keys.add(key);
  }
  return [...keys];
}

export function buildTipIndex(
  branches: Branch[],
  pullRequests: PullRequest[],
  tickets: LinearTicket[],
  pattern?: RegExp,
): Map<string, TipInfo> {
  const ticketByKey = new Map(tickets.map((t) => [t.identifier.toUpperCase(), t]));
  // PRs arrive UPDATED_AT desc, so the first occurrence of a given headRefName is the newest;
  // keep it rather than letting a later (older) duplicate overwrite it.
  const prByHead = new Map<string, PullRequest>();
  for (const p of pullRequests) if (!prByHead.has(p.headRefName)) prByHead.set(p.headRefName, p);

  const index = new Map<string, TipInfo>();
  for (const b of branches) {
    const ticketKey = parseTicketKey(b.name, pattern);
    index.set(b.tipOid, {
      ticketKey,
      ticket: ticketKey ? ticketByKey.get(ticketKey) ?? null : null,
      pr: prByHead.get(b.name) ?? null,
    });
  }

  // Merged PRs: the head branch is usually deleted after merge, so there is no branch tip to
  // tag. Tag the merge commit (which lives in the base branch's history, within the window)
  // with the merged PR and its ticket. An active branch tip at the same oid takes precedence.
  for (const p of pullRequests) {
    if (p.state !== "MERGED" || !p.mergeCommitOid) continue;
    if (index.has(p.mergeCommitOid)) continue;
    const ticketKey = parseTicketKey(p.headRefName, pattern);
    index.set(p.mergeCommitOid, {
      ticketKey,
      ticket: ticketKey ? ticketByKey.get(ticketKey) ?? null : null,
      pr: p,
    });
  }
  return index;
}
