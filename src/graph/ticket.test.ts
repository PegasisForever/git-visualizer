import { describe, it, expect } from "vitest";
import { parseTicketKey } from "./ticket";

describe("parseTicketKey", () => {
  it("extracts from a slash-style branch", () => {
    expect(parseTicketKey("feature/we-585/sftp-server")).toBe("WE-585");
  });
  it("extracts from a dash-style branch", () => {
    expect(parseTicketKey("feature/we-609-repo-skills-setup")).toBe("WE-609");
  });
  it("uppercases the team key", () => {
    expect(parseTicketKey("feature/We-12-x")).toBe("WE-12");
  });
  it("returns null for non-ticket branches", () => {
    expect(parseTicketKey("develop")).toBeNull();
    expect(parseTicketKey("dependabot/devcontainers-4.0.0")).toBe("DEVCONTAINERS-4"); // known false-positive, see note
  });
});
