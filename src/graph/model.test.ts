import { describe, it, expect } from "vitest";
import { buildTipIndex, ticketKeysFromBranches } from "./model";
import type { Branch, PullRequest, LinearTicket } from "../api";

const branches: Branch[] = [
  { name: "feature/we-598-risk", tipOid: "c-598" },
  { name: "feature/we-609-skills", tipOid: "c-609" },
  { name: "develop", tipOid: "c-dev" },
];
const prs: PullRequest[] = [
  { number: 1240, url: "u", state: "MERGED", headRefName: "feature/we-598-risk", mergeCommitOid: "m" },
];
const tickets: LinearTicket[] = [
  { identifier: "WE-598", title: "Risk", url: "l", state: "Done" },
];

describe("tip index", () => {
  it("lists unique ticket keys (ignoring non-ticket branches where unresolved)", () => {
    expect(ticketKeysFromBranches(branches).sort()).toEqual(["WE-598", "WE-609"]);
  });

  it("links tip oid to its ticket and PR", () => {
    const idx = buildTipIndex(branches, prs, tickets);
    expect(idx.get("c-598")).toEqual({
      ticketKey: "WE-598",
      ticket: tickets[0],
      pr: prs[0],
    });
    // we-609 has a ticket key but no ticket resolved and no PR
    expect(idx.get("c-609")).toEqual({ ticketKey: "WE-609", ticket: null, pr: null });
    // develop has no ticket key
    expect(idx.get("c-dev")).toEqual({ ticketKey: null, ticket: null, pr: null });
  });
});
