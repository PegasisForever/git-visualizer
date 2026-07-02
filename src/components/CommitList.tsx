import { ROW_HEIGHT } from "../constants";
import type { Layout } from "../graph/types";
import type { TipInfo } from "../graph/model";
import { GraphColumn } from "./GraphColumn";
import { TagCell } from "./TagCell";
import { CommitCell } from "./CommitCell";

export function CommitList({
  layout,
  tips,
  repoUrl,
}: {
  layout: Layout;
  tips: Map<string, TipInfo>;
  repoUrl?: string;
}) {
  return (
    <div className="commit-list">
      <div className="col-tags">
        {layout.nodes.map((n) => (
          <div className="row" style={{ height: ROW_HEIGHT }} key={n.oid}>
            <TagCell tip={tips.get(n.oid)} />
          </div>
        ))}
      </div>
      <div className="col-graph">
        <GraphColumn layout={layout} />
      </div>
      <div className="col-info">
        {layout.nodes.map((n) => (
          <div className="row" style={{ height: ROW_HEIGHT }} key={n.oid}>
            <CommitCell commit={n.commit} repoUrl={repoUrl} />
          </div>
        ))}
      </div>
    </div>
  );
}
