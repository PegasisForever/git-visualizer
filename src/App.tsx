import { useCallback, useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  discoverTokens,
  fetchCommitGraph,
  fetchLinearTickets,
  loadSettings,
  saveSettings,
  type CommitGraph,
  type DiscoveredTokens,
  type LinearTicket,
  type Settings,
} from "./api";
import { computeLayout } from "./graph/layout";
import { buildTipIndex, ticketKeysFromBranches, ticketKeysFromPullRequests } from "./graph/model";
import { computeCommitTickets } from "./graph/membership";
import { backfillAvatars } from "./graph/avatars";
import { CommitList } from "./components/CommitList";
import { Toolbar } from "./components/Toolbar";
import { SettingsScreen } from "./components/Settings";

type Status =
  | { kind: "init" }
  | { kind: "settings" }
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "error"; message: string };

function isoSince(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export default function App() {
  const [status, setStatus] = useState<Status>({ kind: "init" });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredTokens>({ githubToken: null, linearToken: null });
  const [graph, setGraph] = useState<CommitGraph | null>(null);
  const [tickets, setTickets] = useState<LinearTicket[]>([]);
  const [selectedAuthor, setSelectedAuthor] = useState<string | null>(null);

  const load = useCallback(async (s: Settings) => {
    setStatus({ kind: "loading" });
    try {
      const g = backfillAvatars(await fetchCommitGraph(s.repo, isoSince(s.sinceDays), s.githubToken));
      const keys = [
        ...new Set([
          ...ticketKeysFromBranches(g.branches),
          ...ticketKeysFromPullRequests(g.pullRequests),
        ]),
      ];
      let t: LinearTicket[] = [];
      try {
        t = await fetchLinearTickets(keys, s.linearToken);
      } catch {
        t = []; // Linear failure is non-fatal: show ticket keys without titles
      }
      setGraph(g);
      setTickets(t);
      setStatus({ kind: "ready" });
    } catch (e) {
      setStatus({ kind: "error", message: String(e) });
    }
  }, []);

  useEffect(() => {
    (async () => {
      const [s, d] = await Promise.all([loadSettings(), discoverTokens()]);
      setDiscovered(d);
      if (s && s.repo && s.githubToken) {
        setSettings(s);
        void load(s);
      } else {
        setSettings(s);
        setStatus({ kind: "settings" });
      }
    })();
  }, [load]);

  const onSave = useCallback(
    async (s: Settings) => {
      await saveSettings(s);
      setSettings(s);
      void load(s);
    },
    [load],
  );

  const authors = useMemo(() => {
    if (!graph) return [];
    const seen = new Map<string, { name: string; login: string | null; avatarUrl: string | null }>();
    for (const c of graph.commits) if (!seen.has(c.author.name)) seen.set(c.author.name, c.author);
    return [...seen.values()];
  }, [graph]);

  const commitTicket = useMemo(
    () => (graph ? computeCommitTickets(graph.commits, graph.branches, graph.pullRequests) : new Map<string, string>()),
    [graph],
  );

  const view = useMemo(() => {
    if (!graph) return null;
    const commits = selectedAuthor
      ? graph.commits.filter((c) => c.author.name === selectedAuthor)
      : graph.commits;
    const mainTip = graph.branches.find((b) => b.name === graph.defaultBranch)?.tipOid;
    const layout = computeLayout(commits, mainTip);
    const tips = buildTipIndex(graph.branches, graph.pullRequests, tickets);
    return { layout, tips };
  }, [graph, tickets, selectedAuthor]);

  if (status.kind === "init" || status.kind === "loading") {
    return <div className="app-msg">Loading…</div>;
  }
  if (status.kind === "settings" || !settings) {
    return (
      <SettingsScreen
        initial={settings}
        discovered={discovered}
        onSave={onSave}
      />
    );
  }
  if (status.kind === "error") {
    return (
      <div className="app-msg">
        <p>Failed to load: {status.message}</p>
        <button onClick={() => setStatus({ kind: "settings" })}>Open settings</button>
        <button onClick={() => settings && load(settings)}>Retry</button>
      </div>
    );
  }

  const repoUrl = `https://github.com/${settings.repo}`;
  return (
    <div className="app">
      <Toolbar
        repo={settings.repo}
        authors={authors}
        selectedAuthor={selectedAuthor}
        onSelectAuthor={setSelectedAuthor}
        sinceDays={settings.sinceDays}
        onChangeSince={(days) => {
          const next = { ...settings, sinceDays: days };
          setSettings(next);
          void load(next);
        }}
        onRefresh={() => settings && load(settings)}
        onOpenSettings={() => setStatus({ kind: "settings" })}
      />
      <div className="content">
        {view && view.layout.nodes.length > 0 ? (
          <CommitList layout={view.layout} tips={view.tips} commitTicket={commitTicket} repoUrl={repoUrl} />
        ) : (
          <div className="app-msg">No commits in this window.</div>
        )}
      </div>
    </div>
  );
}
