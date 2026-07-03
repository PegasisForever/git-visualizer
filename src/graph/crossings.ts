import type { Layout } from "./types";

/**
 * Counts how many pairs of rails visually cross. Each in-window edge is treated as a straight
 * segment in (x = lane, y = row) space; a "crossing" is a proper interior intersection of two
 * segments that do not already meet at a shared node. This is the objective the lane assignment
 * tries to minimize (before minimizing width).
 */
interface Seg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const v = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (v > 1e-9) return 1;
  if (v < -1e-9) return -1;
  return 0;
}

function properCross(a: Seg, b: Seg): boolean {
  // Segments that share an endpoint (rails meeting at a node) are not crossings.
  const apts = [
    [a.x1, a.y1],
    [a.x2, a.y2],
  ];
  const bpts = [
    [b.x1, b.y1],
    [b.x2, b.y2],
  ];
  for (const [ex, ey] of apts) {
    for (const [fx, fy] of bpts) {
      if (ex === fx && ey === fy) return false;
    }
  }
  const o1 = orient(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
  const o2 = orient(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
  const o3 = orient(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
  const o4 = orient(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  // Proper crossing: strict interior intersection (no collinear/touching cases).
  return o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0 && o1 !== o2 && o3 !== o4;
}

export function countCrossings(layout: Layout): number {
  const segs: Seg[] = layout.edges
    .filter((e) => e.toRow !== null && e.toLane !== null)
    .map((e) => ({ x1: e.fromLane, y1: e.fromRow, x2: e.toLane as number, y2: e.toRow as number }));
  let n = 0;
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      if (properCross(segs[i], segs[j])) n++;
    }
  }
  return n;
}
