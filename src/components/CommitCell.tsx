import type { Commit } from "../api";
import { Avatar } from "./Avatar";
import { openExternal } from "../api";

function formatTs(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CommitCell({ commit, repoUrl }: { commit: Commit; repoUrl?: string }) {
  const shortOid = commit.oid.slice(0, 7);
  return (
    <div className="commit-cell">
      <Avatar name={commit.author.name} avatarUrl={commit.author.avatarUrl} />
      <div className="rowtext">
        <div className="msg">{commit.messageHeadline}</div>
        <div className="meta">
          {commit.author.name} · {formatTs(commit.committedDate)} ·{" "}
          <code
            className="oid-link"
            onClick={(e) => {
              e.stopPropagation();
              if (repoUrl) openExternal(`${repoUrl}/commit/${commit.oid}`);
            }}
          >
            {shortOid}
          </code>
        </div>
      </div>
    </div>
  );
}
