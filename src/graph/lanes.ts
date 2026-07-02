import { LANE_PALETTE } from "../constants";
import type { CommitNode, GraphCommit } from "./types";

interface Slot { oid: string | null; color: string }

export function assignLanes(
  ordered: GraphCommit[],
  mainTipOid?: string,
): { nodes: CommitNode[]; laneCount: number } {
  const known = new Set(ordered.map((c) => c.oid));
  const lanes: Slot[] = [];
  let nextColor = 0;

  // Reserve lane 0 for the repo's default branch (its tip), so it's always the leftmost rail —
  // even if a feature branch has a newer tip.
  if (mainTipOid && known.has(mainTipOid)) {
    lanes.push({ oid: mainTipOid, color: LANE_PALETTE[0] });
    nextColor = 1;
  }
  let maxLanes = lanes.length;

  const allocate = (oid: string): number => {
    let idx = lanes.findIndex((s) => s.oid === null);
    const color = LANE_PALETTE[nextColor++ % LANE_PALETTE.length];
    if (idx === -1) {
      lanes.push({ oid, color });
      idx = lanes.length - 1;
    } else {
      lanes[idx] = { oid, color };
    }
    return idx;
  };

  const nodes: CommitNode[] = [];

  ordered.forEach((commit, row) => {
    const matched: number[] = [];
    lanes.forEach((s, i) => { if (s.oid === commit.oid) matched.push(i); });

    let lane: number;
    let color: string;
    if (matched.length > 0) {
      lane = matched[0];
      color = lanes[lane].color;
      // converge: free the duplicate reservations
      for (let k = 1; k < matched.length; k++) lanes[matched[k]] = { oid: null, color: "" };
    } else {
      lane = allocate(commit.oid);
      color = lanes[lane].color;
    }

    nodes.push({
      oid: commit.oid,
      row,
      lane,
      color,
      isMerge: commit.parents.length > 1,
      commit,
    });

    // reserve lanes for parents
    const knownParents = commit.parents.filter((p) => known.has(p));
    if (knownParents.length === 0) {
      lanes[lane] = { oid: null, color: "" }; // nothing continues -> free
    } else {
      lanes[lane] = { oid: knownParents[0], color }; // first parent continues here
      for (let i = 1; i < knownParents.length; i++) {
        const p = knownParents[i];
        if (lanes.some((s) => s.oid === p)) continue; // already reserved elsewhere
        allocate(p);
      }
    }

    maxLanes = Math.max(maxLanes, lanes.length);
  });

  return { nodes, laneCount: maxLanes };
}
