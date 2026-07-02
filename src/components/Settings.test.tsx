import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsScreen } from "./Settings";

describe("SettingsScreen", () => {
  it("pre-fills from discovered tokens and saves entered values", async () => {
    const onSave = vi.fn();
    render(
      <SettingsScreen
        initial={null}
        discovered={{ githubToken: "gho_disc", linearToken: "lin_disc" }}
        onSave={onSave}
      />,
    );
    const repo = screen.getByLabelText(/repo/i);
    await userEvent.type(repo, "wealthstack/stack");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenCalledWith({
      repo: "wealthstack/stack",
      githubToken: "gho_disc",
      linearToken: "lin_disc",
      sinceDays: 30,
    });
  });
});
