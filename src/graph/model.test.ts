import { describe, it, expect } from "vitest";
import { buildTipIndex, ticketKeysFromBranches, ticketKeysFromPullRequests } from "./model";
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

  it("lists unique ticket keys from PR head ref names", () => {
    const prsForKeys: PullRequest[] = [
      { number: 1, url: "u1", state: "MERGED", headRefName: "feature/we-573-excel-import", mergeCommitOid: "m1" },
      { number: 2, url: "u2", state: "OPEN", headRefName: "develop", mergeCommitOid: null },
    ];
    expect(ticketKeysFromPullRequests(prsForKeys)).toEqual(["WE-573"]);
  });

  it("tags a merged PR's merge commit with its ticket and PR", () => {
    const mergedPr: PullRequest = {
      number: 1240,
      url: "u",
      state: "MERGED",
      headRefName: "feature/we-573-x",
      mergeCommitOid: "m1",
    };
    const mergedTicket: LinearTicket = { identifier: "WE-573", title: "Excel import", url: "l", state: "Done" };
    const idx = buildTipIndex([], [mergedPr], [mergedTicket]);
    expect(idx.get("m1")).toEqual({
      ticketKey: "WE-573",
      ticket: mergedTicket,
      pr: mergedPr,
    });
  });

  it("does not tag an OPEN PR's mergeCommitOid via the merged-PR pass", () => {
    const openPr: PullRequest = {
      number: 1241,
      url: "u",
      state: "OPEN",
      headRefName: "feature/we-574-x",
      mergeCommitOid: "m2",
    };
    const idx = buildTipIndex([], [openPr], []);
    expect(idx.has("m2")).toBe(false);
  });

  it("preserves branch-tip precedence when a merged PR shares the same oid", () => {
    const sharedOid = "c-598";
    const branchesAtSharedOid: Branch[] = [{ name: "develop", tipOid: sharedOid }];
    const mergedPrAtSharedOid: PullRequest = {
      number: 1242,
      url: "u",
      state: "MERGED",
      headRefName: "feature/we-575-x",
      mergeCommitOid: sharedOid,
    };
    const idx = buildTipIndex(branchesAtSharedOid, [mergedPrAtSharedOid], []);
    // The branch-tip entry (from "develop", no ticket key, no PR match) must win —
    // it must not be overwritten by the merged-PR pass.
    expect(idx.get(sharedOid)).toEqual({ ticketKey: null, ticket: null, pr: null });
  });

  it("keeps the newest PR when two PRs share the same headRefName", () => {
    const newerPr: PullRequest = {
      number: 20,
      url: "u20",
      state: "OPEN",
      headRefName: "feature/we-600-dup",
      mergeCommitOid: null,
    };
    const olderPr: PullRequest = {
      number: 10,
      url: "u10",
      state: "CLOSED",
      headRefName: "feature/we-600-dup",
      mergeCommitOid: null,
    };
    const branchesWithDup: Branch[] = [{ name: "feature/we-600-dup", tipOid: "c-600" }];
    // PRs arrive UPDATED_AT desc, so the newest PR (number 20) comes first.
    const idx = buildTipIndex(branchesWithDup, [newerPr, olderPr], []);
    expect(idx.get("c-600")?.pr).toEqual(newerPr);
  });
});
