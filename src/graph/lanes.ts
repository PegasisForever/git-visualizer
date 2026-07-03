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

  // Number of active rails strictly between two lanes — a rail connecting them would cross each.
  const activeBetween = (a: number, b: number): number => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    let n = 0;
    for (let L = lo + 1; L < hi; L++) if (lanes[L] && lanes[L].oid !== null) n++;
    return n;
  };

  // Allocate a lane for `oid`. When `anchor` is given (a merge parent connects from the merge
  // commit's lane), choose the lane that minimizes crossings FIRST, then width (reuse an existing
  // free lane before opening a new one), then closeness to the anchor, then leftmost. Without an
  // anchor (a fresh branch tip), fall back to the leftmost free lane.
  const allocate = (oid: string, anchor?: number): number => {
    const color = LANE_PALETTE[nextColor++ % LANE_PALETTE.length];
    const free: number[] = [];
    lanes.forEach((s, i) => { if (s.oid === null) free.push(i); });

    let idx: number;
    if (anchor === undefined) {
      idx = free.length ? free[0] : lanes.length;
    } else {
      const candidates = [...free, lanes.length]; // last candidate = a brand-new lane
      const score = (c: number): number[] => [
        activeBetween(anchor, c),
        c === lanes.length ? 1 : 0,
        Math.abs(c - anchor),
        c,
      ];
      idx = candidates.reduce((best, c) => {
        const sc = score(c);
        const sb = score(best);
        for (let k = 0; k < sc.length; k++) {
          if (sc[k] < sb[k]) return c;
          if (sc[k] > sb[k]) return best;
        }
        return best;
      }, candidates[0]);
    }

    if (idx === lanes.length) lanes.push({ oid, color });
    else lanes[idx] = { oid, color };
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
        allocate(p, lane); // anchor on the merge commit's lane to keep the merge line short
      }
    }

    maxLanes = Math.max(maxLanes, lanes.length);
  });

  return { nodes, laneCount: maxLanes };
}
