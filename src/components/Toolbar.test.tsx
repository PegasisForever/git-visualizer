import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Toolbar } from "./Toolbar";

describe("Toolbar", () => {
  it("toggles author selection", async () => {
    const onSelectAuthor = vi.fn();
    render(
      <Toolbar
        repo="w/s"
        authors={[{ name: "Priya", login: "priya", avatarUrl: null }]}
        selectedAuthor={null}
        onSelectAuthor={onSelectAuthor}
        sinceDays={30}
        onChangeSince={() => {}}
        onRefresh={() => {}}
        onOpenSettings={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Priya/ }));
    expect(onSelectAuthor).toHaveBeenCalledWith("Priya");
  });
});
