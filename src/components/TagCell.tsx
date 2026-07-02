import type { TipInfo } from "../graph/model";
import { openExternal } from "../api";

function prLabel(state: string): string {
  if (state === "MERGED") return "Merged";
  if (state === "OPEN") return "Open";
  return "Closed";
}

export function TagCell({ tip }: { tip?: TipInfo }) {
  if (!tip || !tip.ticketKey) return <div className="tag-cell" />;
  return (
    <div className="tag-cell">
      <div className="tagline">
        <button
          className={"badge b-linear" + (tip.ticket ? "" : " b-unlinked")}
          disabled={!tip.ticket}
          onClick={(e) => {
            e.stopPropagation();
            tip.ticket && openExternal(tip.ticket.url);
          }}
        >
          {tip.ticketKey}
        </button>
        {tip.pr ? (
          <button
            className={"badge b-pr-" + tip.pr.state.toLowerCase()}
            onClick={(e) => {
              e.stopPropagation();
              openExternal(tip.pr!.url);
            }}
          >
            #{tip.pr.number} {prLabel(tip.pr.state)}
          </button>
        ) : (
          <span className="badge b-pr-none">No PR yet</span>
        )}
      </div>
      {tip.ticket && <div className="tkt-title">{tip.ticket.title}</div>}
    </div>
  );
}
