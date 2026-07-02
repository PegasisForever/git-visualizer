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

export function buildTipIndex(
  branches: Branch[],
  pullRequests: PullRequest[],
  tickets: LinearTicket[],
  pattern?: RegExp,
): Map<string, TipInfo> {
  const ticketByKey = new Map(tickets.map((t) => [t.identifier.toUpperCase(), t]));
  const prByHead = new Map(pullRequests.map((p) => [p.headRefName, p]));

  const index = new Map<string, TipInfo>();
  for (const b of branches) {
    const ticketKey = parseTicketKey(b.name, pattern);
    index.set(b.tipOid, {
      ticketKey,
      ticket: ticketKey ? ticketByKey.get(ticketKey) ?? null : null,
      pr: prByHead.get(b.name) ?? null,
    });
  }
  return index;
}
