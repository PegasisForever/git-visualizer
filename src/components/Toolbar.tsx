import { Avatar } from "./Avatar";

interface Author { name: string; login: string | null; avatarUrl: string | null }

export function Toolbar({
  repo,
  authors,
  selectedAuthor,
  onSelectAuthor,
  sinceDays,
  onChangeSince,
  onRefresh,
  onOpenSettings,
}: {
  repo: string;
  authors: Author[];
  selectedAuthor: string | null;
  onSelectAuthor: (name: string | null) => void;
  sinceDays: number;
  onChangeSince: (days: number) => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}) {
  return (
    <div className="toolbar">
      <div className="left">
        <span className="repo">📁 {repo}</span>
        <label className="range">
          Range
          <select value={sinceDays} onChange={(e) => onChangeSince(Number(e.target.value))}>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
        </label>
      </div>
      <div className="right">
        <div className="chips">
          {authors.map((a) => (
            <button
              key={a.name}
              className={"chip-ava" + (selectedAuthor === a.name ? " active" : "")}
              title={a.name}
              onClick={() => onSelectAuthor(selectedAuthor === a.name ? null : a.name)}
            >
              <Avatar name={a.name} avatarUrl={a.avatarUrl} />
            </button>
          ))}
        </div>
        <button className="tb-btn" onClick={onRefresh}>Refresh</button>
        <button className="tb-btn" onClick={onOpenSettings}>Settings</button>
      </div>
    </div>
  );
}
