import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { GraphCommit } from "./graph/types";

export type Commit = GraphCommit;

export interface Branch {
  name: string;
  tipOid: string;
}

export interface PullRequest {
  number: number;
  url: string;
  state: string; // "OPEN" | "MERGED" | "CLOSED"
  headRefName: string;
  mergeCommitOid: string | null;
}

export interface CommitGraph {
  commits: Commit[];
  branches: Branch[];
  pullRequests: PullRequest[];
  defaultBranch: string;
}

export interface LinearTicket {
  identifier: string;
  title: string;
  url: string;
  state: string;
}

export interface Settings {
  repo: string;
  githubToken: string;
  linearToken: string;
  sinceDays: number;
}

export interface DiscoveredTokens {
  githubToken: string | null;
  linearToken: string | null;
}

export function discoverTokens(): Promise<DiscoveredTokens> {
  return invoke("discover_tokens");
}

export function loadSettings(): Promise<Settings | null> {
  return invoke("load_settings");
}

export function saveSettings(settings: Settings): Promise<void> {
  return invoke("save_settings", { settings });
}

export function fetchCommitGraph(
  repo: string,
  since: string,
  githubToken: string,
): Promise<CommitGraph> {
  return invoke("fetch_commit_graph", { repo, since, githubToken });
}

export function fetchLinearTickets(
  identifiers: string[],
  linearToken: string,
): Promise<LinearTicket[]> {
  return invoke("fetch_linear_tickets", { identifiers, linearToken });
}

export function openExternal(url: string): Promise<void> {
  return openUrl(url);
}
