export interface GraphCommit {
  oid: string;
  parents: string[];
  committedDate: string;
  messageHeadline: string;
  author: { name: string; login: string | null; avatarUrl: string | null };
  additions?: number;
  deletions?: number;
}

export interface CommitNode {
  oid: string;
  row: number;
  lane: number;
  color: string;
  isMerge: boolean;
  commit: GraphCommit;
}

export interface GraphEdge {
  fromRow: number;
  fromLane: number;
  toRow: number | null; // null => parent is outside the window (boundary stub)
  toLane: number | null;
  color: string;
}

export interface Layout {
  nodes: CommitNode[];
  edges: GraphEdge[];
  laneCount: number;
}
