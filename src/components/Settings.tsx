import { useState } from "react";
import type { Settings, DiscoveredTokens } from "../api";

export function SettingsScreen({
  initial,
  discovered,
  onSave,
}: {
  initial: Settings | null;
  discovered: DiscoveredTokens;
  onSave: (s: Settings) => void;
}) {
  const [repo, setRepo] = useState(initial?.repo ?? "");
  const [githubToken, setGithubToken] = useState(initial?.githubToken ?? discovered.githubToken ?? "");
  const [linearToken, setLinearToken] = useState(initial?.linearToken ?? discovered.linearToken ?? "");
  const [sinceDays, setSinceDays] = useState(initial?.sinceDays ?? 30);

  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ repo: repo.trim(), githubToken: githubToken.trim(), linearToken: linearToken.trim(), sinceDays });
      }}
    >
      <h2>Settings</h2>
      <label>
        Repo (owner/name)
        <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="wealthstack/stack" />
      </label>
      <label>
        GitHub token
        <input type="password" value={githubToken} onChange={(e) => setGithubToken(e.target.value)} />
      </label>
      <label>
        Linear token
        <input type="password" value={linearToken} onChange={(e) => setLinearToken(e.target.value)} />
      </label>
      <label>
        Window (days)
        <input type="number" min={1} value={sinceDays} onChange={(e) => setSinceDays(Number(e.target.value))} />
      </label>
      <button type="submit">Save</button>
    </form>
  );
}
