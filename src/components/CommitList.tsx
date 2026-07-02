import { useMemo, useState } from "react";
import { ROW_HEIGHT } from "../constants";
import type { Layout } from "../graph/types";
import type { TipInfo } from "../graph/model";
import { GraphColumn } from "./GraphColumn";
import { TagCell } from "./TagCell";
import { CommitCell } from "./CommitCell";

export function CommitList({
  layout,
  tips,
  commitTicket,
  repoUrl,
}: {
  layout: Layout;
  tips: Map<string, TipInfo>;
  commitTicket: Map<string, string>;
  repoUrl?: string;
}) {
  const [selectedOid, setSelectedOid] = useState<string | null>(null);

  const ticketOf = (oid: string): string | null =>
    tips.get(oid)?.ticketKey ?? commitTicket.get(oid) ?? null;

  const selectedTicket = selectedOid ? ticketOf(selectedOid) : null;

  const highlighted = useMemo(() => {
    const s = new Set<string>();
    if (!selectedTicket) return s;
    for (const n of layout.nodes) if (ticketOf(n.oid) === selectedTicket) s.add(n.oid);
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTicket, layout, tips, commitTicket]);

  const selectionActive = selectedOid !== null;
  const toggle = (oid: string) => setSelectedOid((cur) => (cur === oid ? null : oid));
  const dimmed = (oid: string) =>
    selectionActive && oid !== selectedOid && !highlighted.has(oid);

  return (
    <div className="commit-list">
      <div className="row-bg" aria-hidden="true">
        {layout.nodes.map((n, i) => {
          const cls = ["bg-row"];
          if (i % 2 === 1) cls.push("odd");
          if (highlighted.has(n.oid)) cls.push("hl");
          if (n.oid === selectedOid) cls.push("sel");
          return <div key={n.oid} className={cls.join(" ")} style={{ height: ROW_HEIGHT }} />;
        })}
      </div>

      <div className="col-tags">
        {layout.nodes.map((n) => (
          <div
            className={"row" + (dimmed(n.oid) ? " dim" : "")}
            style={{ height: ROW_HEIGHT }}
            key={n.oid}
            onClick={() => toggle(n.oid)}
          >
            <TagCell tip={tips.get(n.oid)} />
          </div>
        ))}
      </div>

      <div className="col-graph">
        <GraphColumn layout={layout} />
      </div>

      <div className="col-info">
        {layout.nodes.map((n) => (
          <div
            className={"row" + (dimmed(n.oid) ? " dim" : "")}
            style={{ height: ROW_HEIGHT }}
            key={n.oid}
            onClick={() => toggle(n.oid)}
          >
            <CommitCell commit={n.commit} repoUrl={repoUrl} />
          </div>
        ))}
      </div>
    </div>
  );
}
